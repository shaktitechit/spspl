require('dotenv').config();

module.exports = {
  PORT: process.env.PORT || 7021,
  MONGODB_URI: process.env.MONGODB_URI || process.env.MONGO_URI || '',
  JWT_SECRET: process.env.JWT_SECRET || '',
  AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL || 'http://localhost:7003',
  AUTH_GRPC_ADDR: process.env.AUTH_GRPC_ADDR || '',
  CACHE_GRPC_ADDR: process.env.CACHE_GRPC_ADDR || '',
  DB_GRPC_ADDR: process.env.DB_GRPC_ADDR || '',
  GEOLOCATION_SERVICE_URL: process.env.GEOLOCATION_SERVICE_URL || 'http://geolocation-service:7024',
  GEOLOCATION_GRPC_ADDR: process.env.GEOLOCATION_GRPC_ADDR || '',
  MESSAGE_SERVICE_URL: process.env.MESSAGE_SERVICE_URL || '',
  MESSAGE_GRPC_ADDR: process.env.MESSAGE_GRPC_ADDR || '',
  NOTIFICATION_SERVICE_URL: process.env.NOTIFICATION_SERVICE_URL || '',
  NOTIFICATION_GRPC_ADDR: process.env.NOTIFICATION_GRPC_ADDR || '',
  EMAIL_GRPC_ADDR: process.env.EMAIL_GRPC_ADDR || '',
  SOCKET_GRPC_ADDR: process.env.SOCKET_GRPC_ADDR || '',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  JSON_BODY_LIMIT: process.env.JSON_BODY_LIMIT || '15mb',
  FRONTEND_URL: process.env.FRONTEND_URL || '',
};
