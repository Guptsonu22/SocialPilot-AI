import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './lib/prisma';
import { getRedisConnection } from './lib/redis';
import { wakeWorker } from './lib/worker-wake';
import { errorHandler } from './middleware/error-handler';
import authRoutes from './routes/auth.routes';
import workspacesRoutes from './routes/workspaces.routes';
import businessProfilesRoutes from './routes/business-profiles.routes';
import aiRoutes from './routes/ai.routes';
import postsRoutes from './routes/posts.routes';
import approvalsRoutes from './routes/approvals.routes';
import publishingRoutes from './routes/publishing.routes';
import analyticsRoutes from './routes/analytics.routes';
import notificationsRoutes from './routes/notifications.routes';
import docsRoutes from './routes/docs.routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 1000 : 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: env.NODE_ENV === 'test' ? 2000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
  });

  const healthHandler = async (_req: express.Request, res: express.Response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      const pong = await getRedisConnection().ping();
      wakeWorker();
      return res.json({
        success: true,
        status: 'ok',
        services: {
          postgres: 'up',
          redis: pong === 'PONG' ? 'up' : pong,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      logger.error({ err }, 'Health check failed');
      return res.status(503).json({
        success: false,
        status: 'degraded',
      });
    }
  };

  app.get('/health', healthHandler);
  app.get('/api/v1/health', healthHandler);

  app.use('/api/v1/docs', docsRoutes);
  app.use('/api/v1/auth', authLimiter, authRoutes);
  app.use('/api/v1/workspaces', apiLimiter, workspacesRoutes);
  app.use('/api/v1/business-profiles', apiLimiter, businessProfilesRoutes);
  app.use('/api/v1/ai', apiLimiter, aiRoutes);
  app.use('/api/v1/posts', apiLimiter, postsRoutes);
  app.use('/api/v1', apiLimiter, approvalsRoutes);
  app.use('/api/v1/publishing', apiLimiter, publishingRoutes);
  app.use('/api/v1/analytics', apiLimiter, analyticsRoutes);
  app.use('/api/v1/notifications', apiLimiter, notificationsRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'API route not found' },
    });
  });

  app.use(errorHandler);
  return app;
}
