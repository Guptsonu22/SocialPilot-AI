import { Router } from 'express';
import {
  approvePostSchema,
  canTransitionPostStatus,
  rejectPostSchema,
  validateContentClaims,
  CLAIM_VALIDATION_DISCLAIMER,
} from '@socialpilot/shared';
import { prisma } from '../lib/prisma';
import { computePostContentHash } from '../lib/hash';
import {
  asyncHandler,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../lib/errors';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();
router.use(authenticate);

// GET /api/v1/approvals
router.get(
  '/approvals',
  asyncHandler(async (req, res) => {
    const [pending, approved, rejected, history] = await Promise.all([
      prisma.post.findMany({
        where: { workspaceId: req.auth!.workspaceId, status: 'PENDING_APPROVAL' },
        include: {
          businessProfile: { select: { id: true, businessName: true, industry: true, approvedFacts: true, prohibitedClaims: true } },
          createdBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.post.findMany({
        where: { workspaceId: req.auth!.workspaceId, status: 'APPROVED' },
        include: {
          businessProfile: { select: { id: true, businessName: true, industry: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          approvedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { approvedAt: 'desc' },
        take: 25,
      }),
      prisma.post.findMany({
        where: { workspaceId: req.auth!.workspaceId, status: 'REJECTED' },
        include: {
          businessProfile: { select: { id: true, businessName: true, industry: true } },
          createdBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 25,
      }),
      prisma.approvalHistory.findMany({
        where: { workspaceId: req.auth!.workspaceId },
        include: {
          user: { select: { id: true, name: true, email: true } },
          post: { select: { id: true, headline: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    return res.json({
      success: true,
      data: {
        pending,
        approved,
        rejected,
        history,
        claimDisclaimer: CLAIM_VALIDATION_DISCLAIMER,
      },
    });
  }),
);

// POST /api/v1/posts/:id/approve
router.post(
  '/posts/:id/approve',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const input = approvePostSchema.parse(req.body ?? {});

    const post = await prisma.post.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
      include: { businessProfile: true },
    });

    if (!post) {
      throw new NotFoundError('Post not found in active workspace');
    }

    if (!canTransitionPostStatus(post.status, 'APPROVED')) {
      throw new ConflictError(
        `Cannot approve post from status ${post.status}. Submit the post for approval first.`,
      );
    }

    const claimValidation = validateContentClaims(
      { headline: post.headline, caption: post.caption, cta: post.cta },
      post.businessProfile,
    );

    if (claimValidation.warnings.length > 0 && !input.confirmClaimsReviewed) {
      throw new BadRequestError(
        'This post has flagged factual/prohibited claim warnings. Explicit review confirmation (confirmClaimsReviewed: true) is required before approval.',
        { warnings: claimValidation.warnings },
      );
    }

    const now = new Date();
    const approvedContentHash = computePostContentHash({
      businessProfileId: post.businessProfileId,
      headline: post.headline,
      caption: post.caption,
      hashtags: post.hashtags,
      cta: post.cta,
      targetPlatforms: post.targetPlatforms,
    });

    const updated = await prisma.$transaction(async (tx) => {
      const approvedPost = await tx.post.update({
        where: { id: post.id },
        data: {
          status: 'APPROVED',
          approvedAt: now,
          approvedById: req.auth!.userId,
          approvedContentHash,
          rejectionReason: null,
          claimWarnings: claimValidation.warnings as object[],
          claimsReviewed: true,
          claimsReviewedAt: now,
          claimsReviewedById: req.auth!.userId,
        },
        include: {
          businessProfile: { select: { id: true, businessName: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          approvedBy: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.approvalHistory.create({
        data: {
          workspaceId: req.auth!.workspaceId,
          postId: post.id,
          userId: req.auth!.userId,
          action: 'APPROVED',
          previousStatus: post.status,
          newStatus: 'APPROVED',
          reason: input.note || null,
          claimsAcknowledged: true,
        },
      });

      await tx.notification.create({
        data: {
          workspaceId: req.auth!.workspaceId,
          userId: post.createdById,
          type: 'POST_APPROVED',
          title: 'Post approved for scheduling',
          message: `${req.auth!.name} approved "${post.headline}". You can now schedule or mock-publish it.`,
          linkUrl: `/posts/${post.id}`,
        },
      });

      return approvedPost;
    });

    return res.json({ success: true, data: updated });
  }),
);

// POST /api/v1/posts/:id/reject
router.post(
  '/posts/:id/reject',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const input = rejectPostSchema.parse(req.body);

    const post = await prisma.post.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
    });

    if (!post) {
      throw new NotFoundError('Post not found in active workspace');
    }

    if (post.status !== 'PENDING_APPROVAL' && post.status !== 'APPROVED') {
      throw new ConflictError(
        `Cannot reject post from status ${post.status}. Only PENDING_APPROVAL or APPROVED posts can be rejected.`,
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const rejectedPost = await tx.post.update({
        where: { id: post.id },
        data: {
          status: 'REJECTED',
          rejectionReason: input.reason,
          approvedAt: null,
          approvedById: null,
          approvedContentHash: null,
        },
        include: {
          businessProfile: { select: { id: true, businessName: true } },
          createdBy: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.approvalHistory.create({
        data: {
          workspaceId: req.auth!.workspaceId,
          postId: post.id,
          userId: req.auth!.userId,
          action: input.action,
          previousStatus: post.status,
          newStatus: 'REJECTED',
          reason: input.reason,
          claimsAcknowledged: false,
        },
      });

      await tx.notification.create({
        data: {
          workspaceId: req.auth!.workspaceId,
          userId: post.createdById,
          type: 'POST_REJECTED',
          title:
            input.action === 'CHANGES_REQUESTED'
              ? 'Changes requested on post'
              : 'Post rejected',
          message: `${req.auth!.name} marked "${post.headline}" for revision: ${input.reason}`,
          linkUrl: `/posts/${post.id}`,
        },
      });

      return rejectedPost;
    });

    return res.json({ success: true, data: updated });
  }),
);

export default router;
