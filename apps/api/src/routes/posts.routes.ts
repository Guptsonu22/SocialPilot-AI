import { Router } from 'express';
import { Prisma } from '@prisma/client';
import {
  canTransitionPostStatus,
  createPostSchema,
  isEditablePostStatus,
  listPostsQuerySchema,
  publishNowSchema,
  schedulePostSchema,
  updatePostSchema,
  validateContentClaims,
  CLAIM_VALIDATION_DISCLAIMER,
} from '@socialpilot/shared';
import { prisma } from '../lib/prisma';
import { computePostContentHash } from '../lib/hash';
import { getPublishingQueue } from '../lib/redis';
import {
  asyncHandler,
  ConflictError,
  NotFoundError,
} from '../lib/errors';
import { authenticate, requireRole } from '../middleware/auth';
import {
  cancelPostSchedule,
  enqueuePostPublishing,
} from '../services/publishing/queue';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = listPostsQuerySchema.parse(req.query);
    const where: Prisma.PostWhereInput = {
      workspaceId: req.auth!.workspaceId,
    };

    if (query.status) {
      where.status = query.status;
    }
    if (query.platform) {
      where.targetPlatforms = { has: query.platform };
    }
    if (query.businessProfileId) {
      where.businessProfileId = query.businessProfileId;
    }
    if (query.search) {
      where.OR = [
        { headline: { contains: query.search, mode: 'insensitive' } },
        { caption: { contains: query.search, mode: 'insensitive' } },
        { cta: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [total, items] = await Promise.all([
      prisma.post.count({ where }),
      prisma.post.findMany({
        where,
        include: {
          businessProfile: { select: { id: true, businessName: true, industry: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          approvedBy: { select: { id: true, name: true, email: true } },
          publishingJobs: {
            select: {
              id: true,
              platform: true,
              status: true,
              scheduledAt: true,
              externalPostId: true,
              attempts: true,
              lastError: true,
              isMock: true,
            },
          },
        },
        orderBy: { [query.sortBy]: query.sortOrder },
        skip,
        take: query.limit,
      }),
    ]);

    return res.json({
      success: true,
      data: {
        items,
        pagination: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / query.limit)),
        },
      },
    });
  }),
);

