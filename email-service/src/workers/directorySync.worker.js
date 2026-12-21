/**
 * @fileoverview BullMQ workers for periodic Microsoft Graph directory sync and subscription renewal.
 * @module workers/directorySync.worker
 */
const { Worker } = require('bullmq');
const connection = require('../config/redis');
const { DIRECTORY_SYNC_CRON } = require('../config/env');
const { directorySyncQueue, subscriptionRenewQueue } = require('../queues/email.queue');
const { syncAll } = require('../modules/directory/directory.service');
const { renewSubscriptions } = require('../modules/tracking/webhook.service');
const { logger } = require('../config/logger');

const prefix = connection.bullPrefix;

async function startMaintenanceWorkers() {
  const dirWorker = new Worker(
    'email-directory-sync',
    async (job) => {
      logger.info(`[Worker:directory-sync] Running sync job ${job.id}`);
      return syncAll({ forceFull: Boolean(job.data?.forceFull) });
    },
    { connection, prefix, concurrency: 1 }
  );

  const subWorker = new Worker(
    'email-subscription-renew',
    async (job) => {
      logger.info(`[Worker:subscription-renew] Running renewal job ${job.id}`);
      return renewSubscriptions();
    },
    { connection, prefix, concurrency: 1 }
  );

  // Schedule repeatable jobs
  await directorySyncQueue.add(
    'periodic-sync',
    { forceFull: false },
    { repeat: { pattern: DIRECTORY_SYNC_CRON }, jobId: 'periodic-directory-sync' }
  );

  await subscriptionRenewQueue.add(
    'periodic-renew',
    {},
    { repeat: { every: 12 * 60 * 60 * 1000 }, jobId: 'periodic-subscription-renew' }
  );

  // Trigger an immediate initial sync on startup
  await directorySyncQueue.add('startup-sync', { forceFull: false });

  return [dirWorker, subWorker];
}

module.exports = { startMaintenanceWorkers };
