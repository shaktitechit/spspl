/**
 * @fileoverview Worker registry for email-service.
 * @module workers/index
 */
const { startEmailWorkers } = require('./email.worker');
const { startMaintenanceWorkers } = require('./directorySync.worker');
const { logger } = require('../config/logger');

let activeWorkers = [];

async function startAll() {
  const emailWorkers = startEmailWorkers();
  const maintenanceWorkers = await startMaintenanceWorkers();
  activeWorkers = [...emailWorkers, ...maintenanceWorkers];
  logger.info(`Started ${activeWorkers.length} BullMQ workers.`);
}

async function stopAll() {
  await Promise.allSettled(activeWorkers.map((w) => w.close()));
  activeWorkers = [];
}

module.exports = { startAll, stopAll };
