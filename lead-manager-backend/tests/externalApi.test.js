/**
 * @fileoverview End-to-end verification tests for External Lead Ingestion API module:
 * API key authentication, scopes, IP allowlists, rotation grace window, rate limiting,
 * strict Zod JSON parameter checks, NoSQL sanitization, field mapping, dry-run mode,
 * deduplication, batch processing, and Admin-only RBAC.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const mongoose = require('mongoose');

// Disable Redis connection during unit/integration tests so in-memory rate-limit fallback is exercised cleanly
process.env.REDIS_CACHE_ENABLED = 'false';
process.env.EXTERNAL_API_ENABLED = 'true';
process.env.EXTERNAL_API_IP_RATE_LIMIT_PER_MIN = '100';

// Install a swappable getModels wrapper BEFORE importing modules that destructure getModels
const mongoRegistry = require('../src/data/mongoRegistry');
const _origGetModels = mongoRegistry.getModels;
let _activeModelsOverride = null;
mongoRegistry.getModels = () => (_activeModelsOverride ? _activeModelsOverride() : _origGetModels());

const {
  generateRawApiKey,
  hashApiKey,
  timingSafeEqualHex,
  normalizeSourceCode,
  sanitizeApiKeyDoc,
} = require('../src/modules/external_api/externalApiKey.service');
const {
  buildExternalLeadSchema,
  formatZodIssues,
  validateIdempotencyKeyHeader,
} = require('../src/modules/external_api/externalApi.validation');
const {
  sanitizePayloadObject,
  applyFieldMapping,
  sanitizeHeaders,
} = require('../src/modules/external_api/externalApi.mapper');
const {
  matchesIpRule,
  matchesOriginRule,
} = require('../src/modules/external_api/middlewares/apiKeyAuth.middleware');
const {
  consumeWindow,
  _resetMemoryBuckets,
} = require('../src/modules/external_api/middlewares/rateLimit.middleware');

const { errorMiddleware } = require('../src/middlewares/error.middleware');
const externalApiRoutes = require('../src/modules/external_api/externalApi.routes');
const externalApiAdminRoutes = require('../src/modules/external_api/externalApiAdmin.routes');

/* --------------------------------------------------------------------------
 * UNIT TESTS: Key Crypto, Sanitizer, Field Mapping, Zod, IP/Origin Matching
 * ------------------------------------------------------------------------ */

test('API key generator creates valid live/test keys with matching SHA-256 hash', () => {
  const live = generateRawApiKey('live');
  assert.match(live.rawKey, /^lm_live_[a-f0-9]{8}_[a-f0-9]{48}$/);
  assert.equal(live.keyPrefix, live.rawKey.slice(0, 16));
  assert.equal(live.keyHash, hashApiKey(live.rawKey));
  assert.equal(timingSafeEqualHex(live.keyHash, hashApiKey(live.rawKey)), true);
  assert.equal(timingSafeEqualHex(live.keyHash, hashApiKey('wrong')), false);

  const sandbox = generateRawApiKey('test');
  assert.match(sandbox.rawKey, /^lm_test_[a-f0-9]{8}_[a-f0-9]{48}$/);

  const safe = sanitizeApiKeyDoc({
    _id: 'abc',
    name: 'Web',
    key_prefix: live.keyPrefix,
    key_hash: live.keyHash,
    previous_key_hash: 'deadbeef',
  });
  assert.equal('key_hash' in safe, false);
  assert.equal('previous_key_hash' in safe, false);
  assert.ok(safe.masked_key.startsWith(live.keyPrefix));
});

test('Payload sanitizer strips MongoDB operators ($) and prototype pollution keys', () => {
  const dirty = JSON.parse(
    '{"name":"Alice","phone":"+919876543210","$ne":"hack","a.b":"dot","__proto__":{"polluted":true},"nested":{"$gt":0,"ok":"yes"}}'
  );
  const clean = sanitizePayloadObject(dirty);
  assert.equal(clean.name, 'Alice');
  assert.equal('$ne' in clean, false);
  assert.equal('a.b' in clean, false);
  assert.equal(({}).polluted, undefined);
  assert.equal(clean.nested.ok, 'yes');
  assert.equal('$gt' in clean.nested, false);
});

