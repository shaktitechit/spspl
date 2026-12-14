const express = require('express');
const { AccessToken, TrackSource } = require('livekit-server-sdk');
const { requireAuth } = require('../middleware/auth');
const { LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_PUBLIC_URL } = require('../config/env');

const router = express.Router();

router.use(requireAuth);

router.post('/:roomId/token', async (req, res, next) => {
  try {
    const { roomId } = req.params;
    if (!LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
      return res.status(500).json({ error: 'LiveKit credentials not configured' });
    }

    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: req.user._id,
      name: req.user.name,
      ttl: '2h',
    });

    at.addGrant({
      roomJoin: true,
      room: roomId,
      canPublish: true,
      canSubscribe: true,
      canPublishSources: [
        TrackSource.CAMERA,
        TrackSource.MICROPHONE,
        TrackSource.SCREEN_SHARE,
        TrackSource.SCREEN_SHARE_AUDIO,
      ],
    });

    const token = await at.toJwt();
    return res.json({
      token,
      wsUrl: LIVEKIT_PUBLIC_URL,
      roomId,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
