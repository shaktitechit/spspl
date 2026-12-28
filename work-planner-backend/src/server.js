/**
 * @fileoverview HTTP Server Bootstrap for work-planner-backend.
 * @module server
 */
const http = require('http');
const app = require('./app');
const { PORT } = require('./config/env');
const db = require('./config/db');
const { registerModels, fixWorkPlanIndexes } = require('./data/mongoRegistry');
const { logger } = require('./utils/logger');
const { initProjectSocket } = require('./socket/projectSocket');
const { chatSocketProxy } = require('./utils/serviceProxies');
const corsOptions = require('./config/cors');

async function startServer() {
  try {
    await db.connect();
    await fixWorkPlanIndexes();
    registerModels();

    const { getModels } = require('./data/mongoRegistry');
    const { WorkPlanExpense } = getModels();
    if (WorkPlanExpense) {
      await WorkPlanExpense.updateMany(
        { sales_user: null, created_by: { $ne: null } },
        [{ $set: { sales_user: '$created_by' } }]
      ).catch((err) => logger.warn('Backfill null sales_user warning:', err));
    }

    const { startSchedulers } = require('./jobs/workPlannerScheduler');
    startSchedulers();

    const { startNoteReminderScheduler } = require('./jobs/noteReminderScheduler');
    startNoteReminderScheduler();

    const serverPort = PORT || 7007;
    const httpServer = http.createServer(app);

    // Initialize real-time Project Chat & Collaboration sockets
    initProjectSocket(httpServer, corsOptions);

    // Delegate /chat-socket/socket.io WebSocket upgrades to socket-service
    httpServer.on('upgrade', (req, socket, head) => {
      if (req.url && req.url.startsWith('/chat-socket/socket.io')) {
        chatSocketProxy.upgrade(req, socket, head);
      }
    });

    httpServer.listen(serverPort, () => {
      logger.info(`work-planner-backend listening on port ${serverPort} (with Socket.IO enabled)`);
    });
  } catch (error) {
    logger.error('Failed to start work-planner-backend server:', error);
    process.exit(1);
  }
}

startServer();
