/**
 * @fileoverview BullMQ queues for email-service.
 * @module queues/email.queue
 */
const { Queue } = require('bullmq');
const connection = require('../config/redis');

const prefix = connection.bullPrefix;

const emailSingleQueue = new Queue('email-single', {
  connection,
  prefix,
  defaultJobOptions: {
    attempts: 4,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { age: 86400, count: 5000 },
    removeOnFail: { age: 604800, count: 5000 },
  },
});

const emailBulkQueue = new Queue('email-bulk-chunk', {
  connection,
  prefix,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 10000 },
    removeOnComplete: { age: 86400, count: 10000 },
    removeOnFail: { age: 604800, count: 10000 },
  },
});

const directorySyncQueue = new Queue('email-directory-sync', {
  connection,
  prefix,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 10000 },
    removeOnComplete: 50,
    removeOnFail: 50,
  },
});

const subscriptionRenewQueue = new Queue('email-subscription-renew', {
  connection,
  prefix,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 10000 },
    removeOnComplete: 50,
    removeOnFail: 50,
  },
});

module.exports = {
  emailSingleQueue,
  emailBulkQueue,
  directorySyncQueue,
  subscriptionRenewQueue,
};
