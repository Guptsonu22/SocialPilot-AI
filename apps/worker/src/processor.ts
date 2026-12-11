import crypto from 'crypto';
import { PrismaClient, Platform } from '@prisma/client';
import { Job, UnrecoverableError } from 'bullmq';
import {
  buildCanonicalPostContentString,
  isPublishablePostStatus,
  PLATFORMS,
} from '@socialpilot/shared';
import { PublishingProvider } from './providers/publishing-provider';

export interface PublishingJobPayload {
  publishingJobId: string;
  postId: string;
  workspaceId: string;
  platform: Platform;
  idempotencyKey: string;
  scheduledAt: string;
  simulateFailure?: boolean;
}

export function computePostHash(post: {
  businessProfileId: string;
  headline: string;
  caption: string;
  hashtags: string[];
  cta: string;
  targetPlatforms: Platform[];
}): string {
  return crypto
    .createHash('sha256')
    .update(buildCanonicalPostContentString(post))
    .digest('hex');
}

export async function processPublishingJob(
  job: Pick<Job<PublishingJobPayload>, 'data' | 'attemptsMade' | 'opts'>,
  prisma: PrismaClient,
  provider: PublishingProvider,
) {
  const { publishingJobId, postId, platform, idempotencyKey } = job.data;
  const attemptNumber = (job.attemptsMade ?? 0) + 1;
  const maxAttempts = job.opts?.attempts ?? 3;
  const startedAt = Date.now();

  const existingJob = await prisma.publishingJob.findUnique({
    where: { id: publishingJobId },
    include: { post: true },
  });

  if (!existingJob) {
    throw new UnrecoverableError(`PublishingJob ${publishingJobId} no longer exists`);
  }

  // Idempotency & terminal state checks
  if (existingJob.status === 'PUBLISHED' || existingJob.externalPostId) {
    return { skipped: true, reason: 'Job already published (idempotent skip)' };
  }

  if (existingJob.status === 'CANCELLED') {
    return { skipped: true, reason: 'Job was cancelled before execution' };
  }

  const post = existingJob.post;
  if (!post || post.id !== postId) {
    throw new UnrecoverableError(`Target post ${postId} missing`);
  }

  if (post.status === 'PUBLISHED') {
    // Ensure job reflects reality if post was already published
    return { skipped: true, reason: 'Post already marked PUBLISHED' };
  }

  // Re-verify platform support & targetPlatforms
  if (!PLATFORMS.includes(platform) || !post.targetPlatforms.includes(platform)) {
    const msg = `Platform ${platform} is not supported or not targeted by post ${post.id}`;
    await recordUnrecoverableFailure(prisma, existingJob.id, post.id, post.workspaceId, attemptNumber, msg, startedAt);
    throw new UnrecoverableError(msg);
  }

  // Re-verify explicit approval
  if (!post.approvedAt || !post.approvedById || !post.approvedContentHash) {
    const msg = 'Worker blocked publishing: post lacks explicit approval metadata';
    await recordUnrecoverableFailure(prisma, existingJob.id, post.id, post.workspaceId, attemptNumber, msg, startedAt);
    throw new UnrecoverableError(msg);
  }

  // Re-verify content has not changed since approval
  const currentHash = computePostHash({
    businessProfileId: post.businessProfileId,
    headline: post.headline,
    caption: post.caption,
    hashtags: post.hashtags,
    cta: post.cta,
    targetPlatforms: post.targetPlatforms,
  });

  if (currentHash !== post.approvedContentHash) {
    const msg = 'Worker blocked publishing: post content hash does not match approved snapshot';
    await recordUnrecoverableFailure(prisma, existingJob.id, post.id, post.workspaceId, attemptNumber, msg, startedAt);
    throw new UnrecoverableError(msg);
  }

  if (!isPublishablePostStatus(post.status)) {
    const msg = `Worker blocked publishing: post status "${post.status}" is not publishable`;
    await recordUnrecoverableFailure(prisma, existingJob.id, post.id, post.workspaceId, attemptNumber, msg, startedAt);
    throw new UnrecoverableError(msg);
  }

  // Claim job atomically to prevent concurrent worker race execution
  const claimed = await prisma.publishingJob.updateMany({
    where: {
      id: existingJob.id,
      status: { in: ['SCHEDULED', 'QUEUED'] },
      completedAt: null,
    },
    data: {
      status: 'PROCESSING',
      attempts: attemptNumber,
      lastAttemptAt: new Date(),
    },
  });

  if (claimed.count === 0) {
    return { skipped: true, reason: 'Job already claimed or completed by another worker' };
  }

  await prisma.post.updateMany({
    where: {
      id: post.id,
      status: { in: ['APPROVED', 'SCHEDULED', 'QUEUED'] },
    },
    data: { status: 'PROCESSING' },
  });

  try {
    const result = await provider.publishPost({
      postId: post.id,
      platform,
      headline: post.headline,
      caption: post.caption,
      hashtags: post.hashtags,
      cta: post.cta,
      idempotencyKey,
      attemptNumber,
      simulateFailure: existingJob.simulateFailure || job.data.simulateFailure,
    });

    const completedAt = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.publishingAttempt.create({
        data: {
          publishingJobId: existingJob.id,
          attemptNumber,
          status: 'SUCCESS',
          provider: result.providerName,
          isMock: result.isMock,
          externalPostId: result.externalPostId,
          durationMs: result.durationMs,
          providerPayload: result.metadata as object,
        },
      });

      await tx.publishingJob.update({
        where: { id: existingJob.id },
        data: {
          status: 'PUBLISHED',
          completedAt,
          externalPostId: result.externalPostId,
          isMock: result.isMock,
          lastError: null,
        },
      });

      const siblingJobs = await tx.publishingJob.findMany({
        where: { postId: post.id },
      });

      const allPublished = siblingJobs.every((j) => j.status === 'PUBLISHED');
      if (allPublished) {
        await tx.post.update({
          where: { id: post.id },
          data: {
            status: 'PUBLISHED',
            publishedAt: completedAt,
          },
        });
      }

      await tx.notification.create({
        data: {
          workspaceId: post.workspaceId,
          userId: post.createdById,
          type: 'POST_PUBLISHED',
          title: `Mock publishing succeeded on ${platform}`,
          message: `"${post.headline}" completed via ${result.providerName} (${result.externalPostId}).`,
          linkUrl: '/history',
        },
      });
    });

    return {
      published: true,
      externalPostId: result.externalPostId,
      isMock: result.isMock,
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown publishing provider error';
    const durationMs = Date.now() - startedAt;
    const isFinalAttempt = attemptNumber >= maxAttempts;

    await prisma.$transaction(async (tx) => {
      await tx.publishingAttempt.create({
        data: {
          publishingJobId: existingJob.id,
          attemptNumber,
          status: 'FAILED',
          provider: provider.name,
          isMock: provider.isMock,
          durationMs,
          errorMessage,
        },
      });

      await tx.publishingJob.update({
        where: { id: existingJob.id },
        data: {
          status: isFinalAttempt ? 'FAILED' : 'QUEUED',
          attempts: attemptNumber,
          lastAttemptAt: new Date(),
          lastError: errorMessage,
        },
      });

      if (isFinalAttempt) {
        await tx.post.update({
          where: { id: post.id },
          data: { status: 'FAILED' },
        });

        await tx.notification.create({
          data: {
            workspaceId: post.workspaceId,
            userId: post.createdById,
            type: 'JOB_FAILED',
            title: `Publishing job failed on ${platform}`,
            message: `"${post.headline}" failed after ${attemptNumber} attempt(s): ${errorMessage}`,
            linkUrl: '/queue',
          },
        });
      }
    });

    throw err;
  }
}

async function recordUnrecoverableFailure(
  prisma: PrismaClient,
  jobId: string,
  postId: string,
  workspaceId: string,
  attemptNumber: number,
  message: string,
  startedAt: number,
) {
  await prisma.$transaction(async (tx) => {
    await tx.publishingAttempt.create({
      data: {
        publishingJobId: jobId,
        attemptNumber,
        status: 'FAILED',
        provider: 'WorkerIntegrityGuard',
        isMock: true,
        durationMs: Date.now() - startedAt,
        errorMessage: message,
      },
    });
    await tx.publishingJob.update({
      where: { id: jobId },
      data: {
        status: 'FAILED',
        attempts: attemptNumber,
        lastAttemptAt: new Date(),
        lastError: message,
      },
    });
    await tx.post.update({
      where: { id: postId },
      data: { status: 'FAILED' },
    });
    await tx.notification.create({
      data: {
        workspaceId,
        type: 'JOB_FAILED',
        title: 'Worker blocked publishing integrity violation',
        message,
        linkUrl: '/queue',
      },
    });
  });
}