test('Field mapping transforms third-party keys cleanly before strict Zod validation', () => {
  const raw = {
    full_name: 'Kiran Patel',
    mobile_no: '98765 43210',
    city_name: 'Ahmedabad',
    inquiry_text: 'Need 5kVA UPS',
  };
  const mapping = {
    full_name: 'name',
    mobile_no: 'phone',
    city_name: 'billing_address.city',
    inquiry_text: 'requirement',
  };
  const mapped = applyFieldMapping(raw, mapping);
  const schema = buildExternalLeadSchema({ strictUnknownFields: true, requireExternalId: false });
  const parsed = schema.safeParse(mapped);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.name, 'Kiran Patel');
  assert.equal(parsed.data.phone, '9876543210');
  assert.equal(parsed.data.billing_address.city, 'Ahmedabad');
});

test('Zod validation enforces contact channel, GSTIN format, unknown fields, and required external_id', () => {
  const strictSchema = buildExternalLeadSchema({ strictUnknownFields: true, requireExternalId: true });

  // Missing phone + email + external_id + bad GSTIN + unknown field
  const bad = strictSchema.safeParse({
    name: 'Test Buyer',
    gst_no: 'INVALIDGST',
    typo_field: 'unexpected',
  });
  assert.equal(bad.success, false);
  const issues = formatZodIssues(bad.error);
  const paths = issues.map((i) => i.path);
  assert.ok(paths.includes('phone'), 'Should require phone or email');
  assert.ok(paths.includes('gst_no'), 'Should validate GSTIN format');
  assert.ok(paths.includes('external_id'), 'Should enforce required external_id');

  // Valid payload
  const good = strictSchema.safeParse({
    name: 'Asha Mehta',
    email: 'ASHA@Example.com',
    gst_no: '27AAPFU0939F1ZV',
    external_id: 'JD-998877',
    priority: 'HIGH',
    products: [{ product_name: '10kVA UPS', quantity: 2 }],
  });
  assert.equal(good.success, true);
  assert.equal(good.data.email, 'asha@example.com');
  assert.equal(good.data.priority, 'high');
});

test('IP CIDR, Origin allowlist, Idempotency-Key, and header redaction work properly', () => {
  assert.equal(matchesIpRule('203.0.113.42', '203.0.113.0/24'), true);
  assert.equal(matchesIpRule('203.0.114.42', '203.0.113.0/24'), false);
  assert.equal(matchesIpRule('127.0.0.1', '127.0.0.1'), true);

  assert.equal(matchesOriginRule('https://app.spspl.com', ['*.spspl.com']), true);
  assert.equal(matchesOriginRule('https://evil.com', ['*.spspl.com']), false);

  assert.equal(validateIdempotencyKeyHeader('idem_valid_key_1234').valid, true);
  assert.equal(validateIdempotencyKeyHeader('bad').valid, false);

  const safeHeaders = sanitizeHeaders({
    'x-api-key': 'lm_live_secret',
    authorization: 'ApiKey lm_live_secret',
    'content-type': 'application/json',
  });
  assert.equal(safeHeaders['x-api-key'], '[REDACTED]');
  assert.equal(safeHeaders.authorization, '[REDACTED]');
  assert.equal(safeHeaders['content-type'], 'application/json');
  assert.equal(normalizeSourceCode('', 'Corporate Website!'), 'corporate_website');
});

test('Sliding-window rate limiter enforces exact quota and returns retryAfterSec', async () => {
  _resetMemoryBuckets();
  const key = 'test:rl:window';
  const r1 = await consumeWindow(key, 2, 60_000, 'req1');
  const r2 = await consumeWindow(key, 2, 60_000, 'req2');
  const r3 = await consumeWindow(key, 2, 60_000, 'req3');

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSec >= 1);
});

