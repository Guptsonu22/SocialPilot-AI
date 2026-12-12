import { Platform, PublishingJob } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { getPublishingQueue } from '../../lib/redis';
import { computePostContentHash } from '../../lib/hash';
import { ConflictError, BadRequestError, NotFoundError } from '../../lib/errors';
import { env } from '../../config/env';

function pingWorkerWakeUrl(): void {
  if (!env.WORKER_WAKE_URL) return;
  const base = env.WORKER_WAKE_URL.replace(/\/$/, '');
  const url = base.startsWith('http')
    ? `${base}/health`
    : base.includes(':')
      ? `http://${base}/health`
      : `https://${base}/health`;
  fetch(url).catch(() => undefined);
}

interface EnqueueResult {
  postId: string;
  status: string;
  jobs: PublishingJob[];
  deduplicated: boolean;
}

export async function enqueuePostPublishing(params: {
  workspaceId: string;
  postId: string;
  mode: 'immediate' | 'schedule';
  scheduledAt?: Date;
  simulateFailure?: boolean;
}): Promise<EnqueueResult> {
  const targetDate = params.mode === 'schedule' ? params.scheduledAt : new Date();
  if (!targetDate || Number.isNaN(targetDate.getTime())) {
    throw new BadRequestError('Invalid scheduled timestamp');
  }
  if (params.mode === 'schedule' && targetDate.getTime() <= Date.now()) {
    throw new BadRequestError('Scheduled time must be in the future');
  }

  const jobsToEnqueue: Array<{
    job: PublishingJob;
    oldBullmqJobId: string | null;
  }> = [];
  let deduplicated = false;
  let finalPostStatus = params.mode === 'schedule' ? 'SCHEDULED' : 'QUEUED';

  const txResult = await prisma.$transaction(async (tx) => {
    // Row-level lock on Post prevents concurrent duplicate job creation races
    await tx.$queryRaw`SELECT id FROM "Post" WHERE id = ${params.postId} AND "workspaceId" = ${params.workspaceId} FOR UPDATE`;

    const post = await tx.post.findFirst({
      where: { id: params.postId, workspaceId: params.workspaceId },
    });

    if (!post) {
      throw new NotFoundError('Post not found in active workspace');
    }

    if (post.status === 'PUBLISHED') {
      throw new ConflictError('Post has already been published');
    }

    if (!post.approvedAt || !post.approvedById || !post.approvedContentHash) {
      throw new ConflictError('Post cannot be scheduled or published without explicit approval');
    }

    const currentHash = computePostContentHash({
      businessProfileId: post.businessProfileId,
      headline: post.headline,
      caption: post.caption,
      hashtags: post.hashtags,
      cta: post.cta,
      targetPlatforms: post.targetPlatforms,
    });

    if (currentHash !== post.approvedContentHash) {
      throw new ConflictError(
        'Post content has changed since approval. Re-approval is required before publishing.',
      );
    }

    if (!post.caption.trim() || !post.headline.trim() || post.targetPlatforms.length === 0) {
      throw new BadRequestError('Post is missing required headline, caption, or target platforms');
    }

    if (
      params.mode === 'immediate' &&
      (post.status === 'QUEUED' || post.status === 'PROCESSING')
    ) {
      const existingJobs = await tx.publishingJob.findMany({
        where: { postId: post.id },
      });
      deduplicated = true;
      finalPostStatus = post.status;
      return existingJobs;
    }

    const allowedSourceStatuses =
      params.mode === 'schedule' ? ['APPROVED', 'SCHEDULED'] : ['APPROVED', 'SCHEDULED'];
    if (!allowedSourceStatuses.includes(post.status)) {
      throw new ConflictError(
        `Cannot ${params.mode} post while status is ${post.status}. Post must be APPROVED first.`,
      );
    }

    const targetJobStatus = params.mode === 'schedule' ? 'SCHEDULED' : 'QUEUED';
    const resultJobs: PublishingJob[] = [];

    for (const platform of post.targetPlatforms) {
      const existingJob = await tx.publishingJob.findUnique({
        where: { postId_platform: { postId: post.id, platform } },
      });

      if (existingJob?.status === 'PUBLISHED') {
        resultJobs.push(existingJob);
        continue;
      }

      if (
        existingJob &&
        params.mode === 'immediate' &&
        (existingJob.status === 'QUEUED' || existingJob.status === 'PROCESSING')
      ) {
        deduplicated = true;
        resultJobs.push(existingJob);
        continue;
      }

      const nextVersion = existingJob ? existingJob.scheduleVersion + 1 : 1;
      const idempotencyKey = `post:${post.id}:platform:${platform}:hash:${post.approvedContentHash.slice(0, 12)}:v${nextVersion}`;
      const bullmqJobId = `pubjob-${post.id}-${platform}-v${nextVersion}`;

      if (existingJob) {
        const updated = await tx.publishingJob.update({
          where: { id: existingJob.id },
          data: {
            status: targetJobStatus,
            idempotencyKey,
            bullmqJobId,
            scheduledAt: targetDate,
            scheduleVersion: nextVersion,
            attempts: 0,
            lastError: null,
            simulateFailure: Boolean(params.simulateFailure),
          },
        });
        jobsToEnqueue.push({ job: updated, oldBullmqJobId: existingJob.bullmqJobId });
        resultJobs.push(updated);
      } else {
        const created = await tx.publishingJob.create({
          data: {
            workspaceId: params.workspaceId,
            postId: post.id,
            platform,
            idempotencyKey,
            bullmqJobId,
            status: targetJobStatus,
            scheduledAt: targetDate,
            scheduleVersion: nextVersion,
            maxAttempts: env.WORKER_RETRY_ATTEMPTS,
            isMock: true,
            simulateFailure: Boolean(params.simulateFailure),
          },
        });
        jobsToEnqueue.push({ job: created, oldBullmqJobId: null });
        resultJobs.push(created);
      }
    }

    await tx.post.update({
      where: { id: post.id },
      data: {
        status: targetJobStatus,
        scheduledAt: targetDate,
      },
    });

    return resultJobs;
  });

  if (jobsToEnqueue.length > 0) {
    const queue = getPublishingQueue();
    const delayMs = params.mode === 'schedule' ? Math.max(0, targetDate.getTime() - Date.now()) : 0;

    for (const item of jobsToEnqueue) {
      if (item.oldBullmqJobId) {
        const oldJob = await queue.getJob(item.oldBullmqJobId);
        if (oldJob) {
          await oldJob.remove().catch(() => undefined);
        }
      }

      await queue.add(
        'publish-social-post',
        {
          publishingJobId: item.job.id,
          postId: item.job.postId,
          workspaceId: item.job.workspaceId,
          platform: item.job.platform as Platform,
          idempotencyKey: item.job.idempotencyKey,
          scheduledAt: item.job.scheduledAt.toISOString(),
          simulateFailure: item.job.simulateFailure,
        },
        {
          jobId: item.job.bullmqJobId ?? `pubjob-${item.job.id}-v${item.job.scheduleVersion}`,
          delay: delayMs,
          attempts: env.WORKER_RETRY_ATTEMPTS,
          backoff: {
            type: 'exponential',
            delay: env.WORKER_RETRY_DELAY_MS,
          },
        },
      );
    }
    pingWorkerWakeUrl();
  }

  return {
    postId: params.postId,
    status: finalPostStatus,
    jobs: txResult,
    deduplicated,
  };
}

