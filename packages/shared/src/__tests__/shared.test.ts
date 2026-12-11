import { describe, it, expect } from 'vitest';
import {
  canTransitionPostStatus,
  validateContentClaims,
  aiStructuredOutputSchema,
  buildCanonicalPostContentString,
} from '../index';

describe('@socialpilot/shared', () => {
  it('enforces valid post status transitions', () => {
    expect(canTransitionPostStatus('DRAFT', 'PENDING_APPROVAL')).toBe(true);
    expect(canTransitionPostStatus('DRAFT', 'PUBLISHED')).toBe(false);
    expect(canTransitionPostStatus('PENDING_APPROVAL', 'APPROVED')).toBe(true);
    expect(canTransitionPostStatus('APPROVED', 'SCHEDULED')).toBe(true);
    expect(canTransitionPostStatus('PUBLISHED', 'DRAFT')).toBe(false);
  });

  it('flags prohibited claims, ungrounded prices, stats, and guarantees', () => {
    const result = validateContentClaims(
      {
        headline: 'Get 300% faster growth for $49/month',
        caption: 'Our SOC 2 Type II certified platform offers a 100% uptime guarantee and 5-star reviews.',
        cta: 'Start risk-free today!',
      },
      {
        businessName: 'Rudra Cloud Suite',
        description: 'Workflow coordination platform',
        productsAndServices: 'Approval engine',
        prohibitedClaims: ['SOC 2 Type II certified', '300% faster'],
        approvedFacts: ['Role-based access control'],
      },
    );

    expect(result.requiresReview).toBe(true);
    expect(result.warnings.some((w) => w.category === 'PROHIBITED_CLAIM')).toBe(true);
    expect(result.warnings.some((w) => w.category === 'UNVERIFIED_PRICE')).toBe(true);
    expect(result.warnings.some((w) => w.category === 'GUARANTEE_CLAIM')).toBe(true);
    expect(result.disclaimer).toContain('does not guarantee factual accuracy');
  });

  it('does not flag facts explicitly grounded in approvedFacts', () => {
    const result = validateContentClaims(
      {
        headline: 'Ships within 3 to 5 business days',
        caption: 'Dermatologist tested daily moisturizer packaged in recyclable glass.',
        cta: 'Learn about our routine',
      },
      {
        businessName: 'Verve Botanical',
        description: 'Skincare formulas',
        productsAndServices: 'Moisturizer',
        prohibitedClaims: ['cures eczema'],
        approvedFacts: ['Ships across India within 3 to 5 business days', 'Dermatologist tested'],
      },
    );

    expect(result.warnings).toHaveLength(0);
    expect(result.requiresReview).toBe(false);
  });

  it('normalizes hashtags in AI structured output schema', () => {
    const parsed = aiStructuredOutputSchema.parse({
      caption: 'Clear operational workflows keep teams aligned every week.',
      headline: 'Streamline team reviews',
      hashtags: ['Operations', '##Workflow'],
      cta: 'Explore our templates',
      contentRationale: 'Grounded in team alignment facts.',
      suggestedPostingTime: 'Tuesday 10:00 AM UTC',
      factualClaimWarnings: [],
    });

    expect(parsed.hashtags).toEqual(['#Operations', '#Workflow']);
  });

  it('produces deterministic canonical post strings regardless of hashtag or platform order', () => {
    const a = buildCanonicalPostContentString({
      businessProfileId: 'bp1',
      headline: 'Hello',
      caption: 'World',
      hashtags: ['#B', '#a'],
      cta: 'Go',
      targetPlatforms: ['INSTAGRAM', 'FACEBOOK'],
    });
    const b = buildCanonicalPostContentString({
      businessProfileId: 'bp1',
      headline: 'Hello',
      caption: 'World',
      hashtags: ['#A', '#b'],
      cta: 'Go',
      targetPlatforms: ['FACEBOOK', 'INSTAGRAM'],
    });
    expect(a).toBe(b);
  });
});
