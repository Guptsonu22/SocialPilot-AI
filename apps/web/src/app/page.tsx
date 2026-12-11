'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  FileText,
  Send,
  CalendarClock,
  AlertOctagon,
  Wand2,
  CheckSquare,
  Info,
  Sparkles,
} from 'lucide-react';
import { PostStatus } from '@socialpilot/shared';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/components/ui/primitives';
import { PostStatusBadge } from '@/components/ui/status-badge';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface OverviewResponse {
  metrics: {
    totalPosts: number;
    approvedPosts: number;
    publishedPosts: number;
    scheduledPosts: number;
    pendingApprovalPosts: number;
    failedJobs: number;
    publishedJobs: number;
    successRate: number;
  };
  recentActivity: {
    recentPosts: Array<{
      id: string;
      headline: string;
      status: PostStatus;
      updatedAt: string;
      targetPlatforms: string[];
    }>;
    recentApprovals: Array<{
      id: string;
      action: string;
      reason: string | null;
      createdAt: string;
      user: { name: string };
      post: { id: string; headline: string };
    }>;
    recentJobs: Array<{
      id: string;
      platform: string;
      status: string;
      externalPostId: string | null;
      lastError: string | null;
      updatedAt: string;
      post: { id: string; headline: string };
    }>;
    recentGenerations: Array<{
      id: string;
      headline: string;
      platform: string;
      isDemoMode: boolean;
      createdAt: string;
      businessProfile: { businessName: string };
    }>;
  };
  dataSourceNotice: string;
}

interface PublishingSeriesResponse {
  timeline: Array<{
    date: string;
    published: number;
    failed: number;
    scheduled: number;
    simulatedReach: number;
    simulatedEngagements: number;
  }>;
  simulatedEngagementNotice: string;
}

interface PlatformBreakdownResponse {
  platforms: Array<{
    platform: string;
    targetedPosts: number;
    published: number;
    failed: number;
    scheduled: number;
    successRate: number;
  }>;
}

const PIE_COLORS = ['#0d9488', '#e11d48'];

