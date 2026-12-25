import { expect, test } from '@playwright/test';
import { Api, nzTime, openPage, taskRow, typeTime } from './app';

let api: Api;
test.beforeEach(async () => { api = await Api.open(); });
test.afterEach(() => api.close());

test('a task waits until the tenant is back, then can be arranged', async ({ page }) => {
  const property = await api.addProperty('Waiting');
  const task = await api.addTask(property.id, { notes: 'Tenant overseas' });
  const row = taskRow(page, property.address);
  const drawer = page.getByRole('dialog', { name: 'Edit task' });
  const save = async () => {
    await drawer.getByRole('button', { name: 'Save' }).click();
    await expect(drawer).toBeHidden();
  };

  await openPage(page, '/tasks');
  await row.click();
  await typeTime(drawer.getByRole('textbox', { name: 'Wait until' }), nzTime(12, '00:00').format('MM/DD'));
  await save();
  const day = nzTime(12, '00:00').format('YYYY-MM-DD');
  expect(await api.tasks(property.id)).toMatchObject([{ waitUntil: day, scheduledAt: null }]);

  await expect(row).toBeHidden();
  await page.getByRole('button', { name: /^(right |down )?Waiting/ }).click();
  await expect(row).toContainText('Arrange from');

  await page.goto('/calendar');
  await expect(page.getByRole('link', { name: property.address.split(',')[0] })).toContainText('Waiting until');
  await page.goto(`/properties/${property.id}`);
  await expect(page.getByRole('link', { name: /^Waiting until/ })).toBeVisible();
  await page.goto('/tasks');

  // Saving from a page that does not know the date keeps it.
  await api.updateTask(task, { waitUntil: undefined, notes: 'Called again' });
  expect(await api.tasks(property.id)).toMatchObject([{ waitUntil: day, notes: 'Called again' }]);

  await page.clock.setSystemTime(nzTime(12, '09:00').toDate());
  await page.reload();
  await expect(row).toContainText('Ready to arrange since');

  await row.getByRole('button', { name: 'Set time' }).click();
  await drawer.getByRole('button', { name: 'Tomorrow' }).click();
  await expect(drawer.getByRole('textbox', { name: 'Wait until' })).toBeHidden();
  await save();
  const [saved] = await api.tasks(property.id);
  expect(saved.waitUntil).toBeNull();
  expect(saved.scheduledAt).not.toBeNull();
});
