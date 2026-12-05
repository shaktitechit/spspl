const Redis = require('ioredis');
const { REDIS_URL } = require('./env');

const connection = new Redis(REDIS_URL, {
  maxRetriesPerRequest: null,
});

const projectPrefix = (process.env.COMPOSE_PROJECT_NAME || process.env.CACHE_KEY_PREFIX || '').trim();
const bullPrefix = projectPrefix ? `${projectPrefix.replace(/[^a-zA-Z0-9_-]/g, '_')}:bull` : 'bull';
Object.defineProperty(connection, 'bullPrefix', { value: bullPrefix, enumerable: false });

connection.on('error', (err) => {
  console.error('[Redis Error]', err.message);
});

module.exports = connection;
