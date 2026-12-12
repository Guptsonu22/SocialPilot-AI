import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './lib/prisma';
import { closeQueueConnections } from './lib/redis';

const app = createApp();
const port = env.PORT ?? env.API_PORT;

const server = app.listen(port, () => {
  logger.info({ port, env: env.NODE_ENV }, 'SocialPilot AI API listening');
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down API server');
  server.close(async () => {
    await closeQueueConnections();
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
