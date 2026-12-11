import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();
import IORedis from 'ioredis';
import { Worker } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import pino from 'pino';
import { PUBLISHING_QUEUE_NAME } from '@socialpilot/shared';
import { MockPublishingProvider } from './providers/publishing-provider';
import { processPublishingJob, PublishingJobPayload } from './processor';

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

async function shutdown(signal: string) {
  logger.info({ signal }, 'Gracefully shutting down SocialPilot AI worker');
  await worker.close();
  await connection.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
