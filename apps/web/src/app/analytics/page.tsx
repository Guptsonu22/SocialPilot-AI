'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Info } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Select,
  Skeleton,
} from '@/components/ui/primitives';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function AnalyticsPage() {
  const { activeWorkspace } = useAuth();
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');

  const overviewQuery = useQuery({
    queryKey: ['analytics-overview', activeWorkspace?.id, range],
    queryFn: () =>
      apiFetch<{
        metrics: {
          totalPosts: number;
          approvedPosts: number;
          publishedPosts: number;
          failedJobs: number;
          successRate: number;
        };
      }>(`/analytics/overview?range=${range}`),
    enabled: Boolean(activeWorkspace),
    staleTime: 0,
  });

  const publishingQuery = useQuery({
    queryKey: ['analytics-publishing', activeWorkspace?.id, range],
    queryFn: () =>
      apiFetch<{
        timeline: Array<{
          date: string;
          published: number;
          failed: number;
          scheduled: number;
          simulatedReach: number;
          simulatedEngagements: number;
        }>;
        statusDistribution: Array<{ status: string; count: number }>;
        simulatedEngagementNotice: string;
      }>(`/analytics/publishing?range=${range}`),
    enabled: Boolean(activeWorkspace),
    staleTime: 0,
  });

  const platformsQuery = useQuery({
    queryKey: ['analytics-platforms', activeWorkspace?.id, range],
    queryFn: () =>
      apiFetch<{
        platforms: Array<{
          platform: string;
          targetedPosts: number;
          totalJobs: number;
          published: number;
          failed: number;
          successRate: number;
        }>;
      }>(`/analytics/platforms?range=${range}`),
    enabled: Boolean(activeWorkspace),
    staleTime: 0,
  });

  const isLoading =
    overviewQuery.isLoading ||
    publishingQuery.isLoading ||
    platformsQuery.isLoading ||
    !overviewQuery.data ||
    !publishingQuery.data ||
    !platformsQuery.data;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Analytics</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Operational publishing metrics queried from PostgreSQL plus clearly labelled
              simulated engagement previews.
            </p>
          </div>
          <Select
            aria-label="Analytics date range"
            className="w-40"
            value={range}
            onChange={(e) => setRange(e.target.value as '7d' | '30d' | '90d' | 'all')}
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="all">All time</option>
          </Select>
        </div>

        {overviewQuery.isError ? (
          <ErrorState
            message={getErrorMessage(overviewQuery.error)}
            onRetry={() => void overviewQuery.refetch()}
          />
        ) : isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-28" />
            <Skeleton className="h-80" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { label: 'Posts Created', value: overviewQuery.data!.metrics.totalPosts },
                { label: 'Approved Posts', value: overviewQuery.data!.metrics.approvedPosts },
                {
                  label: 'Published (Mock)',
                  value: overviewQuery.data!.metrics.publishedPosts,
                },
                { label: 'Failed Jobs', value: overviewQuery.data!.metrics.failedJobs },
                {
                  label: 'Success Rate',
                  value: `${overviewQuery.data!.metrics.successRate}%`,
                },
              ].map((kpi) => (
                <Card key={kpi.label} className="p-4">
                  <p className="text-xs text-[var(--text-secondary)]">{kpi.label}</p>
                  <p className="text-2xl font-bold font-mono mt-1.5">{kpi.value}</p>
                </Card>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Daily Publishing Activity</CardTitle>
                  <CardDescription>Real job completions and failures by day</CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  {(publishingQuery.data?.timeline ?? []).length === 0 ? (
                    <EmptyState
                      title="No job data in selected range"
                      description="Run a mock publish or expand your date range."
                    />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={publishingQuery.data!.timeline}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="published"
                          name="Published (Mock)"
                          stroke="#0d9488"
                          strokeWidth={2}
                        />
                        <Line
                          type="monotone"
                          dataKey="failed"
                          name="Failed"
                          stroke="#e11d48"
                          strokeWidth={2}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Posts &amp; Jobs by Platform</CardTitle>
                  <CardDescription>Facebook vs Instagram operational breakdown</CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={platformsQuery.data?.platforms ?? []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                      <XAxis dataKey="platform" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="targetedPosts" name="Targeted Posts" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="published" name="Published (Mock)" fill="#0d9488" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="failed" name="Failed" fill="#e11d48" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            {/* Clearly separated Simulated Engagement Section */}
            <Card className="border-amber-200 dark:border-amber-500/30">
              <CardHeader>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <CardTitle>Simulated Engagement Analytics (Mock Preview)</CardTitle>
                    <CardDescription>
                      {publishingQuery.data?.simulatedEngagementNotice}
                    </CardDescription>
                  </div>
                  <Badge variant="amber">Simulated Data Only</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 text-xs flex items-center gap-2 text-amber-950 dark:text-amber-200">
                  <Info className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    These engagement estimates are synthetic placeholders derived from completed
                    mock publishing jobs and do not reflect live Facebook or Instagram Insights.
                  </span>
                </div>
                <div className="h-60">
                  {(publishingQuery.data?.timeline ?? []).length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No mock published posts in this range.
                    </p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={publishingQuery.data!.timeline}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar
                          dataKey="simulatedReach"
                          name="Simulated Reach"
                          fill="#6366f1"
                          radius={[6, 6, 0, 0]}
                        />
                        <Bar
                          dataKey="simulatedEngagements"
                          name="Simulated Engagements"
                          fill="#a855f7"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
