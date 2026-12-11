import { test, expect } from '@playwright/test';

test('end-to-end SocialPilot AI workflow across all modules, worker, dark theme, and mobile viewport', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  // 1. Login as seeded Admin
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: /Sign in to SocialPilot AI/i })).toBeVisible();

  await page.getByLabel('Email Address').fill('admin@socialpilot.demo');
  await page.getByLabel('Password').fill('DemoAdmin123!');
  await page.getByRole('button', { name: /Sign In to Workspace/i }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'Workspace Dashboard' })).toBeVisible();

  // 2. Business Profiles page
  await page.getByRole('link', { name: 'Business Profiles' }).click();
  await expect(page).toHaveURL('/profiles');
  await expect(page.getByText('Rudra Cloud Suite')).toBeVisible();

  // 3. AI Content Studio -> Generate in Demo Mode -> Save & Submit
  await page.getByRole('link', { name: 'AI Content Studio' }).click();
  await expect(page).toHaveURL('/studio');
  await expect(page.getByText(/Demo Fallback Mode|Visible Demo Mode Notice/i).first()).toBeVisible();

  const uniqueTopic = `E2E Approval Flow ${Date.now()}`;
  await page.getByLabel('Content Topic').fill(uniqueTopic);
  await page.getByRole('button', { name: 'Generate Content' }).click();

  await expect(page.getByLabel('Headline')).toHaveValue(new RegExp(uniqueTopic), {
    timeout: 10_000,
  });

  await page.getByRole('button', { name: /Save & Submit/i }).click();
  await expect(page).toHaveURL(/\/posts\/.+/);
  await expect(page.getByText('Pending Approval').first()).toBeVisible();

  // 4. All Posts search/filter
  await page.getByRole('link', { name: 'All Posts' }).click();
  await expect(page).toHaveURL('/posts');
  await expect(page.getByText(uniqueTopic).first()).toBeVisible();

  // 5. Approval Center -> Approve
  await page.getByRole('link', { name: 'Approval Center' }).click();
  await expect(page).toHaveURL('/approvals');
  const postCard = page
    .locator('div', { hasText: uniqueTopic })
    .filter({ has: page.getByRole('button', { name: 'Approve' }) })
    .first();
  await expect(postCard).toBeVisible();

  const checkbox = postCard.getByRole('checkbox');
  if (await checkbox.count()) {
    await checkbox.check();
  }
  await postCard.getByRole('button', { name: 'Approve' }).click();

  // 6. Open Approved post & Publish Now (Mock) via BullMQ worker
  await page.getByRole('button', { name: /Approved \(/i }).click();
  await expect(page.getByText(uniqueTopic).first()).toBeVisible();
  await page
    .locator('div', { hasText: uniqueTopic })
    .getByRole('link', { name: 'Schedule / Publish' })
    .first()
    .click();

  await expect(page).toHaveURL(/\/posts\/.+/);
  await page.getByRole('button', { name: /Publish Now \(Mock\)/i }).click();

  // 7. Verify Publishing Queue -> BullMQ worker completes job as Published (Mock)
  await page.getByRole('link', { name: 'Publishing Queue' }).click();
  await expect(page).toHaveURL('/queue');
  await expect(page.getByText(uniqueTopic).first()).toBeVisible();
  await expect(
    page
      .locator('div', { hasText: uniqueTopic })
      .getByText(/Published \(Mock\)/i)
      .first(),
  ).toBeVisible({ timeout: 15_000 });

  // 8. Check Content Calendar, Publishing History, Analytics, Settings
  await page.getByRole('link', { name: 'Content Calendar' }).click();
  await expect(page).toHaveURL('/calendar');
  await expect(page.getByRole('heading', { name: 'Content Calendar' })).toBeVisible();

  await page.getByRole('link', { name: 'Publishing History' }).click();
  await expect(page).toHaveURL('/history');
  await expect(page.getByText(uniqueTopic).first()).toBeVisible();

  await page.getByRole('link', { name: 'Analytics' }).click();
  await expect(page).toHaveURL('/analytics');
  await expect(page.getByText(/Simulated Engagement Analytics/i)).toBeVisible();

  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL('/settings');
  await expect(page.getByText(/Infrastructure & AI Provider Status/i)).toBeVisible();

  // 9. Theme Toggle check (Light -> Dark -> Light)
  await page.getByRole('button', { name: /Switch to dark theme/i }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: /Switch to light theme/i }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);

  // 10. Mobile responsiveness check (390x844, no horizontal overflow)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Workspace Dashboard' })).toBeVisible();
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  expect(hasOverflow).toBe(false);

  expect(consoleErrors).toEqual([]);
});
