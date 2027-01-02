require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');
const { startGeolocationGrpc } = require('./grpc/geolocationGrpcServer');

const PORT = Number(process.env.GEOLOCATION_SERVICE_PORT || process.env.PORT || 7024);
const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/medica-opms';

async function start() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('[geolocation-service] Connected to MongoDB');
  } catch (err) {
    console.error('[geolocation-service] MongoDB connection error:', err.message);
  }
  app.listen(PORT, () => {
    console.log(`[geolocation-service] Listening on port ${PORT}`);
  });
  await startGeolocationGrpc();
}

start();
