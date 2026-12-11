import { test, expect } from '@playwright/test';

test('dashboard supports the complete harness flow on desktop and mobile', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByLabel('Dashboard token').fill('browser-test-token-only-123456789');
  await page.getByRole('button', { name: 'Open workspace' }).click();
  await expect(page.getByRole('heading', { name: 'A little less on your plate.' })).toBeVisible();
  await expect(page.locator('#mode-badge')).toHaveText('Offline demo');
  await page.getByRole('button', { name: 'Remember a preference', exact: true }).click();
  await page.getByRole('button', { name: 'Send task' }).click();
  await page.getByRole('link', { name: 'Memory', exact: true }).click();
  await expect(page.locator('#memory-list')).toContainText('summary_style', { timeout: 15000 });
  await page.getByRole('link', { name: 'Inbox', exact: false }).click();
  await page.getByRole('button', { name: 'Create a script', exact: true }).click();
  await page.getByRole('button', { name: 'Send task' }).click();
  await page.getByRole('link', { name: 'Approvals', exact: false }).click();
  await expect(page.getByRole('button', { name: 'Approve action' }).first()).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Approve action' }).first().click();
  await page.getByRole('link', { name: 'Workspace', exact: true }).click();
  await expect(page.locator('#file-list')).toContainText('hello.py');
  await page.locator('.task-row').filter({ hasText: 'hello.py' }).getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Hello from Relay');
  await page.getByRole('button', { name: 'Close details' }).click();
  await page.getByRole('link', { name: 'Timers', exact: true }).click();
  await page.getByRole('button', { name: 'Try a 15-second reminder' }).click();
  await expect(page.locator('#timer-list')).toContainText('15-second check-in');
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.locator('#toast').evaluate(el => { el.hidden = true; });
  await page.screenshot({ path: 'artifacts/dashboard-desktop.png', fullPage: true });
  expect(errors).toEqual([]);
  // Closing the entire browser page does not stop the server scheduler.
  await page.close();
});

test('timer results are delivered after returning to the dashboard', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Dashboard token').fill('browser-test-token-only-123456789');
  await page.getByRole('button', { name: 'Open workspace' }).click();
  await page.getByRole('link', { name: 'Outbox', exact: true }).click();
  await expect(page.locator('#outbox-list')).toContainText('take a short break', { timeout: 30000 });
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.locator('#outbox-list')).toContainText('Read');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await page.locator('#toast').evaluate(el => { el.hidden = true; });
  await page.screenshot({ path: 'artifacts/dashboard-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Dashboard token')).toBeVisible();
  await page.getByRole('link', { name: 'View project and source artifacts' }).click();
  await expect(page.getByRole('heading', { name: 'An agent that keeps the thread.' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.locator('#trace-stage')).toHaveText('PERMISSION GATE');
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: 'artifacts/project-showcase.png', fullPage: true });
});
