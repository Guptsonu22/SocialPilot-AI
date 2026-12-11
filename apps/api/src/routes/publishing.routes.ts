import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { listJobsQuerySchema } from '@socialpilot/shared';
import { prisma } from '../lib/prisma';
import { asyncHandler, NotFoundError } from '../lib/errors';
import { authenticate, requireRole } from '../middleware/auth';
import {
  cancelPublishingJob,
  retryPublishingJob,
} from '../services/publishing/queue';

const router = Router();
router.use(authenticate);

router.get(
  '/jobs',
  asyncHandler(async (req, res) => {
    const query = listJobsQuerySchema.parse(req.query);
    const where: Prisma.PublishingJobWhereInput = {
      workspaceId: req.auth!.workspaceId,
    };

    if (query.status) {
      where.status = query.status;
    }
    if (query.platform) {
      where.platform = query.platform;
    }
    if (query.search) {
      where.post = {
        OR: [
          { headline: { contains: query.search, mode: 'insensitive' } },
          { caption: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }

    const skip = (query.page - 1) * query.limit;

    const [total, items] = await Promise.all([
      prisma.publishingJob.count({ where }),
      prisma.publishingJob.findMany({
        where,
        include: {
          post: {
            select: {
              id: true,
              headline: true,
              caption: true,
              status: true,
              approvedAt: true,
              businessProfile: { select: { id: true, businessName: true } },
            },
          },
          attemptsLog: {
            orderBy: { attemptNumber: 'desc' },
          },
        },
        orderBy: { updatedAt: 'desc' },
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

router.get(
  '/jobs/:id',
  asyncHandler(async (req, res) => {
    const job = await prisma.publishingJob.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
      include: {
        post: {
          include: {
            businessProfile: { select: { id: true, businessName: true } },
            approvedBy: { select: { id: true, name: true } },
          },
        },
        attemptsLog: {
          orderBy: { attemptNumber: 'desc' },
        },
      },
    });
    if (!job) {
      throw new NotFoundError('Publishing job not found');
    }
    return res.json({ success: true, data: job });
  }),
);

router.post(
  '/jobs/:id/retry',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const simulateFailure = Boolean(req.body?.simulateFailure);
    const job = await retryPublishingJob({
      workspaceId: req.auth!.workspaceId,
      jobId: req.params.id,
      simulateFailure,
    });
    return res.json({ success: true, data: job });
  }),
);

router.post(
  '/jobs/:id/cancel',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const job = await cancelPublishingJob({
      workspaceId: req.auth!.workspaceId,
      jobId: req.params.id,
    });
    return res.json({ success: true, data: job });
  }),
);

router.get(
  '/history',
  asyncHandler(async (req, res) => {
    const query = listJobsQuerySchema.parse(req.query);
    const where: Prisma.PublishingJobWhereInput = {
      workspaceId: req.auth!.workspaceId,
      status: query.status
        ? query.status
        : { in: ['PUBLISHED', 'FAILED', 'CANCELLED'] },
    };

    if (query.platform) {
      where.platform = query.platform;
    }
    if (query.search) {
      where.post = {
        OR: [
          { headline: { contains: query.search, mode: 'insensitive' } },
          { caption: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }

    const skip = (query.page - 1) * query.limit;

    const [total, items] = await Promise.all([
      prisma.publishingJob.count({ where }),
      prisma.publishingJob.findMany({
        where,
        include: {
          post: {
            select: {
              id: true,
              headline: true,
              caption: true,
              status: true,
              publishedAt: true,
              businessProfile: { select: { id: true, businessName: true } },
            },
          },
          attemptsLog: {
            orderBy: { attemptNumber: 'desc' },
          },
        },
        orderBy: [{ completedAt: 'desc' }, { updatedAt: 'desc' }],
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
        simulationNotice:
          'All publishing records above were executed by MockPublishingProvider (simulation). No live Meta Graph API posts were published.',
      },
    });
  }),
);

export default router;
