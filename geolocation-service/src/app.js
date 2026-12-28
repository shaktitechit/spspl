const express = require('express');
const cors = require('cors');
const geolocationRoutes = require('./modules/geolocation/geolocation.routes');

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => {
  res.json({ success: true, service: 'geolocation-service', status: 'ok' });
});

app.use('/api/geolocation', geolocationRoutes);

module.exports = app;
