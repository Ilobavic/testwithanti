import { test, expect } from '@playwright/test';

test.describe('NEXUS End-to-End User Journeys', () => {
  test('redirects unauthenticated users from protected routes to login', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /sign in to nexus/i })).toBeVisible();
  });

  test('registers a new account, completes profile setup, and sees onboarding', async ({ page }) => {
    const unique = `${Date.now()}`;
    await page.goto('/register');

    await page.getByLabel(/full name/i).fill('E2E Tester');
    await page.getByLabel(/work email/i).fill(`e2e-${unique}@nexus.test`);
    await page.getByLabel(/workspace name/i).fill(`E2E Workspace ${unique}`);
    await page.getByLabel(/password/i).fill('SecurePass123!');
    await page.getByRole('button', { name: /create account/i }).click();

    await expect(page).toHaveURL(/\/profile-setup/);
    await page.getByLabel(/job title/i).fill('QA Architect');
    await page.getByRole('button', { name: /continue to workspace/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText(/getting started with nexus/i)).toBeVisible();
    await page.getByRole('button', { name: /skip tour/i }).click();
    await expect(page.getByText(/welcome back, e2e/i)).toBeVisible();
  });

  test('demo login, project creation, task workflow across views, messaging, and settings', async ({
    page,
  }) => {
    test.setTimeout(60000);
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/login');
    await page.getByRole('button', { name: /fill demo/i }).click();
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText(/total projects/i)).toBeVisible();

    const sidebar = page.getByRole('navigation', { name: /primary navigation/i });

    // Create project & verify persistence
    await sidebar.getByRole('link', { name: /^Projects/ }).click();
    await expect(page).toHaveURL(/\/projects/);

    const projName = `E2E Project ${Date.now()}`;
    await page.getByRole('button', { name: /new project/i }).click();
    await page.getByLabel(/project name/i).fill(projName);
    await page.getByLabel(/description/i).fill('Automated E2E verification project');
    await page.getByRole('button', { name: /create project/i }).click();
    await expect(page.getByText(projName)).toBeVisible();

    // Switch to List view and reload to verify DB persistence
    await page.getByRole('button', { name: /list view/i }).click();
    await page.reload();
    await expect(page.getByText(projName)).toBeVisible();

    // Tasks workflow: create task, switch between Kanban, Table, and Calendar
    await sidebar.getByRole('link', { name: /^Tasks/ }).click();
    await expect(page).toHaveURL(/\/tasks/);

    const taskTitle = `E2E Task ${Date.now()}`;
    await page.getByRole('button', { name: /new task/i }).click();
    await page.getByLabel(/task title/i).fill(taskTitle);
    await page.getByRole('button', { name: /create task/i }).click();
    await expect(page.getByText(taskTitle)).toBeVisible();

    await page.getByRole('button', { name: 'Table' }).click();
    await expect(page.getByText(taskTitle)).toBeVisible();

    // Messages
    await sidebar.getByRole('link', { name: /^Messages/ }).click();
    await expect(page).toHaveURL(/\/messages/);
    await expect(page.getByText(/product & engineering/i)).toBeVisible();
    const msgContent = `E2E message ${Date.now()}`;
    await page.getByPlaceholder(/write a message/i).fill(msgContent);
    await page.getByRole('button', { name: /send/i }).click();
    await expect(page.getByText(msgContent).last()).toBeVisible();

    // Command Palette (Ctrl+K)
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: /command palette/i })).toBeVisible();
    await page.getByPlaceholder(/search projects/i).fill('Analytics');
    await page.getByRole('button', { name: /go to analytics/i }).click();
    await expect(page).toHaveURL(/\/analytics/);
    await expect(page.getByText(/project completion rate/i)).toBeVisible();

    // Calendar, Files, Notifications, Team, Settings
    await sidebar.getByRole('link', { name: /^Calendar/ }).click();
    await expect(page).toHaveURL(/\/calendar/);

    await sidebar.getByRole('link', { name: /^Files/ }).click();
    await expect(page).toHaveURL(/\/files/);

    await sidebar.getByRole('link', { name: /^Notifications/ }).click();
    await expect(page).toHaveURL(/\/notifications/);

    await sidebar.getByRole('link', { name: /^Team/ }).click();
    await expect(page).toHaveURL(/\/team/);

    await sidebar.getByRole('link', { name: /^Settings/ }).click();
    await expect(page).toHaveURL(/\/settings/);
    await page.getByRole('button', { name: /appearance & notifications/i }).click();
    await page.getByRole('button', { name: /^dark$/i }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('button', { name: /^light$/i }).click();

    // Mobile responsiveness check
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole('button', { name: /open navigation menu/i }).click();
    await expect(page.getByRole('navigation', { name: /primary navigation/i })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
