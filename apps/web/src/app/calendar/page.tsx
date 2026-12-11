'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
} from 'lucide-react';
import { Platform, PLATFORMS, PostStatus } from '@socialpilot/shared';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Label,
  Select,
  Skeleton,
} from '@/components/ui/primitives';
import { PlatformBadge, PostStatusBadge } from '@/components/ui/status-badge';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface CalendarPost {
  id: string;
  headline: string;
  caption: string;
  targetPlatforms: Platform[];
  status: PostStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  businessProfile: { businessName: string };
}

type CalendarView = 'month' | 'week' | 'day' | 'list';

export default function ContentCalendarPage() {
  const queryClient = useQueryClient();
  const { user, activeWorkspace } = useAuth();
  const isAdmin = activeWorkspace?.role === 'ADMIN';

  const [view, setView] = useState<CalendarView>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [platformFilter, setPlatformFilter] = useState<string>('');
  const [displayTz, setDisplayTz] = useState<'local' | 'UTC'>('local');

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [selectedPostId, setSelectedPostId] = useState('');
  const [scheduleLocalTime, setScheduleLocalTime] = useState(() =>
    format(new Date(Date.now() + 3600_000), "yyyy-MM-dd'T'HH:mm"),
  );
  const [inspectPost, setInspectPost] = useState<CalendarPost | null>(null);

  const postsQuery = useQuery({
    queryKey: ['calendar-posts', activeWorkspace?.id],
    queryFn: () =>
      apiFetch<{ items: CalendarPost[] }>('/posts?limit=100&sortBy=scheduledAt&sortOrder=asc'),
    enabled: Boolean(activeWorkspace),
  });

  const scheduleMutation = useMutation({
    mutationFn: ({ postId, scheduledAtIso }: { postId: string; scheduledAtIso: string }) =>
      apiFetch(`/posts/${postId}/schedule`, {
        method: 'POST',
        body: JSON.stringify({ scheduledAt: scheduledAtIso }),
      }),
    onSuccess: () => {
      toast.success('Post scheduled in UTC & queued in BullMQ');
      setScheduleOpen(false);
      setInspectPost(null);
      void queryClient.invalidateQueries({ queryKey: ['calendar-posts'] });
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      void queryClient.invalidateQueries({ queryKey: ['publishing-jobs'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const cancelMutation = useMutation({
    mutationFn: (postId: string) =>
      apiFetch(`/posts/${postId}/cancel-schedule`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Scheduled post cancelled');
      setInspectPost(null);
      void queryClient.invalidateQueries({ queryKey: ['calendar-posts'] });
      void queryClient.invalidateQueries({ queryKey: ['publishing-jobs'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const allPosts = postsQuery.data?.items ?? [];
  const approvedReady = allPosts.filter((p) => p.status === 'APPROVED');

  const scheduledPosts = useMemo(
    () =>
      allPosts.filter((p) => {
        if (!p.scheduledAt) return false;
        if (!['SCHEDULED', 'QUEUED', 'PROCESSING', 'PUBLISHED'].includes(p.status)) {
          return false;
        }
        if (platformFilter && !p.targetPlatforms.includes(platformFilter as Platform)) {
          return false;
        }
        return true;
      }),
    [allPosts, platformFilter],
  );

  function formatDisplayTime(iso: string) {
    const d = new Date(iso);
    if (displayTz === 'UTC') {
      return `${d.toISOString().slice(11, 16)} UTC`;
    }
    return format(d, 'HH:mm');
  }

  function openScheduleForDay(day: Date) {
    if (!isAdmin) return;
    const defaultDt = new Date(day);
    defaultDt.setHours(10, 0, 0, 0);
    if (defaultDt.getTime() <= Date.now()) {
      defaultDt.setTime(Date.now() + 3600_000);
    }
    setScheduleLocalTime(format(defaultDt, "yyyy-MM-dd'T'HH:mm"));
    setSelectedPostId(approvedReady[0]?.id ?? '');
    setScheduleOpen(true);
  }

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorDate));
    const end = endOfWeek(endOfMonth(cursorDate));
    const days: Date[] = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursorDate]);

  const localTzLabel =
    user?.timezone ||
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'Local');

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Content Calendar</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Timestamps stored in UTC, displayed in{' '}
              <span className="font-mono">
                {displayTz === 'UTC' ? 'UTC' : localTzLabel}
              </span>
              . Only explicitly approved posts can be scheduled.
            </p>
          </div>
          {isAdmin && (
            <Button
              size="sm"
              disabled={approvedReady.length === 0}
              onClick={() => openScheduleForDay(new Date(Date.now() + 86400_000))}
            >
              <Plus className="h-4 w-4" />
              Schedule Approved Post ({approvedReady.length})
            </Button>
          )}
        </div>

        {/* Controls Bar */}
        <Card className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {(['month', 'week', 'day', 'list'] as CalendarView[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                  view === v
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-muted)] text-[var(--text-secondary)]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              aria-label="Previous period"
              onClick={() =>
                setCursorDate((d) =>
                  view === 'month' ? subMonths(d, 1) : addDays(d, view === 'week' ? -7 : -1),
                )
              }
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs font-semibold min-w-[130px] text-center">
              {view === 'day'
                ? format(cursorDate, 'MMM d, yyyy')
                : format(cursorDate, 'MMMM yyyy')}
            </span>
            <Button
              variant="outline"
              size="sm"
              aria-label="Next period"
              onClick={() =>
                setCursorDate((d) =>
                  view === 'month' ? addMonths(d, 1) : addDays(d, view === 'week' ? 7 : 1),
                )
              }
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Select
              aria-label="Filter calendar by platform"
              className="w-36"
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
            <Select
              aria-label="Display timezone"
              className="w-32"
              value={displayTz}
              onChange={(e) => setDisplayTz(e.target.value as 'local' | 'UTC')}
            >
              <option value="local">Local Time</option>
              <option value="UTC">UTC</option>
            </Select>
          </div>
        </Card>

        {postsQuery.isError ? (
          <ErrorState
            message={getErrorMessage(postsQuery.error)}
            onRetry={() => void postsQuery.refetch()}
          />
        ) : postsQuery.isLoading ? (
          <Skeleton className="h-[460px]" />
        ) : view === 'month' ? (
          <Card className="overflow-hidden">
            <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/60">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div
                  key={d}
                  className="px-2 py-2 text-[11px] font-semibold text-center text-[var(--text-secondary)]"
                >
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-subtle)]">
              {monthDays.map((day) => {
                const dayPosts = scheduledPosts.filter(
                  (p) => p.scheduledAt && isSameDay(new Date(p.scheduledAt), day),
                );
                const inMonth = isSameMonth(day, cursorDate);
                return (
                  <div
                    key={day.toISOString()}
                    className={`min-h-[112px] p-2 space-y-1.5 ${
                      inMonth ? 'bg-[var(--bg-surface)]' : 'bg-[var(--bg-muted)]/35 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-mono ${
                          isSameDay(day, new Date())
                            ? 'px-1.5 py-0.5 rounded bg-[var(--accent)] text-white font-bold'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {format(day, 'd')}
                      </span>
                      {isAdmin && approvedReady.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openScheduleForDay(day)}
                          title="Schedule approved post on this date"
                          className="text-[10px] text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          + Schedule
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      {dayPosts.map((post) => (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => {
                            setInspectPost(post);
                            if (post.scheduledAt) {
                              setScheduleLocalTime(
                                format(new Date(post.scheduledAt), "yyyy-MM-dd'T'HH:mm"),
                              );
                            }
                          }}
                          className="w-full text-left px-2 py-1 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90 text-[11px] font-medium truncate cursor-pointer block"
                        >
                          <span className="font-mono mr-1">
                            {formatDisplayTime(post.scheduledAt!)}
                          </span>
                          {post.headline}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        ) : view === 'week' ? (
          <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
            {weekDays.map((day) => {
              const dayPosts = scheduledPosts.filter(
                (p) => p.scheduledAt && isSameDay(new Date(p.scheduledAt), day),
              );
              return (
                <Card key={day.toISOString()} className="p-3 space-y-2.5 min-h-[220px]">
                  <div className="border-b border-[var(--border-subtle)] pb-2">
                    <p className="text-xs font-semibold">{format(day, 'EEE, MMM d')}</p>
                  </div>
                  {dayPosts.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">No scheduled posts</p>
                  ) : (
                    dayPosts.map((post) => (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => setInspectPost(post)}
                        className="w-full text-left p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-muted)] space-y-1 cursor-pointer"
                      >
                        <span className="text-[10px] font-mono text-[var(--accent)]">
                          {formatDisplayTime(post.scheduledAt!)}
                        </span>
                        <p className="text-xs font-medium line-clamp-2">{post.headline}</p>
                      </button>
                    ))
                  )}
                </Card>
              );
            })}
          </div>
        ) : view === 'day' ? (
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold">{format(cursorDate, 'EEEE, MMMM d, yyyy')}</h2>
            {scheduledPosts.filter(
              (p) => p.scheduledAt && isSameDay(new Date(p.scheduledAt), cursorDate),
            ).length === 0 ? (
              <EmptyState
                icon={<CalendarDays className="h-5 w-5" />}
                title="No posts scheduled for this day"
                description="Select an approved post to schedule it for this day."
              />
            ) : (
              scheduledPosts
                .filter((p) => p.scheduledAt && isSameDay(new Date(p.scheduledAt), cursorDate))
                .map((post) => (
                  <div
                    key={post.id}
                    className="rounded-lg border border-[var(--border-subtle)] p-4 flex items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="indigo">
                          <Clock className="h-3 w-3" /> {formatDisplayTime(post.scheduledAt!)}
                        </Badge>
                        <PostStatusBadge status={post.status} />
                        {post.targetPlatforms.map((p) => (
                          <PlatformBadge key={p} platform={p} />
                        ))}
                      </div>
                      <p className="text-sm font-semibold">{post.headline}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setInspectPost(post)}>
                      Manage
                    </Button>
                  </div>
                ))
            )}
          </Card>
        ) : scheduledPosts.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title="No scheduled or published calendar entries"
            description="Approve a post in Approval Center and schedule it to see upcoming slots here."
          />
        ) : (
          <div className="space-y-3">
            {scheduledPosts.map((post) => (
              <Card key={post.id} className="p-4 flex items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono text-[var(--accent)]">
                      {displayTz === 'UTC'
                        ? new Date(post.scheduledAt!).toISOString().replace('T', ' ').slice(0, 16) +
                          ' UTC'
                        : format(new Date(post.scheduledAt!), 'MMM d, yyyy HH:mm')}
                    </span>
                    <PostStatusBadge status={post.status} />
                    {post.targetPlatforms.map((p) => (
                      <PlatformBadge key={p} platform={p} />
                    ))}
                  </div>
                  <p className="text-sm font-semibold truncate">{post.headline}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setInspectPost(post)}>
                  Details
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Schedule Approved Post Modal */}
      <Dialog
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        title="Schedule Approved Post"
        description="Only explicitly approved posts appear below. Timestamps are converted to UTC."
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="cal-post">Approved Post</Label>
            <Select
              id="cal-post"
              value={selectedPostId}
              onChange={(e) => setSelectedPostId(e.target.value)}
            >
              {approvedReady.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.headline} ({p.targetPlatforms.join(', ')})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="cal-time">Date &amp; Time</Label>
            <Input
              id="cal-time"
              type="datetime-local"
              value={scheduleLocalTime}
              onChange={(e) => setScheduleLocalTime(e.target.value)}
            />
            {scheduleLocalTime && !Number.isNaN(new Date(scheduleLocalTime).getTime()) && (
              <p className="text-[11px] font-mono text-[var(--text-muted)] mt-1">
                UTC: {new Date(scheduleLocalTime).toISOString()}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setScheduleOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={scheduleMutation.isPending}
              disabled={!selectedPostId || !scheduleLocalTime}
              onClick={() =>
                scheduleMutation.mutate({
                  postId: selectedPostId,
                  scheduledAtIso: new Date(scheduleLocalTime).toISOString(),
                })
              }
            >
              Confirm Schedule
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Inspect / Reschedule Scheduled Post Modal */}
      <Dialog
        open={Boolean(inspectPost)}
        onClose={() => setInspectPost(null)}
        title={inspectPost?.headline ?? 'Scheduled Post'}
        description="Reschedule, cancel schedule, or open full post detail."
      >
        {inspectPost && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <PostStatusBadge status={inspectPost.status} />
              {inspectPost.targetPlatforms.map((p) => (
                <PlatformBadge key={p} platform={p} />
              ))}
            </div>
            <p className="text-sm text-[var(--text-primary)]">{inspectPost.caption}</p>

            {isAdmin && inspectPost.status === 'SCHEDULED' && (
              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <Label htmlFor="resched-time">Reschedule Time</Label>
                <div className="flex gap-2">
                  <Input
                    id="resched-time"
                    type="datetime-local"
                    value={scheduleLocalTime}
                    onChange={(e) => setScheduleLocalTime(e.target.value)}
                  />
                  <Button
                    size="sm"
                    loading={scheduleMutation.isPending}
                    onClick={() =>
                      scheduleMutation.mutate({
                        postId: inspectPost.id,
                        scheduledAtIso: new Date(scheduleLocalTime).toISOString(),
                      })
                    }
                  >
                    Reschedule
                  </Button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Link href={`/posts/${inspectPost.id}`}>
                <Button variant="outline" size="sm">
                  Open Post Details
                </Button>
              </Link>
              {isAdmin &&
                (inspectPost.status === 'SCHEDULED' || inspectPost.status === 'QUEUED') && (
                  <Button
                    variant="danger"
                    size="sm"
                    loading={cancelMutation.isPending}
                    onClick={() => cancelMutation.mutate(inspectPost.id)}
                  >
                    Cancel Schedule
                  </Button>
                )}
            </div>
          </div>
        )}
      </Dialog>
    </AppShell>
  );
}
