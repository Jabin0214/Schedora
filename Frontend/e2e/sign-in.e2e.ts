import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test('sign in, and stay signed in after a reload', async ({ page }) => {
  await page.goto('/tasks');
  await page.getByLabel('Username').fill(process.env.E2E_USERNAME!);
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('用户名或密码错误')).toBeVisible();

  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: /Add Task$/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Add Task$/ })).toBeVisible();
});