export default function DashboardPage() {
  const { activeWorkspace } = useAuth();

  const overviewQuery = useQuery({
    queryKey: ['analytics-overview', activeWorkspace?.id],
    queryFn: () => apiFetch<OverviewResponse>('/analytics/overview?range=30d'),
    enabled: Boolean(activeWorkspace),
    staleTime: 0,
    refetchInterval: 5_000,
  });

  const seriesQuery = useQuery({
    queryKey: ['analytics-publishing', activeWorkspace?.id],
    queryFn: () => apiFetch<PublishingSeriesResponse>('/analytics/publishing?range=30d'),
    enabled: Boolean(activeWorkspace),
    staleTime: 0,
    refetchInterval: 5_000,
  });

  const platformsQuery = useQuery({
    queryKey: ['analytics-platforms', activeWorkspace?.id],
    queryFn: () => apiFetch<PlatformBreakdownResponse>('/analytics/platforms?range=30d'),
    enabled: Boolean(activeWorkspace),
    staleTime: 0,
    refetchInterval: 5_000,
  });

  const aiStatusQuery = useQuery({
    queryKey: ['ai-status'],
    queryFn: () =>
      apiFetch<{ activeProvider: string; isDemoMode: boolean; reason: string }>('/ai/status'),
    enabled: Boolean(activeWorkspace),
  });

  const isLoading =
    overviewQuery.isLoading ||
    seriesQuery.isLoading ||
    platformsQuery.isLoading ||
    !overviewQuery.data ||
    !seriesQuery.data ||
    !platformsQuery.data;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Workspace Dashboard</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Operational publishing telemetry and content governance for{' '}
              <span className="font-semibold text-[var(--text-primary)]">
                {activeWorkspace?.name}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Link href="/studio">
              <Button size="sm">
                <Wand2 className="h-3.5 w-3.5" />
                Open AI Studio
              </Button>
            </Link>
            <Link href="/approvals">
              <Button variant="outline" size="sm">
                <CheckSquare className="h-3.5 w-3.5" />
                Approval Queue ({overviewQuery.data?.metrics.pendingApprovalPosts ?? 0})
              </Button>
            </Link>
          </div>
        </div>

        {/* Truthfulness & Mode Banner */}
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start sm:items-center gap-2 text-indigo-950 dark:text-indigo-200">
            <Info className="h-4 w-4 text-[var(--accent)] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>Operational Integrity:</strong> Counts &amp; job charts reflect live PostgreSQL
              and BullMQ state. Publishing uses <strong>MockPublishingProvider</strong> (simulation).
              {aiStatusQuery.data?.isDemoMode ? ' AI Studio is running in labelled Demo Fallback Mode.' : ''}
            </span>
          </div>
          {aiStatusQuery.data?.isDemoMode && (
            <Badge variant="amber">Demo AI Mode Active</Badge>
          )}
        </div>

        {overviewQuery.isError ? (
          <ErrorState
            message={getErrorMessage(overviewQuery.error)}
            onRetry={() => void overviewQuery.refetch()}
          />
        ) : isLoading ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Skeleton className="h-72" />
              <Skeleton className="h-72" />
            </div>
          </div>
        ) : (
          <>
            {/* 4 Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Total Posts
                    </span>
                    <FileText className="h-4 w-4 text-[var(--accent)]" />
                  </div>
                  <p className="text-2xl font-bold mt-2 font-mono">
                    {overviewQuery.data!.metrics.totalPosts}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    {overviewQuery.data!.metrics.pendingApprovalPosts} pending review
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Published Posts (Mock)
                    </span>
                    <Send className="h-4 w-4 text-teal-600" />
                  </div>
                  <p className="text-2xl font-bold mt-2 font-mono">
                    {overviewQuery.data!.metrics.publishedPosts}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    {overviewQuery.data!.metrics.publishedJobs} mock platform job(s)
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Scheduled Posts
                    </span>
                    <CalendarClock className="h-4 w-4 text-indigo-600" />
                  </div>
                  <p className="text-2xl font-bold mt-2 font-mono">
                    {overviewQuery.data!.metrics.scheduledPosts}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    Queued in Redis BullMQ
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Failed Jobs
                    </span>
                    <AlertOctagon className="h-4 w-4 text-rose-600" />
                  </div>
                  <p className="text-2xl font-bold mt-2 font-mono">
                    {overviewQuery.data!.metrics.failedJobs}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    {overviewQuery.data!.metrics.successRate}% publishing success rate
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* 4 Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Chart 1: Publishing activity over time */}
              <Card>
                <CardHeader>
                  <CardTitle>Publishing Activity Over Time</CardTitle>
                  <CardDescription>
                    Real PostgreSQL job outcomes (last 30 days, mock provider)
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  {(seriesQuery.data?.timeline ?? []).length === 0 ? (
                    <EmptyState
                      title="No publishing activity yet"
                      description="Schedule or mock-publish an approved post to plot daily activity."
                    />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={seriesQuery.data?.timeline}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="published"
                          name="Mock Published"
                          stroke="#0d9488"
                          fill="#0d9488"
                          fillOpacity={0.2}
                        />
                        <Area
                          type="monotone"
                          dataKey="failed"
                          name="Failed Jobs"
                          stroke="#e11d48"
                          fill="#e11d48"
                          fillOpacity={0.18}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              {/* Chart 2: Platform distribution */}
              <Card>
                <CardHeader>
                  <CardTitle>Platform Distribution</CardTitle>
                  <CardDescription>
                    Targeted posts and mock-published jobs by platform
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={platformsQuery.data?.platforms ?? []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                      <XAxis dataKey="platform" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="targetedPosts" name="Targeted Posts" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="published" name="Mock Published" fill="#0d9488" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="failed" name="Failed" fill="#e11d48" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              {/* Chart 3: Publishing success rate */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle>Publishing Success Rate</CardTitle>
                      <CardDescription>
                        Completed vs failed worker execution attempts
                      </CardDescription>
                    </div>
                    <Badge variant="emerald">
                      {overviewQuery.data!.metrics.successRate}% Success
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="h-64 flex items-center justify-center">
                  {overviewQuery.data!.metrics.publishedJobs +
                    overviewQuery.data!.metrics.failedJobs ===
                  0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No completed or failed publishing jobs recorded yet.
                    </p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            {
                              name: 'Published (Mock)',
                              value: overviewQuery.data!.metrics.publishedJobs,
                            },
                            {
                              name: 'Failed',
                              value: overviewQuery.data!.metrics.failedJobs,
                            },
                          ]}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={85}
                          paddingAngle={3}
                        >
                          {PIE_COLORS.map((color, idx) => (
                            <Cell key={idx} fill={color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              {/* Chart 4: Content Performance (Explicitly Simulated Preview) */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <CardTitle>Content Performance (Simulated)</CardTitle>
                      <CardDescription>
                        Illustrative engagement model derived from mock publications
                      </CardDescription>
                    </div>
                    <Badge variant="amber">Simulated Metrics</Badge>
                  </div>
                </CardHeader>
                <CardContent className="h-64">
                  {(seriesQuery.data?.timeline ?? []).length === 0 ? (
                    <EmptyState
                      title="No simulated performance yet"
                      description="Complete a mock publishing job to preview simulated reach estimates."
                    />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={seriesQuery.data?.timeline}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar
                          dataKey="simulatedReach"
                          name="Simulated Reach (Mock)"
                          fill="#6366f1"
                          radius={[6, 6, 0, 0]}
                        />
                        <Bar
                          dataKey="simulatedEngagements"
                          name="Simulated Engagements (Mock)"
                          fill="#8b5cf6"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Recent Activity Grids */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Latest Generated & Posts */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Latest Generated Content</CardTitle>
                    <CardDescription>Recent AI Studio outputs &amp; drafts</CardDescription>
                  </div>
                  <Link href="/studio" className="text-xs text-[var(--accent)] hover:underline">
                    Studio
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {overviewQuery.data!.recentActivity.recentGenerations.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] py-4">
                      No AI generations recorded yet.
                    </p>
                  ) : (
                    overviewQuery.data!.recentActivity.recentGenerations.map((g) => (
                      <div
                        key={g.id}
                        className="rounded-lg border border-[var(--border-subtle)] p-3 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{g.headline}</p>
                          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                            {g.businessProfile.businessName} · {g.platform} ·{' '}
                            {formatDistanceToNow(new Date(g.createdAt), { addSuffix: true })}
                          </p>
                        </div>
                        <Badge variant={g.isDemoMode ? 'amber' : 'indigo'}>
                          {g.isDemoMode ? 'Demo AI' : 'Live AI'}
                        </Badge>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {/* Approval Updates & Publishing Activity */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Approval &amp; Publishing Activity</CardTitle>
                    <CardDescription>Audit updates, worker completions, and failures</CardDescription>
                  </div>
                  <Link href="/queue" className="text-xs text-[var(--accent)] hover:underline">
                    View Queue
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {overviewQuery.data!.recentActivity.recentApprovals.slice(0, 3).map((a) => (
                    <Link
                      key={a.id}
                      href={`/posts/${a.post.id}`}
                      className="block rounded-lg border border-[var(--border-subtle)] p-3 hover:bg-[var(--bg-muted)]/60 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{a.post.headline}</span>
                        <Badge
                          variant={
                            a.action === 'APPROVED'
                              ? 'emerald'
                              : a.action === 'REJECTED' || a.action === 'APPROVAL_INVALIDATED'
                                ? 'rose'
                                : 'amber'
                          }
                        >
                          {a.action}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        By {a.user.name}{' '}
                        {formatDistanceToNow(new Date(a.createdAt), { addSuffix: true })}
                      </p>
                    </Link>
                  ))}

                  {overviewQuery.data!.recentActivity.recentJobs.slice(0, 3).map((job) => (
                    <Link
                      key={job.id}
                      href="/queue"
                      className="block rounded-lg border border-[var(--border-subtle)] p-3 hover:bg-[var(--bg-muted)]/60 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">
                          {job.platform}: {job.post.headline}
                        </span>
                        <PostStatusBadge status={job.status as PostStatus} />
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
                        {job.lastError
                          ? job.lastError
                          : job.externalPostId
                            ? `Mock ID: ${job.externalPostId}`
                            : 'Queued for worker execution'}
                      </p>
                    </Link>
                  ))}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
