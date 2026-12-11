'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Trash2, Server, Shield, FileCode2 } from 'lucide-react';
import { WORKSPACE_ROLES, WorkspaceRole } from '@socialpilot/shared';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
  Skeleton,
} from '@/components/ui/primitives';
import { API_BASE_URL, apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface WorkspaceMemberItem {
  id: string;
  userId: string;
  role: WorkspaceRole;
  user: {
    id: string;
    name: string;
    email: string;
    timezone: string;
  };
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { user, activeWorkspace, refreshUser, switchWorkspace } = useAuth();
  const isAdmin = activeWorkspace?.role === 'ADMIN';

  const [wsName, setWsName] = useState('');
  const [wsTimezone, setWsTimezone] = useState('UTC');

  const [newWsName, setNewWsName] = useState('');

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>('EDITOR');

  useEffect(() => {
    if (activeWorkspace) {
      setWsName(activeWorkspace.name);
      setWsTimezone(activeWorkspace.defaultTimezone);
    }
  }, [activeWorkspace]);

  const membersQuery = useQuery({
    queryKey: ['workspace-members', activeWorkspace?.id],
    queryFn: () => apiFetch<WorkspaceMemberItem[]>('/workspaces/current/members'),
    enabled: Boolean(activeWorkspace),
  });

  const aiStatusQuery = useQuery({
    queryKey: ['ai-status'],
    queryFn: () =>
      apiFetch<{
        configuredProvider: string;
        activeProvider: string;
        isDemoMode: boolean;
        model: string;
        reason: string;
      }>('/ai/status'),
  });

  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/health`, { credentials: 'include' });
      return res.json() as Promise<{
        status: string;
        services?: { postgres: string; redis: string };
      }>;
    },
  });

  const updateWorkspaceMutation = useMutation({
    mutationFn: () =>
      apiFetch('/workspaces/current', {
        method: 'PATCH',
        body: JSON.stringify({ name: wsName, defaultTimezone: wsTimezone }),
      }),
    onSuccess: async () => {
      toast.success('Workspace settings updated');
      await refreshUser();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const createWorkspaceMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string }>('/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: newWsName, defaultTimezone: wsTimezone }),
      }),
    onSuccess: async (ws) => {
      toast.success('New workspace created');
      setNewWsName('');
      await switchWorkspace(ws.id);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const addMemberMutation = useMutation({
    mutationFn: () =>
      apiFetch('/workspaces/current/members', {
        method: 'POST',
        body: JSON.stringify({
          email: inviteEmail,
          name: inviteName || undefined,
          password: invitePassword || undefined,
          role: inviteRole,
        }),
      }),
    onSuccess: () => {
      toast.success('Workspace member added');
      setInviteEmail('');
      setInviteName('');
      setInvitePassword('');
      void queryClient.invalidateQueries({ queryKey: ['workspace-members'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: WorkspaceRole }) =>
      apiFetch(`/workspaces/current/members/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }),
    onSuccess: () => {
      toast.success('Member role updated');
      void queryClient.invalidateQueries({ queryKey: ['workspace-members'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const removeMemberMutation = useMutation({
    mutationFn: (memberId: string) =>
      apiFetch(`/workspaces/current/members/${memberId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Member removed from workspace');
      void queryClient.invalidateQueries({ queryKey: ['workspace-members'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Settings</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Workspace configuration, role-based access control, AI provider status, and system
            health diagnostics.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Workspace Settings */}
          <Card>
            <CardHeader>
              <CardTitle>Active Workspace Settings</CardTitle>
              <CardDescription>
                Workspace isolation boundary: {activeWorkspace?.id}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="ws-name">Workspace Name</Label>
                <Input
                  id="ws-name"
                  disabled={!isAdmin}
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="ws-tz">Default Timezone</Label>
                <Input
                  id="ws-tz"
                  disabled={!isAdmin}
                  value={wsTimezone}
                  onChange={(e) => setWsTimezone(e.target.value)}
                />
              </div>
              {isAdmin && (
                <Button
                  size="sm"
                  loading={updateWorkspaceMutation.isPending}
                  onClick={() => updateWorkspaceMutation.mutate()}
                >
                  Save Workspace Settings
                </Button>
              )}

              <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
                <Label htmlFor="create-ws-name">Create Another Workspace</Label>
                <div className="flex gap-2">
                  <Input
                    id="create-ws-name"
                    placeholder="New agency or brand workspace"
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={newWsName.trim().length < 2}
                    loading={createWorkspaceMutation.isPending}
                    onClick={() => createWorkspaceMutation.mutate()}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* System Health & Integrations */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[var(--accent)]" />
                Infrastructure &amp; AI Provider Status
              </CardTitle>
              <CardDescription>
                Live backend health, database/Redis checks, and AI configuration
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-secondary)]">PostgreSQL</span>
                <Badge
                  variant={
                    healthQuery.data?.services?.postgres === 'up' ? 'emerald' : 'rose'
                  }
                >
                  {healthQuery.data?.services?.postgres ?? 'checking...'}
                </Badge>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-secondary)]">Redis (BullMQ)</span>
                <Badge
                  variant={healthQuery.data?.services?.redis === 'up' ? 'emerald' : 'rose'}
                >
                  {healthQuery.data?.services?.redis ?? 'checking...'}
                </Badge>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-secondary)]">AI Generation Engine</span>
                <Badge variant={aiStatusQuery.data?.isDemoMode ? 'amber' : 'emerald'}>
                  {aiStatusQuery.data?.isDemoMode
                    ? 'Demo Fallback Mode'
                    : `${aiStatusQuery.data?.activeProvider} (${aiStatusQuery.data?.model})`}
                </Badge>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-secondary)]">Publishing Provider</span>
                <Badge variant="indigo">MockPublishingProvider (Simulation)</Badge>
              </div>
              <div className="pt-1 flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">REST API OpenAPI Spec</span>
                <a
                  href={`${API_BASE_URL}/docs`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent)] font-medium hover:underline"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  /api/v1/docs
                </a>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Workspace Members & RBAC */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[var(--accent)]" />
              Team Members &amp; Role-Based Permissions
            </CardTitle>
            <CardDescription>
              ADMIN: full control including approvals &amp; publishing. EDITOR: AI generation,
              drafts, and approval submission. VIEWER: read-only access.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {membersQuery.isLoading ? (
              <Skeleton className="h-32" />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl">
                {(membersQuery.data ?? []).map((member) => {
                  const isSelf = member.userId === user?.id;
                  return (
                    <div
                      key={member.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold">
                          {member.user.name} {isSelf && <Badge variant="neutral">You</Badge>}
                        </p>
                        <p className="text-[var(--text-muted)] font-mono">{member.user.email}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {isAdmin && !isSelf ? (
                          <>
                            <Select
                              aria-label={`Role for ${member.user.email}`}
                              className="w-32 h-8 text-xs"
                              value={member.role}
                              onChange={(e) =>
                                updateRoleMutation.mutate({
                                  memberId: member.id,
                                  role: e.target.value as WorkspaceRole,
                                })
                              }
                            >
                              {WORKSPACE_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </Select>
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Remove ${member.user.email}`}
                              onClick={() => removeMemberMutation.mutate(member.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          </>
                        ) : (
                          <Badge variant="indigo">{member.role}</Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {isAdmin && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-4 space-y-3">
                <p className="text-xs font-semibold">Add or Provision Workspace Member</p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <Input
                    placeholder="member@company.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                  <Input
                    placeholder="Full name (if new user)"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                  />
                  <Input
                    type="password"
                    placeholder="Temp password (if new)"
                    value={invitePassword}
                    onChange={(e) => setInvitePassword(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as WorkspaceRole)}
                    >
                      {WORKSPACE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </Select>
                    <Button
                      size="sm"
                      disabled={!inviteEmail}
                      loading={addMemberMutation.isPending}
                      onClick={() => addMemberMutation.mutate()}
                    >
                      Add
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
