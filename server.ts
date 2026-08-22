import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app';
import { connectDB } from './config/db';
import { logger } from './config/logger';
import { initSocketIO } from './sockets/sosSocket';

const PORT = process.env.PORT || 4000;

async function startServer() {
  await connectDB();

  const app = createApp();
  const server = http.createServer(app);

  // Initialize Socket.io
  const io = new SocketIOServer(server, {
    cors: {
      origin: process.env.CORS_ORIGIN || '*',
      methods: ['GET', 'POST']
    }
  });

  initSocketIO(io);

  server.listen(PORT, () => {
    logger.info(`=======================================================`);
    logger.info(`🚀 Bharat Yatri Card Backend API running on port ${PORT}`);
    logger.info(`📍 Health Endpoint: http://localhost:${PORT}/health`);
    logger.info(`=======================================================`);
  });
}

startServer().catch((error) => {
  logger.error('Fatal Server Startup Error:', error);
  process.exit(1);
});
