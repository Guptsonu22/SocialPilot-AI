'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { WorkspaceRole } from '@socialpilot/shared';
import { apiFetch, setActiveWorkspaceId, getActiveWorkspaceId } from './api';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  timezone: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  defaultTimezone: string;
  role: WorkspaceRole;
}

interface MeResponse {
  user: AuthUser;
  workspaces: WorkspaceSummary[];
  activeWorkspace: {
    id: string;
    name: string;
    role: WorkspaceRole;
  };
}

interface AuthContextValue {
  user: AuthUser | null;
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  logout: () => Promise<void>;
  setAuthFromLogin: (payload: {
    user: AuthUser;
    workspaces: WorkspaceSummary[];
    activeWorkspaceId: string | null;
  }) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeWorkspaceIdState, setActiveWorkspaceIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const me = await apiFetch<MeResponse>('/auth/me');
      setUser(me.user);
      setWorkspaces(me.workspaces);

      const storedWs = getActiveWorkspaceId();
      const matched = me.workspaces.find((w) => w.id === storedWs);
      const nextWsId = matched?.id ?? me.activeWorkspace?.id ?? me.workspaces[0]?.id ?? null;

      setActiveWorkspaceId(nextWsId);
      setActiveWorkspaceIdState(nextWsId);
    } catch {
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspaceIdState(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
    const isPublicAuthRoute = pathname === '/login' || pathname === '/register';
    const hasSessionHint =
      typeof document !== 'undefined' && document.cookie.includes('sp_logged_in=1');

    if (isPublicAuthRoute && !hasSessionHint) {
      setLoading(false);
      return;
    }
    void refreshUser();
  }, [refreshUser]);

  const setAuthFromLogin = useCallback(
    (payload: {
      user: AuthUser;
      workspaces: WorkspaceSummary[];
      activeWorkspaceId: string | null;
    }) => {
      setUser(payload.user);
      setWorkspaces(payload.workspaces);
      const nextWsId = payload.activeWorkspaceId ?? payload.workspaces[0]?.id ?? null;
      setActiveWorkspaceId(nextWsId);
      setActiveWorkspaceIdState(nextWsId);
      setLoading(false);
      queryClient.clear();
    },
    [queryClient],
  );

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      setActiveWorkspaceId(workspaceId);
      setActiveWorkspaceIdState(workspaceId);
      await queryClient.invalidateQueries();
      await refreshUser();
    },
    [queryClient, refreshUser],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspaceId(null);
      setActiveWorkspaceIdState(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceIdState) ?? workspaces[0] ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        activeWorkspace,
        loading,
        refreshUser,
        switchWorkspace,
        logout,
        setAuthFromLogin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
