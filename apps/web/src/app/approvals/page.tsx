'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format } from 'date-fns';
import {
  CheckCircle,
  XCircle,
  MessageSquareWarning,
  ExternalLink,
  CheckSquare,
} from 'lucide-react';
import { ClaimWarning, Platform, PostStatus } from '@socialpilot/shared';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  ErrorState,
  Label,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';
import { PlatformBadge, PostStatusBadge } from '@/components/ui/status-badge';
import { ClaimWarningsPanel } from '@/components/ui/claim-warnings-panel';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface ApprovalPost {
  id: string;
  headline: string;
  caption: string;
  cta: string;
  hashtags: string[];
  targetPlatforms: Platform[];
  status: PostStatus;
  rejectionReason: string | null;
  claimWarnings: ClaimWarning[];
  updatedAt: string;
  approvedAt: string | null;
  businessProfile: {
    id: string;
    businessName: string;
    approvedFacts?: string[];
  };
  createdBy: { id: string; name: string };
}

interface ApprovalsResponse {
  pending: ApprovalPost[];
  approved: ApprovalPost[];
  rejected: ApprovalPost[];
  history: Array<{
    id: string;
    action: string;
    previousStatus: PostStatus;
    newStatus: PostStatus;
    reason: string | null;
    claimsAcknowledged: boolean;
    createdAt: string;
    user: { id: string; name: string };
    post: { id: string; headline: string; status: PostStatus };
  }>;
  claimDisclaimer: string;
}

