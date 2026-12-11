import 'dotenv/config';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { UnrecoverableError } from 'bullmq';

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

import { MockPublishingProvider } from '../providers/publishing-provider';
import { computePostHash, processPublishingJob } from '../processor';

const prisma = new PrismaClient();
const provider = new MockPublishingProvider({ minLatencyMs: 10, maxLatencyMs: 25 });

describe('SocialPilot AI Publishing Worker Processor', () => {
  let workspaceId: string;
  let userId: string;
  let profileId: string;

  beforeAll(async () => {
    await prisma.publishingAttempt.deleteMany();
    await prisma.publishingJob.deleteMany();
    await prisma.approvalHistory.deleteMany();
    await prisma.postVersion.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.post.deleteMany();
    await prisma.aIContentGeneration.deleteMany();
    await prisma.businessProfile.deleteMany();
    await prisma.workspaceMember.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.user.deleteMany();

    const user = await prisma.user.create({
      data: {
        email: 'worker-test@test.local',
        name: 'Worker Tester',
        passwordHash: 'hash',
      },
    });
    userId = user.id;

    const ws = await prisma.workspace.create({
      data: { name: 'Worker Test WS', slug: 'worker-test-ws' },
    });
    workspaceId = ws.id;

    await prisma.workspaceMember.create({
      data: { workspaceId, userId, role: 'ADMIN' },
    });

    const prof = await prisma.businessProfile.create({
      data: {
        workspaceId,
        businessName: 'Worker Brand',
        industry: 'Tech',
        description: 'Worker test profile description.',
        productsAndServices: 'Automation',
        targetAudience: 'Engineers',
        brandVoice: 'Concise',
      },
    });
    profileId = prof.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('publishes an approved post with MockPublishingProvider and skips idempotently on duplicate execution', async () => {
    const content = {
      businessProfileId: profileId,
      headline: 'Approved Worker Post',
      caption: 'Grounded operational post for worker verification.',
      hashtags: ['#Worker'],
      cta: 'Inspect queue.',
      targetPlatforms: ['FACEBOOK'] as ('FACEBOOK' | 'INSTAGRAM')[],
    };
    const hash = computePostHash(content);

    const post = await prisma.post.create({
      data: {
        workspaceId,
        createdById: userId,
        ...content,
        status: 'QUEUED',
        approvedAt: new Date(),
        approvedById: userId,
        approvedContentHash: hash,
        claimsReviewed: true,
      },
    });

    const job = await prisma.publishingJob.create({
      data: {
        workspaceId,
        postId: post.id,
        platform: 'FACEBOOK',
        idempotencyKey: `post:${post.id}:fb:v1`,
        status: 'QUEUED',
        scheduledAt: new Date(),
      },
    });

    const payload = {
      publishingJobId: job.id,
      postId: post.id,
      workspaceId,
      platform: 'FACEBOOK' as const,
      idempotencyKey: job.idempotencyKey,
      scheduledAt: job.scheduledAt.toISOString(),
    };

    const first = await processPublishingJob(
      { data: payload, attemptsMade: 0, opts: { attempts: 3 } },
      prisma,
      provider,
    );
    expect(first).toMatchObject({ published: true, isMock: true });
    expect((first as { externalPostId: string }).externalPostId).toMatch(/^mock_fb_/);

    // Second run must skip idempotently without creating duplicate attempts
    const second = await processPublishingJob(
      { data: payload, attemptsMade: 0, opts: { attempts: 3 } },
      prisma,
      provider,
    );
    expect(second).toMatchObject({ skipped: true });

    const attemptCount = await prisma.publishingAttempt.count({
      where: { publishingJobId: job.id },
    });
    expect(attemptCount).toBe(1);
  });

  it('blocks unapproved or content-tampered posts with UnrecoverableError', async () => {
    const post = await prisma.post.create({
      data: {
        workspaceId,
        businessProfileId: profileId,
        createdById: userId,
        headline: 'Tampered Post',
        caption: 'Unapproved or modified caption',
        hashtags: ['#Test'],
        cta: 'None',
        targetPlatforms: ['INSTAGRAM'],
        status: 'APPROVED',
        approvedAt: new Date(),
        approvedById: userId,
        approvedContentHash: 'outdated_hash_mismatch',
      },
    });

    const job = await prisma.publishingJob.create({
      data: {
        workspaceId,
        postId: post.id,
        platform: 'INSTAGRAM',
        idempotencyKey: `post:${post.id}:ig:v1`,
        status: 'QUEUED',
        scheduledAt: new Date(),
      },
    });

    await expect(
      processPublishingJob(
        {
          data: {
            publishingJobId: job.id,
            postId: post.id,
            workspaceId,
            platform: 'INSTAGRAM',
            idempotencyKey: job.idempotencyKey,
            scheduledAt: job.scheduledAt.toISOString(),
          },
          attemptsMade: 0,
          opts: { attempts: 3 },
        },
        prisma,
        provider,
      ),
    ).rejects.toThrow(UnrecoverableError);

    const updatedJob = await prisma.publishingJob.findUnique({ where: { id: job.id } });
    expect(updatedJob?.status).toBe('FAILED');
  });

  it('handles transient failure and recovers on retry attempt 2', async () => {
    const content = {
      businessProfileId: profileId,
      headline: 'Transient Retry Post',
      caption: 'Testing retry behavior [SIMULATE_TRANSIENT_FAIL_ONCE]',
      hashtags: ['#Retry'],
      cta: 'Check attempts.',
      targetPlatforms: ['INSTAGRAM'] as ('FACEBOOK' | 'INSTAGRAM')[],
    };
    const hash = computePostHash(content);

    const post = await prisma.post.create({
      data: {
        workspaceId,
        createdById: userId,
        ...content,
        status: 'QUEUED',
        approvedAt: new Date(),
        approvedById: userId,
        approvedContentHash: hash,
      },
    });

    const job = await prisma.publishingJob.create({
      data: {
        workspaceId,
        postId: post.id,
        platform: 'INSTAGRAM',
        idempotencyKey: `post:${post.id}:ig:v1`,
        status: 'QUEUED',
        scheduledAt: new Date(),
      },
    });

    const data = {
      publishingJobId: job.id,
      postId: post.id,
      workspaceId,
      platform: 'INSTAGRAM' as const,
      idempotencyKey: job.idempotencyKey,
      scheduledAt: job.scheduledAt.toISOString(),
    };

    // Attempt 1 fails deterministically, leaving job QUEUED for retry
    await expect(
      processPublishingJob(
        { data, attemptsMade: 0, opts: { attempts: 3 } },
        prisma,
        provider,
      ),
    ).rejects.toThrow(/transient 503 failure/);

    const afterAttempt1 = await prisma.publishingJob.findUnique({ where: { id: job.id } });
    expect(afterAttempt1?.status).toBe('QUEUED');
    expect(afterAttempt1?.attempts).toBe(1);

    // Attempt 2 succeeds cleanly
    const attempt2 = await processPublishingJob(
      { data, attemptsMade: 1, opts: { attempts: 3 } },
      prisma,
      provider,
    );
    expect(attempt2).toMatchObject({ published: true, isMock: true });

    const finalPost = await prisma.post.findUnique({ where: { id: post.id } });
    expect(finalPost?.status).toBe('PUBLISHED');
  });
});
