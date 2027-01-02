/**
 * @fileoverview HTTP Server Bootstrap for hrms-backend.
 * @module server
 */
const http = require('http');
const app = require('./app');
const { PORT } = require('./config/env');
const db = require('./config/db');
const { logger } = require('./utils/logger');
const { startAttendanceAutomationJob } = require('./jobs/attendanceAutomation.job');
const { startHrmsGrpc } = require('./grpc/hrmsGrpcServer');

async function startServer() {
  try {
    await db.connect();

    const serverPort = PORT || 7021;
    const httpServer = http.createServer(app);

    httpServer.listen(serverPort, () => {
      logger.info(`hrms-backend listening on port ${serverPort}`);
      startAttendanceAutomationJob();
    });

    await startHrmsGrpc();
  } catch (error) {
    logger.error('Failed to start hrms-backend server:', error);
    process.exit(1);
  }
}

startServer();
