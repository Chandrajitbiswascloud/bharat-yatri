import { Server as SocketIOServer, Socket } from 'socket.io';
import { logger } from '../config/logger';

let ioInstance: SocketIOServer | null = null;

export function initSocketIO(io: SocketIOServer) {
  ioInstance = io;

  io.on('connection', (socket: Socket) => {
    logger.info(`Socket client connected: ${socket.id}`);

    // Join room (e.g. 'authorities', 'user:<userId>')
    socket.on('join_room', (room: string) => {
      socket.join(room);
      logger.info(`Socket ${socket.id} joined room: ${room}`);
    });

    socket.on('leave_room', (room: string) => {
      socket.leave(room);
      logger.info(`Socket ${socket.id} left room: ${room}`);
    });

    socket.on('disconnect', () => {
      logger.info(`Socket client disconnected: ${socket.id}`);
    });
  });
}

export function emitSosAlert(sosData: any) {
  if (ioInstance) {
    ioInstance.to('authorities').emit('sos_alert', sosData);
    logger.info(`Emitted SOS Alert to 'authorities' room for user: ${sosData.userId}`);
  }
}
