import IORedis from 'ioredis';
import { Queue } from 'bullmq';
import { PUBLISHING_QUEUE_NAME, Platform } from '@socialpilot/shared';
import { env } from '../config/env';

export interface PublishingJobPayload {
  publishingJobId: string;
  postId: string;
  workspaceId: string;
  platform: Platform;
  idempotencyKey: string;
  scheduledAt: string;
  simulateFailure?: boolean;
}

const globalForRedis = globalThis as unknown as {
  redisClient?: IORedis;
  publishingQueue?: Queue<PublishingJobPayload>;
};

export function getRedisConnection(): IORedis {
  if (!globalForRedis.redisClient) {
    globalForRedis.redisClient = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
  }
  return globalForRedis.redisClient;
}

export function getPublishingQueue(): Queue<PublishingJobPayload> {
  if (!globalForRedis.publishingQueue) {
    globalForRedis.publishingQueue = new Queue<PublishingJobPayload>(PUBLISHING_QUEUE_NAME, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: env.WORKER_RETRY_ATTEMPTS,
        backoff: {
          type: 'exponential',
          delay: env.WORKER_RETRY_DELAY_MS,
        },
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 500 },
      },
    });
  }
  return globalForRedis.publishingQueue;
}

export async function closeQueueConnections(): Promise<void> {
  if (globalForRedis.publishingQueue) {
    await globalForRedis.publishingQueue.close();
    globalForRedis.publishingQueue = undefined;
  }
  if (globalForRedis.redisClient) {
    await globalForRedis.redisClient.quit();
    globalForRedis.redisClient = undefined;
  }
}
