import path from 'path';
import http from 'http';
import dotenv from 'dotenv';
import IORedis from 'ioredis';
import { Worker } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import pino from 'pino';
import { PUBLISHING_QUEUE_NAME } from '@socialpilot/shared';
import { MockPublishingProvider } from './providers/publishing-provider';
import { processPublishingJob, PublishingJobPayload } from './processor';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const logger = pino({ level: process.env.NODE_ENV === 'test' ? 'silent' : 'info' });
const prisma = new PrismaClient();
const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const concurrency = Number(process.env.PUBLISHING_CONCURRENCY || 5);

const connection = new IORedis(redisUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
});

const provider = new MockPublishingProvider();

const worker = new Worker<PublishingJobPayload>(
  PUBLISHING_QUEUE_NAME,
  async (job) => processPublishingJob(job, prisma, provider),
  {
    connection,
    concurrency,
  },
);

worker.on('ready', () => {
  logger.info(
    { queue: PUBLISHING_QUEUE_NAME, concurrency, provider: provider.name },
    'SocialPilot AI publishing worker ready (MockPublishingProvider active)',
  );
});

worker.on('completed', (job, result) => {
  logger.info(
    { bullmqJobId: job.id, publishingJobId: job.data.publishingJobId, result },
    'Publishing job completed',
  );
});

worker.on('failed', (job, err) => {
  logger.warn(
    {
      bullmqJobId: job?.id,
      publishingJobId: job?.data?.publishingJobId,
      attemptsMade: job?.attemptsMade,
      error: err.message,
    },
    'Publishing job attempt failed',
  );
});

worker.on('error', (err) => {
  logger.error({ err }, 'Worker runtime error');
});

// Optional lightweight health endpoint for cloud platforms (e.g. Render free web worker)
let healthServer: http.Server | null = null;
const healthPortRaw = process.env.PORT || process.env.WORKER_HEALTH_PORT;
if (healthPortRaw) {
  const healthPort = Number(healthPortRaw);
  healthServer = http.createServer((req, res) => {
    if (req.url === '/health' || req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: true,
          status: 'ok',
          service: 'worker',
          queue: PUBLISHING_QUEUE_NAME,
          provider: provider.name,
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });
  healthServer.listen(healthPort, () => {
    logger.info({ port: healthPort }, 'Worker health server listening');
  });
}

async function shutdown(signal: string) {
  logger.info({ signal }, 'Gracefully shutting down SocialPilot AI worker');
  if (healthServer) {
    await new Promise<void>((resolve) => healthServer!.close(() => resolve()));
  }
  await worker.close();
  await connection.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
