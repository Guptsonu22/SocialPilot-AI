import { Router } from 'express';
import { businessProfileSchema, updateBusinessProfileSchema } from '@socialpilot/shared';
import { prisma } from '../lib/prisma';
import { asyncHandler, ConflictError, NotFoundError } from '../lib/errors';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const profiles = await prisma.businessProfile.findMany({
      where: { workspaceId: req.auth!.workspaceId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { posts: true, aiGenerations: true } },
      },
    });
    return res.json({ success: true, data: profiles });
  }),
);

router.post(
  '/',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const input = businessProfileSchema.parse(req.body);
    const created = await prisma.businessProfile.create({
      data: {
        workspaceId: req.auth!.workspaceId,
        businessName: input.businessName,
        industry: input.industry,
        description: input.description,
        website: input.website || null,
        productsAndServices: input.productsAndServices,
        targetAudience: input.targetAudience,
        brandVoice: input.brandVoice,
        preferredTone: input.preferredTone,
        location: input.location || null,
        prohibitedClaims: input.prohibitedClaims,
        approvedFacts: input.approvedFacts,
        brandGuidelines: input.brandGuidelines || null,
      },
    });
    return res.status(201).json({ success: true, data: created });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const profile = await prisma.businessProfile.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
      include: { _count: { select: { posts: true, aiGenerations: true } } },
    });
    if (!profile) {
      throw new NotFoundError('Business profile not found');
    }
    return res.json({ success: true, data: profile });
  }),
);

router.patch(
  '/:id',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const input = updateBusinessProfileSchema.parse(req.body);
    const existing = await prisma.businessProfile.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
    });
    if (!existing) {
      throw new NotFoundError('Business profile not found');
    }
    const updated = await prisma.businessProfile.update({
      where: { id: existing.id },
      data: {
        ...input,
        website: input.website === '' ? null : input.website,
      },
    });
    return res.json({ success: true, data: updated });
  }),
);

router.delete(
  '/:id',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.businessProfile.findFirst({
      where: { id: req.params.id, workspaceId: req.auth!.workspaceId },
      include: { _count: { select: { posts: true } } },
    });
    if (!existing) {
      throw new NotFoundError('Business profile not found');
    }
    if (existing._count.posts > 0) {
      throw new ConflictError(
        `Cannot delete "${existing.businessName}" while ${existing._count.posts} post(s) reference it.`,
      );
    }
    await prisma.businessProfile.delete({ where: { id: existing.id } });
    return res.json({ success: true, data: { deleted: true } });
  }),
);

export default router;
