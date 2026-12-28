require('dotenv').config();

module.exports = {
  PORT: process.env.PORT || 7021,
  MONGODB_URI: process.env.MONGODB_URI || process.env.MONGO_URI || '',
  JWT_SECRET: process.env.JWT_SECRET || '',
  AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL || 'http://localhost:7003',
  GEOLOCATION_SERVICE_URL: process.env.GEOLOCATION_SERVICE_URL || 'http://geolocation-service:7024',
  MESSAGE_SERVICE_URL: process.env.MESSAGE_SERVICE_URL || '',
  NOTIFICATION_SERVICE_URL: process.env.NOTIFICATION_SERVICE_URL || '',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  JSON_BODY_LIMIT: process.env.JSON_BODY_LIMIT || '15mb',
  FRONTEND_URL: process.env.FRONTEND_URL || '',
};
