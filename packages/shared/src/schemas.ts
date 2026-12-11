import { z } from 'zod';
import {
  CONTENT_OBJECTIVES,
  CONTENT_TONES,
  DESIRED_LENGTHS,
  PLATFORMS,
  POST_STATUSES,
  PUBLISHING_JOB_STATUSES,
  WORKSPACE_ROLES,
} from './enums';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
  workspaceName: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters')
    .max(80)
    .optional(),
  timezone: z.string().trim().min(1).max(64).default('UTC'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  defaultTimezone: z.string().trim().min(1).max(64).default('UTC'),
});

export const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  defaultTimezone: z.string().trim().min(1).max(64).optional(),
});

export const addWorkspaceMemberSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  name: z.string().trim().min(2).max(80).optional(),
  password: z.string().min(8).max(128).optional(),
  role: z.enum(WORKSPACE_ROLES).default('EDITOR'),
});

export const updateWorkspaceMemberRoleSchema = z.object({
  role: z.enum(WORKSPACE_ROLES),
});

export const businessProfileSchema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required').max(120),
  industry: z.string().trim().min(2, 'Industry is required').max(100),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
  website: z
    .string()
    .trim()
    .url('Website must be a valid URL (e.g. https://example.com)')
    .or(z.literal(''))
    .optional()
    .nullable(),
  productsAndServices: z.string().trim().min(5, 'Products & services are required').max(2000),
  targetAudience: z.string().trim().min(5, 'Target audience is required').max(1000),
  brandVoice: z.string().trim().min(3, 'Brand voice is required').max(500),
  preferredTone: z.enum(CONTENT_TONES).default('PROFESSIONAL'),
  location: z.string().trim().max(150).optional().nullable(),
  prohibitedClaims: z.array(z.string().trim().min(1)).default([]),
  approvedFacts: z.array(z.string().trim().min(1)).default([]),
  brandGuidelines: z.string().trim().max(3000).optional().nullable(),
});

export const updateBusinessProfileSchema = businessProfileSchema.partial();

export const aiGenerateInputSchema = z.object({
  businessProfileId: z.string().min(1, 'Business profile is required'),
  topic: z.string().trim().min(3, 'Topic must be at least 3 characters').max(300),
  objective: z.enum(CONTENT_OBJECTIVES),
  targetAudience: z.string().trim().min(3, 'Target audience is required').max(400),
  platform: z.enum(PLATFORMS),
  tone: z.enum(CONTENT_TONES),
  language: z.string().trim().min(2).max(40).default('English'),
  keywords: z.array(z.string().trim().min(1)).max(15).default([]),
  additionalContext: z.string().trim().max(1500).optional().default(''),
  desiredLength: z.enum(DESIRED_LENGTHS).default('MEDIUM'),
});

export const aiRegenerateInputSchema = z.object({
  generationId: z.string().min(1),
  feedback: z.string().trim().min(2).max(500).optional(),
  tone: z.enum(CONTENT_TONES).optional(),
  desiredLength: z.enum(DESIRED_LENGTHS).optional(),
  platform: z.enum(PLATFORMS).optional(),
});

export const aiStructuredOutputSchema = z.object({
  caption: z.string().trim().min(10).max(5000),
  headline: z.string().trim().min(3).max(200),
  hashtags: z
    .array(
      z
        .string()
        .trim()
        .min(2)
        .transform((tag) => `#${tag.replace(/^#+/, '')}`),
    )
    .max(30),
  cta: z.string().trim().min(3).max(250),
  contentRationale: z.string().trim().min(5).max(1000),
  suggestedPostingTime: z.string().trim().min(3).max(200),
  factualClaimWarnings: z.array(z.string().trim()).default([]),
});

export const createPostSchema = z.object({
  businessProfileId: z.string().min(1, 'Business profile is required'),
  headline: z.string().trim().min(2, 'Headline is required').max(200),
  caption: z.string().trim().min(5, 'Caption is required').max(63206),
  hashtags: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .transform((h) => `#${h.replace(/^#+/, '')}`),
    )
    .max(30)
    .default([]),
  cta: z.string().trim().min(2, 'Call-to-action is required').max(250),
  targetPlatforms: z
    .array(z.enum(PLATFORMS))
    .min(1, 'Select at least one target platform'),
  aiGenerationId: z.string().optional().nullable(),
  submitForApproval: z.boolean().optional().default(false),
});

export const updatePostSchema = z.object({
  businessProfileId: z.string().min(1).optional(),
  headline: z.string().trim().min(2).max(200).optional(),
  caption: z.string().trim().min(5).max(63206).optional(),
  hashtags: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .transform((h) => `#${h.replace(/^#+/, '')}`),
    )
    .max(30)
    .optional(),
  cta: z.string().trim().min(2).max(250).optional(),
  targetPlatforms: z.array(z.enum(PLATFORMS)).min(1).optional(),
});

export const approvePostSchema = z.object({
  note: z.string().trim().max(500).optional(),
  confirmClaimsReviewed: z.boolean().optional().default(false),
});

export const rejectPostSchema = z.object({
  reason: z.string().trim().min(3, 'Rejection reason is required').max(1000),
  action: z.enum(['REJECTED', 'CHANGES_REQUESTED']).default('REJECTED'),
});

export const schedulePostSchema = z.object({
  scheduledAt: z.string().datetime({ message: 'scheduledAt must be a valid ISO-8601 UTC timestamp' }),
  simulateFailure: z.boolean().optional().default(false),
});

export const publishNowSchema = z.object({
  simulateFailure: z.boolean().optional().default(false),
});

export const listPostsQuerySchema = z.object({
  search: z.string().trim().optional(),
  platform: z.enum(PLATFORMS).optional(),
  status: z.enum(POST_STATUSES).optional(),
  businessProfileId: z.string().optional(),
  sortBy: z.enum(['createdAt', 'updatedAt', 'scheduledAt']).default('updatedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const listJobsQuerySchema = z.object({
  status: z.enum(PUBLISHING_JOB_STATUSES).optional(),
  platform: z.enum(PLATFORMS).optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const analyticsQuerySchema = z.object({
  range: z.enum(['7d', '30d', '90d', 'all']).default('30d'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type BusinessProfileInput = z.infer<typeof businessProfileSchema>;
export type AIGenerateInput = z.infer<typeof aiGenerateInputSchema>;
export type AIRegenerateInput = z.infer<typeof aiRegenerateInputSchema>;
export type AIStructuredOutput = z.infer<typeof aiStructuredOutputSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
export type ApprovePostInput = z.infer<typeof approvePostSchema>;
export type RejectPostInput = z.infer<typeof rejectPostSchema>;
export type SchedulePostInput = z.infer<typeof schedulePostSchema>;
