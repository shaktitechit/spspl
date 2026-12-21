/**
 * @fileoverview BullMQ workers for single and bulk email sending with 429 Retry-After, per-user rate limit delay, and retry exhaustion handling.
 * @module workers/email.worker
 */
const { Worker } = require('bullmq');
const connection = require('../config/redis');
const { MAILBOX_RATE_LIMIT_PER_MIN } = require('../config/env');
const { executeGraphSend, markEmailFailed } = require('../modules/emails/email.service');
const { logger } = require('../config/logger');

const prefix = connection.bullPrefix;

function createEmailWorker(queueName, concurrency, limiterMax) {
  const worker = new Worker(
    queueName,
    async (job, token) => {
      try {
        return await executeGraphSend(job.data);
      } catch (err) {
        if (err.code === 'RATE_LIMITED_MINUTE' || err.graphStatusCode === 429) {
          const delaySec = Math.max(2, err.retryAfterSeconds || 60);
          logger.warn(`[Worker:${queueName}] Throttled (${err.code || 429}) for job ${job.id}; delaying ${delaySec}s`);
          await job.moveToDelayed(Date.now() + delaySec * 1000, token);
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

  worker.on('failed', async (job, err) => {
    logger.error(`[Worker:${queueName}] Job ${job?.id} attempt ${job?.attemptsMade}/${job?.opts?.attempts || 1} failed: ${err.message}`);
    const maxAttempts = job?.opts?.attempts || 1;
    if (job?.data?.emailId && job.attemptsMade >= maxAttempts) {
      await markEmailFailed(job.data.emailId, err).catch((e) => {
        logger.error(`[Worker:${queueName}] Failed to mark EmailLog ${job.data.emailId} as failed: ${e.message}`);
      });
    }
  });

  return worker;
}

function startEmailWorkers() {
  const singleWorker = createEmailWorker('email-single', 5, MAILBOX_RATE_LIMIT_PER_MIN * 4);
  const bulkWorker = createEmailWorker('email-bulk-chunk', 3, MAILBOX_RATE_LIMIT_PER_MIN * 2);
  return [singleWorker, bulkWorker];
}

module.exports = { startEmailWorkers };
