/**
 * @fileoverview API Key authentication & policy enforcement middleware for External Lead Ingestion API.
 * Supports X-API-Key and Authorization: ApiKey <key>, SHA-256 + Redis cache lookup,
 * rotation grace window, expiration, IP/CIDR allowlist, Origin allowlist, and scope checks.
 * @module modules/external_api/middlewares/apiKeyAuth.middleware
 */
const net = require('net');
const { KEY_REGEX } = require('../externalApi.constants');
const { lookupByRawKey, recordKeyUsage } = require('../externalApiKey.service');
const { writeAuditLog } = require('./requestContext.middleware');
const { recordFailedAuthAttempt } = require('./rateLimit.middleware');

/**
 * Extracts raw API key from X-API-Key or Authorization: ApiKey <token>.
 */
function extractRawApiKey(req) {
  const xApiKey = req.headers['x-api-key'];
  if (typeof xApiKey === 'string' && xApiKey.trim()) {
    return xApiKey.trim();
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && /^ApiKey\s+/i.test(authHeader.trim())) {
    return authHeader.trim().replace(/^ApiKey\s+/i, '').trim();
  }
  return '';
}

/**
 * Converts an IPv4 address string to an unsigned 32-bit integer.
 */
function ipv4ToInt(ip) {
  const parts = String(ip).split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

/**
 * Checks whether clientIp matches an entry (exact IP or IPv4 CIDR like 203.0.113.0/24).
 */
function matchesIpRule(clientIp, rule) {
  const cleanIp = String(clientIp || '').replace(/^::ffff:/, '').trim();
  const cleanRule = String(rule || '').trim();
  if (!cleanIp || !cleanRule) return false;
  if (cleanRule === '*' || cleanRule === cleanIp) return true;

  if (cleanRule.includes('/')) {
    const [subnet, prefixStr] = cleanRule.split('/');
    const prefix = Number(prefixStr);
    if (net.isIPv4(cleanIp) && net.isIPv4(subnet) && Number.isInteger(prefix) && prefix >= 0 && prefix <= 32) {
      const ipInt = ipv4ToInt(cleanIp);
      const subInt = ipv4ToInt(subnet);
      const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
      return (ipInt & mask) === (subInt & mask);
    }
  }
  return false;
}

/**
 * Checks whether an Origin header matches allowed_origins (supports exact match or wildcard subdomain).
 */
function matchesOriginRule(origin, allowedOrigins = []) {
  if (!origin || !Array.isArray(allowedOrigins) || allowedOrigins.length === 0) return true;
  const cleanOrigin = String(origin).trim().toLowerCase().replace(/\/$/, '');
  return allowedOrigins.some((rule) => {
    const r = String(rule || '').trim().toLowerCase().replace(/\/$/, '');
    if (!r) return false;
    if (r === '*' || r === cleanOrigin) return true;
    if (r.startsWith('*.')) {
      try {
        const host = new URL(cleanOrigin).hostname;
        const suffix = r.slice(1); // ".example.com"
        return host.endsWith(suffix) || host === r.slice(2);
      } catch {
        return false;
      }
    }
    return false;
  });
}

/**
 * Middleware factory: authenticates API key and checks optional required scope.
 * @param {string} [requiredScope]
 */
function requireApiKey(requiredScope = null) {
  return async function apiKeyAuthMiddleware(req, res, next) {
    const ipAddress = req.externalApiContext?.ipAddress || req.ip || '';
    const rawKey = extractRawApiKey(req);

    const reject = async (status, code, message, extra = {}) => {
      if (status === 401) {
        await recordFailedAuthAttempt(ipAddress, req.requestId);
      }
      if (req.apiClient?._id) {
        void recordKeyUsage(req.apiClient._id, { ipAddress, errors: 1 });
      }
      void writeAuditLog(req, {
        status: 'AUTH_FAILED',
        http_status: status,
        key_prefix: extra.key_prefix || (rawKey ? rawKey.slice(0, 16) : ''),
        error_message: message,
      });
      return res.status(status).json({
        success: false,
        code,
        message,
        request_id: req.requestId,
      });
    };

    if (!rawKey) {
      return reject(
        401,
        'MISSING_API_KEY',
        'API key is required. Provide X-API-Key header or Authorization: ApiKey <key>.'
      );
    }

    if (!KEY_REGEX.test(rawKey)) {
      return reject(
        401,
        'INVALID_API_KEY_FORMAT',
        'API key format is invalid.'
      );
    }

    try {
      const lookup = await lookupByRawKey(rawKey);
      if (!lookup || !lookup.client) {
        return reject(401, 'INVALID_API_KEY', 'API key is invalid or unrecognized.');
      }

      const { client, matchedViaGrace } = lookup;
      req.apiClient = client;

      // 1. Check status
      if (client.status !== 'active') {
        return reject(
          401,
          client.status === 'revoked' ? 'KEY_REVOKED' : 'KEY_INACTIVE',
          `API key is ${client.status} and cannot be used.`,
          { key_prefix: client.key_prefix }
        );
      }

      // 2. Check expiration
      if (client.expires_at && new Date(client.expires_at).getTime() <= Date.now()) {
        return reject(401, 'KEY_EXPIRED', 'API key has expired. Rotate or generate a new key.', {
          key_prefix: client.key_prefix,
        });
      }

      // 3. Check rotation grace window if authenticated via previous_key_hash
      if (matchedViaGrace) {
        const graceUntil = client.previous_key_expires_at
          ? new Date(client.previous_key_expires_at).getTime()
          : 0;
        if (!graceUntil || graceUntil <= Date.now()) {
          return reject(
            401,
            'ROTATED_KEY_EXPIRED',
            'This rotated API key has passed its grace window. Use the newly rotated key.',
            { key_prefix: client.key_prefix }
          );
        }
        res.setHeader('X-API-Key-Warning', 'Using rotated key inside grace window; switch to new key soon.');
      }

      // 4. Check IP allowlist
      if (Array.isArray(client.allowed_ips) && client.allowed_ips.length > 0) {
        const ipAllowed = client.allowed_ips.some((rule) => matchesIpRule(ipAddress, rule));
        if (!ipAllowed) {
          return reject(
            403,
            'IP_NOT_ALLOWED',
            `Client IP (${ipAddress}) is not authorized for this API key.`,
            { key_prefix: client.key_prefix }
          );
        }
      }

      // 5. Check Origin allowlist (when Origin header is present, e.g. browser forms)
      const origin = req.headers.origin;
      if (origin && Array.isArray(client.allowed_origins) && client.allowed_origins.length > 0) {
        if (!matchesOriginRule(origin, client.allowed_origins)) {
          return reject(
            403,
            'ORIGIN_NOT_ALLOWED',
            `Origin (${origin}) is not permitted for this API key.`,
            { key_prefix: client.key_prefix }
          );
        }
      }

      // 6. Check required scope
      if (requiredScope) {
        const scopes = Array.isArray(client.scopes) ? client.scopes : [];
        if (!scopes.includes(requiredScope)) {
          return reject(
            403,
            'INSUFFICIENT_SCOPE',
            `API key does not have required scope "${requiredScope}".`,
            { key_prefix: client.key_prefix }
          );
        }
      }

      next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  extractRawApiKey,
  matchesIpRule,
  matchesOriginRule,
  requireApiKey,
};
