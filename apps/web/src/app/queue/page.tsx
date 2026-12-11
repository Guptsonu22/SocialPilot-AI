'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format } from 'date-fns';
import {
  RotateCw,
  Ban,
  Eye,
  Info,
  ListChecks,
  RefreshCw,
} from 'lucide-react';
import {
  Platform,
  PLATFORMS,
  PUBLISHING_JOB_STATUSES,
  PublishingJobStatus,
} from '@socialpilot/shared';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Select,
  Skeleton,
} from '@/components/ui/primitives';
import { JobStatusBadge, PlatformBadge } from '@/components/ui/status-badge';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface PublishingAttemptLog {
  id: string;
  attemptNumber: number;
  status: string;
  provider: string;
  isMock: boolean;
  externalPostId: string | null;
  durationMs: number;
  errorMessage: string | null;
  createdAt: string;
}

interface PublishingJobItem {
  id: string;
  postId: string;
  platform: Platform;
  idempotencyKey: string;
  status: PublishingJobStatus;
  scheduledAt: string;
  attempts: number;
  maxAttempts: number;
  lastAttemptAt: string | null;
  completedAt: string | null;
  externalPostId: string | null;
  isMock: boolean;
  lastError: string | null;
  post: {
    id: string;
    headline: string;
    caption: string;
    businessProfile: { businessName: string };
  };
  attemptsLog: PublishingAttemptLog[];
}

interface JobsResponse {
  items: PublishingJobItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export default function PublishingQueuePage() {
  const queryClient = useQueryClient();
  const { activeWorkspace } = useAuth();
  const isAdmin = activeWorkspace?.role === 'ADMIN';

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [platformFilter, setPlatformFilter] = useState<string>('');
  const [inspectJob, setInspectJob] = useState<PublishingJobItem | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['publishing-jobs', activeWorkspace?.id, statusFilter, platformFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (platformFilter) params.set('platform', platformFilter);
      params.set('limit', '50');
      return apiFetch<JobsResponse>(`/publishing/jobs?${params.toString()}`);
    },
    enabled: Boolean(activeWorkspace),
    refetchInterval: 5_000,
  });

  const retryMutation = useMutation({
    mutationFn: (jobId: string) =>
      apiFetch(`/publishing/jobs/${jobId}/retry`, {
        method: 'POST',
        body: JSON.stringify({ simulateFailure: false }),
      }),
    onSuccess: () => {
      toast.success('Job re-queued in BullMQ for retry');
      void queryClient.invalidateQueries({ queryKey: ['publishing-jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics-overview'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const cancelMutation = useMutation({
    mutationFn: (jobId: string) =>
      apiFetch(`/publishing/jobs/${jobId}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Publishing job cancelled');
      void queryClient.invalidateQueries({ queryKey: ['publishing-jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Publishing Queue</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Live Redis BullMQ job monitor with idempotency keys, exponential backoff retries,
              and attempt audit logs.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void jobsQuery.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Queue
          </Button>
        </div>

        <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/10 px-4 py-3 text-xs flex items-center gap-2 text-indigo-950 dark:text-indigo-200">
          <Info className="h-4 w-4 text-[var(--accent)] shrink-0" />
          <span>
            <strong>MockPublishingProvider Active:</strong> Jobs execute in a real BullMQ worker
            against PostgreSQL &amp; Redis, but external platform delivery is simulated.
          </span>
        </div>

        {/* Status Tabs & Platform Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setStatusFilter('')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                statusFilter === ''
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              All
            </button>
            {PUBLISHING_JOB_STATUSES.filter((s) => s !== 'CANCELLED').map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <Select
            aria-label="Filter queue by platform"
            className="w-40"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
          >
            <option value="">All Platforms</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
        </div>

        {jobsQuery.isError ? (
          <ErrorState
            message={getErrorMessage(jobsQuery.error)}
            onRetry={() => void jobsQuery.refetch()}
          />
        ) : jobsQuery.isLoading || !jobsQuery.data ? (
          <div className="space-y-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        ) : (jobsQuery.data?.items ?? []).length === 0 ? (
          <EmptyState
            icon={<ListChecks className="h-5 w-5" />}
            title="No publishing jobs in this view"
            description="Schedule or trigger Publish Now on an approved post to watch BullMQ jobs process here."
          />
        ) : (
          <div className="space-y-3">
            {jobsQuery.data!.items.map((job) => (
              <Card key={job.id} data-testid="publishing-job-card" className="p-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1.5 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/posts/${job.postId}`}
                        className="text-sm font-semibold hover:text-[var(--accent)]"
                      >
                        {job.post.headline}
                      </Link>
                      <PlatformBadge platform={job.platform} />
                      <JobStatusBadge status={job.status} />
                      {job.isMock && <Badge variant="neutral">Mock Simulation</Badge>}
                    </div>

                    <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-3 flex-wrap">
                      <span>Brand: {job.post.businessProfile.businessName}</span>
                      <span>
                        Scheduled: {format(new Date(job.scheduledAt), 'MMM d, HH:mm:ss')}
                      </span>
                      <span className="font-mono">
                        Attempts: {job.attempts}/{job.maxAttempts}
                      </span>
                      {job.lastAttemptAt && (
                        <span>
                          Last Attempt: {format(new Date(job.lastAttemptAt), 'MMM d, HH:mm:ss')}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                      Key: {job.idempotencyKey}
                      {job.externalPostId ? ` · Mock ID: ${job.externalPostId}` : ''}
                    </p>

                    {job.lastError && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        Error: {job.lastError}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setInspectJob(job)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Details
                    </Button>
                    {isAdmin && job.status === 'FAILED' && (
                      <Button
                        size="sm"
                        loading={retryMutation.isPending}
                        onClick={() => retryMutation.mutate(job.id)}
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        Retry
                      </Button>
                    )}
                    {isAdmin && (job.status === 'QUEUED' || job.status === 'SCHEDULED') && (
                      <Button
                        variant="danger"
                        size="sm"
                        loading={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(job.id)}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(inspectJob)}
        onClose={() => setInspectJob(null)}
        title="Publishing Job Details"
        description="Idempotency metadata and per-attempt worker execution log"
        maxWidthClass="max-w-xl"
      >
        {inspectJob && (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg bg-[var(--bg-muted)] p-3 space-y-1.5 font-mono">
              <p>Job ID: {inspectJob.id}</p>
              <p>Idempotency Key: {inspectJob.idempotencyKey}</p>
              <p>Platform: {inspectJob.platform}</p>
              <p>Mock External ID: {inspectJob.externalPostId ?? 'None'}</p>
            </div>

            <div className="space-y-2">
              <p className="font-semibold">Attempt Log ({inspectJob.attemptsLog.length})</p>
              {inspectJob.attemptsLog.length === 0 ? (
                <p className="text-[var(--text-muted)]">No worker attempts executed yet.</p>
              ) : (
                inspectJob.attemptsLog.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-lg border border-[var(--border-subtle)] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        Attempt #{att.attemptNumber} · {att.provider}
                      </span>
                      <Badge variant={att.status === 'SUCCESS' ? 'emerald' : 'rose'}>
                        {att.status} ({att.durationMs}ms)
                      </Badge>
                    </div>
                    {att.externalPostId && (
                      <p className="font-mono text-teal-700 dark:text-teal-300">
                        External ID: {att.externalPostId}
                      </p>
                    )}
                    {att.errorMessage && (
                      <p className="text-rose-600 dark:text-rose-400">{att.errorMessage}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Dialog>
    </AppShell>
  );
}
