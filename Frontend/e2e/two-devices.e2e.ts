import { expect, test } from '@playwright/test';
import { Api, chooseTaskAction, nzTime, openPage, taskRow } from './app';

// The Tasks page stays open on the computer while the phone is used on site.

let api: Api;
test.beforeEach(async () => { api = await Api.open(); });
test.afterEach(() => api.close());

test('moving a visit keeps the report saved on the phone meanwhile', async ({ page }) => {
  const property = await api.addProperty('Merge');
  const task = await api.addTask(property.id, { scheduledAt: nzTime(1, '10:00').toISOString(), notes: 'Key 12' });
  await openPage(page, '/tasks');
  await taskRow(page, property.address).click();
  await api.updateTask(task, { notes: 'Key 12\n\n【检查记录】\nAll good', isBillable: true });

  const drawer = page.getByRole('dialog', { name: 'Edit task' });
  await drawer.getByRole('button', { name: 'In a week' }).click();
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer).toBeHidden();

  const [saved] = await api.tasks(property.id);
  expect(saved).toMatchObject({ notes: 'Key 12\n\n【检查记录】\nAll good', isBillable: true });
  expect(new Date(saved.scheduledAt!)).toEqual(nzTime(7, '10:00').toDate());
});

test('notes changed on both devices are not overwritten', async ({ page }) => {
  const property = await api.addProperty('Conflict');
  const task = await api.addTask(property.id, { notes: 'Key 12' });
  await openPage(page, '/tasks');
  await taskRow(page, property.address).click();
  await api.updateTask(task, { notes: 'Report from the phone' });

  const drawer = page.getByRole('dialog', { name: 'Edit task' });
  await drawer.getByLabel('Notes').fill('Key 13');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/notes were changed/i)).toBeVisible();
  await expect(drawer.getByLabel('Notes')).toHaveValue('Key 13');
  expect((await api.tasks(property.id))[0].notes).toBe('Report from the phone');
});

test('a task already finished on the phone leaves the list when it is used here', async ({ page }) => {
  const [done, deleted] = [await api.addProperty('Gone'), await api.addProperty('Gone')];
  const doneTask = await api.addTask(done.id, { scheduledAt: nzTime(-1, '10:00').toISOString() });
  const deletedTask = await api.addTask(deleted.id);
  await openPage(page, '/tasks');
  await expect(taskRow(page, deleted.address)).toBeVisible();
  await api.send('POST', `inspectiontasks/${doneTask.id}/complete`, { executionDate: nzTime(-1, '10:00').toISOString() });
  await api.send('DELETE', `inspectiontasks/${deletedTask.id}`);

  await chooseTaskAction(page, deleted.address, 'Delete');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(taskRow(page, deleted.address)).toBeHidden();
  await expect(taskRow(page, done.address)).toBeHidden();
  expect(await api.records(done.id)).toHaveLength(1);
});

test('the same task or record changed twice at once gives a clear answer', async () => {
  const property = await api.addProperty('Race');
  const statuses = async (send: () => Promise<number>) => (await Promise.all([send(), send(), send()])).sort();

  for (let round = 0; round < 3; round++) {
    const task = await api.addTask(property.id);
    expect(await statuses(() => api.status('DELETE', `inspectiontasks/${task.id}`))).toEqual([204, 404, 404]);

    const visit = await api.addTask(property.id);
    const executionDate = nzTime(-1, '10:00').toISOString();
    expect(await statuses(() => api.status('POST', `inspectiontasks/${visit.id}/complete`, { executionDate }))).toEqual([204, 404, 404]);

    const [record] = await api.records(property.id);
    expect(await statuses(() => api.status('DELETE', `inspectionrecords/${record.id}`))).toEqual([204, 404, 404]);
    expect(await api.records(property.id)).toEqual([]);
  }
});
