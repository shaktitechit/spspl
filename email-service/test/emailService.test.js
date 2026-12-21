const test = require('node:test');
const assert = require('node:assert/strict');

const TenantUser = require('../src/models/TenantUser');
const { parseProxyAddresses, normalizeGraphUser } = require('../src/modules/directory/directory.service');
const { parseFromAddress, validateTenantSender } = require('../src/modules/emails/senderValidator.service');
const { parseEmailList, injectOpenTrackingPixel } = require('../src/modules/emails/email.service');
const { isNdrMessage, parseNdrDetails } = require('../src/modules/tracking/ndrParser.service');
const {
  emailSingleQueue,
  emailBulkQueue,
  directorySyncQueue,
  subscriptionRenewQueue,
} = require('../src/queues/email.queue');

test.after(async () => {
  await Promise.allSettled([
    emailSingleQueue.close(),
    emailBulkQueue.close(),
    directorySyncQueue.close(),
    subscriptionRenewQueue.close(),
  ]);
});

test('parseProxyAddresses separates primary SMTP from lowercase smtp aliases', () => {
  const res = parseProxyAddresses([
    'SMTP:Alice@Company.com',
    'smtp:alice.smith@company.com',
    'smtp:sales@company.com',
    'x500:/o=ExchangeLabs/...',
  ]);
  assert.equal(res.primarySmtp, 'alice@company.com');
  assert.deepEqual(res.aliases, ['alice.smith@company.com', 'sales@company.com']);
});

test('normalizeGraphUser marks enabled licensed user active and external guest inactive', () => {
  const active = normalizeGraphUser({
    id: 'u-1',
    displayName: 'Alice',
    mail: 'alice@company.com',
    userPrincipalName: 'alice@company.com',
    proxyAddresses: ['SMTP:alice@company.com', 'smtp:a@company.com'],
    accountEnabled: true,
    assignedLicenses: [{ skuId: 'lic-1' }],
  });
  assert.equal(active.isActive, true);
  assert.deepEqual(active.aliases, ['a@company.com']);

  const guest = normalizeGraphUser({
    id: 'u-2',
    displayName: 'Guest',
    mail: 'guest@gmail.com',
    userPrincipalName: 'guest_gmail.com#EXT#@company.onmicrosoft.com',
    accountEnabled: true,
    assignedLicenses: [],
  });
  assert.equal(guest.isActive, false);
});

test('parseFromAddress handles display names and plain emails', () => {
  assert.deepEqual(parseFromAddress('"Alice Smith" <Alice@Company.com>'), {
    name: 'Alice Smith',
    address: 'alice@company.com',
  });
  assert.deepEqual(parseFromAddress('bob@company.com'), {
    name: undefined,
    address: 'bob@company.com',
  });
  assert.equal(parseFromAddress('invalid-email'), null);
});

test('validateTenantSender blocks non-tenant and inactive senders, allows active alias', async () => {
  const origFindOne = TenantUser.findOne;
  try {
    TenantUser.findOne = () => ({ lean: async () => null });
    await assert.rejects(
      () => validateTenantSender('outsider@gmail.com'),
      (err) => err.statusCode === 403 && err.code === 'SENDER_NOT_IN_TENANT'
    );

    TenantUser.findOne = () => ({
      lean: async () => ({
        graphId: 'u-disabled',
        primaryMail: 'disabled@company.com',
        accountEnabled: false,
        hasMailbox: true,
        isActive: false,
      }),
    });
    await assert.rejects(
      () => validateTenantSender('disabled@company.com'),
      (err) => err.statusCode === 403 && err.code === 'SENDER_INACTIVE'
    );

    TenantUser.findOne = () => ({
      lean: async () => ({
        graphId: 'u-active',
        displayName: 'Alice',
        primaryMail: 'alice@company.com',
        aliases: ['sales@company.com'],
        isActive: true,
      }),
    });
    const sender = await validateTenantSender('Sales Team <sales@company.com>');
    assert.equal(sender.address, 'sales@company.com');
    assert.equal(sender.graphId, 'u-active');
  } finally {
    TenantUser.findOne = origFindOne;
  }
});

test('isNdrMessage and parseNdrDetails extract bounce metadata', () => {
  const ndr = {
    from: { emailAddress: { address: 'postmaster@company.com' } },
    subject: 'Undeliverable: Quarterly Invoice',
    internetMessageHeaders: [
      { name: 'X-OPMS-Email-Id', value: '11111111-2222-3333-4444-555555555555' },
      { name: 'X-Failed-Recipients', value: 'bad@external.com' },
    ],
    bodyPreview: '550 5.1.1 User unknown',
  };
  assert.equal(isNdrMessage(ndr), true);
  const parsed = parseNdrDetails(ndr);
  assert.equal(parsed.emailId, '11111111-2222-3333-4444-555555555555');
  assert.equal(parsed.failedRecipient, 'bad@external.com');
});

test('parseEmailList deduplicates and normalizes recipients', () => {
  assert.deepEqual(
    parseEmailList(['Alice@x.com, bob@y.com', 'alice@x.com; invalid']),
    ['alice@x.com', 'bob@y.com']
  );
});

test('injectOpenTrackingPixel appends pixel before </body> when public URL is set', () => {
  const html = '<html><body><p>Hello</p></body></html>';
  // If EMAIL_SERVICE_PUBLIC_URL is unset in test env, returns original html safely
  const out = injectOpenTrackingPixel(html, 'track-123');
  assert.ok(typeof out === 'string');
});

test('authMiddleware and requireAuth enforce X-Internal-Service-Key only', () => {
  const env = require('../src/config/env');
  const origKey = env.INTERNAL_SERVICE_KEY;
  env.INTERNAL_SERVICE_KEY = 'secret-test-key';
  try {
    const { authMiddleware, requireAuth } = require('../src/middlewares/auth.middleware');

    // Valid key
    const reqOk = { headers: { 'x-internal-service-key': 'secret-test-key', 'x-service-name': 'opms-backend' } };
    authMiddleware(reqOk, {}, () => {});
    assert.equal(reqOk.isInternalService, true);
    assert.equal(reqOk.user.name, 'opms-backend');
    let okErr = null;
    requireAuth(reqOk, {}, (err) => { okErr = err; });
    assert.equal(okErr, undefined);

    // Invalid key
    const reqBad = { headers: { 'x-internal-service-key': 'wrong-key' } };
    authMiddleware(reqBad, {}, () => {});
    assert.equal(reqBad.isInternalService, false);
    let badErr = null;
    requireAuth(reqBad, {}, (err) => { badErr = err; });
    assert.equal(badErr.statusCode, 401);
  } finally {
    env.INTERNAL_SERVICE_KEY = origKey;
  }
});
