import { Platform, PostStatus } from './enums';

export const ALLOWED_POST_TRANSITIONS: Record<PostStatus, readonly PostStatus[]> = {
  DRAFT: ['PENDING_APPROVAL', 'CANCELLED'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'DRAFT'],
  APPROVED: ['SCHEDULED', 'QUEUED', 'DRAFT', 'CANCELLED'],
  REJECTED: ['PENDING_APPROVAL', 'DRAFT', 'CANCELLED'],
  SCHEDULED: ['QUEUED', 'DRAFT', 'CANCELLED', 'APPROVED'],
  QUEUED: ['PROCESSING', 'CANCELLED', 'FAILED'],
  PROCESSING: ['PUBLISHED', 'FAILED'],
  PUBLISHED: [],
  FAILED: ['QUEUED', 'DRAFT', 'CANCELLED'],
  CANCELLED: ['DRAFT'],
};

export function canTransitionPostStatus(from: PostStatus, to: PostStatus): boolean {
  if (from === to) return true;
  return ALLOWED_POST_TRANSITIONS[from].includes(to);
}

export function isEditablePostStatus(status: PostStatus): boolean {
  return status !== 'PUBLISHED' && status !== 'PROCESSING' && status !== 'QUEUED';
}

export function isPublishablePostStatus(status: PostStatus): boolean {
  return (
    status === 'APPROVED' ||
    status === 'SCHEDULED' ||
    status === 'QUEUED' ||
    status === 'PROCESSING'
  );
}

export interface CanonicalPostHashInput {
  businessProfileId: string;
  headline: string;
  caption: string;
  hashtags: string[];
  cta: string;
  targetPlatforms: Platform[];
}

export function buildCanonicalPostContentString(input: CanonicalPostHashInput): string {
  const normalized = {
    businessProfileId: input.businessProfileId,
    headline: input.headline.trim(),
    caption: input.caption.trim(),
    hashtags: [...input.hashtags].map((h) => h.trim().toLowerCase()).sort(),
    cta: input.cta.trim(),
    targetPlatforms: [...input.targetPlatforms].sort(),
  };
  return JSON.stringify(normalized);
}
