import { test, expect } from '@playwright/test';

const APP_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';

test.describe('CollabFlow E2E Journey', () => {
  test('landing page and auth routes load cleanly', async ({ page }) => {
    await page.goto(APP_URL);
    await expect(page.getByText('CollabFlow')).toBeVisible();
    await page.getByRole('link', { name: /Get Started/i }).click();
    await expect(page).toHaveURL(/\/register/);
  });

  test('full collaborative workflow (requires running API + DB)', async ({ page }) => {
    test.skip(!process.env.RUN_FULL_E2E, 'Set RUN_FULL_E2E=1 when API & DB are running');

    const uniqueEmail = `e2e_${Date.now()}@collabflow.dev`;
    await page.goto(`${APP_URL}/register`);
    await page.getByPlaceholder('Alice Mercer').fill('E2E Tester');
    await page.getByPlaceholder('alice@company.com').fill(uniqueEmail);
    await page.locator('input[type="password"]').nth(0).fill('Password123!');
    await page.locator('input[type="password"]').nth(1).fill('Password123!');
    await page.getByRole('button', { name: /Create account/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);

    // Create organization
    await page.goto(`${APP_URL}/settings/organization`);
    await page.getByPlaceholder('Organization name...').fill(`E2E Org ${Date.now()}`);
    await page.getByRole('button', { name: 'Create' }).click();

    // Create project & open board
    await page.goto(`${APP_URL}/projects`);
    await page.getByRole('button', { name: /New Project/i }).click();
    await page.getByPlaceholder('e.g. Mobile App v2').fill('E2E Project');
    await page.getByRole('button', { name: 'Create Project' }).click();
    await page.getByRole('button', { name: /Open Board/i }).first().click();

    await expect(page).toHaveURL(/\/board/);
  });
});
