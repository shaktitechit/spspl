/**
 * @fileoverview Microsoft Graph REST API v1.0 client with Redis token caching.
 * @module modules/emails/graphClient.service
 */
const https = require('https');
const axios = require('axios');
const IORedis = require('ioredis');

const ipv4HttpsAgent = new https.Agent({ keepAlive: true, family: 4 });
const microsoftGraph = require('../../config/microsoftGraph');
const redisConfig = require('../../config/redis');
const { logger } = require('../../config/logger');
const { ApiError } = require('../../utils/ApiError');

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
const TOKEN_CACHE_KEY = 'email_service:graph:access_token';
const NETWORK_ERROR_CODES = new Set([
  'EAI_AGAIN',
  'ETIMEDOUT',
  'ECONNRESET',
  'ECONNREFUSED',
  'ENOTFOUND',
  'EPIPE',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ERR_NETWORK',
  'ECONNABORTED',
]);

function isTransientNetworkError(err) {
  if (!err) return false;
  if (!err.response) return true;
  return NETWORK_ERROR_CODES.has(err.code);
}

let redisClient = null;
function getRedis() {
  if (!redisClient) {
    redisClient = new IORedis({
      ...redisConfig,
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    redisClient.on('error', (err) => {
      logger.warn(`[GraphClient] Redis error (non-fatal for token cache): ${err.message}`);
    });
  }
  return redisClient;
}

class GraphClientService {
  constructor(config = {}) {
    this.tenantId = config.tenantId || microsoftGraph.tenantId;
    this.clientId = config.clientId || microsoftGraph.clientId;
    this.clientSecret = config.clientSecret || microsoftGraph.clientSecret;
  }

  isConfigured() {
    return Boolean(this.tenantId && this.clientId && this.clientSecret);
  }

  async getAccessToken() {
    if (!this.isConfigured()) {
      throw new ApiError(
        500,
        'Microsoft Graph credentials are not configured',
        undefined,
        'GRAPH_NOT_CONFIGURED'
      );
    }

    try {
      const cached = await getRedis().get(TOKEN_CACHE_KEY);
      if (cached) return cached;
    } catch (_e) {
      // Fallback to direct fetch if Redis is temporarily unavailable
    }

    try {
      const tokenUrl = `https://login.microsoftonline.com/${this.tenantId}/oauth2/v2.0/token`;
      const params = new URLSearchParams();
      params.append('client_id', this.clientId);
      params.append('scope', 'https://graph.microsoft.com/.default');
      params.append('client_secret', this.clientSecret);
      params.append('grant_type', 'client_credentials');

      const res = await axios.post(tokenUrl, params.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        httpsAgent: ipv4HttpsAgent,
        timeout: 15000,
      });

      const token = res.data.access_token;
      const ttl = Math.max(60, Number(res.data.expires_in || 3600) - 300);
      try {
        await getRedis().set(TOKEN_CACHE_KEY, token, 'EX', ttl);
      } catch (_e) {}

      return token;
    } catch (err) {
      const msg = err.response?.data?.error_description || err.message;
      const networkErr = isTransientNetworkError(err);
      logger.error(`[GraphClient] Token acquisition failed: ${msg}`);
      const apiErr = new ApiError(
        502,
        `Microsoft Graph authentication failed: ${msg}`,
        { networkCode: err.code },
        networkErr ? 'GRAPH_NETWORK_ERROR' : 'GRAPH_AUTH_FAILED'
      );
      apiErr.isNetworkError = networkErr;
      apiErr.networkCode = err.code;
      throw apiErr;
    }
  }

  async request(method, urlOrPath, data = undefined, extraHeaders = {}) {
    const token = await this.getAccessToken();
    const url = urlOrPath.startsWith('http') ? urlOrPath : `${GRAPH_BASE}${urlOrPath}`;

    try {
      const response = await axios({
        method,
        url,
        data,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...extraHeaders,
        },
        httpsAgent: ipv4HttpsAgent,
        timeout: 30000,
      });
      return response.data;
    } catch (err) {
      const status = err.response?.status;
      const retryAfter = err.response?.headers?.['retry-after'];
      const graphErr = err.response?.data?.error;
      const networkErr = !status && isTransientNetworkError(err);
      const errObj = new ApiError(
        status || 502,
        graphErr?.message || err.message,
        {
          graphCode: graphErr?.code,
          graphStatusCode: status,
          networkCode: err.code,
          retryAfterSeconds: retryAfter ? Number(retryAfter) : undefined,
        },
        status === 429
          ? 'GRAPH_THROTTLED'
          : networkErr
            ? 'GRAPH_NETWORK_ERROR'
            : 'GRAPH_REQUEST_FAILED'
      );
      errObj.retryAfterSeconds = retryAfter ? Number(retryAfter) : undefined;
      errObj.graphStatusCode = status;
      errObj.isNetworkError = networkErr;
      errObj.networkCode = err.code;
      throw errObj;
    }
  }

  get(urlOrPath) {
    return this.request('GET', urlOrPath);
  }

  post(urlOrPath, data) {
    return this.request('POST', urlOrPath, data);
  }

  patch(urlOrPath, data) {
    return this.request('PATCH', urlOrPath, data);
  }

  del(urlOrPath) {
    return this.request('DELETE', urlOrPath);
  }
}

module.exports = {
  GraphClientService,
  graphClient: new GraphClientService(),
  getRedis,
};
