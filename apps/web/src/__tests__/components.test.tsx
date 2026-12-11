import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ClaimWarningsPanel } from '../components/ui/claim-warnings-panel';
import { PostStatusBadge, PlatformBadge } from '../components/ui/status-badge';
import { SocialPostPreview } from '../components/ui/social-preview';

describe('SocialPilot AI UI Components', () => {
  it('renders factual claim warnings and non-guarantee disclaimer', () => {
    render(
      <ClaimWarningsPanel
        warnings={[
          {
            id: 'w1',
            severity: 'HIGH',
            category: 'PROHIBITED_CLAIM',
            matchedText: '100% uptime guarantee',
            reason: 'Matches prohibited claim configured on brand.',
            suggestion: 'Remove guarantee phrase.',
          },
        ]}
      />,
    );

    expect(screen.getByText(/1 Factual or Prohibited Claim Warning Flagged/i)).toBeInTheDocument();
    expect(screen.getByText(/"100% uptime guarantee"/i)).toBeInTheDocument();
    expect(screen.getByText(/does not guarantee factual accuracy/i)).toBeInTheDocument();
  });

  it('renders post status and platform badges cleanly', () => {
    render(
      <div>
        <PostStatusBadge status="PENDING_APPROVAL" />
        <PostStatusBadge status="PUBLISHED" />
        <PlatformBadge platform="FACEBOOK" />
        <PlatformBadge platform="INSTAGRAM" />
      </div>,
    );

    expect(screen.getByText('Pending Approval')).toBeInTheDocument();
    expect(screen.getByText('Published (Mock)')).toBeInTheDocument();
    expect(screen.getByText('Facebook')).toBeInTheDocument();
    expect(screen.getByText('Instagram')).toBeInTheDocument();
  });

  it('renders live social preview with brand name, caption, cta, and hashtags', () => {
    render(
      <SocialPostPreview
        platform="INSTAGRAM"
        brandName="Rudra Cloud Suite"
        headline="Weekly Approval Clarity"
        caption="Streamline campaign reviews with immutable trails."
        hashtags={['#Operations', '#SocialPilotAI']}
        cta="Read our workflow guide."
      />,
    );

    expect(screen.getByText('Instagram Post Preview')).toBeInTheDocument();
    expect(screen.getByText('Rudra Cloud Suite')).toBeInTheDocument();
    expect(screen.getByText('Weekly Approval Clarity')).toBeInTheDocument();
    expect(screen.getByText(/CTA: Read our workflow guide\./i)).toBeInTheDocument();
    expect(screen.getByText('#Operations #SocialPilotAI')).toBeInTheDocument();
  });
});
