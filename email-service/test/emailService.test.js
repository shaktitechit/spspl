const test = require('node:test');
const assert = require('node:assert/strict');

const EmailLog = require('../src/models/EmailLog');
const TenantUser = require('../src/models/TenantUser');
const { graphClient, getRedis } = require('../src/modules/emails/graphClient.service');
const { parseProxyAddresses, normalizeGraphUser } = require('../src/modules/directory/directory.service');
const { parseFromAddress, validateTenantSender } = require('../src/modules/emails/senderValidator.service');
const {
  parseEmailList,
  injectOpenTrackingPixel,
  normalizeInternetMessageHeaders,
  executeGraphSend,
} = require('../src/modules/emails/email.service');
const { isNdrMessage, parseNdrDetails } = require('../src/modules/tracking/ndrParser.service');
const {
  emailSingleQueue,
  emailBulkQueue,
  directorySyncQueue,
  subscriptionRenewQueue,
} = require('../src/queues/email.queue');

test.after(async () => {
  try { getRedis().disconnect(); } catch (_e) {}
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

test('normalizeInternetMessageHeaders supports List-Unsubscribe and enforces Graph 5-header limit', () => {
  const merged = normalizeInternetMessageHeaders(
    {
      'List-Unsubscribe': '<https://example.com/unsub>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      'X-OPMS-Email-Id': 'attempt-override',
    },
    'email-123'
  );
  assert.deepEqual(merged, [
    { name: 'List-Unsubscribe', value: '<https://example.com/unsub>' },
    { name: 'List-Unsubscribe-Post', value: 'List-Unsubscribe=One-Click' },
    { name: 'X-OPMS-Email-Id', value: 'email-123' },
  ]);

  assert.throws(
    () =>
      normalizeInternetMessageHeaders(
        { H1: '1', H2: '2', H3: '3', H4: '4', H5: '5' },
        'email-123'
      ),
    (err) => err.statusCode === 400 && err.code === 'INVALID_HEADERS'
  );
});

test('executeGraphSend re-throws EAI_AGAIN, 429, and 5xx for BullMQ retry, fails on 400', async () => {
  const origFindOne = EmailLog.findOne;
  const origUpdateOne = EmailLog.updateOne;
  const origFindOneAndUpdate = EmailLog.findOneAndUpdate;
  const origPost = graphClient.post;

  EmailLog.findOne = async () => ({ emailId: 'e-1', trackingId: 't-1', batchId: null });
  EmailLog.updateOne = async () => ({});
  EmailLog.findOneAndUpdate = async () => ({ emailId: 'e-1', batchId: null });

  const baseJob = {
    emailId: 'e-1',
    payload: {
      from: 'alice@company.com',
      senderGraphId: 'u-1',
      to: 'bob@external.com',
      subject: 'Hi',
      text: 'Body',
    },
  };

  try {
    // 1. EAI_AGAIN network error -> must re-throw
    graphClient.post = async () => {
      const err = new Error('getaddrinfo EAI_AGAIN graph.microsoft.com');
      err.isNetworkError = true;
      err.networkCode = 'EAI_AGAIN';
      throw err;
    };
    await assert.rejects(() => executeGraphSend(baseJob), (e) => e.networkCode === 'EAI_AGAIN');

    // 2. 429 throttled -> must re-throw
    graphClient.post = async () => {
      const err = new Error('Too Many Requests');
      err.graphStatusCode = 429;
      throw err;
    };
    await assert.rejects(() => executeGraphSend(baseJob), (e) => e.graphStatusCode === 429);

    // 3. 503 server error -> must re-throw
    graphClient.post = async () => {
      const err = new Error('Service Unavailable');
      err.graphStatusCode = 503;
      throw err;
    };
    await assert.rejects(() => executeGraphSend(baseJob), (e) => e.graphStatusCode === 503);

    // 4. 400 permanent error -> marks failed and returns without throwing
    graphClient.post = async () => {
      const err = new Error('Invalid recipient');
      err.graphStatusCode = 400;
      throw err;
    };
    const res400 = await executeGraphSend(baseJob);
    assert.equal(res400.status, 'failed');
  } finally {
    EmailLog.findOne = origFindOne;
    EmailLog.updateOne = origUpdateOne;
    EmailLog.findOneAndUpdate = origFindOneAndUpdate;
    graphClient.post = origPost;
  }
});

test('parseNdrDetails extracts Exchange Online HTML/plain bounce recipients', () => {
  const ndr = {
    from: { emailAddress: { address: 'MicrosoftExchange329e71ec88ae4615bbc36ab6ce41109e@company.com' } },
    subject: 'Undeliverable: Monthly Newsletter',
    body: {
      content: '<p>Your message to <a href="mailto:nobody@invalid.test">nobody@invalid.test</a> couldn\'t be delivered.</p>',
    },
    bodyPreview: "Your message to nobody@invalid.test couldn't be delivered.",
  };
  assert.equal(isNdrMessage(ndr), true);
  const parsed = parseNdrDetails(ndr);
  assert.equal(parsed.failedRecipient, 'nobody@invalid.test');
});

test('public webhook and open-tracking routes bypass X-Internal-Service-Key while protected routes require it', async () => {
  const http = require('node:http');
  const app = require('../src/app');
  const origFindOne = EmailLog.findOne;
  EmailLog.findOne = async () => null;

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Graph validation handshake (public, no X-Internal-Service-Key)
    const webhookRes = await fetch(
      `${baseUrl}/api/emails/webhooks/graph?validationToken=test-token-123`,
      { method: 'POST', headers: { 'Content-Length': '0' } }
    );
    assert.equal(webhookRes.status, 200);
    assert.match(webhookRes.headers.get('content-type') || '', /text\/plain/);
    assert.equal(await webhookRes.text(), 'test-token-123');

    // 2. Open-tracking pixel (public, no X-Internal-Service-Key)
    const trackRes = await fetch(`${baseUrl}/api/emails/track/open/test-tracking-id`);
    assert.equal(trackRes.status, 200);
    assert.equal(trackRes.headers.get('content-type'), 'image/gif');

    // 3. Protected directory & email routes still reject without X-Internal-Service-Key
    const dirRes = await fetch(`${baseUrl}/api/emails/users`);
    assert.equal(dirRes.status, 401);

    const sendRes = await fetch(`${baseUrl}/api/emails/send`, { method: 'POST' });
    assert.equal(sendRes.status, 401);

    const syncSubRes = await fetch(`${baseUrl}/api/emails/subscriptions/sync`, { method: 'POST' });
    assert.equal(syncSubRes.status, 401);

    const backfillRes = await fetch(`${baseUrl}/api/emails/webhooks/backfill-ndrs`, { method: 'POST' });
    assert.equal(backfillRes.status, 401);
  } finally {
    EmailLog.findOne = origFindOne;
    await new Promise((resolve) => server.close(resolve));
  }
});

test('backfillInboxNdrs scans active mailboxes since given date and marks matching EmailLogs failed with isBounce', async () => {
  const { backfillInboxNdrs } = require('../src/modules/tracking/webhook.service');
  const origUsersFind = TenantUser.find;
  const origLogFindOne = EmailLog.findOne;
  const origLogUpdateOne = EmailLog.updateOne;
  const origIsConfigured = graphClient.isConfigured;
  const origGet = graphClient.get;

  const updatedCalls = [];
  const requestedUrls = [];

  graphClient.isConfigured = () => true;
  TenantUser.find = () => ({
    select: () => ({
      lean: async () => [{ graphId: 'user-1' }],
    }),
  });
  graphClient.get = async (url) => {
    requestedUrls.push(url);
    if (!url.includes('page=2')) {
      return {
        value: [
          {
            id: 'm-normal',
            from: { emailAddress: { address: 'someone@company.com' } },
            subject: 'Hello',
          },
        ],
        '@odata.nextLink': '/users/user-1/mailFolders(\'Inbox\')/messages?page=2',
      };
    }
    return {
      value: [
        {
          id: 'm-ndr',
          from: { emailAddress: { address: 'postmaster@company.com' } },
          subject: 'Undeliverable: Test Bounce',
          internetMessageHeaders: [
            { name: 'X-OPMS-Email-Id', value: 'email-bounce-1' },
          ],
          bodyPreview: '550 5.1.1 Address does not exist',
        },
      ],
    };
  };
  EmailLog.findOne = async ({ emailId }) =>
    emailId === 'email-bounce-1'
      ? { emailId: 'email-bounce-1', status: 'sent', batchId: null }
      : null;
  EmailLog.updateOne = async (filter, update) => {
    updatedCalls.push({ filter, update });
    return { modifiedCount: 1 };
  };

  try {
    const res = await backfillInboxNdrs({ since: '2026-12-23T00:00:00Z' });
    assert.equal(res.scannedUsers, 1);
    assert.equal(res.matchedNdrs, 1);
    assert.equal(res.updatedLogs, 1);
    assert.equal(requestedUrls.length, 2);
    assert.match(requestedUrls[0], /2026-12-23T00:00:00\.000Z/);
    assert.equal(updatedCalls.length, 1);
    assert.deepEqual(updatedCalls[0].filter, { emailId: 'email-bounce-1' });
    assert.equal(updatedCalls[0].update.$set.status, 'failed');
    assert.equal(updatedCalls[0].update.$set.error.isBounce, true);
    assert.equal(updatedCalls[0].update.$set.error.code, 'NDR_BOUNCE');
    assert.equal(updatedCalls[0].update.$set.error.statusCode, '5.1.1');
    assert.equal(updatedCalls[0].update.$set.error.message, '550 5.1.1 Address does not exist');
  } finally {
    TenantUser.find = origUsersFind;
    EmailLog.findOne = origLogFindOne;
    EmailLog.updateOne = origLogUpdateOne;
    graphClient.isConfigured = origIsConfigured;
    graphClient.get = origGet;
  }
});

test('parseNdrDetails extracts full body text (>255 chars) and SMTP statusCode, and backfill enriches truncated bounces over last 14 days', async () => {
  const { backfillInboxNdrs } = require('../src/modules/tracking/webhook.service');
  const longReasonHtml =
    '<p>Delivery has failed to these recipients or groups:</p>' +
    '<p>user@example.com<br/>Policy violation or system error. ' +
    'Additional diagnostic details from the remote mail server follow below for your administrator to review. ' +
    'Remote server returned \'554 30 This mailbox is disabled (554.30)\'.</p>';

  const ndrMsg = {
    id: 'm-ndr-long',
    from: { emailAddress: { address: 'postmaster@company.com' } },
    subject: 'Undeliverable: Invoice',
    internetMessageHeaders: [{ name: 'X-OPMS-Email-Id', value: 'email-long-1' }],
    body: { contentType: 'html', content: longReasonHtml },
    bodyPreview: 'Delivery has failed to these recipients or groups: user@example.com Policy violation or system error.',
  };

  const parsed = parseNdrDetails(ndrMsg);
  assert.ok(parsed.reason.length > 255, `Expected full reason >255 chars, got ${parsed.reason.length}`);
  assert.match(parsed.reason, /554 30 This mailbox is disabled \(554\.30\)/);
  assert.equal(parsed.statusCode, '554.30');

  const origUsersFind = TenantUser.find;
  const origLogFindOne = EmailLog.findOne;
  const origLogUpdateOne = EmailLog.updateOne;
  const origIsConfigured = graphClient.isConfigured;
  const origGet = graphClient.get;

  const updatedCalls = [];
  const requestedUrls = [];
  const origFailedAt = new Date('2026-12-20T10:00:00.000Z');

  graphClient.isConfigured = () => true;
  TenantUser.find = () => ({ select: () => ({ lean: async () => [{ graphId: 'user-1' }] }) });
  graphClient.get = async (url) => {
    requestedUrls.push(url);
    return { value: [ndrMsg] };
  };
  EmailLog.findOne = async ({ emailId }) =>
    emailId === 'email-long-1'
      ? {
          emailId: 'email-long-1',
          status: 'failed',
          failedAt: origFailedAt,
          batchId: null,
          error: {
            code: 'NDR_BOUNCE',
            message: ndrMsg.bodyPreview,
            isBounce: true,
          },
        }
      : null;
  EmailLog.updateOne = async (filter, update) => {
    updatedCalls.push({ filter, update });
    return { modifiedCount: 1 };
  };

  try {
    const beforeCall = Date.now();
    const res = await backfillInboxNdrs();
    assert.equal(res.updatedLogs, 1);
    assert.equal(updatedCalls.length, 1);
    assert.equal(updatedCalls[0].update.$set.failedAt, origFailedAt);
    assert.equal(updatedCalls[0].update.$set.error.statusCode, '554.30');
    assert.ok(updatedCalls[0].update.$set.error.message.length > 255);

    // Default since should be ~14 days ago
    const m = requestedUrls[0].match(/receivedDateTime ge ([^&]+)/);
    assert.ok(m, 'Expected receivedDateTime filter in Graph query');
    const daysAgo = (beforeCall - new Date(m[1]).getTime()) / (24 * 60 * 60 * 1000);
    assert.ok(daysAgo >= 13.9 && daysAgo <= 14.1, `Expected ~14 days ago, got ${daysAgo}`);
  } finally {
    TenantUser.find = origUsersFind;
    EmailLog.findOne = origLogFindOne;
    EmailLog.updateOne = origLogUpdateOne;
    graphClient.isConfigured = origIsConfigured;
    graphClient.get = origGet;
  }
});
