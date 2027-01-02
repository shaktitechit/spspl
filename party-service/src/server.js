const mongoose = require('mongoose');
const app = require('./app');
const { PORT, MONGODB_URI, MONGODB_LOOKUP_FAMILY } = require('./config/env');
const { getModels } = require('./data/mongoRegistry');
const { ensurePartyGeoIndexes } = require('./modules/parties/partyGeoBulk.util');
const { startPartyGrpc } = require('./grpc/partyGrpcServer');

async function startServer() {
  try {
    const opts = {};
    if (MONGODB_LOOKUP_FAMILY) opts.family = MONGODB_LOOKUP_FAMILY;
    await mongoose.connect(MONGODB_URI, opts);
    const models = getModels();
    console.log('[party-service] Connected to MongoDB');

    try {
      await ensurePartyGeoIndexes(models);
    } catch (idxErr) {
      console.error('[party-service] Warning: failed to sync party geo indexes:', idxErr);
    }

    app.listen(PORT, () => {
      console.log(`[party-service] Server running on port ${PORT}`);
    });

    await startPartyGrpc();
  } catch (err) {
    console.error('[party-service] Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
