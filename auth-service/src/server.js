const mongoose = require('mongoose');
const app = require('./app');
const { PORT, MONGO_URI } = require('./config/env');
const { logger } = require('./utils/logger');
const User = require('./models/User');
const departmentService = require('./modules/departments/department.service');
const userService = require('./modules/users/user.service');
const portalService = require('./modules/portals/portal.service');
const { startAuthGrpc } = require('./grpc/authGrpcServer');

async function syncUserIndexes() {
  try {
    const coll = mongoose.connection.collection('users');
    const indexes = await coll.indexes();
    logger.debug({ event: 'startup.indexes', indexes: indexes.map((i) => i.name) }, 'Existing user indexes');
    for (const idx of indexes) {
      if (idx.name === 'email_1' && !idx.partialFilterExpression) {
        logger.info({ event: 'startup.drop_legacy_index' }, 'Dropping legacy non-partial email_1 index');
        await coll.dropIndex('email_1');
        logger.info({ event: 'startup.dropped_legacy_index' }, 'Successfully dropped legacy email_1 index');
      }
    }
    await User.createIndexes();
    logger.debug({ event: 'startup.indexes_synced' }, 'User indexes synchronized with partial unique index');
  } catch (err) {
    logger.warn({ event: 'startup.index_sync_notice', err }, 'User index sync notice');
  }
}

async function ensureDefaults() {
  try {
    await syncUserIndexes();
    const deptResults = await departmentService.seedDefaultDepartments();
    const roleResults = await userService.seedDefaultRoles();
    await portalService.seedDefaultPortals();
    const createdDepts = deptResults.filter((r) => r.status === 'created').length;
    const createdRoles = roleResults.filter((r) => r.status === 'created').length;
    if (createdDepts || createdRoles) {
      logger.info(
        { event: 'startup.seeded_defaults', createdDepts, createdRoles },
        `Seeded defaults: ${createdDepts} department(s), ${createdRoles} role(s)`
      );
    }
  } catch (err) {
    logger.warn({ event: 'startup.seed_skipped', err }, 'Default department/role seed skipped');
  }
}

async function startServer() {
  try {
    await mongoose.connect(MONGO_URI);
    logger.info({ event: 'startup.mongo_connected' }, 'Connected to MongoDB');

    await ensureDefaults();

    app.listen(PORT, () => {
      logger.info({ event: 'startup.listening', port: PORT }, `Server running on port ${PORT}`);
    });

    await startAuthGrpc();
  } catch (err) {
    logger.error({ event: 'startup.failed', err }, 'Failed to start server');
    process.exit(1);
  }
}

startServer();
