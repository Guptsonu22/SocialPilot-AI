import { Router } from 'express';
import { analyticsQuerySchema } from '@socialpilot/shared';
import { prisma } from '../lib/prisma';
import { asyncHandler } from '../lib/errors';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

function getStartDateForRange(range: '7d' | '30d' | '90d' | 'all'): Date | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  return new Date(Date.now() - days * 86400_000);
}

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const { range } = analyticsQuerySchema.parse(req.query);
    const startDate = getStartDateForRange(range);
    const workspaceId = req.auth!.workspaceId;
    const dateFilter = startDate ? { gte: startDate } : undefined;

    const [
      totalPosts,
      approvedPosts,
      publishedPosts,
      scheduledPosts,
      pendingApprovalPosts,
      failedJobs,
      publishedJobs,
      totalCompletedOrFailedJobs,
      recentPosts,
      recentApprovals,
      recentJobs,
      recentGenerations,
    ] = await Promise.all([
      prisma.post.count({ where: { workspaceId, ...(dateFilter ? { createdAt: dateFilter } : {}) } }),
      prisma.post.count({
        where: {
          workspaceId,
          approvedAt: { not: null },
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
      }),
      prisma.post.count({
        where: { workspaceId, status: 'PUBLISHED', ...(dateFilter ? { createdAt: dateFilter } : {}) },
      }),
      prisma.post.count({ where: { workspaceId, status: 'SCHEDULED' } }),
      prisma.post.count({ where: { workspaceId, status: 'PENDING_APPROVAL' } }),
      prisma.publishingJob.count({
        where: { workspaceId, status: 'FAILED', ...(dateFilter ? { updatedAt: dateFilter } : {}) },
      }),
      prisma.publishingJob.count({
        where: { workspaceId, status: 'PUBLISHED', ...(dateFilter ? { updatedAt: dateFilter } : {}) },
      }),
      prisma.publishingJob.count({
        where: {
          workspaceId,
          status: { in: ['PUBLISHED', 'FAILED'] },
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
        },
      }),
      prisma.post.findMany({
        where: { workspaceId },
        select: { id: true, headline: true, status: true, updatedAt: true, targetPlatforms: true },
        orderBy: { updatedAt: 'desc' },
        take: 5,
      }),
      prisma.approvalHistory.findMany({
        where: { workspaceId },
        include: {
          user: { select: { name: true } },
          post: { select: { id: true, headline: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
      prisma.publishingJob.findMany({
        where: { workspaceId },
        include: { post: { select: { id: true, headline: true } } },
        orderBy: { updatedAt: 'desc' },
        take: 6,
      }),
      prisma.aIContentGeneration.findMany({
        where: { workspaceId },
        include: { businessProfile: { select: { businessName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    const successRate =
      totalCompletedOrFailedJobs > 0
        ? Math.round((publishedJobs / totalCompletedOrFailedJobs) * 1000) / 10
        : 100;

    return res.json({
      success: true,
      data: {
        range,
        metrics: {
          totalPosts,
          approvedPosts,
          publishedPosts,
          scheduledPosts,
          pendingApprovalPosts,
          failedJobs,
          publishedJobs,
          successRate,
        },
        recentActivity: {
          recentPosts,
          recentApprovals,
          recentJobs,
          recentGenerations,
        },
        dataSourceNotice:
          'Operational counts are queried directly from PostgreSQL. Published posts represent MockPublishingProvider simulations.',
      },
    });
  }),
);

router.get(
  '/publishing',
  asyncHandler(async (req, res) => {
    const { range } = analyticsQuerySchema.parse(req.query);
    const startDate = getStartDateForRange(range) ?? new Date(Date.now() - 14 * 86400_000);
    const workspaceId = req.auth!.workspaceId;

    const jobs = await prisma.publishingJob.findMany({
      where: {
        workspaceId,
        updatedAt: { gte: startDate },
      },
      include: { post: { select: { id: true, headline: true } } },
      orderBy: { updatedAt: 'asc' },
    });

    const dailyMap = new Map<
      string,
      {
        date: string;
        published: number;
        failed: number;
        scheduled: number;
        queued: number;
        simulatedReach: number;
        simulatedEngagements: number;
      }
    >();

    for (const job of jobs) {
      const dateKey = (job.completedAt ?? job.updatedAt).toISOString().slice(0, 10);
      const current = dailyMap.get(dateKey) ?? {
        date: dateKey,
        published: 0,
        failed: 0,
        scheduled: 0,
        queued: 0,
        simulatedReach: 0,
        simulatedEngagements: 0,
      };
      if (job.status === 'PUBLISHED') {
        current.published += 1;
        // Clearly labelled simulated engagement preview per mock published job
        current.simulatedReach += job.platform === 'INSTAGRAM' ? 420 : 340;
        current.simulatedEngagements += job.platform === 'INSTAGRAM' ? 38 : 24;
      } else if (job.status === 'FAILED') {
        current.failed += 1;
      } else if (job.status === 'SCHEDULED') {
        current.scheduled += 1;
      } else if (job.status === 'QUEUED' || job.status === 'PROCESSING') {
        current.queued += 1;
      }
      dailyMap.set(dateKey, current);
    }

    const timeline = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    const statusCounts = await prisma.post.groupBy({
      by: ['status'],
      where: { workspaceId },
      _count: { _all: true },
    });

    return res.json({
      success: true,
      data: {
        range,
        timeline,
        statusDistribution: statusCounts.map((s) => ({
          status: s.status,
          count: s._count._all,
        })),
        simulatedEngagementNotice:
          'Simulated Engagement Preview (simulatedReach, simulatedEngagements) is illustrative mock telemetry derived from completed MockPublishingProvider jobs, not real Meta Insights data.',
      },
    });
  }),
);

router.get(
  '/platforms',
  asyncHandler(async (req, res) => {
    const { range } = analyticsQuerySchema.parse(req.query);
    const startDate = getStartDateForRange(range);
    const workspaceId = req.auth!.workspaceId;

    const [posts, jobs] = await Promise.all([
      prisma.post.findMany({
        where: { workspaceId, ...(startDate ? { createdAt: { gte: startDate } } : {}) },
        select: { targetPlatforms: true, status: true },
      }),
      prisma.publishingJob.findMany({
        where: { workspaceId, ...(startDate ? { updatedAt: { gte: startDate } } : {}) },
        select: { platform: true, status: true },
      }),
    ]);

    const platforms = ['FACEBOOK', 'INSTAGRAM'] as const;
    const breakdown = platforms.map((platform) => {
      const targetedPosts = posts.filter((p) => p.targetPlatforms.includes(platform)).length;
      const platformJobs = jobs.filter((j) => j.platform === platform);
      const published = platformJobs.filter((j) => j.status === 'PUBLISHED').length;
      const failed = platformJobs.filter((j) => j.status === 'FAILED').length;
      const scheduled = platformJobs.filter((j) => j.status === 'SCHEDULED').length;
      const successRate =
        published + failed > 0 ? Math.round((published / (published + failed)) * 1000) / 10 : 100;

      return {
        platform,
        targetedPosts,
        totalJobs: platformJobs.length,
        published,
        failed,
        scheduled,
        successRate,
      };
    });

    return res.json({
      success: true,
      data: {
        range,
        platforms: breakdown,
      },
    });
  }),
);

export default router;