export async function retryPublishingJob(params: {
  workspaceId: string;
  jobId: string;
  simulateFailure?: boolean;
}): Promise<PublishingJob> {
  let oldBullmqJobId: string | null = null;

  const updatedJob = await prisma.$transaction(async (tx) => {
    const job = await tx.publishingJob.findFirst({
      where: { id: params.jobId, workspaceId: params.workspaceId },
      include: { post: true },
    });

    if (!job) {
      throw new NotFoundError('Publishing job not found');
    }

    if (job.status === 'PUBLISHED') {
      throw new ConflictError('Cannot retry a job that has already been published');
    }

    if (job.status !== 'FAILED') {
      throw new ConflictError(`Only FAILED jobs can be retried (current status: ${job.status})`);
    }

    const post = job.post;
    if (!post.approvedAt || !post.approvedById || !post.approvedContentHash) {
      throw new ConflictError('Post no longer has valid approval. Cannot retry publishing.');
    }

    const currentHash = computePostContentHash({
      businessProfileId: post.businessProfileId,
      headline: post.headline,
      caption: post.caption,
      hashtags: post.hashtags,
      cta: post.cta,
      targetPlatforms: post.targetPlatforms,
    });

    if (currentHash !== post.approvedContentHash) {
      throw new ConflictError('Post content changed since approval. Re-approve before retrying.');
    }

    oldBullmqJobId = job.bullmqJobId;
    const nextVersion = job.scheduleVersion + 1;
    const bullmqJobId = `pubjob-${post.id}-${job.platform}-v${nextVersion}`;
    const idempotencyKey = `post:${post.id}:platform:${job.platform}:hash:${post.approvedContentHash.slice(0, 12)}:v${nextVersion}`;

    const updated = await tx.publishingJob.update({
      where: { id: job.id },
      data: {
        status: 'QUEUED',
        scheduleVersion: nextVersion,
        bullmqJobId,
        idempotencyKey,
        scheduledAt: new Date(),
        attempts: 0,
        lastError: null,
        simulateFailure: Boolean(params.simulateFailure),
      },
    });

    await tx.post.update({
      where: { id: post.id },
      data: { status: 'QUEUED' },
    });

    return updated;
  });

  const queue = getPublishingQueue();
  if (oldBullmqJobId) {
    const prev = await queue.getJob(oldBullmqJobId);
    if (prev) {
      await prev.remove().catch(() => undefined);
    }
  }

  await queue.add(
    'publish-social-post',
    {
      publishingJobId: updatedJob.id,
      postId: updatedJob.postId,
      workspaceId: updatedJob.workspaceId,
      platform: updatedJob.platform as Platform,
      idempotencyKey: updatedJob.idempotencyKey,
      scheduledAt: updatedJob.scheduledAt.toISOString(),
      simulateFailure: updatedJob.simulateFailure,
    },
    {
      jobId: updatedJob.bullmqJobId ?? `pubjob-${updatedJob.id}-v${updatedJob.scheduleVersion}`,
      attempts: env.WORKER_RETRY_ATTEMPTS,
      backoff: {
        type: 'exponential',
        delay: env.WORKER_RETRY_DELAY_MS,
      },
    },
  );
  pingWorkerWakeUrl();

  return updatedJob;
}

