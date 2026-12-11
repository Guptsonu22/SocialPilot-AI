'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { loginSchema, LoginInput } from '@socialpilot/shared';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth, AuthUser, WorkspaceSummary } from '@/lib/auth-context';
import { Button, Card, Input, Label, Badge } from '@/components/ui/primitives';

interface LoginResponse {
  user: AuthUser;
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string | null;
}

const DEMO_ACCOUNTS = [
  {
    label: 'Admin (Full Permissions)',
    email: 'admin@socialpilot.demo',
    pass: 'DemoAdmin123!',
    badge: 'ADMIN',
  },
  {
    label: 'Editor (Draft & Submit)',
    email: 'editor@socialpilot.demo',
    pass: 'DemoEditor123!',
    badge: 'EDITOR',
  },
  {
    label: 'Viewer (Read-Only)',
    email: 'viewer@socialpilot.demo',
    pass: 'DemoViewer123!',
    badge: 'VIEWER',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { user, setAuthFromLogin } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    if (user) router.replace('/');
  }, [user, router]);

  async function onSubmit(values: LoginInput) {
    setSubmitting(true);
    try {
      const data = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setAuthFromLogin(data);
      toast.success(`Signed in as ${data.user.name}`);
      router.replace('/');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg-canvas)]">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="h-11 w-11 mx-auto rounded-xl bg-[var(--accent)] text-white flex items-center justify-center font-bold text-sm">
            SP
          </div>
          <h1 className="text-xl font-bold tracking-tight">Sign in to SocialPilot AI</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            AI Content Studio, Approval Governance, and Scheduled Mock Publishing
          </p>
        </div>

        <Card className="p-6">
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="email">Email Address</Label>
              <Input
                id="email"
                type="email"
                placeholder="admin@socialpilot.demo"
                {...form.register('email')}
              />
              {form.formState.errors.email && (
                <p className="text-xs text-rose-600 mt-1">{form.formState.errors.email.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                {...form.register('password')}
              />
              {form.formState.errors.password && (
                <p className="text-xs text-rose-600 mt-1">
                  {form.formState.errors.password.message}
                </p>
              )}
            </div>

            <Button type="submit" className="w-full" loading={submitting}>
              Sign In to Workspace
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] text-center text-xs text-[var(--text-secondary)]">
            Need a new workspace account?{' '}
            <Link href="/register" className="text-[var(--accent)] font-medium hover:underline">
              Create Workspace
            </Link>
          </div>
        </Card>

        <Card className="p-4 space-y-2.5">
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            Demo Credentials (Seeded Evaluation Accounts)
          </p>
          <div className="space-y-1.5">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                onClick={() => {
                  form.setValue('email', acct.email);
                  form.setValue('password', acct.pass);
                }}
                className="w-full text-left px-3 py-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-muted)] transition-colors flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--text-primary)]">{acct.label}</p>
                  <p className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                    {acct.email}
                  </p>
                </div>
                <Badge variant="indigo">{acct.badge}</Badge>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