router.post(
  '/',
  requireRole('ADMIN', 'EDITOR'),
  asyncHandler(async (req, res) => {
    const input = createPostSchema.parse(req.body);

    const profile = await prisma.businessProfile.findFirst({
      where: { id: input.businessProfileId, workspaceId: req.auth!.workspaceId },
    });
    if (!profile) {
      throw new NotFoundError('Business profile not found in active workspace');
    }

    const validation = validateContentClaims(
      { headline: input.headline, caption: input.caption, cta: input.cta },
      profile,
    );

    const contentHash = computePostContentHash({
      businessProfileId: profile.id,
      headline: input.headline,
      caption: input.caption,
      hashtags: input.hashtags,
      cta: input.cta,
      targetPlatforms: input.targetPlatforms,
    });

    const initialStatus = input.submitForApproval ? 'PENDING_APPROVAL' : 'DRAFT';

    const created = await prisma.$transaction(async (tx) => {
      const post = await tx.post.create({
        data: {
          workspaceId: req.auth!.workspaceId,
          businessProfileId: profile.id,
          createdById: req.auth!.userId,
          headline: input.headline,
          caption: input.caption,
          hashtags: input.hashtags,
          cta: input.cta,
          targetPlatforms: input.targetPlatforms,
          status: initialStatus,
          aiGenerationId: input.aiGenerationId || null,
          claimWarnings: validation.warnings as object[],
          claimsReviewed: false,
        },
        include: {
          businessProfile: { select: { id: true, businessName: true, industry: true } },
          createdBy: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.postVersion.create({
        data: {
          postId: post.id,
          versionNumber: 1,
          headline: post.headline,
          caption: post.caption,
          hashtags: post.hashtags,
          cta: post.cta,
          targetPlatforms: post.targetPlatforms,
          contentHash,
          editedById: req.auth!.userId,
          changeSummary: input.submitForApproval
            ? 'Created and submitted for approval'
            : 'Initial draft created',
        },
      });

      if (input.submitForApproval) {
        await tx.approvalHistory.create({
          data: {
            workspaceId: req.auth!.workspaceId,
            postId: post.id,
            userId: req.auth!.userId,
            action: 'SUBMITTED',
            previousStatus: 'DRAFT',
            newStatus: 'PENDING_APPROVAL',
          },
        });

        await tx.notification.create({
          data: {
            workspaceId: req.auth!.workspaceId,
            type: 'APPROVAL_REQUESTED',
            title: 'Post submitted for approval',
            message: `${req.auth!.name} submitted "${post.headline}" for Admin review.`,
            linkUrl: '/approvals',
          },
        });
      }

      return post;
    });

    return res.status(201).json({
      success: true,
      data: {
        post: created,
        claimDisclaimer: CLAIM_VALIDATION_DISCLAIMER,
      },
    });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const post = await prisma.post.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
      include: {
        businessProfile: true,
        createdBy: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true, email: true } },
        versions: {
          include: { editedBy: { select: { id: true, name: true } } },
          orderBy: { versionNumber: 'desc' },
        },
        approvalHistory: {
          include: { user: { select: { id: true, name: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        },
        publishingJobs: {
          include: {
            attemptsLog: { orderBy: { attemptNumber: 'desc' } },
          },
        },
      },
    });

    if (!post) {
      throw new NotFoundError('Post not found in active workspace');
    }

    return res.json({
      success: true,
      data: {
        post,
        claimDisclaimer: CLAIM_VALIDATION_DISCLAIMER,
      },
    });
  }),
);

router.patch(
  '/:id',
  requireRole('ADMIN', 'EDITOR'),
  asyncHandler(async (req, res) => {
    const input = updatePostSchema.parse(req.body);

    const existing = await prisma.post.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
      include: { publishingJobs: true },
    });

    if (!existing) {
      throw new NotFoundError('Post not found in active workspace');
    }

    if (!isEditablePostStatus(existing.status)) {
      throw new ConflictError(
        `Posts in status ${existing.status} cannot be edited. Duplicate the post instead.`,
      );
    }

    const targetProfileId = input.businessProfileId ?? existing.businessProfileId;
    const profile = await prisma.businessProfile.findFirst({
      where: { id: targetProfileId, workspaceId: req.auth!.workspaceId },
    });
    if (!profile) {
      throw new NotFoundError('Business profile not found in active workspace');
    }

    const nextHeadline = input.headline ?? existing.headline;
    const nextCaption = input.caption ?? existing.caption;
    const nextHashtags = input.hashtags ?? existing.hashtags;
    const nextCta = input.cta ?? existing.cta;
    const nextPlatforms = input.targetPlatforms ?? existing.targetPlatforms;

    const oldHash = computePostContentHash({
      businessProfileId: existing.businessProfileId,
      headline: existing.headline,
      caption: existing.caption,
      hashtags: existing.hashtags,
      cta: existing.cta,
      targetPlatforms: existing.targetPlatforms,
    });

    const newHash = computePostContentHash({
      businessProfileId: targetProfileId,
      headline: nextHeadline,
      caption: nextCaption,
      hashtags: nextHashtags,
      cta: nextCta,
      targetPlatforms: nextPlatforms,
    });

    const contentChanged = oldHash !== newHash;
    const validation = validateContentClaims(
      { headline: nextHeadline, caption: nextCaption, cta: nextCta },
      profile,
    );

    const bullmqIdsToRemove: string[] = [];
    const hadApproval =
      existing.status === 'APPROVED' ||
      existing.status === 'SCHEDULED' ||
      existing.approvedAt !== null ||
      existing.approvedContentHash !== null;
    const shouldInvalidateApproval = hadApproval && contentChanged;

    const updatedPost = await prisma.$transaction(async (tx) => {
      let nextStatus = existing.status;
      if (shouldInvalidateApproval) {
        nextStatus = 'DRAFT';
        for (const job of existing.publishingJobs) {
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
      }

      const latestVersion = await tx.postVersion.findFirst({
        where: { postId: existing.id },
        orderBy: { versionNumber: 'desc' },
      });

      const updated = await tx.post.update({
        where: { id: existing.id },
        data: {
          businessProfileId: targetProfileId,
          headline: nextHeadline,
          caption: nextCaption,
          hashtags: nextHashtags,
          cta: nextCta,
          targetPlatforms: nextPlatforms,
          status: nextStatus,
          claimWarnings: validation.warnings as object[],
          ...(shouldInvalidateApproval
            ? {
                approvedAt: null,
                approvedById: null,
                approvedContentHash: null,
                scheduledAt: null,
                claimsReviewed: false,
                claimsReviewedAt: null,
                claimsReviewedById: null,
              }
            : {}),
        },
        include: {
          businessProfile: { select: { id: true, businessName: true, industry: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          approvedBy: { select: { id: true, name: true, email: true } },
        },
      });

      if (contentChanged) {
        await tx.postVersion.create({
          data: {
            postId: existing.id,
            versionNumber: (latestVersion?.versionNumber ?? 0) + 1,
            headline: nextHeadline,
            caption: nextCaption,
            hashtags: nextHashtags,
            cta: nextCta,
            targetPlatforms: nextPlatforms,
            contentHash: newHash,
            editedById: req.auth!.userId,
            changeSummary: shouldInvalidateApproval
              ? 'Edited approved post (approval invalidated)'
              : 'Updated post content',
          },
        });
      }

      if (shouldInvalidateApproval) {
        await tx.approvalHistory.create({
          data: {
            workspaceId: req.auth!.workspaceId,
            postId: existing.id,
            userId: req.auth!.userId,
            action: 'APPROVAL_INVALIDATED',
            previousStatus: existing.status,
            newStatus: 'DRAFT',
            reason: 'Post content modified after approval; fresh approval is required.',
          },
        });

        await tx.notification.create({
          data: {
            workspaceId: req.auth!.workspaceId,
            type: 'APPROVAL_INVALIDATED',
            title: 'Post approval invalidated by edit',
            message: `${req.auth!.name} edited "${nextHeadline}" after approval. Status returned to DRAFT.`,
            linkUrl: `/posts/${existing.id}`,
          },
        });
      }

      return updated;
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

    return res.json({
      success: true,
      data: {
        post: updatedPost,
        approvalInvalidated: shouldInvalidateApproval,
        claimDisclaimer: CLAIM_VALIDATION_DISCLAIMER,
      },
    });
  }),
);

router.delete(
  '/:id',
  requireRole('ADMIN', 'EDITOR'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.post.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
    });
    if (!existing) {
      throw new NotFoundError('Post not found in active workspace');
    }
    if (!['DRAFT', 'REJECTED', 'CANCELLED'].includes(existing.status)) {
      throw new ConflictError(
        `Only DRAFT, REJECTED, or CANCELLED posts can be deleted (current status: ${existing.status})`,
      );
    }

    await prisma.post.delete({ where: { id: existing.id } });
    return res.json({ success: true, data: { deleted: true } });
  }),
);

router.post(
  '/:id/duplicate',
  requireRole('ADMIN', 'EDITOR'),
  asyncHandler(async (req, res) => {
    const source = await prisma.post.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
      include: { businessProfile: true },
    });
    if (!source) {
      throw new NotFoundError('Post not found in active workspace');
    }

    const headline = `${source.headline} (Copy)`.slice(0, 200);
    const validation = validateContentClaims(
      { headline, caption: source.caption, cta: source.cta },
      source.businessProfile,
    );
    const contentHash = computePostContentHash({
      businessProfileId: source.businessProfileId,
      headline,
      caption: source.caption,
      hashtags: source.hashtags,
      cta: source.cta,
      targetPlatforms: source.targetPlatforms,
    });

    const duplicate = await prisma.$transaction(async (tx) => {
      const post = await tx.post.create({
        data: {
          workspaceId: req.auth!.workspaceId,
          businessProfileId: source.businessProfileId,
          createdById: req.auth!.userId,
          headline,
          caption: source.caption,
          hashtags: source.hashtags,
          cta: source.cta,
          targetPlatforms: source.targetPlatforms,
          status: 'DRAFT',
          claimWarnings: validation.warnings as object[],
          claimsReviewed: false,
        },
        include: {
          businessProfile: { select: { id: true, businessName: true, industry: true } },
          createdBy: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.postVersion.create({
        data: {
          postId: post.id,
          versionNumber: 1,
          headline: post.headline,
          caption: post.caption,
          hashtags: post.hashtags,
          cta: post.cta,
          targetPlatforms: post.targetPlatforms,
          contentHash,
          editedById: req.auth!.userId,
          changeSummary: `Duplicated from post ${source.id}`,
        },
      });

      return post;
    });

    return res.status(201).json({ success: true, data: duplicate });
  }),
);

router.post(
  '/:id/submit-approval',
  requireRole('ADMIN', 'EDITOR'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.post.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
      include: { businessProfile: true },
    });
    if (!existing) {
      throw new NotFoundError('Post not found in active workspace');
    }
    if (!canTransitionPostStatus(existing.status, 'PENDING_APPROVAL')) {
      throw new ConflictError(
        `Cannot submit post for approval from status ${existing.status}`,
      );
    }

    const validation = validateContentClaims(
      { headline: existing.headline, caption: existing.caption, cta: existing.cta },
      existing.businessProfile,
    );

    const updated = await prisma.$transaction(async (tx) => {
      const post = await tx.post.update({
        where: { id: existing.id },
        data: {
          status: 'PENDING_APPROVAL',
          rejectionReason: null,
          claimWarnings: validation.warnings as object[],
        },
        include: {
          businessProfile: { select: { id: true, businessName: true, industry: true } },
          createdBy: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.approvalHistory.create({
        data: {
          workspaceId: req.auth!.workspaceId,
          postId: existing.id,
          userId: req.auth!.userId,
          action: 'SUBMITTED',
          previousStatus: existing.status,
          newStatus: 'PENDING_APPROVAL',
        },
      });

      await tx.notification.create({
        data: {
          workspaceId: req.auth!.workspaceId,
          type: 'APPROVAL_REQUESTED',
          title: 'Post submitted for approval',
          message: `${req.auth!.name} submitted "${post.headline}" for Admin review.`,
          linkUrl: '/approvals',
        },
      });

      return post;
    });

    return res.json({ success: true, data: updated });
  }),
);

router.post(
  '/:id/reopen-draft',
  requireRole('ADMIN', 'EDITOR'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.post.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
    });
    if (!existing) {
      throw new NotFoundError('Post not found in active workspace');
    }
    if (!canTransitionPostStatus(existing.status, 'DRAFT')) {
      throw new ConflictError(`Cannot move post to DRAFT from ${existing.status}`);
    }
    const updated = await prisma.post.update({
      where: { id: existing.id },
      data: {
        status: 'DRAFT',
        approvedAt: null,
        approvedById: null,
        approvedContentHash: null,
      },
    });
    return res.json({ success: true, data: updated });
  }),
);

router.post(
  '/:id/schedule',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const input = schedulePostSchema.parse(req.body);
    const result = await enqueuePostPublishing({
      workspaceId: req.auth!.workspaceId,
      postId: req.params.id,
      mode: 'schedule',
      scheduledAt: new Date(input.scheduledAt),
      simulateFailure: input.simulateFailure,
    });
    return res.json({ success: true, data: result });
  }),
);

router.post(
  '/:id/publish-now',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const input = publishNowSchema.parse(req.body ?? {});
    const result = await enqueuePostPublishing({
      workspaceId: req.auth!.workspaceId,
      postId: req.params.id,
      mode: 'immediate',
      simulateFailure: input.simulateFailure,
    });
    return res.json({ success: true, data: result });
  }),
);

router.post(
  '/:id/cancel-schedule',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const updated = await cancelPostSchedule({
      workspaceId: req.auth!.workspaceId,
      postId: req.params.id,
    });
    return res.json({ success: true, data: updated });
  }),
);

export default router;