/* --------------------------------------------------------------------------
 * HTTP INTEGRATION TESTS AGAINST EXPRESS APP (MOCKED MONGO MODELS)
 * ------------------------------------------------------------------------ */

function createHttpHelper(server) {
  const { port } = server.address();
  return function request(method, path, { headers = {}, rawBody = null, json = undefined } = {}) {
    return new Promise((resolve, reject) => {
      const payload = rawBody !== null ? rawBody : json !== undefined ? JSON.stringify(json) : '';
      const reqHeaders = { ...headers };
      if (json !== undefined && !reqHeaders['Content-Type'] && !reqHeaders['content-type']) {
        reqHeaders['Content-Type'] = 'application/json';
      }
      if (payload) {
        reqHeaders['Content-Length'] = Buffer.byteLength(payload);
      }

      const req = http.request(
        { hostname: '127.0.0.1', port, path, method, headers: reqHeaders },
        (res) => {
          let chunks = '';
          res.on('data', (c) => (chunks += c));
          res.on('end', () => {
            let parsed = chunks;
            try {
              parsed = JSON.parse(chunks);
            } catch {
              // keep raw text
            }
            resolve({ status: res.statusCode, headers: res.headers, body: parsed });
          });
        }
      );
      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
  };
}

test('End-to-end Express pipeline: Auth, Rate Limit, Zod Checks, Dry-Run, Dedupe, Batch, Admin RBAC', async (t) => {
  _resetMemoryBuckets();

  const liveKeyPair = generateRawApiKey('live');
  const prevKeyPair = generateRawApiKey('live');
  const testKeyPair = generateRawApiKey('test');
  const revokedKeyPair = generateRawApiKey('live');
  const ipRestrictedKeyPair = generateRawApiKey('live');

  const liveKeyId = new mongoose.Types.ObjectId();
  const testKeyId = new mongoose.Types.ObjectId();
  const revokedKeyId = new mongoose.Types.ObjectId();
  const ipKeyId = new mongoose.Types.ObjectId();

  const keyStore = [
    {
      _id: liveKeyId,
      name: 'Website Form Live',
      key_prefix: liveKeyPair.keyPrefix,
      key_hash: liveKeyPair.keyHash,
      previous_key_hash: prevKeyPair.keyHash,
      previous_key_expires_at: new Date(Date.now() + 3600_000),
      environment: 'live',
      source_name: 'Website',
      source_code: 'website',
      default_department: 'UPS/Batteries',
      default_departments: ['UPS/Batteries'],
      default_priority: 'medium',
      default_tags: ['web'],
      scopes: ['leads:write', 'leads:batch_write', 'leads:read_status'],
      rate_limit: { requests_per_minute: 5, requests_per_hour: 100, requests_per_day: 500, max_batch_size: 10 },
      allowed_ips: [],
      allowed_origins: [],
      validation_config: {
        strict_unknown_fields: true,
        require_external_id: false,
        dedupe_strategy: 'external_id_or_contact',
        dedupe_window_hours: 24,
        field_mapping: {},
      },
      status: 'active',
      expires_at: null,
      deletedAt: null,
    },
    {
      _id: testKeyId,
      name: 'Sandbox Tester',
      key_prefix: testKeyPair.keyPrefix,
      key_hash: testKeyPair.keyHash,
      environment: 'test',
      source_name: 'Website',
      source_code: 'website',
      default_department: 'Solar',
      default_departments: ['Solar'],
      default_priority: 'high',
      scopes: ['leads:write'],
      rate_limit: { requests_per_minute: 20, requests_per_hour: 100, requests_per_day: 500, max_batch_size: 10 },
      allowed_ips: [],
      allowed_origins: [],
      validation_config: { strict_unknown_fields: true, require_external_id: false },
      status: 'active',
      expires_at: null,
      deletedAt: null,
    },
    {
      _id: revokedKeyId,
      name: 'Revoked Partner',
      key_prefix: revokedKeyPair.keyPrefix,
      key_hash: revokedKeyPair.keyHash,
      environment: 'live',
      source_name: 'Old Partner',
      source_code: 'old_partner',
      scopes: ['leads:write'],
      rate_limit: { requests_per_minute: 20, requests_per_hour: 100, requests_per_day: 500, max_batch_size: 10 },
      status: 'revoked',
      deletedAt: null,
    },
    {
      _id: ipKeyId,
      name: 'IP Locked Partner',
      key_prefix: ipRestrictedKeyPair.keyPrefix,
      key_hash: ipRestrictedKeyPair.keyHash,
      environment: 'live',
      source_name: 'ERP',
      source_code: 'erp',
      scopes: ['leads:write'],
      rate_limit: { requests_per_minute: 20, requests_per_hour: 100, requests_per_day: 500, max_batch_size: 10 },
      allowed_ips: ['198.51.100.10'],
      status: 'active',
      deletedAt: null,
    },
  ];

  const createdLeads = [];
  const auditLogs = [];

  const mockModels = {
    ApiClientKey: {
      findOne(q) {
        const or = q.$or || [];
        const match = keyStore.find((k) =>
          or.some(
            (cond) =>
              (cond.key_hash && cond.key_hash === k.key_hash) ||
              (cond.previous_key_hash && cond.previous_key_hash === k.previous_key_hash)
          )
        );
        return { lean: async () => match || null };
      },
      async updateOne() {
        return { acknowledged: true };
      },
    },
    ExternalLeadLog: {
      async create(doc) {
        auditLogs.push(doc);
        return doc;
      },
    },
    LeadSource: {
      async findOne() {
        return { _id: new mongoose.Types.ObjectId(), name: 'Website', code: 'website' };
      },
    },
    CompanyInfo: {
      findOne() {
        return { lean: async () => ({ _id: new mongoose.Types.ObjectId() }) };
      },
    },
    User: {
      find() {
        return { select: () => ({ lean: async () => [] }) };
      },
    },
    ActivityLog: {
      async create(doc) {
        return doc;
      },
    },
    Lead: {
      collection: {
        find() {
          return { sort: () => ({ limit: () => ({ toArray: async () => [] }) }) };
        },
        async findOne() {
          return null;
        },
      },
      findOne(q) {
        const match = createdLeads.find((l) => {
          if (q['external_meta.idempotency_key']) {
            return l.external_meta?.idempotency_key === q['external_meta.idempotency_key'];
          }
          if (q['external_meta.external_id']) {
            return (
              l.external_meta?.source_code === q['external_meta.source_code'] &&
              l.external_meta?.external_id === q['external_meta.external_id']
            );
          }
          if (q.$or && q['external_meta.source_code']) {
            return q.$or.some((c) => (c.phone && c.phone === l.phone) || (c.email && c.email === l.email));
          }
          if (q.$or && q['external_meta.api_key_id']) {
            return (
              String(l.external_meta?.api_key_id) === String(q['external_meta.api_key_id']) &&
              q.$or.some(
                (c) =>
                  (c._id && String(c._id) === String(l._id)) ||
                  (c.lead_no && c.lead_no === l.lead_no) ||
                  (c['external_meta.external_id'] && c['external_meta.external_id'] === l.external_meta?.external_id)
              )
            );
          }
          return false;
        });
        const resultObj = { lean: async () => match || null };
        return { select: () => resultObj, lean: async () => match || null };
      },
      async create(doc) {
        const saved = {
          _id: new mongoose.Types.ObjectId(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...doc,
        };
        createdLeads.push(saved);
        return { toObject: () => saved };
      },
    },
  };

  // Activate mock models for this test run
  _activeModelsOverride = () => mockModels;

  // Build isolated Express app
  const testApp = express();
  testApp.set('trust proxy', 1);
  testApp.use(express.json());
  // Inject mock JWT user header for Admin RBAC testing
  testApp.use((req, _res, next) => {
    const role = req.headers['x-test-role'];
    if (role) {
      req.user = {
        _id: '507f1f77bcf86cd799439011',
        name: 'Test User',
        portals: [{ portal_code: 'lead_manager', access_roles: [String(role)] }],
      };
    }
    next();
  });
  testApp.use('/api/v1/external', externalApiRoutes);
  testApp.use('/api/external-api', externalApiAdminRoutes);
  testApp.use(errorMiddleware);

  const server = await new Promise((resolve) => {
    const s = testApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => {
    _activeModelsOverride = null;
    server.close();
  });

  const req = createHttpHelper(server);

  // 1. Health check works without API key
  const health = await req('GET', '/api/v1/external/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'ok');
  assert.ok(health.headers['x-request-id']);

  // 2. Missing API key -> 401
  const noKey = await req('POST', '/api/v1/external/leads', { json: { name: 'Bob', phone: '9876543210' } });
  assert.equal(noKey.status, 401);
  assert.equal(noKey.body.code, 'MISSING_API_KEY');

  // 3. Wrong Content-Type -> 415
  const wrongCt = await req('POST', '/api/v1/external/leads', {
    headers: { 'Content-Type': 'text/plain', 'X-API-Key': liveKeyPair.rawKey },
    rawBody: 'hello',
  });
  assert.equal(wrongCt.status, 415);

  // 4. Malformed JSON -> 400 INVALID_JSON
  const badJson = await req('POST', '/api/v1/external/leads', {
    headers: { 'Content-Type': 'application/json', 'X-API-Key': liveKeyPair.rawKey },
    rawBody: '{"name": "Broken',
  });
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.code, 'INVALID_JSON');

  // 5. Revoked key -> 401 KEY_REVOKED
  const revokedRes = await req('POST', '/api/v1/external/leads', {
    headers: { 'X-API-Key': revokedKeyPair.rawKey },
    json: { name: 'Revoked Test', phone: '9876543210' },
  });
  assert.equal(revokedRes.status, 401);
  assert.equal(revokedRes.body.code, 'KEY_REVOKED');

  // 6. IP allowlist mismatch -> 403 IP_NOT_ALLOWED
  const ipBlocked = await req('POST', '/api/v1/external/leads', {
    headers: { 'X-API-Key': ipRestrictedKeyPair.rawKey },
    json: { name: 'IP Test', phone: '9876543210' },
  });
  assert.equal(ipBlocked.status, 403);
  assert.equal(ipBlocked.body.code, 'IP_NOT_ALLOWED');

  // 7. Missing scope (test key only has leads:write, not leads:batch_write) -> 403
  const scopeDenied = await req('POST', '/api/v1/external/leads/batch', {
    headers: { 'X-API-Key': testKeyPair.rawKey },
    json: { leads: [{ name: 'Batch One', phone: '9876543210' }] },
  });
  assert.equal(scopeDenied.status, 403);
  assert.equal(scopeDenied.body.code, 'INSUFFICIENT_SCOPE');

  // 8. Sandbox / Test key dry-run -> 200 without creating a lead
  const dryRun = await req('POST', '/api/v1/external/leads', {
    headers: { 'X-API-Key': testKeyPair.rawKey },
    json: { name: 'Dry Run Lead', phone: '+91 98765-43210' },
  });
  assert.equal(dryRun.status, 200);
  assert.equal(dryRun.body.dry_run, true);
  assert.equal(createdLeads.length, 0);

  // 9. Strict Zod parameter validation failure -> 400 with field paths
  const invalidPayload = await req('POST', '/api/v1/external/leads', {
    headers: { 'X-API-Key': liveKeyPair.rawKey },
    json: { name: 'No Contact', unknown_param: 123 },
  });
  assert.equal(invalidPayload.status, 400);
  assert.equal(invalidPayload.body.code, 'VALIDATION_FAILED');
  assert.ok(Array.isArray(invalidPayload.body.errors) && invalidPayload.body.errors.length >= 1);

  // 10. Valid live lead creation -> 201 + X-RateLimit-* headers
  const created = await req('POST', '/api/v1/external/leads', {
    headers: { 'X-API-Key': liveKeyPair.rawKey, 'Idempotency-Key': 'idem_live_test_001' },
    json: {
      name: 'Vikram Singh',
      phone: '+919811122233',
      company_name: 'Singh Solar',
      external_id: 'WEB-1001',
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.code, 'LEAD_CREATED');
  assert.ok(created.headers['x-ratelimit-limit']);
  assert.equal(createdLeads.length, 1);

  // 11. Duplicate external_id via rotated grace key -> 200 DUPLICATE_LEAD + X-API-Key-Warning
  const dupViaGrace = await req('POST', '/api/v1/external/leads', {
    headers: { Authorization: `ApiKey ${prevKeyPair.rawKey}` },
    json: {
      name: 'Vikram Singh',
      phone: '+919811122233',
      external_id: 'WEB-1001',
    },
  });
  assert.equal(dupViaGrace.status, 200);
  assert.equal(dupViaGrace.body.is_duplicate, true);
  assert.ok(dupViaGrace.headers['x-api-key-warning']);
  assert.equal(createdLeads.length, 1);

  // 12. Scoped lead status lookup -> 200
  const statusLookup = await req('GET', '/api/v1/external/leads/WEB-1001', {
    headers: { 'X-API-Key': liveKeyPair.rawKey },
  });
  assert.equal(statusLookup.status, 200);
  assert.equal(statusLookup.body.data.external_id, 'WEB-1001');

  // 13. Batch partial success (1 valid, 1 invalid) -> 207
  const batchRes = await req('POST', '/api/v1/external/leads/batch', {
    headers: { 'X-API-Key': liveKeyPair.rawKey },
    json: {
      leads: [
        { name: 'Batch Valid', email: 'valid@example.com', external_id: 'BATCH-1' },
        { name: 'Batch Invalid' }, // missing phone & email
      ],
    },
  });
  assert.equal(batchRes.status, 207);
  assert.equal(batchRes.body.summary.created, 1);
  assert.equal(batchRes.body.summary.failed, 1);

  // 14. Per-key rate limit exceeded (5/min already consumed above) -> 429 + Retry-After
  const rateLimited = await req('POST', '/api/v1/external/leads', {
    headers: { 'X-API-Key': liveKeyPair.rawKey },
    json: { name: 'Rate Limited', phone: '9999988888' },
  });
  assert.equal(rateLimited.status, 429);
  assert.equal(rateLimited.body.code, 'RATE_LIMIT_EXCEEDED');
  assert.ok(Number(rateLimited.headers['retry-after']) >= 1);

  // 15. Admin-only RBAC on /api/external-api/*
  const unauthAdmin = await req('GET', '/api/external-api/keys');
  assert.equal(unauthAdmin.status, 401);

  const managerAdmin = await req('GET', '/api/external-api/keys', {
    headers: { 'x-test-role': 'manager' },
  });
  assert.equal(managerAdmin.status, 403);

  const execAdmin = await req('GET', '/api/external-api/keys', {
    headers: { 'x-test-role': 'executive' },
  });
  assert.equal(execAdmin.status, 403);

  // Ensure audit logs redacted x-api-key everywhere
  assert.ok(auditLogs.length > 0);
  for (const log of auditLogs) {
    if (log.sanitized_headers && log.sanitized_headers['x-api-key']) {
      assert.equal(log.sanitized_headers['x-api-key'], '[REDACTED]');
    }
  }
});
