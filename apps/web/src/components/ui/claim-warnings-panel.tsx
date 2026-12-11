'use client';

import React from 'react';
import { AlertTriangle, ShieldCheck, Info } from 'lucide-react';
import { CLAIM_VALIDATION_DISCLAIMER, ClaimWarning } from '@socialpilot/shared';
import { Badge } from './primitives';

export function ClaimWarningsPanel({
  warnings,
  disclaimer = CLAIM_VALIDATION_DISCLAIMER,
  compact = false,
}: {
  warnings: ClaimWarning[];
  disclaimer?: string;
  compact?: boolean;
}) {
  if (!warnings || warnings.length === 0) {
    return (
      <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-500/10 p-3.5 text-xs">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-emerald-900 dark:text-emerald-200">
              No common unverified claim patterns flagged
            </p>
            <p className="text-emerald-800/80 dark:text-emerald-300/80 mt-0.5 leading-relaxed">
              {disclaimer}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 p-4 space-y-3">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-2">
            <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">
              {warnings.length} Factual or Prohibited Claim Warning{warnings.length > 1 ? 's' : ''} Flagged
            </p>
            <Badge variant="amber">Review Required</Badge>
          </div>
          <p className="text-[11px] text-amber-900/80 dark:text-amber-300/80 mt-1 flex items-start gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{disclaimer}</span>
          </p>
        </div>
      </div>

      {!compact && (
        <ul className="space-y-2">
          {warnings.map((warning) => (
            <li
              key={warning.id}
              className="rounded-lg border border-amber-200/80 dark:border-amber-500/30 bg-[var(--bg-surface)] p-3 text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                  &quot;{warning.matchedText}&quot;
                </span>
                <Badge variant={warning.severity === 'HIGH' ? 'rose' : 'amber'}>
                  {warning.severity} / {warning.category.replace(/_/g, ' ')}
                </Badge>
              </div>
              <p className="text-[var(--text-primary)]">{warning.reason}</p>
              <p className="text-[var(--text-secondary)]">Suggestion: {warning.suggestion}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
