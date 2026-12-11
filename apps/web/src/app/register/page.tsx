'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { registerSchema } from '@socialpilot/shared';
import { z } from 'zod';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth, AuthUser, WorkspaceSummary } from '@/lib/auth-context';
import { Button, Card, Input, Label } from '@/components/ui/primitives';

interface RegisterResponse {
  user: AuthUser;
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string | null;
}

type RegisterFormValues = z.input<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { user, setAuthFromLogin } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      workspaceName: '',
      timezone:
        typeof Intl !== 'undefined'
          ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
          : 'UTC',
    },
  });

  useEffect(() => {
    if (user) router.replace('/');
  }, [user, router]);

  async function onSubmit(values: RegisterFormValues) {
    setSubmitting(true);
    try {
      const data = await apiFetch<RegisterResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setAuthFromLogin(data);
      toast.success('Workspace created and signed in');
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
          <h1 className="text-xl font-bold tracking-tight">Create your SocialPilot AI Workspace</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Every new registration provisions an isolated workspace with Admin access.
          </p>
        </div>

        <Card className="p-6">
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="name">Full Name</Label>
              <Input id="name" placeholder="Aarav Sharma" {...form.register('name')} />
              {form.formState.errors.name && (
                <p className="text-xs text-rose-600 mt-1">{form.formState.errors.name.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="email">Work Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@company.com"
                {...form.register('email')}
              />
              {form.formState.errors.email && (
                <p className="text-xs text-rose-600 mt-1">{form.formState.errors.email.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="workspaceName">Workspace Name</Label>
              <Input
                id="workspaceName"
                placeholder="Acme Growth Studio"
                {...form.register('workspaceName')}
              />
            </div>

            <div>
              <Label htmlFor="password">Password (8+ characters)</Label>
              <Input
                id="password"
                type="password"
                placeholder="Minimum 8 characters"
                {...form.register('password')}
              />
              {form.formState.errors.password && (
                <p className="text-xs text-rose-600 mt-1">
                  {form.formState.errors.password.message}
                </p>
              )}
            </div>

            <Button type="submit" className="w-full" loading={submitting}>
              Create Account & Workspace
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] text-center text-xs text-[var(--text-secondary)]">
            Already have an account?{' '}
            <Link href="/login" className="text-[var(--accent)] font-medium hover:underline">
              Sign In
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
