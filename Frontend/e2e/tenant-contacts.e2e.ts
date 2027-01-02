import { expect, test } from '@playwright/test';
import { Api, checkContactsCsv, chooseTaskAction, nzTime, openPage, taskRow } from './app';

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
  await page.getByLabel('Search tenant contacts').fill(leaves.address);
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

test('a former tenant is labelled, and is not chosen when emailing the tenant', async ({ page }) => {
  const property = await api.addProperty('Former');
  const task = await api.addTask(property.id);
  const contact = (id: number, phone: string, email: string, isFormer: boolean) => ({
    id, phone, email, isFormer, propertyId: property.id, propertyAddress: property.address,
    sourceAddress: property.address, leaseDateEnded: '', importedAt: '2026-05-31T00:00:00Z',
    hasLeft: isFormer, tenant: null, tenancyId: null, tenantName: null,
  });
  const contacts = [contact(1, '021 000 555', 'now@example.com', false), contact(2, '021 000 666', 'before@example.com', true)];
  // The label is set in the database, so the page is given the contacts here.
  await page.route(/\/api\/tenantcontacts/i, route => route.fulfill({ json: contacts }));

  await openPage(page, '/tenant-contacts');
  await expect(page.locator('.contact-line').filter({ hasText: 'before@example.com' })).toContainText('Former tenant');
  await expect(page.locator('.contact-line').filter({ hasText: 'now@example.com' })).not.toContainText('Former tenant');

  await page.goto(`/properties/${property.id}`);
  await expect(page.locator('.property-contact').filter({ hasText: 'before@example.com' })).toContainText('Former tenant');

  await page.goto('/');
  await chooseTaskAction(page, task.propertyAddress ?? property.address, 'Email tenant');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('checkbox', { name: 'now@example.com' })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'before@example.com (former tenant)' })).not.toBeChecked();
});

test('a number is shown with the tenant it belongs to, and an import keeps what was chosen @phone', async ({ page }) => {
  const property = await api.addProperty('Names');
  const [ann, bob] = [`Ann ${property.id}`, `Bob ${property.id}`];
  await api.addTenancy(property.id, { tenantNames: ann, subUnit: 'Room A' });
  const other = await api.addTenancy(property.id, { tenantNames: bob, subUnit: 'Room B' });
  const csv = (phone: string) => [
    ['Property Address Full', 'Tenant Full Name', 'Tenant Group Phone 1', 'Tenant Group Email'],
    [property.address, ann.toUpperCase(), '021 000 701', ''],
    [property.address, '', phone, ''],
  ].map(row => row.map(cell => `"${cell}"`).join(',')).join('\r\n');

  await openPage(page, '/tenant-contacts');
  let dialog = await checkContactsCsv(page, csv('021 000 702'));
  await expect(dialog).toContainText('1 with a tenant name');
  await dialog.getByRole('button', { name: /^Apply/ }).click();
  await expect(page.getByText('Imported 2 tenant contacts')).toBeVisible();
  await page.getByLabel('Search tenant contacts').fill(property.address);
  const line = (phone: string) => page.locator('.contact-row').filter({ hasText: bob }).locator('.contact-line').filter({ hasText: phone });
  await expect(line('021 000 701')).toContainText(ann.toUpperCase());
  await expect(line('021 000 702')).toContainText('Add name');

  await page.goto(`/properties/${property.id}`);
  const unknown = page.locator('.property-contact').filter({ hasText: '021 000 702' });
  await unknown.getByRole('button', { name: 'Whose contact is 021 000 702?' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tenancy').click();
  await page.locator('.ant-select-item-option').filter({ hasText: bob }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(unknown).toContainText(bob);

  await api.importContacts(csv('+64 21 000 702'));
  expect(await api.contacts(property.id)).toMatchObject([{ tenant: ann.toUpperCase() }, { tenant: bob, tenancyId: other.id }]);

  // Without the number, the choice would be lost, and the preview says so.
  await openPage(page, '/tenant-contacts');
  dialog = await checkContactsCsv(page, csv('021 000 799'));
  await expect(dialog).toContainText('Names you set that will be lost (1)');
  await expect(dialog).toContainText(bob);

  // Once the tenancy has ended, the number is not taken for a current tenant's.
  await api.updateTenancy(other.id, { status: 'Ended' });
  await page.goto(`/properties/${property.id}`);
  const left = page.locator('.property-contact').filter({ hasText: '+64 21 000 702' });
  await expect(left).toContainText('Former tenant');
  await expect(left).not.toContainText(bob);
});

test('the contact in lists has the name of the tenant, until the tenancy has ended @phone', async ({ page }) => {
  const property = await api.addProperty('Summary');
  const street = property.address.split(',')[0];
  const tenancy = await api.addTenancy(property.id, { tenantNames: 'Ann Summary' });
  await api.addContact(property.address, '021 000 731');
  const [contact] = await api.contacts(property.id);
  await api.send('PUT', `tenantcontacts/${contact.id}/tenant`, { tenancyId: tenancy.id });
  await api.addTask(property.id, { scheduledAt: nzTime(0, '14:00').toISOString() });

  const check = async (text: string) => {
    await page.goto('/properties');
    await page.getByPlaceholder(/Search/).first().fill(street);
    await expect(page.locator('.property-row').filter({ hasText: street }).locator('.property-row-contact')).toHaveText(text);
    await page.goto('/tasks');
    await taskRow(page, property.address).locator('.task-street').click();
    await expect(page.locator('.task-tenant')).toContainText(text);
  };
  await openPage(page, '/tasks');
  await check('Ann Summary · 021 000 731');
  await api.updateTenancy(tenancy.id, { status: 'Ended' });
  await check('Former tenant');
});