export default function ApprovalCenterPage() {
  const queryClient = useQueryClient();
  const { activeWorkspace } = useAuth();
  const isAdmin = activeWorkspace?.role === 'ADMIN';

  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'rejected' | 'history'>(
    'pending',
  );
  const [ackMap, setAckMap] = useState<Record<string, boolean>>({});
  const [rejectTarget, setRejectTarget] = useState<{
    id: string;
    action: 'REJECTED' | 'CHANGES_REQUESTED';
  } | null>(null);
  const [reason, setReason] = useState('');

  const approvalsQuery = useQuery({
    queryKey: ['approvals', activeWorkspace?.id],
    queryFn: () => apiFetch<ApprovalsResponse>('/approvals'),
    enabled: Boolean(activeWorkspace),
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, confirmClaimsReviewed }: { id: string; confirmClaimsReviewed: boolean }) =>
      apiFetch(`/posts/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ confirmClaimsReviewed }),
      }),
    onSuccess: () => {
      toast.success('Post approved');
      void queryClient.invalidateQueries({ queryKey: ['approvals'] });
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics-overview'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const rejectMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/posts/${rejectTarget!.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason, action: rejectTarget!.action }),
      }),
    onSuccess: () => {
      toast.success('Decision recorded in approval history');
      setRejectTarget(null);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['approvals'] });
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const data = approvalsQuery.data;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Approval Center</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Review submitted posts, verify factual claim warnings, and maintain an immutable
              approval audit trail.
            </p>
          </div>
          {!isAdmin && (
            <Badge variant="amber">Admin role required to approve or reject posts</Badge>
          )}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 flex-wrap border-b border-[var(--border-subtle)] pb-3">
          {[
            { key: 'pending', label: `Pending Review (${data?.pending.length ?? 0})` },
            { key: 'approved', label: `Approved (${data?.approved.length ?? 0})` },
            { key: 'rejected', label: `Rejected (${data?.rejected.length ?? 0})` },
            { key: 'history', label: `Audit History (${data?.history.length ?? 0})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() =>
                setActiveTab(tab.key as 'pending' | 'approved' | 'rejected' | 'history')
              }
              className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                activeTab === tab.key
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {approvalsQuery.isError ? (
          <ErrorState
            message={getErrorMessage(approvalsQuery.error)}
            onRetry={() => void approvalsQuery.refetch()}
          />
        ) : approvalsQuery.isLoading || !data ? (
          <div className="space-y-3">
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
          </div>
        ) : activeTab === 'pending' ? (
          data!.pending.length === 0 ? (
            <EmptyState
              icon={<CheckSquare className="h-5 w-5" />}
              title="No posts waiting for approval"
              description="Submitted drafts from Editors and Admins appear here before they can be scheduled or published."
            />
          ) : (
            <div className="space-y-4">
              {data!.pending.map((post) => {
                const warnings = Array.isArray(post.claimWarnings) ? post.claimWarnings : [];
                const needsAck = warnings.length > 0;
                const acknowledged = Boolean(ackMap[post.id]);

                return (
                  <Card key={post.id}>
                    <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CardTitle className="text-base">{post.headline}</CardTitle>
                          <PostStatusBadge status={post.status} />
                          {post.targetPlatforms.map((p) => (
                            <PlatformBadge key={p} platform={p} />
                          ))}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Business Profile: <strong>{post.businessProfile.businessName}</strong> ·
                          Submitted by {post.createdBy.name}
                        </p>
                      </div>
                      <Link href={`/posts/${post.id}`}>
                        <Button variant="outline" size="sm">
                          <ExternalLink className="h-3.5 w-3.5" />
                          Edit / Inspect
                        </Button>
                      </Link>
                    </CardHeader>

                    <CardContent className="space-y-4 text-xs">
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3.5 space-y-2">
                        <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap">
                          {post.caption}
                        </p>
                        <p className="font-medium text-[var(--accent)]">CTA: {post.cta}</p>
                        {post.hashtags.length > 0 && (
                          <p className="text-[var(--text-secondary)]">
                            {post.hashtags.join(' ')}
                          </p>
                        )}
                      </div>

                      <ClaimWarningsPanel
                        warnings={warnings}
                        disclaimer={data!.claimDisclaimer}
                      />

                      {isAdmin && (
                        <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
                          {needsAck && (
                            <label className="flex items-start gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={acknowledged}
                                onChange={(e) =>
                                  setAckMap((prev) => ({
                                    ...prev,
                                    [post.id]: e.target.checked,
                                  }))
                                }
                                className="mt-0.5"
                              />
                              <span>
                                I have manually verified all flagged claims against{' '}
                                <strong>{post.businessProfile.businessName}</strong>&apos;s
                                approved facts and accept approval responsibility.
                              </span>
                            </label>
                          )}

                          <div className="flex items-center gap-2 flex-wrap">
                            <Button
                              size="sm"
                              disabled={needsAck && !acknowledged}
                              loading={approveMutation.isPending}
                              onClick={() =>
                                approveMutation.mutate({
                                  id: post.id,
                                  confirmClaimsReviewed: acknowledged || !needsAck,
                                })
                              }
                            >
                              <CheckCircle className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setRejectTarget({ id: post.id, action: 'CHANGES_REQUESTED' })
                              }
                            >
                              <MessageSquareWarning className="h-3.5 w-3.5" />
                              Request Changes
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() =>
                                setRejectTarget({ id: post.id, action: 'REJECTED' })
                              }
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )
        ) : activeTab === 'approved' ? (
          data!.approved.length === 0 ? (
            <EmptyState
              title="No approved posts yet"
              description="Approved posts appear here ready for Content Calendar scheduling or immediate mock publishing."
            />
          ) : (
            <div className="space-y-3">
              {data!.approved.map((post) => (
                <Card key={post.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold">{post.headline}</span>
                      <PostStatusBadge status={post.status} />
                      {post.targetPlatforms.map((p) => (
                        <PlatformBadge key={p} platform={p} />
                      ))}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {post.caption}
                    </p>
                  </div>
                  <Link href={`/posts/${post.id}`}>
                    <Button size="sm" variant="outline">
                      Schedule / Publish
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          )
        ) : activeTab === 'rejected' ? (
          data!.rejected.length === 0 ? (
            <EmptyState
              title="No rejected posts"
              description="Rejected posts with feedback reasons appear here."
            />
          ) : (
            <div className="space-y-3">
              {data!.rejected.map((post) => (
                <Card key={post.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{post.headline}</span>
                    <Link href={`/posts/${post.id}`}>
                      <Button size="sm" variant="outline">
                        Revise Post
                      </Button>
                    </Link>
                  </div>
                  {post.rejectionReason && (
                    <p className="text-xs text-rose-700 dark:text-rose-300">
                      Reason: {post.rejectionReason}
                    </p>
                  )}
                </Card>
              ))}
            </div>
          )
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Immutable Approval Audit Log</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {data!.history.length === 0 ? (
                <p className="text-[var(--text-muted)]">No audit events recorded yet.</p>
              ) : (
                data!.history.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-[var(--border-subtle)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant={
                            entry.action === 'APPROVED'
                              ? 'emerald'
                              : entry.action === 'SUBMITTED'
                                ? 'amber'
                                : 'rose'
                          }
                        >
                          {entry.action}
                        </Badge>
                        <Link
                          href={`/posts/${entry.post.id}`}
                          className="font-semibold hover:underline"
                        >
                          {entry.post.headline}
                        </Link>
                      </div>
                      <p className="text-[var(--text-secondary)]">
                        {entry.user.name} · {entry.previousStatus} -&gt; {entry.newStatus}
                        {entry.reason ? ` · "${entry.reason}"` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {format(new Date(entry.createdAt), 'yyyy-MM-dd HH:mm')}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={
          rejectTarget?.action === 'CHANGES_REQUESTED'
            ? 'Request Changes'
            : 'Reject Post'
        }
        description="A reason is required and saved permanently in the approval audit log."
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="approval-reject-reason">Reason / Required Revisions</Label>
            <Textarea
              id="approval-reject-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Specify required edits or factual corrections..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={reason.trim().length < 3}
              loading={rejectMutation.isPending}
              onClick={() => rejectMutation.mutate()}
            >
              Submit Decision
            </Button>
          </div>
        </div>
      </Dialog>
    </AppShell>
  );
}
