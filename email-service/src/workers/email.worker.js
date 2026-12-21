/**
 * @fileoverview BullMQ workers for single and bulk email sending with 429 Retry-After handling.
 * @module workers/email.worker
 */
const { Worker } = require('bullmq');
const connection = require('../config/redis');
const { MAILBOX_RATE_LIMIT_PER_MIN } = require('../config/env');
const { executeGraphSend } = require('../modules/emails/email.service');
const { logger } = require('../config/logger');

const prefix = connection.bullPrefix;

function createEmailWorker(queueName, concurrency, limiterMax) {
  const worker = new Worker(
    queueName,
    async (job) => {
      try {
        return await executeGraphSend(job.data);
      } catch (err) {
        if (err.graphStatusCode === 429) {
          const delaySec = Math.max(5, err.retryAfterSeconds || 60);
          logger.warn(`[Worker:${queueName}] 429 Throttled for job ${job.id}; delaying ${delaySec}s`);
          await job.moveToDelayed(Date.now() + delaySec * 1000, job.token);
          return;
        }
        throw err;
      }
    },
    {
      connection,
      prefix,
      concurrency,
      limiter: {
        max: limiterMax,
        duration: 60000,
      },
    }
  );

  worker.on('failed', (job, err) => {
    logger.error(`[Worker:${queueName}] Job ${job?.id} failed: ${err.message}`);
  });

  return worker;
}

function startEmailWorkers() {
  const singleWorker = createEmailWorker('email-single', 5, MAILBOX_RATE_LIMIT_PER_MIN * 4);
  const bulkWorker = createEmailWorker('email-bulk-chunk', 3, MAILBOX_RATE_LIMIT_PER_MIN);
  return [singleWorker, bulkWorker];
}

module.exports = { startEmailWorkers };
