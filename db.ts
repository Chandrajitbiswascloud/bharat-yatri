import { PrismaClient } from '@prisma/client';
import { logger } from './logger';

declare global {
  var prismaGlobal: PrismaClient | undefined;
}

export const prisma =
  globalThis.prismaGlobal ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error']
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.prismaGlobal = prisma;
}

export async function connectDB() {
  try {
    await prisma.$connect();
    logger.info('Database connected successfully (PostgreSQL + Prisma)');
  } catch (error) {
    logger.error('Failed to connect to PostgreSQL Database:', error);
  }
}
