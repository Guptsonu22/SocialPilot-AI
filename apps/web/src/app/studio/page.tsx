'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Wand2,
  RefreshCw,
  Copy,
  Save,
  Send,
  History,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  CONTENT_OBJECTIVES,
  CONTENT_TONES,
  ContentObjective,
  ContentTone,
  DESIRED_LENGTHS,
  DesiredLength,
  PLATFORM_LIMITS,
  Platform,
  PLATFORMS,
  validateContentClaims,
} from '@socialpilot/shared';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';
import { ClaimWarningsPanel } from '@/components/ui/claim-warnings-panel';
import { SocialPostPreview } from '@/components/ui/social-preview';
import { apiFetch, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface BusinessProfile {
  id: string;
  businessName: string;
  industry: string;
  description: string;
  productsAndServices: string;
  targetAudience: string;
  preferredTone: ContentTone;
  approvedFacts: string[];
  prohibitedClaims: string[];
}

interface GenerationRecord {
  id: string;
  businessProfileId: string;
  platform: Platform;
  topic: string;
  objective: ContentObjective;
  targetAudience: string;
  tone: ContentTone;
  language: string;
  keywords: string[];
  desiredLength: DesiredLength;
  provider: string;
  model: string;
  isDemoMode: boolean;
  caption: string;
  headline: string;
  hashtags: string[];
  cta: string;
  contentRationale: string;
  suggestedPostingTime: string;
  createdAt: string;
  businessProfile?: { id: string; businessName: string };
}

export default function AIStudioPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeWorkspace } = useAuth();
  const canAuthor = activeWorkspace?.role === 'ADMIN' || activeWorkspace?.role === 'EDITOR';

  // Form inputs
  const [businessProfileId, setBusinessProfileId] = useState('');
  const [topic, setTopic] = useState('');
  const [objective, setObjective] = useState<ContentObjective>('BRAND_AWARENESS');
  const [targetAudience, setTargetAudience] = useState('');
  const [platform, setPlatform] = useState<Platform>('FACEBOOK');
  const [tone, setTone] = useState<ContentTone>('PROFESSIONAL');
  const [language, setLanguage] = useState('English');
  const [keywordsText, setKeywordsText] = useState('');
  const [additionalContext, setAdditionalContext] = useState('');
  const [desiredLength, setDesiredLength] = useState<DesiredLength>('MEDIUM');
  const [regenFeedback, setRegenFeedback] = useState('');

  // Editable generated output
  const [currentGeneration, setCurrentGeneration] = useState<GenerationRecord | null>(null);
  const [providerNotice, setProviderNotice] = useState<string | null>(null);
  const [headline, setHeadline] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [cta, setCta] = useState('');
  const [targetPlatformsForSave, setTargetPlatformsForSave] = useState<Platform[]>(['FACEBOOK']);
  const [previewPlatform, setPreviewPlatform] = useState<Platform>('FACEBOOK');

  const profilesQuery = useQuery({
    queryKey: ['business-profiles', activeWorkspace?.id],
    queryFn: () => apiFetch<BusinessProfile[]>('/business-profiles'),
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
    enabled: Boolean(activeWorkspace),
  });

  const historyQuery = useQuery({
    queryKey: ['ai-history', activeWorkspace?.id],
    queryFn: () => apiFetch<GenerationRecord[]>('/ai/history?limit=15'),
    enabled: Boolean(activeWorkspace),
  });

  const selectedProfile = useMemo(
    () => (profilesQuery.data ?? []).find((p) => p.id === businessProfileId) ?? null,
    [profilesQuery.data, businessProfileId],
  );

  useEffect(() => {
    const profiles = profilesQuery.data ?? [];
    if (profiles.length > 0 && !businessProfileId) {
      const first = profiles[0];
      setBusinessProfileId(first.id);
      setTargetAudience(first.targetAudience);
      setTone(first.preferredTone);
    }
  }, [profilesQuery.data, businessProfileId]);

  function handleProfileChange(id: string) {
    setBusinessProfileId(id);
    const prof = (profilesQuery.data ?? []).find((p) => p.id === id);
    if (prof) {
      setTargetAudience(prof.targetAudience);
      setTone(prof.preferredTone);
    }
  }

  function applyGenerationToEditor(gen: GenerationRecord, notice?: string) {
    setCurrentGeneration(gen);
    setHeadline(gen.headline);
    setCaption(gen.caption);
    setHashtagsText(gen.hashtags.join(' '));
    setCta(gen.cta);
    setTargetPlatformsForSave([gen.platform]);
    setPreviewPlatform(gen.platform);
    if (notice) setProviderNotice(notice);
  }

  const generateMutation = useMutation({
    mutationFn: () =>
      apiFetch<{
        generation: GenerationRecord;
        providerNotice: string;
      }>('/ai/generate', {
        method: 'POST',
        body: JSON.stringify({
          businessProfileId,
          topic,
          objective,
          targetAudience,
          platform,
          tone,
          language,
          keywords: keywordsText
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean),
          additionalContext,
          desiredLength,
        }),
      }),
    onSuccess: (res) => {
      applyGenerationToEditor(res.generation, res.providerNotice);
      toast.success(
        res.generation.isDemoMode
          ? 'Generated in Demo Fallback Mode'
          : 'AI content generated successfully',
      );
      void queryClient.invalidateQueries({ queryKey: ['ai-history'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const regenerateMutation = useMutation({
    mutationFn: () =>
      apiFetch<{
        generation: GenerationRecord;
        providerNotice: string;
      }>('/ai/regenerate', {
        method: 'POST',
        body: JSON.stringify({
          generationId: currentGeneration!.id,
          feedback: regenFeedback || undefined,
          tone,
          desiredLength,
          platform,
        }),
      }),
    onSuccess: (res) => {
      applyGenerationToEditor(res.generation, res.providerNotice);
      setRegenFeedback('');
      toast.success('Content regenerated');
      void queryClient.invalidateQueries({ queryKey: ['ai-history'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const savePostMutation = useMutation({
    mutationFn: (submitForApproval: boolean) =>
      apiFetch<{ post: { id: string } }>('/posts', {
        method: 'POST',
        body: JSON.stringify({
          businessProfileId,
          headline,
          caption,
          hashtags: parsedHashtags,
          cta,
          targetPlatforms: targetPlatformsForSave,
          aiGenerationId: currentGeneration?.id ?? null,
          submitForApproval,
        }),
      }),
    onSuccess: (res, submitForApproval) => {
      toast.success(
        submitForApproval ? 'Post saved and submitted for Admin approval' : 'Draft saved',
      );
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      void queryClient.invalidateQueries({ queryKey: ['approvals'] });
      router.push(`/posts/${res.post.id}`);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const parsedHashtags = useMemo(
    () =>
      hashtagsText
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t.replace(/^#+/, '')}`)),
    [hashtagsText],
  );

  // Live claim validation as user edits generated text!
  const liveClaimResult = useMemo(() => {
    if (!selectedProfile || (!headline && !caption && !cta)) {
      return null;
    }
    return validateContentClaims({ headline, caption, cta }, selectedProfile);
  }, [selectedProfile, headline, caption, cta]);

  const charLimit = PLATFORM_LIMITS[previewPlatform].maxCaptionChars;
  const maxTags = PLATFORM_LIMITS[previewPlatform].maxHashtags;

  function toggleSavePlatform(p: Platform) {
    setTargetPlatformsForSave((prev) => {
      if (prev.includes(p)) {
        return prev.length > 1 ? prev.filter((item) => item !== p) : prev;
      }
      return [...prev, p];
    });
  }

  async function handleCopy() {
    const fullText = `${headline}\n\n${caption}\n\n${cta}\n\n${parsedHashtags.join(' ')}`.trim();
    await navigator.clipboard.writeText(fullText);
    toast.success('Copied full post copy to clipboard');
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">AI Content Studio</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Generate structured social copy grounded in your Business Profile with live factual
              claim checks.
            </p>
          </div>
          {aiStatusQuery.data && (
            <Badge variant={aiStatusQuery.data.isDemoMode ? 'amber' : 'emerald'}>
              {aiStatusQuery.data.isDemoMode
                ? `Demo Fallback Mode (${aiStatusQuery.data.configuredProvider.toUpperCase()} key unset)`
                : `Live ${aiStatusQuery.data.activeProvider.toUpperCase()} (${aiStatusQuery.data.model})`}
            </Badge>
          )}
        </div>

        {aiStatusQuery.data?.isDemoMode && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 p-3.5 text-xs flex items-start gap-2.5 text-amber-950 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Visible Demo Mode Notice:</strong> {aiStatusQuery.data.reason} Content
              generated here is composed deterministically from your Business Profile&apos;s
              approved facts and never claims to originate from a live external LLM API.
            </div>
          </div>
        )}

        {profilesQuery.isLoading || !profilesQuery.data ? (
          <Skeleton className="h-96" />
        ) : (profilesQuery.data ?? []).length === 0 ? (
          <EmptyState
            title="Create a Business Profile first"
            description="AI Content Studio requires a Business Profile so it can ground generated posts in verified facts and prohibited-claim rules."
            action={
              <Button size="sm" onClick={() => router.push('/profiles')}>
                Go to Business Profiles
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left Prompt Form */}
            <Card className="xl:col-span-5">
              <CardHeader>
                <CardTitle>Prompt Configuration</CardTitle>
                <CardDescription>
                  Select brand context, audience, objective, and constraints
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="studio-profile">Business Profile</Label>
                  <Select
                    id="studio-profile"
                    value={businessProfileId}
                    onChange={(e) => handleProfileChange(e.target.value)}
                  >
                    {profilesQuery.data!.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.businessName} ({p.industry})
                      </option>
                    ))}
                  </Select>
                </div>

                {selectedProfile && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-3 text-[11px] space-y-1">
                    <p className="font-semibold text-[var(--text-primary)]">
                      Grounded Facts ({selectedProfile.approvedFacts.length}) · Prohibited Rules (
                      {selectedProfile.prohibitedClaims.length})
                    </p>
                    <p className="text-[var(--text-secondary)] line-clamp-2">
                      {selectedProfile.approvedFacts[0] || selectedProfile.description}
                    </p>
                  </div>
                )}

                <div>
                  <Label htmlFor="studio-topic">Content Topic</Label>
                  <Input
                    id="studio-topic"
                    placeholder="e.g. Standardizing weekly approval checklists for remote ops teams"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="studio-platform">Primary Platform</Label>
                    <Select
                      id="studio-platform"
                      value={platform}
                      onChange={(e) => {
                        const val = e.target.value as Platform;
                        setPlatform(val);
                        setPreviewPlatform(val);
                      }}
                    >
                      {PLATFORMS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="studio-objective">Content Objective</Label>
                    <Select
                      id="studio-objective"
                      value={objective}
                      onChange={(e) => setObjective(e.target.value as ContentObjective)}
                    >
                      {CONTENT_OBJECTIVES.map((obj) => (
                        <option key={obj} value={obj}>
                          {obj.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <Label htmlFor="studio-tone">Tone</Label>
                    <Select
                      id="studio-tone"
                      value={tone}
                      onChange={(e) => setTone(e.target.value as ContentTone)}
                    >
                      {CONTENT_TONES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="studio-length">Desired Length</Label>
                    <Select
                      id="studio-length"
                      value={desiredLength}
                      onChange={(e) => setDesiredLength(e.target.value as DesiredLength)}
                    >
                      {DESIRED_LENGTHS.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="studio-language">Language</Label>
                    <Input
                      id="studio-language"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="studio-audience">Target Audience</Label>
                  <Input
                    id="studio-audience"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                  />
                </div>

                <div>
                  <Label htmlFor="studio-keywords">Keywords (comma-separated)</Label>
                  <Input
                    id="studio-keywords"
                    placeholder="workflow, governance, checklist"
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                  />
                </div>

                <div>
                  <Label htmlFor="studio-context">Optional Context</Label>
                  <Textarea
                    id="studio-context"
                    rows={2}
                    placeholder="Specific angle, seasonal event, or callout constraint"
                    value={additionalContext}
                    onChange={(e) => setAdditionalContext(e.target.value)}
                  />
                </div>

                <Button
                  className="w-full"
                  disabled={!canAuthor || !businessProfileId || topic.trim().length < 3}
                  loading={generateMutation.isPending}
                  onClick={() => generateMutation.mutate()}
                >
                  <Wand2 className="h-4 w-4" />
                  Generate Content
                </Button>
                {!canAuthor && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Viewer role is read-only. Switch to Editor or Admin to generate content.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Right Editor, Claim Checks, Preview & History */}
            <div className="xl:col-span-7 space-y-5">
              <Card>
                <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <CardTitle>Editable Output &amp; Draft Builder</CardTitle>
                    <CardDescription>
                      Edit generated copy freely before saving as draft or submitting for approval
                    </CardDescription>
                  </div>
                  {currentGeneration && (
                    <Badge variant={currentGeneration.isDemoMode ? 'amber' : 'emerald'}>
                      {currentGeneration.isDemoMode
                        ? 'Demo Fallback Output'
                        : `${currentGeneration.provider.toUpperCase()} Output`}
                    </Badge>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  {providerNotice && (
                    <p className="text-[11px] text-[var(--text-secondary)] bg-[var(--bg-muted)] rounded-lg px-3 py-2">
                      {providerNotice}
                    </p>
                  )}

                  <div>
                    <Label htmlFor="out-headline">Headline</Label>
                    <Input
                      id="out-headline"
                      placeholder="Post headline"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <Label htmlFor="out-caption" className="mb-0">
                        Caption
                      </Label>
                      <span
                        className={`text-[11px] font-mono ${
                          caption.length > charLimit
                            ? 'text-rose-600 font-semibold'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {caption.length} / {charLimit.toLocaleString()} chars ({previewPlatform})
                      </span>
                    </div>
                    <Textarea
                      id="out-caption"
                      rows={5}
                      placeholder="Generated caption appears here, or write your own..."
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <Label htmlFor="out-hashtags" className="mb-0">
                          Hashtags
                        </Label>
                        <span
                          className={`text-[11px] font-mono ${
                            parsedHashtags.length > maxTags
                              ? 'text-rose-600 font-semibold'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {parsedHashtags.length} / {maxTags} tags
                        </span>
                      </div>
                      <Input
                        id="out-hashtags"
                        placeholder="#SocialPilotAI #Workflow"
                        value={hashtagsText}
                        onChange={(e) => setHashtagsText(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="out-cta">Call-to-Action</Label>
                      <Input
                        id="out-cta"
                        placeholder="Learn more on our site"
                        value={cta}
                        onChange={(e) => setCta(e.target.value)}
                      />
                    </div>
                  </div>

                  {currentGeneration && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg border border-[var(--border-subtle)] p-3">
                        <p className="font-semibold text-[var(--text-primary)]">
                          Content Rationale
                        </p>
                        <p className="text-[var(--text-secondary)] mt-1 leading-relaxed">
                          {currentGeneration.contentRationale}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] p-3">
                        <p className="font-semibold text-[var(--text-primary)]">
                          Suggested Posting Time
                        </p>
                        <p className="text-[var(--text-secondary)] mt-1">
                          {currentGeneration.suggestedPostingTime}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Claim Validation Layer */}
                  {liveClaimResult && (
                    <ClaimWarningsPanel
                      warnings={liveClaimResult.warnings}
                      disclaimer={liveClaimResult.disclaimer}
                    />
                  )}

                  {/* Regenerate bar */}
                  {currentGeneration && canAuthor && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <Input
                        placeholder="Optional regeneration note (e.g. shorter, emphasize onboarding)"
                        value={regenFeedback}
                        onChange={(e) => setRegenFeedback(e.target.value)}
                      />
                      <Button
                        variant="outline"
                        loading={regenerateMutation.isPending}
                        onClick={() => regenerateMutation.mutate()}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Regenerate
                      </Button>
                    </div>
                  )}

                  {/* Target Platforms & Save Controls */}
                  <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        Save for:
                      </span>
                      {PLATFORMS.map((p) => {
                        const selected = targetPlatformsForSave.includes(p);
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => toggleSavePlatform(p)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                              selected
                                ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                                : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {selected && <CheckCircle2 className="h-3.5 w-3.5" />}
                            {p}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!caption}
                        onClick={handleCopy}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!canAuthor || !headline || !caption || !cta}
                        loading={savePostMutation.isPending}
                        onClick={() => savePostMutation.mutate(false)}
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save Draft
                      </Button>
                      <Button
                        size="sm"
                        disabled={!canAuthor || !headline || !caption || !cta}
                        loading={savePostMutation.isPending}
                        onClick={() => savePostMutation.mutate(true)}
                      >
                        <Send className="h-3.5 w-3.5" />
                        Save &amp; Submit
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Live Platform Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Platform Preview
                  </h2>
                  <div className="flex gap-1.5">
                    {PLATFORMS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPreviewPlatform(p)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                          previewPlatform === p
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-[var(--bg-muted)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <SocialPostPreview
                  platform={previewPlatform}
                  brandName={selectedProfile?.businessName ?? 'Your Brand'}
                  headline={headline}
                  caption={caption}
                  hashtags={parsedHashtags}
                  cta={cta}
                />
              </div>

              {/* Generation History */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <History className="h-4 w-4 text-[var(--accent)]" />
                    Recent Generation History
                  </CardTitle>
                  <CardDescription>
                    Click any previous generation to reload it into the editor
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {(historyQuery.data ?? []).length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">No generation history yet.</p>
                  ) : (
                    historyQuery.data!.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setBusinessProfileId(item.businessProfileId);
                          applyGenerationToEditor(item);
                          toast.info('Loaded generation into editor');
                        }}
                        className="w-full text-left rounded-lg border border-[var(--border-subtle)] p-3 hover:bg-[var(--bg-muted)] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{item.headline}</p>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">
                            {item.businessProfile?.businessName} · {item.platform} · {item.tone}
                          </p>
                        </div>
                        <Badge variant={item.isDemoMode ? 'amber' : 'indigo'}>
                          {item.isDemoMode ? 'Demo' : item.provider}
                        </Badge>
                      </button>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
