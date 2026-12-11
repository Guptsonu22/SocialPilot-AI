'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format } from 'date-fns';
import {
  ArrowLeft,
  Save,
  Send,
  CheckCircle,
  XCircle,
  CalendarClock,
  Rocket,
  Ban,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import {
  ClaimWarning,
  Platform,
  PLATFORMS,
  PostStatus,
  PublishingJobStatus,
  validateContentClaims,
} from '@socialpilot/shared';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  ErrorState,
  Input,
  Label,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';
import {
  JobStatusBadge,
  PlatformBadge,
  PostStatusBadge,
} from '@/components/ui/status-badge';
import { ClaimWarningsPanel } from '@/components/ui/claim-warnings-panel';
import { SocialPostPreview } from '@/components/ui/social-preview';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface PostDetailResponse {
  post: {
    id: string;
    businessProfileId: string;
    headline: string;
    caption: string;
    hashtags: string[];
    cta: string;
    targetPlatforms: Platform[];
    status: PostStatus;
    scheduledAt: string | null;
    publishedAt: string | null;
    approvedAt: string | null;
    approvedContentHash: string | null;
    rejectionReason: string | null;
    claimWarnings: ClaimWarning[];
    claimsReviewed: boolean;
    businessProfile: {
      id: string;
      businessName: string;
      description: string;
      productsAndServices: string;
      approvedFacts: string[];
      prohibitedClaims: string[];
    };
    createdBy: { id: string; name: string; email: string };
    approvedBy: { id: string; name: string; email: string } | null;
    versions: Array<{
      id: string;
      versionNumber: number;
      changeSummary: string | null;
      createdAt: string;
      editedBy: { name: string };
    }>;
    approvalHistory: Array<{
      id: string;
      action: string;
      previousStatus: string;
      newStatus: string;
      reason: string | null;
      createdAt: string;
      user: { name: string };
    }>;
    publishingJobs: Array<{
      id: string;
      platform: Platform;
      status: PublishingJobStatus;
      idempotencyKey: string;
      attempts: number;
      maxAttempts: number;
      externalPostId: string | null;
      lastError: string | null;
      scheduledAt: string;
      completedAt: string | null;
    }>;
  };
  claimDisclaimer: string;
}

export default function PostDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeWorkspace } = useAuth();

  const isAdmin = activeWorkspace?.role === 'ADMIN';
  const canAuthor = activeWorkspace?.role === 'ADMIN' || activeWorkspace?.role === 'EDITOR';

  const postQuery = useQuery({
    queryKey: ['post', params.id, activeWorkspace?.id],
    queryFn: () => apiFetch<PostDetailResponse>(`/posts/${params.id}`),
    enabled: Boolean(activeWorkspace && params.id),
  });

  const [headline, setHeadline] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [cta, setCta] = useState('');
  const [targetPlatforms, setTargetPlatforms] = useState<Platform[]>(['FACEBOOK']);

  const [confirmClaims, setConfirmClaims] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleLocalInput, setScheduleLocalInput] = useState('');
  const [simulateFail, setSimulateFail] = useState(false);

  useEffect(() => {
    if (postQuery.data?.post) {
      const p = postQuery.data.post;
      setHeadline(p.headline);
      setCaption(p.caption);
      setHashtagsText(p.hashtags.join(' '));
      setCta(p.cta);
      setTargetPlatforms(p.targetPlatforms);
      const futureDefault = new Date(Date.now() + 3600_000);
      setScheduleLocalInput(format(futureDefault, "yyyy-MM-dd'T'HH:mm"));
    }
  }, [postQuery.data]);

  const parsedHashtags = useMemo(
    () =>
      hashtagsText
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t.replace(/^#+/, '')}`)),
    [hashtagsText],
  );

  const liveClaims = useMemo(() => {
    if (!postQuery.data?.post) return null;
    return validateContentClaims(
      { headline, caption, cta },
      postQuery.data.post.businessProfile,
    );
  }, [postQuery.data, headline, caption, cta]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['post', params.id] });
    void queryClient.invalidateQueries({ queryKey: ['posts'] });
    void queryClient.invalidateQueries({ queryKey: ['approvals'] });
    void queryClient.invalidateQueries({ queryKey: ['publishing-jobs'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics-overview'] });
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ approvalInvalidated: boolean }>(`/posts/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          headline,
          caption,
          hashtags: parsedHashtags,
          cta,
          targetPlatforms,
        }),
      }),
    onSuccess: (res) => {
      if (res.approvalInvalidated) {
        toast.warning('Post updated. Previous approval was invalidated and fresh approval is required.');
      } else {
        toast.success('Post changes saved');
      }
      invalidateAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const submitMutation = useMutation({
    mutationFn: () => apiFetch(`/posts/${params.id}/submit-approval`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Submitted for Admin approval');
      invalidateAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const reopenMutation = useMutation({
    mutationFn: () => apiFetch(`/posts/${params.id}/reopen-draft`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Moved back to Draft');
      invalidateAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const approveMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/posts/${params.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ confirmClaimsReviewed: confirmClaims }),
      }),
    onSuccess: () => {
      toast.success('Post approved for scheduling & mock publishing');
      invalidateAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const rejectMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/posts/${params.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectReason, action: 'REJECTED' }),
      }),
    onSuccess: () => {
      toast.success('Post rejected with feedback');
      setRejectOpen(false);
      setRejectReason('');
      invalidateAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const scheduleMutation = useMutation({
    mutationFn: () => {
      const utcIso = new Date(scheduleLocalInput).toISOString();
      return apiFetch(`/posts/${params.id}/schedule`, {
        method: 'POST',
        body: JSON.stringify({ scheduledAt: utcIso, simulateFailure: simulateFail }),
      });
    },
    onSuccess: () => {
      toast.success('Post scheduled in Redis BullMQ');
      setScheduleOpen(false);
      invalidateAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const publishNowMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/posts/${params.id}/publish-now`, {
        method: 'POST',
        body: JSON.stringify({ simulateFailure: simulateFail }),
      }),
    onSuccess: () => {
      toast.success('Queued for immediate MockPublishingProvider execution');
      invalidateAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const cancelScheduleMutation = useMutation({
    mutationFn: () => apiFetch(`/posts/${params.id}/cancel-schedule`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Schedule cancelled');
      invalidateAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  function togglePlatform(p: Platform) {
    setTargetPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p],
    );
  }

  return (
    <AppShell>
      {postQuery.isLoading ? (
        <Skeleton className="h-[520px]" />
      ) : postQuery.isError || !postQuery.data ? (
        <ErrorState
          message={getErrorMessage(postQuery.error)}
          onRetry={() => void postQuery.refetch()}
        />
      ) : (
        (() => {
          const post = postQuery.data.post;
          const isEditable =
            canAuthor && !['PUBLISHED', 'PROCESSING', 'QUEUED'].includes(post.status);
          const hasWarnings = (liveClaims?.warnings.length ?? 0) > 0;
          const isApprovedOrScheduled =
            post.status === 'APPROVED' || post.status === 'SCHEDULED';

          return (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <Button variant="outline" size="sm" onClick={() => router.push('/posts')}>
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </Button>
                  <PostStatusBadge status={post.status} />
                  {post.targetPlatforms.map((p) => (
                    <PlatformBadge key={p} platform={p} />
                  ))}
                  <span className="text-xs font-mono text-[var(--text-muted)]">
                    ID: {post.id}
                  </span>
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-2 flex-wrap">
                  {canAuthor && (post.status === 'DRAFT' || post.status === 'REJECTED') && (
                    <Button
                      size="sm"
                      onClick={() => submitMutation.mutate()}
                      loading={submitMutation.isPending}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Submit for Approval
                    </Button>
                  )}

                  {canAuthor && post.status === 'CANCELLED' && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => reopenMutation.mutate()}
                      loading={reopenMutation.isPending}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen as Draft
                    </Button>
                  )}

                  {isAdmin && isApprovedOrScheduled && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setScheduleOpen(true)}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        {post.status === 'SCHEDULED' ? 'Reschedule' : 'Schedule'}
                      </Button>
                      <Button
                        size="sm"
                        loading={publishNowMutation.isPending}
                        onClick={() => publishNowMutation.mutate()}
                      >
                        <Rocket className="h-3.5 w-3.5" />
                        Publish Now (Mock)
                      </Button>
                    </>
                  )}

                  {isAdmin && (post.status === 'SCHEDULED' || post.status === 'QUEUED') && (
                    <Button
                      variant="danger"
                      size="sm"
                      loading={cancelScheduleMutation.isPending}
                      onClick={() => cancelScheduleMutation.mutate()}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Cancel Schedule
                    </Button>
                  )}
                </div>
              </div>

              {post.rejectionReason && (
                <div className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50/70 dark:bg-rose-500/10 p-4 text-xs text-rose-950 dark:text-rose-200">
                  <strong>Rejection Feedback:</strong> {post.rejectionReason}
                </div>
              )}

              {isApprovedOrScheduled && isEditable && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 p-3.5 text-xs flex items-center gap-2 text-amber-950 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    Saving edits to an <strong>{post.status}</strong> post automatically
                    invalidates its approval and returns it to <strong>DRAFT</strong>.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Editor & Approval Controls */}
                <div className="xl:col-span-7 space-y-5">
                  <Card>
                    <CardHeader>
                      <CardTitle>Post Content Editor</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <Label htmlFor="edit-headline">Headline</Label>
                        <Input
                          id="edit-headline"
                          disabled={!isEditable}
                          value={headline}
                          onChange={(e) => setHeadline(e.target.value)}
                        />
                      </div>

                      <div>
                        <Label htmlFor="edit-caption">Caption</Label>
                        <Textarea
                          id="edit-caption"
                          rows={5}
                          disabled={!isEditable}
                          value={caption}
                          onChange={(e) => setCaption(e.target.value)}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <Label htmlFor="edit-hashtags">Hashtags</Label>
                          <Input
                            id="edit-hashtags"
                            disabled={!isEditable}
                            value={hashtagsText}
                            onChange={(e) => setHashtagsText(e.target.value)}
                          />
                        </div>
                        <div>
                          <Label htmlFor="edit-cta">Call-to-Action</Label>
                          <Input
                            id="edit-cta"
                            disabled={!isEditable}
                            value={cta}
                            onChange={(e) => setCta(e.target.value)}
                          />
                        </div>
                      </div>

                      <div>
                        <Label>Target Platforms</Label>
                        <div className="flex gap-2">
                          {PLATFORMS.map((p) => {
                            const selected = targetPlatforms.includes(p);
                            return (
                              <button
                                key={p}
                                type="button"
                                disabled={!isEditable}
                                onClick={() => togglePlatform(p)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer disabled:opacity-60 ${
                                  selected
                                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {p}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {liveClaims && (
                        <ClaimWarningsPanel
                          warnings={liveClaims.warnings}
                          disclaimer={liveClaims.disclaimer}
                        />
                      )}

                      {isEditable && (
                        <div className="flex justify-end">
                          <Button
                            onClick={() => saveMutation.mutate()}
                            loading={saveMutation.isPending}
                          >
                            <Save className="h-3.5 w-3.5" />
                            Save Changes
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Admin Approval Box when PENDING_APPROVAL */}
                  {isAdmin && post.status === 'PENDING_APPROVAL' && (
                    <Card className="border-indigo-200 dark:border-indigo-500/30">
                      <CardHeader>
                        <CardTitle>Admin Approval Decision</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {hasWarnings && (
                          <label className="flex items-start gap-2.5 text-xs cursor-pointer rounded-lg border border-amber-200 dark:border-amber-500/30 p-3 bg-amber-50/50 dark:bg-amber-500/10">
                            <input
                              type="checkbox"
                              checked={confirmClaims}
                              onChange={(e) => setConfirmClaims(e.target.checked)}
                              className="mt-0.5"
                            />
                            <span>
                              I have reviewed all flagged claim warnings against{' '}
                              <strong>{post.businessProfile.businessName}</strong>&apos;s Business
                              Profile and acknowledge automated checks do not guarantee factual
                              accuracy.
                            </span>
                          </label>
                        )}
                        <div className="flex items-center gap-2 flex-wrap">
                          <Button
                            disabled={hasWarnings && !confirmClaims}
                            loading={approveMutation.isPending}
                            onClick={() => approveMutation.mutate()}
                          >
                            <CheckCircle className="h-4 w-4" />
                            Approve Post
                          </Button>
                          <Button variant="danger" onClick={() => setRejectOpen(true)}>
                            <XCircle className="h-4 w-4" />
                            Reject with Reason
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Publishing Simulation Toggle for Admin testing */}
                  {isAdmin && isApprovedOrScheduled && (
                    <Card className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold">
                          Deterministic Worker Failure Simulation
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Enable before clicking Publish Now or Schedule to test retries &amp; failure
                          handling in Publishing Queue.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={simulateFail}
                          onChange={(e) => setSimulateFail(e.target.checked)}
                        />
                        Simulate Failure
                      </label>
                    </Card>
                  )}

                  {/* Audit & Jobs History */}
                  <Card>
                    <CardHeader>
                      <CardTitle>Approval Audit &amp; Publishing Jobs</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 text-xs">
                      <div className="space-y-2">
                        <p className="font-semibold text-[var(--text-secondary)]">
                          Approval History ({post.approvalHistory.length})
                        </p>
                        {post.approvalHistory.length === 0 ? (
                          <p className="text-[var(--text-muted)]">No approval events yet.</p>
                        ) : (
                          post.approvalHistory.map((h) => (
                            <div
                              key={h.id}
                              className="rounded-lg border border-[var(--border-subtle)] p-2.5 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold">
                                  {h.action} ({h.previousStatus} -&gt; {h.newStatus})
                                </span>
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  {format(new Date(h.createdAt), 'MMM d, HH:mm')}
                                </span>
                              </div>
                              <p className="text-[var(--text-secondary)]">
                                Actor: {h.user.name}
                                {h.reason ? ` · ${h.reason}` : ''}
                              </p>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                        <p className="font-semibold text-[var(--text-secondary)]">
                          Publishing Jobs ({post.publishingJobs.length})
                        </p>
                        {post.publishingJobs.length === 0 ? (
                          <p className="text-[var(--text-muted)]">
                            No publishing jobs queued yet.
                          </p>
                        ) : (
                          post.publishingJobs.map((job) => (
                            <div
                              key={job.id}
                              className="rounded-lg border border-[var(--border-subtle)] p-2.5 flex items-center justify-between gap-2 flex-wrap"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <PlatformBadge platform={job.platform} />
                                  <JobStatusBadge status={job.status} />
                                </div>
                                <p className="text-[11px] font-mono text-[var(--text-muted)] mt-1">
                                  {job.externalPostId
                                    ? `Mock ID: ${job.externalPostId}`
                                    : job.lastError || job.idempotencyKey}
                                </p>
                              </div>
                              <span className="text-[11px] text-[var(--text-secondary)]">
                                Attempts: {job.attempts}/{job.maxAttempts}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Live Preview & Metadata */}
                <div className="xl:col-span-5 space-y-4">
                  <SocialPostPreview
                    platform={targetPlatforms[0] ?? 'FACEBOOK'}
                    brandName={post.businessProfile.businessName}
                    headline={headline}
                    caption={caption}
                    hashtags={parsedHashtags}
                    cta={cta}
                  />
                  <Card className="p-4 text-xs space-y-2">
                    <p className="font-semibold">Governance Metadata</p>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Business Profile</span>
                      <span className="font-medium">{post.businessProfile.businessName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Created By</span>
                      <span className="font-medium">{post.createdBy.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Approved By</span>
                      <span className="font-medium">{post.approvedBy?.name ?? 'Pending'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Version Snapshots</span>
                      <Badge variant="neutral">{post.versions.length}</Badge>
                    </div>
                  </Card>
                </div>
              </div>
            </div>
          );
        })()
      )}

      {/* Reject Modal */}
      <Dialog
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Reject Post"
        description="Provide a clear reason so the author can revise and resubmit."
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="reject-reason">Rejection Reason</Label>
            <Textarea
              id="reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain which facts or prohibited claims need revision..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={rejectReason.trim().length < 3}
              loading={rejectMutation.isPending}
              onClick={() => rejectMutation.mutate()}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Schedule Modal */}
      <Dialog
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        title="Schedule Approved Post"
        description="Select date and time in your local timezone; stored and queued in UTC."
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="schedule-dt">Publish Date &amp; Time (Local)</Label>
            <Input
              id="schedule-dt"
              type="datetime-local"
              value={scheduleLocalInput}
              onChange={(e) => setScheduleLocalInput(e.target.value)}
            />
            {scheduleLocalInput && !Number.isNaN(new Date(scheduleLocalInput).getTime()) && (
              <p className="text-[11px] font-mono text-[var(--text-muted)] mt-1.5">
                UTC Timestamp: {new Date(scheduleLocalInput).toISOString()}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setScheduleOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={scheduleMutation.isPending}
              disabled={!scheduleLocalInput}
              onClick={() => scheduleMutation.mutate()}
            >
              Schedule Post
            </Button>
          </div>
        </div>
      </Dialog>
    </AppShell>
  );
}