export async function cancelPostSchedule(params: {
  workspaceId: string;
  postId: string;
}) {
  const bullmqIdsToRemove: string[] = [];

  const updatedPost = await prisma.$transaction(async (tx) => {
    const post = await tx.post.findFirst({
      where: { id: params.postId, workspaceId: params.workspaceId },
      include: { publishingJobs: true },
    });

    if (!post) {
      throw new NotFoundError('Post not found');
    }

    if (post.status !== 'SCHEDULED' && post.status !== 'QUEUED') {
      throw new ConflictError(
        `Only SCHEDULED or QUEUED posts can be cancelled (current status: ${post.status})`,
      );
    }

    for (const job of post.publishingJobs) {
      if (job.status === 'SCHEDULED' || job.status === 'QUEUED') {
        if (job.bullmqJobId) {
          bullmqIdsToRemove.push(job.bullmqJobId);
        }
        await tx.publishingJob.update({
          where: { id: job.id },
          data: { status: 'CANCELLED' },
        });
      }
    }

    return tx.post.update({
      where: { id: post.id },
      data: {
        status: 'CANCELLED',
        scheduledAt: null,
      },
    });
  });

  if (bullmqIdsToRemove.length > 0) {
    const queue = getPublishingQueue();
    for (const jobId of bullmqIdsToRemove) {
      const bullJob = await queue.getJob(jobId);
      if (bullJob) {
        await bullJob.remove().catch(() => undefined);
      }
    }
  }

  return updatedPost;
}

export async function cancelPublishingJob(params: {
  workspaceId: string;
  jobId: string;
}) {
  let bullmqJobId: string | null = null;

  const updatedJob = await prisma.$transaction(async (tx) => {
    const job = await tx.publishingJob.findFirst({
      where: { id: params.jobId, workspaceId: params.workspaceId },
    });

    if (!job) {
      throw new NotFoundError('Publishing job not found');
    }

    if (job.status !== 'SCHEDULED' && job.status !== 'QUEUED') {
      throw new ConflictError(`Cannot cancel job in status ${job.status}`);
    }

    bullmqJobId = job.bullmqJobId;
    const updated = await tx.publishingJob.update({
      where: { id: job.id },
      data: { status: 'CANCELLED' },
    });

    const siblingJobs = await tx.publishingJob.findMany({
      where: { postId: job.postId },
    });
    const anyActive = siblingJobs.some(
      (s) => s.status === 'SCHEDULED' || s.status === 'QUEUED' || s.status === 'PROCESSING',
    );
    const anyPublished = siblingJobs.some((s) => s.status === 'PUBLISHED');

    if (!anyActive && !anyPublished) {
      await tx.post.update({
        where: { id: job.postId },
        data: { status: 'CANCELLED', scheduledAt: null },
      });
    }

    return updated;
  });

  if (bullmqJobId) {
    const queue = getPublishingQueue();
    const bullJob = await queue.getJob(bullmqJobId);
    if (bullJob) {
      await bullJob.remove().catch(() => undefined);
    }
  }

  return updatedJob;
}
