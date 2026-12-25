import { expect, test } from '@playwright/test';
import { Api, checkContactsCsv, openPage } from './app';

let api: Api;
test.beforeEach(async () => { api = await Api.open(); });
test.afterEach(() => api.close());

const toCsv = (rows: string[][]) => [
  ['Property Address Full', 'Tenant Group Phone 1', 'Tenant Group Email', 'Tenant Group Lease Date Ended'],
  ...rows,
].map(row => row.map(cell => `"${cell}"`).join(',')).join('\r\n');

test('import tenants, then replace a changed one and remove one who left', async ({ page }) => {
  const [stays, leaves, untouched] = [
    await api.addProperty('Tenant'), await api.addProperty('Tenant'), await api.addProperty('Tenant'),
  ];
  await openPage(page, '/tenant-contacts');

  let dialog = await checkContactsCsv(page, toCsv([
    // The export abbreviates street names in its own way, and marks some addresses.
    [stays.address.toUpperCase(), '021 000 111', 'first@example.com', ''],
    [leaves.address, '021 000 222', 'second@example.com', ''],
    [untouched.address, '021 000 333', '', ''],
    ['1 Unknown Street', '021 000 444', '', ''],
  ]));
  await expect(dialog).toContainText('3 contact rows ready');
  await expect(dialog).toContainText('1 Unknown Street');
  expect(await api.contacts(stays.id), 'checking must not save').toEqual([]);
  await dialog.getByRole('button', { name: /^Apply/ }).click();
  await expect(page.getByText('Imported 3 tenant contacts')).toBeVisible();
  expect(await api.contacts(stays.id)).toMatchObject([{ phone: '021 000 111', email: 'first@example.com' }]);

  await page.reload();
  await page.getByPlaceholder(/^Search address, phone/).fill(leaves.address);
  await expect(page.getByText('021 000 222')).toBeVisible();
  await expect(page.getByText('021 000 111')).toBeHidden();

  dialog = await checkContactsCsv(page, toCsv([
    [stays.address, '021 000 999', 'first@example.com', ''],
    [leaves.address, '', '', ''],
  ]));
  await dialog.getByRole('checkbox', { name: leaves.address }).click();
  await expect(dialog.getByRole('checkbox', { name: leaves.address })).toBeChecked();
  await dialog.getByRole('button', { name: /^Apply/ }).click();
  await expect(page.getByText('Imported 1 tenant contacts, removed 1 old')).toBeVisible();
  expect(await api.contacts(stays.id)).toMatchObject([{ phone: '021 000 999' }]);
  expect(await api.contacts(leaves.id)).toEqual([]);
  expect(await api.contacts(untouched.id)).toMatchObject([{ phone: '021 000 333' }]);
});
