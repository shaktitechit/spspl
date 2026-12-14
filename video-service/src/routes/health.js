const express = require('express');
const { LIVEKIT_API_KEY, LIVEKIT_PUBLIC_URL } = require('../config/env');

const router = express.Router();

router.get('/', (_req, res) => {
  res.json({
    status: LIVEKIT_API_KEY ? 'ok' : 'misconfigured',
    service: 'video-service',
    engine: 'livekit',
    livekitPublicUrl: LIVEKIT_PUBLIC_URL,
  });
});

module.exports = router;
