import { Router } from 'express';
import { aiGenerateInputSchema, aiRegenerateInputSchema } from '@socialpilot/shared';
import { prisma } from '../lib/prisma';
import { asyncHandler, NotFoundError } from '../lib/errors';
import { authenticate, requireRole } from '../middleware/auth';
import { generateGroundedContent, getAIProviderStatus } from '../services/ai/provider';

const router = Router();
router.use(authenticate);

router.get(
  '/status',
  asyncHandler(async (_req, res) => {
    return res.json({ success: true, data: getAIProviderStatus() });
  }),
);

router.post(
  '/generate',
  requireRole('ADMIN', 'EDITOR'),
  asyncHandler(async (req, res) => {
    const input = aiGenerateInputSchema.parse(req.body);
    const profile = await prisma.businessProfile.findFirst({
      where: { id: input.businessProfileId, workspaceId: req.auth!.workspaceId },
    });
    if (!profile) {
      throw new NotFoundError('Selected business profile was not found in this workspace');
    }

    const result = await generateGroundedContent(input, profile);

    const record = await prisma.aIContentGeneration.create({
      data: {
        workspaceId: req.auth!.workspaceId,
        businessProfileId: profile.id,
        userId: req.auth!.userId,
        platform: input.platform,
        topic: input.topic,
        objective: input.objective,
        targetAudience: input.targetAudience,
        tone: input.tone,
        language: input.language,
        keywords: input.keywords,
        additionalContext: input.additionalContext || null,
        desiredLength: input.desiredLength,
        provider: result.provider,
        model: result.model,
        isDemoMode: result.isDemoMode,
        caption: result.output.caption,
        headline: result.output.headline,
        hashtags: result.output.hashtags,
        cta: result.output.cta,
        contentRationale: result.output.contentRationale,
        suggestedPostingTime: result.output.suggestedPostingTime,
        factualClaimWarnings: result.claimWarnings as object[],
      },
      include: {
        businessProfile: { select: { id: true, businessName: true } },
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        generation: record,
        claimWarnings: result.claimWarnings,
        claimDisclaimer: result.claimDisclaimer,
        providerNotice: result.providerNotice,
      },
    });
  }),
);

router.post(
  '/regenerate',
  requireRole('ADMIN', 'EDITOR'),
  asyncHandler(async (req, res) => {
    const input = aiRegenerateInputSchema.parse(req.body);
    const previous = await prisma.aIContentGeneration.findFirst({
      where: { id: input.generationId, workspaceId: req.auth!.workspaceId },
      include: { businessProfile: true },
    });

    if (!previous) {
      throw new NotFoundError('Original AI generation record not found in this workspace');
    }

    const regenInput = {
      businessProfileId: previous.businessProfileId,
      topic: previous.topic,
      objective: previous.objective,
      targetAudience: previous.targetAudience,
      platform: input.platform ?? previous.platform,
      tone: input.tone ?? previous.tone,
      language: previous.language,
      keywords: previous.keywords,
      additionalContext: previous.additionalContext ?? '',
      desiredLength: input.desiredLength ?? previous.desiredLength,
    };

    const result = await generateGroundedContent(
      regenInput,
      previous.businessProfile,
      input.feedback,
    );

    const record = await prisma.aIContentGeneration.create({
      data: {
        workspaceId: req.auth!.workspaceId,
        businessProfileId: previous.businessProfileId,
        userId: req.auth!.userId,
        parentGenerationId: previous.id,
        platform: regenInput.platform,
        topic: regenInput.topic,
        objective: regenInput.objective,
        targetAudience: regenInput.targetAudience,
        tone: regenInput.tone,
        language: regenInput.language,
        keywords: regenInput.keywords,
        additionalContext: regenInput.additionalContext || null,
        desiredLength: regenInput.desiredLength,
        provider: result.provider,
        model: result.model,
        isDemoMode: result.isDemoMode,
        caption: result.output.caption,
        headline: result.output.headline,
        hashtags: result.output.hashtags,
        cta: result.output.cta,
        contentRationale: result.output.contentRationale,
        suggestedPostingTime: result.output.suggestedPostingTime,
        factualClaimWarnings: result.claimWarnings as object[],
      },
      include: {
        businessProfile: { select: { id: true, businessName: true } },
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        generation: record,
        claimWarnings: result.claimWarnings,
        claimDisclaimer: result.claimDisclaimer,
        providerNotice: result.providerNotice,
      },
    });
  }),
);

router.get(
  '/history',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit || 25), 100);
    const generations = await prisma.aIContentGeneration.findMany({
      where: { workspaceId: req.auth!.workspaceId },
      include: {
        businessProfile: { select: { id: true, businessName: true } },
        user: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return res.json({ success: true, data: generations });
  }),
);

export default router;
