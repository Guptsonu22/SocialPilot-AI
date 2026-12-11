'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format } from 'date-fns';
import {
  Plus,
  Search,
  Copy,
  Trash2,
  Send,
  ExternalLink,
  FileText,
} from 'lucide-react';
import {
  Platform,
  PLATFORMS,
  POST_STATUSES,
  PostStatus,
} from '@socialpilot/shared';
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
  Textarea,
} from '@/components/ui/primitives';
import { PlatformBadge, PostStatusBadge } from '@/components/ui/status-badge';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface PostListItem {
  id: string;
  headline: string;
  caption: string;
  cta: string;
  hashtags: string[];
  targetPlatforms: Platform[];
  status: PostStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  claimWarnings: unknown[];
  businessProfile: { id: string; businessName: string };
  createdBy: { id: string; name: string };
}

interface PostsResponse {
  items: PostListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface BusinessProfileOption {
  id: string;
  businessName: string;
}

export default function AllPostsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeWorkspace } = useAuth();
  const canAuthor = activeWorkspace?.role === 'ADMIN' || activeWorkspace?.role === 'EDITOR';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [platformFilter, setPlatformFilter] = useState<string>('');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'createdAt' | 'scheduledAt'>('updatedAt');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [newProfileId, setNewProfileId] = useState('');
  const [newHeadline, setNewHeadline] = useState('');
  const [newCaption, setNewCaption] = useState('');
  const [newCta, setNewCta] = useState('');
  const [newHashtags, setNewHashtags] = useState('');
  const [newPlatforms, setNewPlatforms] = useState<Platform[]>(['FACEBOOK']);

  const profilesQuery = useQuery({
    queryKey: ['business-profiles', activeWorkspace?.id],
    queryFn: () => apiFetch<BusinessProfileOption[]>('/business-profiles'),
    enabled: Boolean(activeWorkspace),
  });

  const postsQuery = useQuery({
    queryKey: ['posts', activeWorkspace?.id, search, statusFilter, platformFilter, sortBy, page],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (platformFilter) params.set('platform', platformFilter);
      params.set('sortBy', sortBy);
      params.set('sortOrder', 'desc');
      params.set('page', String(page));
      params.set('limit', '10');
      return apiFetch<PostsResponse>(`/posts?${params.toString()}`);
    },
    enabled: Boolean(activeWorkspace),
  });

  const createMutation = useMutation({
    mutationFn: (submitForApproval: boolean) =>
      apiFetch<{ post: { id: string } }>('/posts', {
        method: 'POST',
        body: JSON.stringify({
          businessProfileId: newProfileId || profilesQuery.data?.[0]?.id,
          headline: newHeadline,
          caption: newCaption,
          cta: newCta,
          hashtags: newHashtags
            .split(/[\s,]+/)
            .map((h) => h.trim())
            .filter(Boolean),
          targetPlatforms: newPlatforms,
          submitForApproval,
        }),
      }),
    onSuccess: (res) => {
      toast.success('Post created');
      setCreateOpen(false);
      setNewHeadline('');
      setNewCaption('');
      setNewCta('');
      setNewHashtags('');
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      router.push(`/posts/${res.post.id}`);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/posts/${id}/duplicate`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Post duplicated as new draft');
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const submitMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/posts/${id}/submit-approval`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Submitted for Admin approval');
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      void queryClient.invalidateQueries({ queryKey: ['approvals'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/posts/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Post deleted');
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  function toggleNewPlatform(p: Platform) {
    setNewPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p],
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">All Posts</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Manage drafts, review approval statuses, duplicate posts, and track schedules.
            </p>
          </div>
          {canAuthor && (
            <Button
              size="sm"
              onClick={() => {
                setNewProfileId(profilesQuery.data?.[0]?.id ?? '');
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Create Post
            </Button>
          )}
        </div>

        {/* Filters Bar */}
        <Card className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                className="pl-9"
                placeholder="Search headline or caption..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {POST_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by platform"
              value={platformFilter}
              onChange={(e) => {
                setPlatformFilter(e.target.value);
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
              aria-label="Sort posts"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'updatedAt' | 'createdAt' | 'scheduledAt')
              }
            >
              <option value="updatedAt">Sort: Recently Updated</option>
              <option value="createdAt">Sort: Recently Created</option>
              <option value="scheduledAt">Sort: Scheduled Time</option>
            </Select>
          </div>
        </Card>

        {postsQuery.isError ? (
          <ErrorState
            message={getErrorMessage(postsQuery.error)}
            onRetry={() => void postsQuery.refetch()}
          />
        ) : postsQuery.isLoading || !postsQuery.data ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : (postsQuery.data?.items ?? []).length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="No posts match your current filters"
            description="Create a new post manually or generate grounded copy in AI Content Studio."
            action={
              <Link href="/studio">
                <Button size="sm">Open AI Content Studio</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {postsQuery.data!.items.map((post) => {
              const warningCount = Array.isArray(post.claimWarnings)
                ? post.claimWarnings.length
                : 0;
              const deletable =
                canAuthor && ['DRAFT', 'REJECTED', 'CANCELLED'].includes(post.status);
              const submittable =
                canAuthor && (post.status === 'DRAFT' || post.status === 'REJECTED');

              return (
                <Card key={post.id} className="p-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1.5 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/posts/${post.id}`}
                          className="text-sm font-semibold hover:text-[var(--accent)] transition-colors"
                        >
                          {post.headline}
                        </Link>
                        <PostStatusBadge status={post.status} />
                        {post.targetPlatforms.map((plat) => (
                          <PlatformBadge key={plat} platform={plat} />
                        ))}
                        {warningCount > 0 && (
                          <Badge variant="amber">{warningCount} Claim Warning(s)</Badge>
                        )}
                      </div>

                      <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                        {post.caption}
                      </p>

                      <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-3 flex-wrap">
                        <span>Profile: {post.businessProfile.businessName}</span>
                        <span>Author: {post.createdBy.name}</span>
                        <span>
                          Updated {format(new Date(post.updatedAt), 'MMM d, yyyy HH:mm')}
                        </span>
                        {post.scheduledAt && (
                          <span className="font-mono text-[var(--accent)]">
                            Scheduled: {format(new Date(post.scheduledAt), 'MMM d, HH:mm')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <Link href={`/posts/${post.id}`}>
                        <Button variant="outline" size="sm">
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open
                        </Button>
                      </Link>
                      {submittable && (
                        <Button
                          size="sm"
                          onClick={() => submitMutation.mutate(post.id)}
                          loading={submitMutation.isPending}
                        >
                          <Send className="h-3.5 w-3.5" />
                          Submit
                        </Button>
                      )}
                      {canAuthor && (
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`Duplicate ${post.headline}`}
                          onClick={() => duplicateMutation.mutate(post.id)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {deletable && (
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`Delete ${post.headline}`}
                          onClick={() => deleteMutation.mutate(post.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}

            {/* Pagination */}
            <div className="flex items-center justify-between pt-2 text-xs text-[var(--text-secondary)]">
              <span>
                Page {postsQuery.data!.pagination.page} of{' '}
                {postsQuery.data!.pagination.totalPages} ({postsQuery.data!.pagination.total} total)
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
                  disabled={page >= postsQuery.data!.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Create Post Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Post"
        description="Draft content manually. Claim validation runs automatically against the selected Business Profile."
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="new-post-profile">Business Profile</Label>
            <Select
              id="new-post-profile"
              value={newProfileId}
              onChange={(e) => setNewProfileId(e.target.value)}
            >
              {(profilesQuery.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.businessName}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="new-post-headline">Headline</Label>
            <Input
              id="new-post-headline"
              value={newHeadline}
              onChange={(e) => setNewHeadline(e.target.value)}
              placeholder="Post headline"
            />
          </div>
          <div>
            <Label htmlFor="new-post-caption">Caption</Label>
            <Textarea
              id="new-post-caption"
              rows={4}
              value={newCaption}
              onChange={(e) => setNewCaption(e.target.value)}
              placeholder="Write your social caption..."
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="new-post-cta">Call-to-Action</Label>
              <Input
                id="new-post-cta"
                value={newCta}
                onChange={(e) => setNewCta(e.target.value)}
                placeholder="Learn more on our site"
              />
            </div>
            <div>
              <Label htmlFor="new-post-tags">Hashtags</Label>
              <Input
                id="new-post-tags"
                value={newHashtags}
                onChange={(e) => setNewHashtags(e.target.value)}
                placeholder="#Brand #Update"
              />
            </div>
          </div>
          <div>
            <Label>Target Platforms</Label>
            <div className="flex gap-2">
              {PLATFORMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => toggleNewPlatform(p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    newPlatforms.includes(p)
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              loading={createMutation.isPending}
              disabled={!newHeadline || !newCaption || !newCta}
              onClick={() => createMutation.mutate(false)}
            >
              Save Draft
            </Button>
            <Button
              loading={createMutation.isPending}
              disabled={!newHeadline || !newCaption || !newCta}
              onClick={() => createMutation.mutate(true)}
            >
              Save &amp; Submit
            </Button>
          </div>
        </div>
      </Dialog>
    </AppShell>
  );
}
