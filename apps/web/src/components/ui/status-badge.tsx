'use client';

import React from 'react';
import { Platform, PostStatus, PublishingJobStatus } from '@socialpilot/shared';
import { Badge, BadgeProps } from './primitives';

const POST_STATUS_MAP: Record<PostStatus, { label: string; variant: BadgeProps['variant'] }> = {
  DRAFT: { label: 'Draft', variant: 'neutral' },
  PENDING_APPROVAL: { label: 'Pending Approval', variant: 'amber' },
  APPROVED: { label: 'Approved', variant: 'emerald' },
  REJECTED: { label: 'Rejected', variant: 'rose' },
  SCHEDULED: { label: 'Scheduled', variant: 'indigo' },
  QUEUED: { label: 'Queued', variant: 'indigo' },
  PROCESSING: { label: 'Processing', variant: 'violet' },
  PUBLISHED: { label: 'Published (Mock)', variant: 'teal' },
  FAILED: { label: 'Failed', variant: 'rose' },
  CANCELLED: { label: 'Cancelled', variant: 'neutral' },
};

const JOB_STATUS_MAP: Record<
  PublishingJobStatus,
  { label: string; variant: BadgeProps['variant'] }
> = {
  SCHEDULED: { label: 'Scheduled', variant: 'indigo' },
  QUEUED: { label: 'Queued', variant: 'indigo' },
  PROCESSING: { label: 'Processing', variant: 'violet' },
  PUBLISHED: { label: 'Published (Mock)', variant: 'teal' },
  FAILED: { label: 'Failed', variant: 'rose' },
  CANCELLED: { label: 'Cancelled', variant: 'neutral' },
};

export function PostStatusBadge({ status }: { status: PostStatus }) {
  const cfg = POST_STATUS_MAP[status] ?? { label: status, variant: 'neutral' };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function JobStatusBadge({ status }: { status: PublishingJobStatus }) {
  const cfg = JOB_STATUS_MAP[status] ?? { label: status, variant: 'neutral' };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function PlatformBadge({ platform }: { platform: Platform }) {
  if (platform === 'FACEBOOK') {
    return <Badge variant="indigo">Facebook</Badge>;
  }
  return <Badge variant="violet">Instagram</Badge>;
}
