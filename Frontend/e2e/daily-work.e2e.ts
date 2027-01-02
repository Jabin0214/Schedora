import { expect, test } from '@playwright/test';
import type { InspectionType } from '../src/types/api';
import {
  Api, choose, chooseRecordAction, chooseTaskAction, historyRow, inspectCard, nzTime, openPage, taskRow, typeTime,
} from './app';

let api: Api;
test.beforeEach(async () => { api = await Api.open(); });
test.afterEach(() => api.close());

test('add a task, give it a time, then move it to another day', async ({ page }) => {
  const property = await api.addProperty('Arrange');
  await openPage(page, '/tasks');

  await page.getByRole('button', { name: /Add Task$/ }).click();
  const form = page.getByRole('dialog', { name: 'Add Task' });
  await choose(page, form.getByLabel('Property'), property.address, true);
  await choose(page, form.getByLabel('Inspection Type'), 'Routine');
  await form.getByLabel('Notes').fill('Keys in the lockbox');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(taskRow(page, property.address)).toContainText('Keys in the lockbox');
  expect(await api.tasks(property.id)).toMatchObject([
    { type: 2, scheduledAt: null, notes: 'Keys in the lockbox', isBillable: true },
  ]);

  const visit = nzTime(1, '14:30');
  await taskRow(page, property.address).getByRole('button', { name: 'Set time' }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit task' });
  await typeTime(drawer.getByLabel('Time', { exact: true }), visit.format('MM/DD HH:mm'));
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer).toBeHidden();
  await expect(taskRow(page, property.address)).toContainText('2:30 pm');
  let [task] = await api.tasks(property.id);
  expect(new Date(task.scheduledAt!)).toEqual(visit.toDate());

  await taskRow(page, property.address).click();
  await drawer.getByRole('button', { name: 'In a week' }).click();
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer).toBeHidden();
  [task] = await api.tasks(property.id);
  expect(new Date(task.scheduledAt!)).toEqual(nzTime(7, '14:30').toDate());
  expect(task.notes).toBe('Keys in the lockbox');

  await page.reload();
  await expect(taskRow(page, property.address)).toContainText('2:30 pm');
});

test('a time typed just before pressing the button is saved', async ({ page }) => {
  const property = await api.addProperty('Hurry');
  await openPage(page, '/tasks');
  await page.getByRole('button', { name: /Add Task$/ }).click();
  const form = page.getByRole('dialog', { name: 'Add Task' });
  await choose(page, form.getByLabel('Property'), property.address, true);
  await choose(page, form.getByLabel('Inspection Type'), 'Routine');
  await typeTime(form.getByLabel('Scheduled Time'), nzTime(1, '10:30').format('MM/DD h:mma'));
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(form).toBeHidden();
  expect(new Date((await api.tasks(property.id))[0].scheduledAt!)).toEqual(nzTime(1, '10:30').toDate());

  // Change only the time in the text that the field shows.
  await taskRow(page, property.address).click();
  const drawer = page.getByRole('dialog', { name: 'Edit task' });
  const time = drawer.getByLabel('Time', { exact: true });
  await typeTime(time, (await time.inputValue()).replace('10:30', '16:15'));
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer).toBeHidden();
  expect(new Date((await api.tasks(property.id))[0].scheduledAt!)).toEqual(nzTime(1, '16:15').toDate());

  await chooseTaskAction(page, property.address, 'Done');
  const complete = page.getByRole('dialog', { name: 'Complete Task' });
  await typeTime(complete.getByLabel('Execution Date'), nzTime(-2, '11:00').format('YYYY-MM-DD HH:mm'));
  // The open calendar covers the button here.
  await complete.getByLabel('Execution Date').press('Enter');
  await complete.getByRole('button', { name: 'Confirm' }).click();
  await expect(complete).toBeHidden();
  expect(new Date((await api.records(property.id))[0].executionDate)).toEqual(nzTime(-2, '11:00').toDate());
});

test('write the report in Inspect and finish the visit @phone', async ({ page }) => {
  const property = await api.addProperty('Report');
  const visit = nzTime(0, '08:30');
  const task = await api.addTask(property.id, { scheduledAt: visit.toISOString(), notes: 'Dog on site', isBillable: true });

  await openPage(page, '/tasks');
  await taskRow(page, property.address).getByRole('button', { name: /Report$/ }).click();
  const card = inspectCard(page, task.id);
  await card.getByLabel('给租客').fill('烤箱要清洁');
  await card.getByLabel('给房东').fill('水龙头漏水');

  // A phone may reload the page at any time; what was typed has to be there again.
  await page.reload();
  await expect(card.getByLabel('给租客')).toHaveValue('烤箱要清洁');
  await expect(card.getByLabel('给房东')).toHaveValue('水龙头漏水');

  await card.getByRole('button', { name: '只写检查记录' }).click();
  await page.getByRole('button', { name: '保存检查记录' }).click();
  await expect(card).toContainText('E2E record');
  const [saved] = await api.tasks(property.id);
  expect(saved.notes).toContain('Dog on site');
  expect(saved.notes).toContain('E2E record');
  expect(new Date(saved.scheduledAt!)).toEqual(visit.toDate());

  await card.getByRole('button', { name: 'Done' }).click();
  const complete = page.getByRole('dialog', { name: 'Complete Task' });
  await complete.getByLabel(/Parking Fee/).fill('4.5');
  await complete.getByRole('button', { name: 'Confirm' }).click();
  await expect(card).toBeHidden();

  expect(await api.tasks(property.id)).toEqual([]);
  const records = await api.records(property.id);
  expect(records).toMatchObject([{ type: 2, isCharged: true, parkingFee: 4.5, workUnits: 1, notes: saved.notes }]);
  expect(new Date(records[0].executionDate)).toEqual(visit.toDate());
});

