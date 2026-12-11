import { test, expect } from '@playwright/test';

test('complete production-readiness E2E user journey', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      // Ignore expected 409 status response console noise during negative unapproved-publish check if browser logs network errors
      const text = msg.text();
      if (!text.includes('409')) {
        consoleErrors.push(text);
      }
    }
  });

  const ts = Date.now();
  const testEmail = `e2e-${ts}@socialpilot.test`;

  // 1. Register new user + workspace
  await page.goto('/register');
  await page.getByLabel('Full Name').fill('Audit Reviewer');
  await page.getByLabel('Work Email').fill(testEmail);
  await page.getByLabel('Workspace Name').fill(`Audit Studio ${ts}`);
  await page.getByLabel('Password (8+ characters)').fill('AuditPass123!');
  await page.getByRole('button', { name: /Create Account & Workspace/i }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'Workspace Dashboard' })).toBeVisible();
  await expect(page.getByText(`Audit Studio ${ts}`).first()).toBeVisible();

  // 2. Create Business Profile
  await page.getByRole('link', { name: 'Business Profiles' }).click();
  await expect(page).toHaveURL('/profiles');
  await page.getByRole('button', { name: /Create First Business Profile|New Business Profile/i }).first().click();

  await page.getByLabel('Business Name').fill('Nexus Audit Systems');
  await page.getByLabel('Industry').fill('Enterprise SaaS');
  await page.getByLabel('Business Description').fill(
    'Nexus Audit Systems provides team workflow governance and automated checklists.',
  );
  await page.getByLabel('Website URL').fill('https://nexusaudit.example.com');
  await page.getByLabel('Products & Services').fill('Checklist Engine, Governance Audit Logs');
  await page.getByLabel('Target Audience').fill('Engineering managers and operations leads');
  await page.getByLabel('Brand Voice').fill('Clear, evidence-first, concise');
  await page
    .getByLabel('Approved Facts (one per line)')
    .fill('Role-based approval trails for Admin and Editor seats');
  await page
    .getByLabel('Prohibited Claims (one per line)')
    .fill('100% uptime guarantee\nSOC 2 Type II certified');

  await page.getByRole('button', { name: 'Create Profile' }).click();
  await expect(page.getByText('Nexus Audit Systems').first()).toBeVisible();

  // 3. Generate AI Content in Demo Mode -> Edit -> Save Draft
  await page.getByRole('link', { name: 'AI Content Studio' }).click();
  await expect(page).toHaveURL('/studio');
  await expect(page.getByText(/Demo Fallback Mode|Visible Demo Mode Notice/i).first()).toBeVisible();

  const topic1 = `Checklist Audit Trail ${ts}`;
  await page.getByLabel('Content Topic').fill(topic1);
  await page.getByRole('button', { name: 'Generate Content' }).click();
  await expect(page.getByLabel('Headline')).toHaveValue(new RegExp(topic1), { timeout: 10_000 });

  // Edit generated headline and caption before saving draft
  const editedHeadline = `Edited ${topic1}`;
  await page.getByLabel('Headline').fill(editedHeadline);
  await page.getByLabel('Caption').fill(
    'Nexus Audit Systems enforces role-based approval trails for Admin and Editor seats before publishing.',
  );
  await page.getByRole('button', { name: 'Save Draft' }).click();

  await expect(page).toHaveURL(/\/posts\/.+/);
  const firstPostUrl = page.url();
  const firstPostId = firstPostUrl.split('/posts/')[1];
  await expect(page.getByText('Draft').first()).toBeVisible();

  // 4. Attempt to publish or schedule WITHOUT approval (UI hides controls + API enforces 409)
  await expect(page.getByRole('button', { name: /Publish Now \(Mock\)/i })).toHaveCount(0);
  const unapprovedStatus = await page.evaluate(async (postId) => {
    const res = await fetch(`http://localhost:4000/api/v1/posts/${postId}/publish-now`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    return res.status;
  }, firstPostId);
  expect(unapprovedStatus).toBe(409);

  // 5. Submit for approval -> Reject flow
  await page.getByRole('button', { name: 'Submit for Approval' }).click();
  await expect(page.getByText('Pending Approval').first()).toBeVisible();

  await page.getByRole('link', { name: 'Approval Center' }).click();
  await expect(page).toHaveURL('/approvals');
  await expect(page.getByText(editedHeadline).first()).toBeVisible();

  await page.getByRole('button', { name: 'Reject', exact: true }).first().click();
  await page.getByLabel('Reason / Required Revisions').fill('Please add a concrete governance CTA.');
  await page.getByRole('button', { name: /Confirm Rejection|Submit Decision/i }).click();

  // Verify rejected tab shows post & reason
  await page.getByRole('button', { name: /Rejected \(1\)/i }).click();
  await expect(page.getByText(editedHeadline).first()).toBeVisible();
  await expect(page.getByText(/Please add a concrete governance CTA\./i)).toBeVisible();

  // 6. Revise rejected post -> resubmit -> approve -> verify edit invalidates approval -> re-approve
  await page.getByRole('link', { name: 'Revise Post' }).first().click();
  await expect(page).toHaveURL(new RegExp(`/posts/${firstPostId}`));
  await page.getByLabel('Call-to-Action').fill('Review your weekly governance checklist.');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await page.getByRole('button', { name: 'Submit for Approval' }).click();
  await expect(page.getByText('Pending Approval').first()).toBeVisible();

  await page.getByRole('button', { name: 'Approve Post' }).click();
  await expect(page.getByText('Approved', { exact: true }).first()).toBeVisible();

  // Editing an approved post invalidates previous approval!
  await page.getByLabel('Headline').fill(`${editedHeadline} v2`);
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByText('Draft', { exact: true }).first()).toBeVisible();

  // Re-submit & re-approve so we can schedule and mock-publish
  await page.getByRole('button', { name: 'Submit for Approval' }).click();
  await page.getByRole('button', { name: 'Approve Post' }).click();
  await expect(page.getByText('Approved', { exact: true }).first()).toBeVisible();

  // 7. Schedule approved post on Calendar -> verify scheduled status -> Publish Now (Mock) via BullMQ
  await page.getByRole('link', { name: 'Content Calendar' }).click();
  await expect(page).toHaveURL('/calendar');
  await page.getByRole('button', { name: /Schedule Approved Post/i }).click();
  await page.getByRole('button', { name: 'Confirm Schedule' }).click();
  await expect(page.getByText(`${editedHeadline} v2`).first()).toBeVisible();

  // Switch to List view & open post details to trigger immediate BullMQ execution
  await page.getByRole('button', { name: 'list', exact: true }).click();
  await page.getByRole('button', { name: 'Details' }).first().click();
  await page.getByRole('link', { name: 'Open Post Details' }).click();
  await expect(page.getByText('Scheduled').first()).toBeVisible();

  await page.getByRole('button', { name: /Publish Now \(Mock\)/i }).click();

  // 8. Verify BullMQ Worker processes job -> Publishing Queue & Publishing History
  await page.getByRole('link', { name: 'Publishing Queue' }).click();
  await expect(page).toHaveURL('/queue');
  const firstJobCard = page.locator('[data-testid="publishing-job-card"]', {
    hasText: `${editedHeadline} v2`,
  }).first();
  await expect(firstJobCard.getByText(/Published \(Mock\)/i)).toBeVisible({ timeout: 15_000 });

  await page.getByRole('link', { name: 'Publishing History' }).click();
  await expect(page).toHaveURL('/history');
  await expect(page.getByText(`${editedHeadline} v2`).first()).toBeVisible();
  await expect(page.getByText(/mock_fb_/i).first()).toBeVisible();

  // 8b. Verify deterministic failure -> automatic BullMQ retries -> Admin Retry recovery in Queue UI
  await page.getByRole('link', { name: 'All Posts' }).click();
  await expect(page).toHaveURL('/posts');
  await page.getByRole('button', { name: 'Create Post' }).click();
  const retryTitle = `Retry Flow Post ${ts}`;
  await page.getByLabel('Headline').fill(retryTitle);
  await page.getByLabel('Caption').fill('Testing worker retries and Admin retry recovery.');
  await page.getByLabel('Call-to-Action').fill('Check publishing queue.');
  await page.getByRole('button', { name: /Save & Submit/i }).click();
  await expect(page).toHaveURL(/\/posts\/.+/);

  await page.getByRole('button', { name: 'Approve Post' }).click();
  await expect(page.getByText('Approved', { exact: true }).first()).toBeVisible();
  await page.getByLabel('Simulate Failure').check();
  await page.getByRole('button', { name: /Publish Now \(Mock\)/i }).click();

  await page.getByRole('link', { name: 'Publishing Queue' }).click();
  await expect(page).toHaveURL('/queue');
  const retryCard = page.locator('[data-testid="publishing-job-card"]', {
    hasText: retryTitle,
  }).first();
  await expect(retryCard.getByText('Failed', { exact: true })).toBeVisible({ timeout: 20_000 });
  await retryCard.getByRole('button', { name: 'Retry' }).click();
  await expect(retryCard.getByText(/Published \(Mock\)/i)).toBeVisible({ timeout: 15_000 });

  // 9. Verify Dashboard & Analytics reflect real PostgreSQL counts (2 Published Posts)
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByText('2 mock platform job(s)')).toBeVisible();

  await page.getByRole('link', { name: 'Analytics' }).click();
  await expect(page).toHaveURL('/analytics');
  await expect(page.getByText(/Simulated Engagement Analytics/i)).toBeVisible();

  // 10. Theme Toggle & Mobile Responsiveness Check
  await page.getByRole('button', { name: /Switch to dark theme/i }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: /Switch to light theme/i }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeVisible();
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('button', { name: 'Close navigation menu' }).click();
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  expect(hasOverflow).toBe(false);

  expect(consoleErrors).toEqual([]);
});
