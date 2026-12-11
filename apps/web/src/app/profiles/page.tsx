'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  Building2,
  Plus,
  Pencil,
  Trash2,
  Globe,
  MapPin,
  ShieldCheck,
  Ban,
} from 'lucide-react';
import {
  businessProfileSchema,
  CONTENT_TONES,
  ContentTone,
} from '@socialpilot/shared';
import { z } from 'zod';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Label,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface BusinessProfileItem {
  id: string;
  businessName: string;
  industry: string;
  description: string;
  website: string | null;
  productsAndServices: string;
  targetAudience: string;
  brandVoice: string;
  preferredTone: ContentTone;
  location: string | null;
  prohibitedClaims: string[];
  approvedFacts: string[];
  brandGuidelines: string | null;
  _count?: { posts: number; aiGenerations: number };
}

const formSchema = businessProfileSchema.extend({
  approvedFactsText: z.string().optional(),
  prohibitedClaimsText: z.string().optional(),
});

type ProfileFormValues = z.input<typeof formSchema>;

export default function BusinessProfilesPage() {
  const { activeWorkspace } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = activeWorkspace?.role === 'ADMIN';

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<BusinessProfileItem | null>(null);

  const profilesQuery = useQuery({
    queryKey: ['business-profiles', activeWorkspace?.id],
    queryFn: () => apiFetch<BusinessProfileItem[]>('/business-profiles'),
    enabled: Boolean(activeWorkspace),
  });

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      businessName: '',
      industry: '',
      description: '',
      website: '',
      productsAndServices: '',
      targetAudience: '',
      brandVoice: '',
      preferredTone: 'PROFESSIONAL',
      location: '',
      approvedFacts: [],
      prohibitedClaims: [],
      brandGuidelines: '',
      approvedFactsText: '',
      prohibitedClaimsText: '',
    },
  });

  function openCreateDialog() {
    setEditingProfile(null);
    form.reset({
      businessName: '',
      industry: '',
      description: '',
      website: '',
      productsAndServices: '',
      targetAudience: '',
      brandVoice: '',
      preferredTone: 'PROFESSIONAL',
      location: '',
      approvedFacts: [],
      prohibitedClaims: [],
      brandGuidelines: '',
      approvedFactsText: '',
      prohibitedClaimsText: '',
    });
    setDialogOpen(true);
  }

  function openEditDialog(profile: BusinessProfileItem) {
    setEditingProfile(profile);
    form.reset({
      businessName: profile.businessName,
      industry: profile.industry,
      description: profile.description,
      website: profile.website ?? '',
      productsAndServices: profile.productsAndServices,
      targetAudience: profile.targetAudience,
      brandVoice: profile.brandVoice,
      preferredTone: profile.preferredTone,
      location: profile.location ?? '',
      approvedFacts: profile.approvedFacts,
      prohibitedClaims: profile.prohibitedClaims,
      brandGuidelines: profile.brandGuidelines ?? '',
      approvedFactsText: profile.approvedFacts.join('\n'),
      prohibitedClaimsText: profile.prohibitedClaims.join('\n'),
    });
    setDialogOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (values: ProfileFormValues) => {
      const approvedFacts = (values.approvedFactsText || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const prohibitedClaims = (values.prohibitedClaimsText || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        businessName: values.businessName,
        industry: values.industry,
        description: values.description,
        website: values.website || null,
        productsAndServices: values.productsAndServices,
        targetAudience: values.targetAudience,
        brandVoice: values.brandVoice,
        preferredTone: values.preferredTone,
        location: values.location || null,
        approvedFacts,
        prohibitedClaims,
        brandGuidelines: values.brandGuidelines || null,
      };

      if (editingProfile) {
        return apiFetch(`/business-profiles/${editingProfile.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/business-profiles', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      toast.success(
        editingProfile ? 'Business profile updated' : 'Business profile created',
      );
      setDialogOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['business-profiles'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/business-profiles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Business profile deleted');
      void queryClient.invalidateQueries({ queryKey: ['business-profiles'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Business Profiles</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Source of truth for AI generation context, approved facts, and prohibited claims.
            </p>
          </div>
          {isAdmin ? (
            <Button size="sm" onClick={openCreateDialog}>
              <Plus className="h-4 w-4" />
              New Business Profile
            </Button>
          ) : (
            <Badge variant="neutral">Read-Only (Admin required to edit profiles)</Badge>
          )}
        </div>

        {profilesQuery.isError ? (
          <ErrorState
            message={getErrorMessage(profilesQuery.error)}
            onRetry={() => void profilesQuery.refetch()}
          />
        ) : profilesQuery.isLoading || !profilesQuery.data ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Skeleton className="h-64" />
            <Skeleton className="h-64" />
          </div>
        ) : (profilesQuery.data ?? []).length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-5 w-5" />}
            title="No business profiles in this workspace"
            description="Add a business profile with approved facts and prohibited claims so AI Studio can generate brand-safe posts."
            action={
              isAdmin ? (
                <Button size="sm" onClick={openCreateDialog}>
                  <Plus className="h-4 w-4" />
                  Create First Business Profile
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {profilesQuery.data!.map((profile) => (
              <Card key={profile.id} className="flex flex-col">
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-base">{profile.businessName}</CardTitle>
                      <Badge variant="indigo">{profile.industry}</Badge>
                      <Badge variant="neutral">{profile.preferredTone}</Badge>
                    </div>
                    <CardDescription className="flex items-center gap-3 mt-1.5 flex-wrap">
                      {profile.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" /> {profile.location}
                        </span>
                      )}
                      {profile.website && (
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3 w-3" /> {profile.website}
                        </span>
                      )}
                    </CardDescription>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Edit ${profile.businessName}`}
                        onClick={() => openEditDialog(profile)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Delete ${profile.businessName}`}
                        onClick={() => deleteMutation.mutate(profile.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    </div>
                  )}
                </CardHeader>

                <CardContent className="space-y-4 text-xs flex-1">
                  <p className="text-[var(--text-secondary)] leading-relaxed">
                    {profile.description}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-lg bg-[var(--bg-muted)]/60 p-3">
                      <p className="font-semibold text-[var(--text-primary)] mb-1">
                        Products &amp; Services
                      </p>
                      <p className="text-[var(--text-secondary)]">{profile.productsAndServices}</p>
                    </div>
                    <div className="rounded-lg bg-[var(--bg-muted)]/60 p-3">
                      <p className="font-semibold text-[var(--text-primary)] mb-1">
                        Target Audience &amp; Voice
                      </p>
                      <p className="text-[var(--text-secondary)]">
                        {profile.targetAudience} ({profile.brandVoice})
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="font-semibold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Approved Facts ({profile.approvedFacts.length})
                    </p>
                    {profile.approvedFacts.length === 0 ? (
                      <p className="text-[var(--text-muted)]">None configured</p>
                    ) : (
                      <ul className="space-y-1">
                        {profile.approvedFacts.map((fact, idx) => (
                          <li
                            key={idx}
                            className="px-2.5 py-1.5 rounded-md bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 text-emerald-950 dark:text-emerald-200"
                          >
                            {fact}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="font-semibold flex items-center gap-1.5 text-rose-700 dark:text-rose-400">
                      <Ban className="h-3.5 w-3.5" />
                      Prohibited Claims ({profile.prohibitedClaims.length})
                    </p>
                    {profile.prohibitedClaims.length === 0 ? (
                      <p className="text-[var(--text-muted)]">None configured</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {profile.prohibitedClaims.map((claim, idx) => (
                          <Badge key={idx} variant="rose">
                            {claim}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  {profile.brandGuidelines && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">Guidelines: </span>
                      {profile.brandGuidelines}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingProfile ? `Edit ${editingProfile.businessName}` : 'New Business Profile'}
        description="Supply factual business details so AI Studio stays grounded and flags unsupported claims."
        maxWidthClass="max-w-2xl"
      >
        <form
          onSubmit={form.handleSubmit((vals) => saveMutation.mutate(vals))}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="businessName">Business Name</Label>
              <Input id="businessName" {...form.register('businessName')} />
              {form.formState.errors.businessName && (
                <p className="text-xs text-rose-600 mt-1">
                  {form.formState.errors.businessName.message}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="industry">Industry</Label>
              <Input id="industry" {...form.register('industry')} />
              {form.formState.errors.industry && (
                <p className="text-xs text-rose-600 mt-1">
                  {form.formState.errors.industry.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <Label htmlFor="description">Business Description</Label>
            <Textarea id="description" rows={3} {...form.register('description')} />
            {form.formState.errors.description && (
              <p className="text-xs text-rose-600 mt-1">
                {form.formState.errors.description.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="website">Website URL</Label>
              <Input id="website" placeholder="https://example.com" {...form.register('website')} />
              {form.formState.errors.website && (
                <p className="text-xs text-rose-600 mt-1">
                  {form.formState.errors.website.message}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="location">Location</Label>
              <Input id="location" placeholder="Bengaluru, India" {...form.register('location')} />
            </div>
          </div>

          <div>
            <Label htmlFor="productsAndServices">Products &amp; Services</Label>
            <Textarea
              id="productsAndServices"
              rows={2}
              {...form.register('productsAndServices')}
            />
          </div>

          <div>
            <Label htmlFor="targetAudience">Target Audience</Label>
            <Input id="targetAudience" {...form.register('targetAudience')} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="brandVoice">Brand Voice</Label>
              <Input
                id="brandVoice"
                placeholder="Clear, transparent, practical"
                {...form.register('brandVoice')}
              />
            </div>
            <div>
              <Label htmlFor="preferredTone">Preferred Tone</Label>
              <Select id="preferredTone" {...form.register('preferredTone')}>
                {CONTENT_TONES.map((tone) => (
                  <option key={tone} value={tone}>
                    {tone}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="approvedFactsText">Approved Facts (one per line)</Label>
            <Textarea
              id="approvedFactsText"
              rows={3}
              placeholder="Ships across India in 3 to 5 business days&#10;Role-based access control included"
              {...form.register('approvedFactsText')}
            />
          </div>

          <div>
            <Label htmlFor="prohibitedClaimsText">Prohibited Claims (one per line)</Label>
            <Textarea
              id="prohibitedClaimsText"
              rows={3}
              placeholder="100% uptime guarantee&#10;SOC 2 Type II certified"
              {...form.register('prohibitedClaimsText')}
            />
          </div>

          <div>
            <Label htmlFor="brandGuidelines">Brand Guidelines (optional)</Label>
            <Textarea id="brandGuidelines" rows={2} {...form.register('brandGuidelines')} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveMutation.isPending}>
              {editingProfile ? 'Save Profile Changes' : 'Create Profile'}
            </Button>
          </div>
        </form>
      </Dialog>
    </AppShell>
  );
}
