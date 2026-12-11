'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { History, Info, Search } from 'lucide-react';
import { Platform, PLATFORMS, PublishingJobStatus } from '@socialpilot/shared';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
} from '@/components/ui/primitives';
import { JobStatusBadge, PlatformBadge } from '@/components/ui/status-badge';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface HistoryResponse {
  items: Array<{
    id: string;
    postId: string;
    platform: Platform;
    status: PublishingJobStatus;
    externalPostId: string | null;
    isMock: boolean;
    attempts: number;
    completedAt: string | null;
    updatedAt: string;
    lastError: string | null;
    post: {
      id: string;
      headline: string;
      businessProfile: { businessName: string };
    };
  }>;
  pagination: { page: number; total: number; totalPages: number };
  simulationNotice: string;
}

export default function PublishingHistoryPage() {
  const { activeWorkspace } = useAuth();
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const historyQuery = useQuery({
    queryKey: ['publishing-history', activeWorkspace?.id, search, platform, status, page],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (platform) params.set('platform', platform);
      if (status) params.set('status', status);
      params.set('page', String(page));
      params.set('limit', '15');
      return apiFetch<HistoryResponse>(`/publishing/history?${params.toString()}`);
    },
    enabled: Boolean(activeWorkspace),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Publishing History</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Historical record of completed, failed, and cancelled mock publishing executions.
          </p>
        </div>

        <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/10 px-4 py-3 text-xs flex items-center gap-2 text-indigo-950 dark:text-indigo-200">
          <Info className="h-4 w-4 text-[var(--accent)] shrink-0" />
          <span>
            {historyQuery.data?.simulationNotice ??
              'All published entries reflect MockPublishingProvider simulations rather than live Meta Graph posts.'}
          </span>
        </div>

        <Card className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-9"
              placeholder="Search post title..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            aria-label="Filter history by platform"
            value={platform}
            onChange={(e) => {
              setPlatform(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Platforms</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter history by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Outcomes (Published / Failed / Cancelled)</option>
            <option value="PUBLISHED">Published (Mock)</option>
            <option value="FAILED">Failed</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
        </Card>

        {historyQuery.isError ? (
          <ErrorState
            message={getErrorMessage(historyQuery.error)}
            onRetry={() => void historyQuery.refetch()}
          />
        ) : historyQuery.isLoading || !historyQuery.data ? (
          <Skeleton className="h-64" />
        ) : (historyQuery.data?.items ?? []).length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="No publishing history records match"
            description="Completed or failed MockPublishingProvider jobs will appear here with timestamps and external mock IDs."
          />
        ) : (
          <div className="space-y-3">
            {historyQuery.data!.items.map((item) => (
              <Card key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      href={`/posts/${item.postId}`}
                      className="text-sm font-semibold hover:text-[var(--accent)]"
                    >
                      {item.post.headline}
                    </Link>
                    <PlatformBadge platform={item.platform} />
                    <JobStatusBadge status={item.status} />
                    {item.isMock && <Badge variant="neutral">Simulated</Badge>}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Brand: {item.post.businessProfile.businessName} · Attempts: {item.attempts} ·{' '}
                    {format(
                      new Date(item.completedAt ?? item.updatedAt),
                      'MMM d, yyyy HH:mm:ss',
                    )}
                  </p>
                  {item.externalPostId && (
                    <p className="text-[11px] font-mono text-teal-700 dark:text-teal-300">
                      Mock External ID: {item.externalPostId}
                    </p>
                  )}
                  {item.lastError && (
                    <p className="text-xs text-rose-600 dark:text-rose-400">{item.lastError}</p>
                  )}
                </div>
                <Link href={`/posts/${item.postId}`}>
                  <Button variant="outline" size="sm">
                    View Post
                  </Button>
                </Link>
              </Card>
            ))}

            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-2">
              <span>
                Page {historyQuery.data!.pagination.page} of{' '}
                {historyQuery.data!.pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= historyQuery.data!.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