test('finish a visit on the Tasks page, then correct and delete it in History', async ({ page }) => {
  const property = await api.addProperty('Finish');
  await api.addTask(property.id, { type: 1, scheduledAt: nzTime(-1, '10:00').toISOString(), notes: 'Oven was dirty' });

  await openPage(page, '/tasks');
  await taskRow(page, property.address).getByRole('button', { name: 'Done' }).click();
  await page.getByRole('dialog', { name: 'Complete Task' }).getByRole('button', { name: 'Confirm' }).click();
  await expect(taskRow(page, property.address)).toBeHidden();

  await page.goto('/history');
  const row = historyRow(page, property.address);
  await expect(row).toContainText('Move Out');
  await expect(row).toContainText('2x');

  await chooseRecordAction(page, property.address, 'Edit');
  const edit = page.getByRole('dialog', { name: 'Edit Record' });
  await edit.getByLabel('Parking fee').fill('12');
  await typeTime(edit.getByLabel('Date and time'), nzTime(-2, '11:00').format('YYYY-MM-DD HH:mm'));
  // The calendar is still open and covers the left of the button, so this clicks what is left to see of it.
  const save = edit.getByRole('button', { name: 'Save' });
  await save.click({ position: { x: (await save.boundingBox())!.width - 8, y: 16 } });
  await expect(row).toContainText('$12.00');
  const records = await api.records(property.id);
  expect(records).toMatchObject([{ type: 1, parkingFee: 12, workUnits: 2, notes: 'Oven was dirty' }]);
  expect(new Date(records[0].executionDate)).toEqual(nzTime(-2, '11:00').toDate());

  await chooseRecordAction(page, property.address, 'Delete');
  await page.getByRole('dialog', { name: 'Delete this record?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(row).toBeHidden();
  expect(await api.records(property.id)).toEqual([]);
});

test('delete a task only after confirming', async ({ page }) => {
  const property = await api.addProperty('Delete');
  await api.addTask(property.id);
  await openPage(page, '/tasks');

  await chooseTaskAction(page, property.address, 'Delete');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(await api.tasks(property.id)).toHaveLength(1);

  await taskRow(page, property.address).click();
  await page.getByRole('dialog', { name: 'Edit task' }).getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog', { name: 'Delete this task?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(taskRow(page, property.address)).toBeHidden();
  expect(await api.tasks(property.id)).toEqual([]);
});

test('a routine visit is suggested as free after a charged one, whatever visits came in between', async ({ page }) => {
  const property = await api.addProperty('Billing');
  const last = await api.addTask(property.id, { isBillable: true });
  await api.send('POST', `inspectiontasks/${last.id}/complete`, { executionDate: nzTime(-90, '10:00').toISOString() });
  const moveOut = await api.addTask(property.id, { type: 1, isBillable: false });
  await api.send('POST', `inspectiontasks/${moveOut.id}/complete`, { executionDate: nzTime(-10, '10:00').toISOString() });

  await openPage(page, '/tasks');
  await page.getByRole('button', { name: /Add Task$/ }).click();
  const form = page.getByRole('dialog', { name: 'Add Task' });
  await choose(page, form.getByLabel('Property'), property.address, true);
  await choose(page, form.getByLabel('Inspection Type'), 'Routine');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(form).toBeHidden();
  expect(await api.tasks(property.id)).toMatchObject([{ isBillable: false }]);
});

test('a task type added in Config works from task to history', async ({ page }) => {
  const property = await api.addProperty('Viewing');
  const name = `Viewing ${property.id}`;
  const type = await api.send<{ id: InspectionType }>('POST', 'tasktypes', { name, color: 'blue', displayOrder: 9 });
  await api.addTask(property.id, { type: type.id, scheduledAt: nzTime(0, '08:00').toISOString() });

  await openPage(page, '/tasks');
  await expect(taskRow(page, property.address)).toContainText(name);
  await taskRow(page, property.address).getByRole('button', { name: 'Done' }).click();
  await page.getByRole('dialog', { name: 'Complete Task' }).getByRole('button', { name: 'Confirm' }).click();
  await expect(taskRow(page, property.address)).toBeHidden();
  await page.goto('/history');
  await expect(historyRow(page, property.address)).toContainText(name);
});
