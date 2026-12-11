export const WORKSPACE_ROLES = ['ADMIN', 'EDITOR', 'VIEWER'] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const PLATFORMS = ['FACEBOOK', 'INSTAGRAM'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const CONTENT_TONES = [
  'PROFESSIONAL',
  'FRIENDLY',
  'CONVERSATIONAL',
  'EDUCATIONAL',
  'PROMOTIONAL',
  'HUMOROUS',
  'INSPIRATIONAL',
  'FORMAL',
] as const;
export type ContentTone = (typeof CONTENT_TONES)[number];

export const CONTENT_OBJECTIVES = [
  'BRAND_AWARENESS',
  'PRODUCT_PROMOTION',
  'ENGAGEMENT',
  'LEAD_GENERATION',
  'EDUCATIONAL',
  'ANNOUNCEMENT',
] as const;
export type ContentObjective = (typeof CONTENT_OBJECTIVES)[number];

export const DESIRED_LENGTHS = ['SHORT', 'MEDIUM', 'LONG'] as const;
export type DesiredLength = (typeof DESIRED_LENGTHS)[number];

export const POST_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'SCHEDULED',
  'QUEUED',
  'PROCESSING',
  'PUBLISHED',
  'FAILED',
  'CANCELLED',
] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const APPROVAL_ACTIONS = [
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'CHANGES_REQUESTED',
  'APPROVAL_INVALIDATED',
] as const;
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number];

export const PUBLISHING_JOB_STATUSES = [
  'SCHEDULED',
  'QUEUED',
  'PROCESSING',
  'PUBLISHED',
  'FAILED',
  'CANCELLED',
] as const;
export type PublishingJobStatus = (typeof PUBLISHING_JOB_STATUSES)[number];

export const PUBLISHING_QUEUE_NAME = 'publishing-jobs';

export const PLATFORM_LIMITS: Record<
  Platform,
  { maxCaptionChars: number; recommendedHashtags: number; maxHashtags: number; label: string }
> = {
  FACEBOOK: {
    maxCaptionChars: 63206,
    recommendedHashtags: 5,
    maxHashtags: 15,
    label: 'Facebook',
  },
  INSTAGRAM: {
    maxCaptionChars: 2200,
    recommendedHashtags: 10,
    maxHashtags: 30,
    label: 'Instagram',
  },
};
