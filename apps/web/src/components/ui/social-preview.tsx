'use client';

import React from 'react';
import { Platform } from '@socialpilot/shared';
import { Globe, Heart, MessageCircle, Share2, Bookmark } from 'lucide-react';
import { Badge } from './primitives';

export function SocialPostPreview({
  platform,
  brandName,
  headline,
  caption,
  hashtags,
  cta,
}: {
  platform: Platform;
  brandName: string;
  headline: string;
  caption: string;
  hashtags: string[];
  cta: string;
}) {
  const initials = brandName
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 flex items-center justify-between">
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {platform === 'FACEBOOK' ? 'Facebook Feed Preview' : 'Instagram Post Preview'}
        </span>
        <Badge variant="neutral">Simulated Layout</Badge>
      </div>

      <div className="p-4 space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-xs font-semibold border border-[var(--border-subtle)]">
            {initials || 'SP'}
          </div>
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)] leading-tight">
              {brandName}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
              <span>Just now</span>
              <span>·</span>
              <Globe className="h-3 w-3" />
            </p>
          </div>
        </div>

        {headline && (
          <p className="text-sm font-semibold text-[var(--text-primary)]">{headline}</p>
        )}

        <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
          {caption || 'Your generated or edited caption will preview here.'}
        </p>

        {cta && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3 py-2 text-xs font-medium text-[var(--accent)]">
            CTA: {cta}
          </div>
        )}

        {hashtags.length > 0 && (
          <p className="text-xs text-[var(--accent)] leading-relaxed break-words">
            {hashtags.join(' ')}
          </p>
        )}

        <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[var(--text-muted)] text-xs">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <Heart className="h-3.5 w-3.5" /> Like
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="h-3.5 w-3.5" /> Comment
            </span>
            <span className="inline-flex items-center gap-1">
              <Share2 className="h-3.5 w-3.5" /> Share
            </span>
          </div>
          {platform === 'INSTAGRAM' && <Bookmark className="h-3.5 w-3.5" />}
        </div>
      </div>
    </div>
  );
}
