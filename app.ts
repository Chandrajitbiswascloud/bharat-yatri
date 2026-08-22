import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { apiLimiter } from './middleware/rateLimit';
import { errorHandler } from './middleware/error';

// Routers
import authRouter from './modules/auth/auth.router';
import usersRouter from './modules/users/users.router';
import cardsRouter from './modules/cards/cards.router';
import walletRouter from './modules/wallet/wallet.router';
import travelRouter from './modules/travel/travel.router';
import passesRouter from './modules/passes/passes.router';
import creditRouter from './modules/credit/credit.router';
import tourismRouter from './modules/tourism/tourism.router';
import safetyRouter from './modules/safety/safety.router';
import auditRouter from './modules/audit/audit.router';
import adminRouter from './modules/admin/admin.router';

export function createApp(): Application {
  const app = express();

  // Security & Utility Middlewares
  app.use(helmet());
  app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(apiLimiter);

  // Health Check
  app.get('/health', (req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      service: 'Bharat Yatri Card Backend API',
      timestamp: new Date().toISOString()
    });
  });

  // API Modules Mount Points
  app.use('/auth', authRouter);
  app.use('/users', usersRouter);
  app.use('/cards', cardsRouter);
  app.use('/wallet', walletRouter);
  app.use('/travel', travelRouter);
  app.use('/passes', passesRouter);
  app.use('/credit', creditRouter);
  app.use('/tourism', tourismRouter);
  app.use('/safety', safetyRouter);
  app.use('/audit', auditRouter);
  app.use('/admin', adminRouter);

  // Global Error Handler
  app.use(errorHandler);

  return app;
}
