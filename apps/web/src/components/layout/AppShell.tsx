'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Wand2,
  FileText,
  CheckSquare,
  CalendarDays,
  ListChecks,
  History,
  BarChart3,
  Building2,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  ChevronDown,
  Check,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { apiFetch } from '@/lib/api';
import { Badge, cn } from '@/components/ui/primitives';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/studio', label: 'AI Content Studio', icon: Wand2 },
  { href: '/posts', label: 'All Posts', icon: FileText },
  { href: '/approvals', label: 'Approval Center', icon: CheckSquare },
  { href: '/calendar', label: 'Content Calendar', icon: CalendarDays },
  { href: '/queue', label: 'Publishing Queue', icon: ListChecks },
  { href: '/history', label: 'Publishing History', icon: History },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/profiles', label: 'Business Profiles', icon: Building2 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

interface SearchPostItem {
  id: string;
  headline: string;
  status: string;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, workspaces, activeWorkspace, loading, switchWorkspace, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [wsOpen, setWsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setWsOpen(false);
        setNotifOpen(false);
        setUserMenuOpen(false);
        setSearchOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', activeWorkspace?.id],
    queryFn: () =>
      apiFetch<{ items: NotificationItem[]; unreadCount: number }>('/notifications'),
    enabled: Boolean(user && activeWorkspace),
    refetchInterval: 20_000,
  });

  const searchResultsQuery = useQuery({
    queryKey: ['global-search', activeWorkspace?.id, searchQuery],
    queryFn: () =>
      apiFetch<{ items: SearchPostItem[] }>(
        `/posts?search=${encodeURIComponent(searchQuery)}&limit=5`,
      ),
    enabled: Boolean(user && activeWorkspace && searchQuery.trim().length >= 2),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)]">
        <div className="text-center space-y-2">
          <div className="h-9 w-9 mx-auto rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-bold text-sm">
            SP
          </div>
          <p className="text-xs text-[var(--text-secondary)]">Loading SocialPilot AI workspace...</p>
        </div>
      </div>
    );
  }

  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const notifications = notificationsQuery.data?.items ?? [];

  const filteredNavMatches =
    searchQuery.trim().length > 0
      ? NAV_ITEMS.filter((item) =>
          item.label.toLowerCase().includes(searchQuery.trim().toLowerCase()),
        )
      : [];

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Persistent Left Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="h-15 px-4 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-bold text-xs tracking-tight">
              SP
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight block leading-none">
                SocialPilot AI
              </span>
              <span className="text-[10px] font-mono text-[var(--text-muted)]">
                PUBLISHING STUDIO
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden h-10 w-10 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  'flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-10',
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border-subtle)]">
          <div className="rounded-lg bg-[var(--bg-muted)] p-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Workspace Role
              </span>
              <Badge variant="indigo">{activeWorkspace?.role ?? 'MEMBER'}</Badge>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-snug">
              Mock publishing mode enabled. No live Meta posts are dispatched.
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Navigation */}
        <header className="h-15 sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-xs px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-10 w-10 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-muted)] shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Global Search */}
            <div className="relative w-full max-w-sm">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search posts or pages (Ctrl+K)..."
                aria-label="Global search"
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />

              {searchOpen && searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-2 z-50 space-y-2">
                  {filteredNavMatches.length > 0 && (
                    <div>
                      <p className="px-2 py-1 text-[10px] font-mono uppercase text-[var(--text-muted)]">
                        Pages
                      </p>
                      {filteredNavMatches.map((nav) => (
                        <button
                          key={nav.href}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            router.push(nav.href);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-[var(--bg-muted)] flex items-center gap-2 cursor-pointer"
                        >
                          <nav.icon className="h-3.5 w-3.5 text-[var(--accent)]" />
                          <span>{nav.label}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div>
                    <p className="px-2 py-1 text-[10px] font-mono uppercase text-[var(--text-muted)]">
                      Posts
                    </p>
                    {searchResultsQuery.isLoading ? (
                      <p className="px-2.5 py-1.5 text-xs text-[var(--text-muted)]">
                        Searching posts...
                      </p>
                    ) : (searchResultsQuery.data?.items ?? []).length === 0 ? (
                      <p className="px-2.5 py-1.5 text-xs text-[var(--text-muted)]">
                        No matching posts
                      </p>
                    ) : (
                      (searchResultsQuery.data?.items ?? []).map((post) => (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            router.push(`/posts/${post.id}`);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-[var(--bg-muted)] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="truncate">{post.headline}</span>
                          <Badge variant="neutral">{post.status}</Badge>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Controls: Workspace, Notifications, Theme, User */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Workspace Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setWsOpen((v) => !v);
                  setNotifOpen(false);
                  setUserMenuOpen(false);
                }}
                aria-label="Switch workspace"
                className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-muted)] text-xs font-medium flex items-center gap-2 cursor-pointer max-w-[180px]"
              >
                <span className="truncate">{activeWorkspace?.name ?? 'Workspace'}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
              </button>

              {wsOpen && (
                <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-1.5 z-50">
                  <p className="px-2.5 py-1 text-[10px] font-mono uppercase text-[var(--text-muted)]">
                    Switch Workspace
                  </p>
                  {workspaces.map((ws) => {
                    const selected = ws.id === activeWorkspace?.id;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => {
                          setWsOpen(false);
                          void switchWorkspace(ws.id);
                        }}
                        className={cn(
                          'w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer',
                          selected ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'hover:bg-[var(--bg-muted)]',
                        )}
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">{ws.name}</p>
                          <p className="text-[10px] text-[var(--text-muted)]">{ws.role}</p>
                        </div>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setWsOpen(false);
                  setUserMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-muted)] flex items-center justify-center cursor-pointer"
              >
                <Bell className="h-4 w-4 text-[var(--text-secondary)]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 sm:w-96 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                    <span className="text-xs font-semibold">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllReadMutation.mutate()}
                        className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-[var(--text-muted)]">
                        No workspace notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.isRead) markReadMutation.mutate(n.id);
                            setNotifOpen(false);
                            if (n.linkUrl) router.push(n.linkUrl);
                          }}
                          className={cn(
                            'w-full text-left px-4 py-3 hover:bg-[var(--bg-muted)] transition-colors cursor-pointer space-y-1',
                            !n.isRead && 'bg-[var(--accent-soft)]/35',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--text-primary)]">
                              {n.title}
                            </span>
                            {!n.isRead && (
                              <span className="h-2 w-2 rounded-full bg-[var(--accent)] shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                            {n.message}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              className="h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-muted)] flex items-center justify-center cursor-pointer"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4 text-[var(--text-secondary)]" />
              ) : (
                <Sun className="h-4 w-4 text-amber-400" />
              )}
            </button>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((v) => !v);
                  setNotifOpen(false);
                  setWsOpen(false);
                }}
                aria-label="User menu"
                className="h-9 pl-2 pr-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-muted)] flex items-center gap-2 cursor-pointer"
              >
                <div className="h-6 w-6 rounded-md bg-[var(--accent)] text-white text-[11px] font-semibold flex items-center justify-center">
                  {user.name
                    .split(' ')
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </div>
                <span className="hidden md:inline text-xs font-medium max-w-[120px] truncate">
                  {user.name}
                </span>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-60 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-2 z-50 space-y-1">
                  <div className="px-2.5 py-2 border-b border-[var(--border-subtle)]">
                    <p className="text-xs font-semibold truncate">{user.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">{user.email}</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <Badge variant="indigo">{activeWorkspace?.role ?? 'MEMBER'}</Badge>
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        {user.timezone}
                      </span>
                    </div>
                  </div>
                  <Link
                    href="/settings"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs hover:bg-[var(--bg-muted)]"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Workspace & Settings
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      setUserMenuOpen(false);
                      await logout();
                      router.replace('/login');
                    }}
                    className="w-full text-left flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
