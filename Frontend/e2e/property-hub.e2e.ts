import { readFileSync } from 'node:fs';
import { expect, request, test } from '@playwright/test';
import type { InspectionTaskDto } from '../src/types/api';
import type { HubRecord, HubRecordSummary, PropertyHubImportResult, Today } from '../src/types/propertyHub';
import { Api, choose, declineInspection, inspectCard, leaseRow, nzTime, openPage, saveForm, section, typeTime } from './app';

let api: Api;
test.beforeEach(async () => { api = await Api.open(); });
test.afterEach(() => api.close());

const day = (daysFromToday: number) => nzTime(daysFromToday, '00:00').format('YYYY-MM-DD');
const shown = (daysFromToday: number) => nzTime(daysFromToday, '00:00').format('D MMM YYYY');

test('add a building, link a property to it, and see a change on every property @phone', async ({ page }) => {
  const [first, second] = [await api.addProperty('Hub'), await api.addProperty('Hub')];
  const name = `Tower ${first.id}`;
  await openPage(page, '/buildings');

  await page.getByRole('button', { name: /Add Building$/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog.getByText('Street address is required')).toBeVisible();
  await dialog.getByLabel('Street address').fill(`${first.id} Tower Street`);
  await dialog.getByLabel('Hot water').fill('Central gas');
  await saveForm(page, 'Add');

  await page.goto(`/properties/${first.id}`);
  await expect(section(page, 'Building')).toContainText('Not recorded');
  await page.getByRole('button', { name: 'Add building' }).click();
  await choose(page, dialog.getByLabel('Building', { exact: true }), name, true);
  await dialog.getByLabel('Unit number').fill('1A');
  await saveForm(page);
  await expect(section(page, 'Utilities')).toContainText('Central gas');

  const { buildingId } = await api.details(first.id);
  await api.updateDetails(second.id, { buildingId, unitNumber: '2B' });

  await section(page, 'Building').getByRole('link', { name }).click();
  await expect(section(page, 'Units')).toContainText(second.address);
  await page.getByRole('button', { name: /Edit$/ }).click();
  await expect(dialog).toContainText('Shared by all 2 properties');
  await dialog.getByLabel('Hot water').fill('Own electric cylinder');
  await saveForm(page);

  for (const property of [first, second]) {
    await page.goto(`/properties/${property.id}`);
    await expect(section(page, 'Utilities')).toContainText('Own electric cylinder');
  }
});

test('edit keys without touching what someone else changed meanwhile', async ({ page }) => {
  const property = await api.addProperty('Keys');
  await api.updateDetails(property.id, { doorKeys: '1 key', carpark: '12' });
  await openPage(page, `/properties/${property.id}`);

  await page.getByRole('button', { name: 'Edit keys and access' }).click();
  await page.getByRole('dialog').getByLabel('Door keys').fill('2 keys');
  await api.updateDetails(property.id, { carpark: '14' });
  await saveForm(page);

  await expect(section(page, 'Keys & access')).toContainText('2 keys');
  await expect(section(page, 'Keys & access')).toContainText('14');
  expect(await api.details(property.id)).toMatchObject({ doorKeys: '2 keys', carpark: '14' });
});

test('a field that someone else changed meanwhile is not overwritten', async ({ page }) => {
  const property = await api.addProperty('Same field');
  const tenancy = await api.addTenancy(property.id, { tenantNames: 'Tenant A', notes: 'Old note' });
  await openPage(page, `/properties/${property.id}`);

  await page.getByRole('button', { name: /^Edit tenancy of Tenant A/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Notes').fill('My note');
  await api.send('PUT', `tenancies/${tenancy.id}`, { notes: 'Their note' });
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(page.getByText(/Someone else changed: Notes/)).toBeVisible();
  await expect(dialog.getByLabel('Notes')).toHaveValue('My note');
  expect((await api.tenancies(property.id))[0].notes).toBe('Their note');
});

test('of several changes based on the same version only one is saved', async () => {
  const property = await api.addProperty('At once');
  const building = await api.addBuilding();
  const tenancy = await api.addTenancy(property.id, { tenantNames: 'Tenant A' });
  const details = await api.details(property.id);
  expect(details.updatedAt).toBeNull();

  // Every text is a new one: sending what is saved already changes nothing, and is fine.
  let writer = 0;
  const race = async (path: string, expectedUpdatedAt: string | null) =>
    (await Promise.all([1, 2, 3, 4].map(() => api.status('PUT', path, { source: `Writer ${++writer}`, expectedUpdatedAt })))).sort();
  expect(await race(`properties/${property.id}/details`, null), 'not recorded yet').toEqual([200, 409, 409, 409]);
  expect(await race(`properties/${property.id}/details`, (await api.details(property.id)).updatedAt)).toEqual([200, 409, 409, 409]);
  expect(await race(`buildings/${building.id}`, building.updatedAt)).toEqual([200, 409, 409, 409]);
  expect(await race(`tenancies/${tenancy.id}`, tenancy.updatedAt)).toEqual([200, 409, 409, 409]);

  // Without it, every one of them is saved, and none undoes the field of another.
  const fields = { weeks: 52, bond: 2000, weeklyRent: 500, notes: 'Note' };
  expect(await Promise.all(Object.entries(fields).map(([name, value]) => api.status('PUT', `tenancies/${tenancy.id}`, { [name]: value })))).toEqual([200, 200, 200, 200]);
  expect(await api.tenancies(property.id)).toMatchObject([fields]);
});

test('text that the database cannot store is refused', async () => {
  const property = await api.addProperty('Null');
  const text = 'a\u0000b';
  expect(await api.status('PUT', `properties/${property.id}/details`, { doorKeys: text })).toBe(400);
  expect(await api.status('POST', `properties/${property.id}/tenancies`, { notes: text })).toBe(400);
  expect(await api.status('POST', 'buildings', { streetAddress: `${property.id} ${text}` })).toBe(400);
});

test('a change saved between the check and the save is not overwritten', async ({ page }) => {
  const property = await api.addProperty('Gap');
  const tenancy = await api.addTenancy(property.id, { tenantNames: `Gap ${property.id}`, notes: 'Old note', endDate: day(45) });
  await openPage(page, `/properties/${property.id}`);
  await page.getByRole('button', { name: /^Edit tenancy of Gap/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Notes').fill('My note');
  await page.route(`**/tenancies/${tenancy.id}`, async route => {
    await api.send('PUT', `tenancies/${tenancy.id}`, { notes: 'Their note' });
    await route.continue();
  }, { times: 1 });
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/someone else has changed this meanwhile/)).toBeVisible();
  await expect(dialog.getByLabel('Notes')).toHaveValue('My note');
  expect((await api.tenancies(property.id))[0].notes).toBe('Their note');

  // Trying again finds out which field it is.
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/Someone else changed: Notes/)).toBeVisible();

  await page.goto('/lease-expiry');
  const row = leaseRow(page, tenancy.tenantNames!);
  await expect(row).toBeVisible();
  await api.send('PUT', `tenancies/${tenancy.id}`, { renewalStatus: 'Renewing' });
  await choose(page, row.getByRole('combobox'), 'Waiting for answer');
  await expect(page.getByText(/someone else has changed this meanwhile/)).toBeVisible();
  await expect(row.locator('.ant-select')).toContainText('Renewing');
  expect((await api.tenancies(property.id))[0].renewalStatus).toBe('Renewing');
  // Twice in a row: the list knows the version it just saved.
  for (const choice of ['Waiting for answer', 'Not asked']) {
    await choose(page, row.locator('.ant-select'), choice);
    await expect(row.locator('.ant-select')).toContainText(choice);
    await expect(row.locator('.ant-select-loading')).toHaveCount(0);
  }
  expect((await api.tenancies(property.id))[0].renewalStatus).toBe('NotAsked');
});

test('add a tenancy, keep what was typed when saving fails, then end it @phone', async ({ page }) => {
  const property = await api.addProperty('Tenancy');
  await openPage(page, `/properties/${property.id}`);
  await expect(section(page, 'Current tenancy')).toContainText('Not recorded');

  await page.getByRole('button', { name: 'Add tenancy' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tenants').fill('Tenant A');
  await typeTime(dialog.getByLabel('Start'), nzTime(-300, '00:00').format('D/M/YYYY'));
  await typeTime(dialog.getByLabel('End', { exact: true }), nzTime(64, '00:00').format('D/M/YYYY'));
  await dialog.getByLabel('Weekly rent').fill('500.5');

  await page.route('**/tenancies', route => route.request().method() === 'POST' ? route.abort() : route.continue());
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Cannot connect to server')).toBeVisible();
  await expect(dialog.getByLabel('Tenants')).toHaveValue('Tenant A');
  await expect(dialog.getByLabel('End', { exact: true })).toHaveValue(shown(64));
  expect(await api.tenancies(property.id)).toEqual([]);

  await page.unroute('**/tenancies');
  // Two quick taps add it once.
  await dialog.getByRole('button', { name: 'Add', exact: true }).dblclick();
  await expect(dialog).toBeHidden();
  await expect(section(page, 'Current tenancy')).toContainText('Ends in 64 days');
  expect(await api.tenancies(property.id)).toMatchObject([
    { tenantNames: 'Tenant A', startDate: day(-300), endDate: day(64), weeklyRent: 500.5, status: 'Active' },
  ]);

  await page.getByRole('button', { name: /^Edit tenancy of Tenant A/ }).click();
  await choose(page, dialog.getByLabel('Status'), 'Ended');
  await saveForm(page);
  await declineInspection(page, 'move-out');
  await expect(section(page, 'Current tenancy')).toContainText('Not recorded');
  // Closed until asked for.
  await expect(section(page, 'Past tenancies').getByText('Tenant A')).toBeHidden();
  await section(page, 'Past tenancies').getByText('Show 1 past tenancy').click();
  await expect(section(page, 'Past tenancies').getByText('Tenant A')).toBeVisible();
});

test('two active tenancies of one property are shown everywhere', async ({ page }) => {
  const property = await api.addProperty('Handover');
  await api.addTenancy(property.id, { tenantNames: 'Leaving Tenant', startDate: day(-360), endDate: day(5) });
  await api.addTenancy(property.id, { tenantNames: 'Next Tenant', startDate: day(8), endDate: day(80) });

  await openPage(page, `/properties/${property.id}`);
  await expect(section(page, 'Current tenancy')).toContainText('Leaving Tenant');
  await expect(section(page, 'Current tenancy')).toContainText('Next Tenant');

  await page.goto(`/properties?q=${encodeURIComponent(property.address)}`);
  const row = page.locator('.property-row').filter({ hasText: property.address });
  await expect(row).toContainText(shown(5));
  await expect(row).toContainText(shown(80));

  await page.goto('/lease-expiry');
  await expect(leaseRow(page, property.address)).toHaveCount(2);
});

test('answer a renewal and close an overdue tenancy on the lease expiry page @phone', async ({ page }) => {
  const property = await api.addProperty('Expiry');
  const overdue = await api.addTenancy(property.id, { tenantNames: `Overdue ${property.id}`, endDate: day(-3) });
  const soon = await api.addTenancy(property.id, { tenantNames: `Soon ${property.id}`, subUnit: 'Unit 2', endDate: day(45) });
  await api.addTenancy(property.id, { tenantNames: `Later ${property.id}`, endDate: day(91) });

  await openPage(page, '/lease-expiry');
  await expect(section(page, 'Past the end date').locator('.lease-row').filter({ hasText: overdue.tenantNames! })).toContainText('Ended 3 days ago');
  await expect(leaseRow(page, `Later ${property.id}`)).toHaveCount(0);

  await choose(page, leaseRow(page, soon.tenantNames!).getByRole('combobox'), 'Waiting for answer');
  await expect(page.getByText('Saved')).toBeVisible();
  expect(await api.expiring(property.id)).toMatchObject([{ id: overdue.id, renewalStatus: 'NotAsked' }, { id: soon.id, renewalStatus: 'Waiting' }]);

  await leaseRow(page, overdue.tenantNames!).getByRole('button', { name: /^Edit tenancy/ }).click();
  await choose(page, page.getByRole('dialog').getByLabel('Status'), 'Ended');
  await saveForm(page);
  await declineInspection(page, 'move-out');
  await expect(leaseRow(page, overdue.tenantNames!)).toHaveCount(0);
  expect((await api.expiring(property.id)).map(t => t.id)).toEqual([soon.id]);

  await page.getByText('30 days', { exact: true }).click();
  await expect(leaseRow(page, soon.tenantNames!)).toHaveCount(0);
});

test('a renewal asks for the new tenancy and stays on the list until it is recorded @phone', async ({ page }) => {
  const property = await api.addProperty('Renewal');
  const old = await api.addTenancy(property.id, { tenantNames: `Renewing ${property.id}`, startDate: day(-368), endDate: day(-3), weeklyRent: 520 });
  const missing = section(page, 'New tenancy not recorded').locator('.lease-row').filter({ hasText: old.tenantNames! });
  const dialog = page.getByRole('dialog');

  await openPage(page, '/lease-expiry');
  await leaseRow(page, old.tenantNames!).getByRole('button', { name: /^Edit tenancy/ }).click();
  await choose(page, dialog.getByLabel('Status'), 'Renewed');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(dialog).toContainText('New tenancy');
  await expect(dialog.getByLabel('Tenants')).toHaveValue(old.tenantNames!);
  await expect(dialog.getByLabel('Weekly rent')).toHaveValue('520.00');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(missing).toContainText('New tenancy not recorded');

  await page.reload();
  await missing.getByRole('button', { name: 'Add new tenancy' }).click();
  await dialog.getByLabel('Weekly rent').fill('540');
  await saveForm(page, 'Add');
  await expect(missing).toHaveCount(0);
  expect(await api.tenancies(property.id)).toMatchObject([
    { startDate: day(-2), weeklyRent: 540, status: 'Active', tenantNames: old.tenantNames }, { id: old.id, status: 'Renewed' },
  ]);
});

test('a renewal without a new tenancy can be taken off the list', async ({ page }) => {
  const property = await api.addProperty('Dismiss');
  const old = await api.addTenancy(property.id, { tenantNames: `Dismissed ${property.id}`, endDate: day(-3), status: 'Renewed' });
  await openPage(page, '/lease-expiry');
  await leaseRow(page, old.tenantNames!).getByRole('button', { name: 'Not needed' }).click();
  await page.getByRole('button', { name: 'Set to Ended' }).click();
  await expect(leaseRow(page, old.tenantNames!)).toHaveCount(0);
  expect(await api.tenancies(property.id)).toMatchObject([{ id: old.id, status: 'Ended' }]);
});

test('a tenancy that starts or ends offers to plan the inspection @phone', async ({ page }) => {
  const property = await api.addProperty('Moving');
  const dialog = page.getByRole('dialog');
  const tasks = async () => (await api.send<InspectionTaskDto[]>('GET', 'inspectiontasks')).filter(t => t.propertyId === property.id);

  await openPage(page, `/properties/${property.id}`);
  await page.getByRole('button', { name: 'Add tenancy' }).click();
  await dialog.getByLabel('Tenants').fill(`Moving ${property.id}`);
  await typeTime(dialog.getByLabel('Start'), nzTime(6, '00:00').format('D/M/YYYY'));
  await typeTime(dialog.getByLabel('End', { exact: true }), nzTime(60, '00:00').format('D/M/YYYY'));
  await saveForm(page, 'Add');
  await expect(dialog).toContainText(`starts on ${shown(6)}`);
  await dialog.getByRole('button', { name: 'Choose a time' }).click();

  // The usual form, filled in. The task is only added after confirming.
  await expect(dialog.getByLabel('Scheduled Time')).toHaveValue(nzTime(6, '00:00').format('YYYY-MM-DD HH:mm'));
  await expect(dialog).toContainText('Move');
  expect(await tasks()).toEqual([]);
  await typeTime(dialog.getByLabel('Scheduled Time'), nzTime(6, '14:30').format('YYYY-MM-DD HH:mm'));
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await tasks()).toMatchObject([{ type: 0 }]);
  expect(new Date((await tasks())[0].scheduledAt!).getTime()).toBe(nzTime(6, '14:30').valueOf());

  // Declining leaves the tenancy saved and adds nothing.
  await openPage(page, '/lease-expiry');
  const row = leaseRow(page, `Moving ${property.id}`);
  await choose(page, row.getByRole('combobox'), 'Not renewing');
  await declineInspection(page, 'move-out');
  expect(await api.tenancies(property.id)).toMatchObject([{ renewalStatus: 'NotRenewing' }]);
  expect(await tasks()).toHaveLength(1);

  // With an open move-out task there is nothing to ask.
  await api.send('POST', 'inspectiontasks', { propertyId: property.id, type: 1, isBillable: false });
  await row.getByRole('button', { name: /^Edit tenancy/ }).click();
  await choose(page, dialog.getByLabel('Status'), 'Ended');
  const checked = page.waitForResponse(/inspectionrecords/);
  await saveForm(page);
  await checked;
  await expect(row).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
});

test('the lease expiry page says by when to give notice and what needs a decision @phone', async ({ page }) => {
  const property = await api.addProperty('Deadline');
  const add = (name: string, daysLeft: number, more = {}) =>
    api.addTenancy(property.id, { tenantNames: `${name} ${property.id}`, subUnit: name, startDate: day(-300), endDate: day(daysLeft), ...more });
  await add('Calm', 60);
  await add('Urgent', 28, { renewalStatus: 'Waiting' });
  await add('Missed', 20);
  await add('Decided', 40, { renewalStatus: 'NotRenewing' });
  await add('Short', 50, { startDate: day(-20) });
  const row = (name: string) => leaseRow(page, `${name} ${property.id}`);

  await openPage(page, '/lease-expiry');
  await expect(row('Calm')).toContainText(`Notice by ${shown(39)}`);
  await expect(row('Urgent').locator('.ant-tag-orange')).toHaveText([`Ends in 28 days`, `Notice by ${shown(7)}`]);
  await expect(row('Missed')).toContainText('Notice period passed');
  await expect(row('Decided')).toContainText(`Notice by ${shown(19)}`);
  await expect(row('Short')).not.toContainText('Notice');

  await page.getByText('Needs a decision', { exact: true }).click();
  await expect(leaseRow(page, property.address).locator('.task-area')).toHaveText(['Urgent', 'Calm']);
  await choose(page, row('Calm').getByRole('combobox'), 'Not renewing');
  await expect(row('Calm')).toHaveCount(0);
});

test('the lease expiry page shows every tenant phone and the next tenant', async ({ page }) => {
  const property = await api.addProperty('Handover');
  await api.addContact(property.address, '021 000 711 / 021 000 712');
  await api.addTenancy(property.id, { tenantNames: `Leaving ${property.id}`, startDate: day(-360), endDate: day(5) });
  await api.addTenancy(property.id, { tenantNames: `Arriving ${property.id}`, startDate: day(9), endDate: day(80) });
  await openPage(page, '/lease-expiry');
  const leaving = leaseRow(page, `Leaving ${property.id}`);
  await expect(leaving).toContainText(`Next tenant from ${shown(9)}`);
  await expect(leaving.getByRole('link', { name: 'phone 021 000 711' })).toHaveAttribute('href', 'tel:021000711');
  await expect(leaving.getByRole('link', { name: 'Text 021 000 712' })).toHaveAttribute('href', 'sms:021000712');
  await expect(leaseRow(page, `Arriving ${property.id}`)).not.toContainText('Next tenant');
});

test('keys and access are at hand in Inspect, and never in the way of the report @phone', async ({ page }) => {
  const property = await api.addProperty('Keys');
  const building = await api.addBuilding({ streetAddress: `${property.id} Keys Street`, accessNotes: 'Call the unit from the front door' });
  await api.updateDetails(property.id, { buildingId: building.id, doorKeys: '2 keys' });
  const task = await api.addTask(property.id, { scheduledAt: nzTime(0, '10:00').toISOString() });
  const details = `**/api/properties/${property.id}/details`;
  await page.route(details, route => route.abort());

  await openPage(page, `/inspect?task=${task.id}`);
  const card = inspectCard(page, task.id);
  const access = card.locator('.inspect-access');
  await access.getByText('Keys & access').click();
  await expect(access).toContainText('Could not be loaded');
  await card.getByLabel('给租客').fill('烤箱要清洁');

  await page.unroute(details);
  await access.getByRole('button', { name: 'Try again' }).click();
  await expect(access).toContainText('2 keys');
  await expect(access).toContainText('Call the unit from the front door');
  await expect(access).toContainText('Not recorded');

  await access.getByRole('button', { name: 'Edit keys and access' }).click();
  await page.getByRole('dialog').getByLabel('Access tag').fill('1 tag');
  await saveForm(page);
  await expect(access).toContainText('1 tag');
  expect(await api.details(property.id)).toMatchObject({ doorKeys: '2 keys', accessTag: '1 tag' });
  await expect(card.getByLabel('给租客')).toHaveValue('烤箱要清洁');
});

test('tenant contacts come first on a phone @phone', async ({ page }, testInfo) => {
  const property = await api.addProperty('Order');
  await api.addTenancy(property.id, { tenantNames: 'Tenant A' });
  await openPage(page, `/properties/${property.id}`);
  const top = async (title: string) => (await section(page, title).boundingBox())!.y;
  const [contacts, tenancy] = [await top('Tenant contacts'), await top('Current tenancy')];
  if (testInfo.project.name === 'phone') expect(contacts).toBeLessThan(tenancy);
  else expect(contacts).toBe(tenancy);
});

test('preview an import, save it, and import it again without a change', async ({ page }) => {
  const property = await api.addProperty('Import');
  await api.updateDetails(property.id, { doorKeys: '3 keys' });
  const streetAddress = `${property.id} Import Street`;
  const file = {
    version: 1,
    generatedOn: day(0),
    buildings: [{ streetAddress, name: `Import Tower ${property.id}` }],
    propertyDetails: [
      { propertyAddress: property.address.toUpperCase(), buildingStreetAddress: streetAddress, doorKeys: '2 keys', chattels: 'Oven\nFridge' },
      { propertyAddress: `${property.id} Unknown Street`, bedrooms: 1 },
    ],
    tenancies: [{ propertyAddress: property.address, startDate: day(-100), endDate: day(100), tenantNames: 'Imported Tenant', status: 'Active' }],
  };

  const preview = await api.importHub<PropertyHubImportResult>('preview', file);
  expect(preview).toMatchObject({
    saved: false, buildings: { new: 1 }, propertyDetails: { filled: 1, skipped: 1 }, tenancies: { new: 1 },
    problems: [{ list: 'propertyDetails', row: 2, rowSkipped: true }],
    conflicts: [{ field: 'doorKeys', saved: '3 keys', inFile: '2 keys' }],
  });
  expect(await api.tenancies(property.id), 'a preview must not save').toEqual([]);

  expect(await api.importHub<PropertyHubImportResult>('import', file)).toMatchObject({ saved: true, buildings: { new: 1 } });
  const saved = [await api.details(property.id), await api.tenancies(property.id)];
  expect(await api.importHub<PropertyHubImportResult>('import', file)).toMatchObject({
    buildings: { new: 0, unchanged: 1 }, propertyDetails: { filled: 0, unchanged: 1 }, tenancies: { new: 0, unchanged: 1 },
  });
  expect([await api.details(property.id), await api.tenancies(property.id)]).toEqual(saved);

  await openPage(page, `/properties/${property.id}`);
  await expect(section(page, 'Building')).toContainText(`Import Tower ${property.id}`);
  await expect(section(page, 'Keys & access')).toContainText('3 keys');
  await expect(section(page, 'Current tenancy')).toContainText('Imported Tenant');
});

test('import a file on the Config page after looking at the preview @phone', async ({ page }) => {
  const property = await api.addProperty('Upload');
  await api.updateDetails(property.id, { doorKeys: '3 keys' });
  const file = (version: number) => ({
    name: 'hub.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
      version,
      propertyDetails: [{ propertyAddress: property.address, doorKeys: '2 keys' }, { propertyAddress: `${property.id} Unknown Street` }],
      tenancies: [{ propertyAddress: property.address, startDate: day(-100), endDate: day(100), tenantNames: 'Uploaded Tenant', status: 'Active' }],
    })),
  });
  const dialog = page.getByRole('dialog');

  await openPage(page, '/config');
  await page.getByRole('button', { name: /Import file$/ }).click();
  await page.locator('input[type=file]').setInputFiles(file(2));
  await expect(page.getByText(/version/i)).toBeVisible();

  await page.locator('input[type=file]').setInputFiles(file(1));
  await expect(dialog).toContainText('Nothing has been saved yet');
  await expect(dialog.getByRole('row', { name: /^Tenancies/ })).toHaveText('Tenancies11000');
  await dialog.getByText('1 different from what is saved').click();
  await expect(dialog).toContainText('Door keysSaved: 3 keysIn the file: 2 keys');
  await dialog.getByText('1 could not be matched or read').click();
  await expect(dialog).toContainText(`Room details, row 2: ${property.id} Unknown Street`);
  expect(await api.tenancies(property.id), 'a preview must not save').toEqual([]);

  await page.route('**/api/property-hub/import', route => route.fulfill({ status: 500, json: { message: 'x' } }), { times: 1 });
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog).toContainText('The import failed and nothing was changed.');

  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog).toContainText('Imported');
  expect(await api.tenancies(property.id)).toMatchObject([{ tenantNames: 'Uploaded Tenant' }]);
});

test('replace only the saved values that were ticked in the import preview @phone', async ({ page }) => {
  const property = await api.addProperty('Choose');
  const old = { startDate: day(-100), weeklyRent: 500, source: 'Old list', verifiedOn: day(-90) };
  const first = await api.addTenancy(property.id, { ...old, subUnit: 'Unit 1', bond: 2000 });
  const second = await api.addTenancy(property.id, { ...old, subUnit: 'Unit 2' });
  const row = { propertyAddress: property.address, startDate: day(-100), weeklyRent: 520, source: 'New list', verifiedOn: day(-1) };
  const file = {
    name: 'hub.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, tenancies: [{ ...row, subUnit: 'Unit 1', bond: 2080 }, { ...row, subUnit: 'Unit 2' }] })),
  };
  const dialog = page.getByRole('dialog');
  const openFile = async () => {
    await openPage(page, '/config');
    await page.getByRole('button', { name: /Import file$/ }).click();
    await page.locator('input[type=file]').setInputFiles(file);
  };

  await openFile();
  await expect(dialog.getByRole('button', { name: 'Nothing to import' })).toBeDisabled();
  await dialog.getByText('7 different from what is saved').click();
  await expect(dialog).toContainText(`Saved: 500 · Old list · checked ${shown(-90)}In the file: 520 · New list · checked ${shown(-1)}`);
  await dialog.getByRole('checkbox', { name: 'All weekly rent (2)' }).check();
  await api.send('PUT', `tenancies/${second.id}`, { weeklyRent: 510 });
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog).toContainText('Values replaced: 3');
  await expect(dialog).toContainText('Ticked but not replaced: 1');

  const saved = await api.tenancies(property.id);
  expect(saved.find(t => t.id === first.id)).toMatchObject({ weeklyRent: 520, bond: 2000, source: 'New list', verifiedOn: day(-1) });
  expect(saved.find(t => t.id === second.id)).toMatchObject({ weeklyRent: 510, source: 'Old list', verifiedOn: day(-90) });
  await openFile();
  await expect(dialog).toContainText('4 different from what is saved');
});

test('find a property by its building, and a phone by the tenant name', async ({ page }) => {
  const property = await api.addProperty('Find');
  const building = await api.addBuilding({ streetAddress: `${property.id} Find Street`, name: `Findable${property.id} Tower`, managerEmail: 'manager@example.com' });
  await api.updateDetails(property.id, { buildingId: building.id });
  await api.addContact(property.address, '021 000 713');
  await api.addTenancy(property.id, { subUnit: 'Unit 1', tenantNames: `Robin Find${property.id}`, endDate: day(100) });
  await api.addTenancy(property.id, { tenantNames: `Kim Find${property.id}`, endDate: day(200) });

  await openPage(page, '/properties');
  await page.getByLabel('Search properties').fill(`tower findable${property.id}`);
  const row = page.locator('.property-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(`${shown(100)}Unit 1`);
  await expect(row).toContainText(`${shown(200)}Kim Find${property.id}`);

  await page.goto('/tenant-contacts');
  await page.getByLabel('Search tenant contacts').fill(`find${property.id} robin`);
  await expect(page.locator('.contact-row')).toHaveCount(1);
  await expect(page.locator('.contact-row')).toContainText('021 000 713');

  await page.goto(`/buildings/${building.id}`);
  await expect(section(page, 'Units')).toContainText(`Unit 1 · Robin Find${property.id} · until ${shown(100)}`);
  await expect(page.getByRole('link', { name: 'manager@example.com' })).toHaveAttribute('href', 'mailto:manager@example.com');
});

test('the same file imported several times at once is stored once', async () => {
  const property = await api.addProperty('Twice');
  const streetAddress = `${property.id} Twice Street`;
  const file = {
    version: 1,
    buildings: [{ streetAddress }],
    propertyDetails: [{ propertyAddress: property.address, buildingStreetAddress: streetAddress, doorKeys: '2 keys' }],
    tenancies: [1, 2, 3].map(unit => ({ propertyAddress: property.address, subUnit: `Unit ${unit}`, startDate: day(-100), status: 'Active' })),
  };
  const results = await Promise.all([1, 2, 3, 4].map(() => api.importHub<PropertyHubImportResult>('import', file)));
  expect(results.map(r => [r.buildings.new, r.propertyDetails.new, r.tenancies.new].join()).sort()).toEqual(['0,0,0', '0,0,0', '0,0,0', '1,1,3']);
  expect(await api.tenancies(property.id)).toHaveLength(3);
});

test('export everything, and import it again without a change', async ({ page }) => {
  const property = await api.addProperty('Export');
  const building = await api.addBuilding({ notes: 'Line one\nLine two' });
  await api.updateDetails(property.id, { buildingId: building.id, doorKeys: '2 keys' });
  await api.addTenancy(property.id, { tenantNames: 'Exported Tenant', startDate: day(-100), weeklyRent: 500.5 });

  await openPage(page, '/config');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export$/ }).click()]);
  expect(download.suggestedFilename()).toBe(`property-hub-${day(0)}.json`);
  const file = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(file.propertyDetails).toContainEqual({ propertyAddress: property.address, buildingStreetAddress: building.streetAddress, unitType: 'Room', doorKeys: '2 keys' });
  expect(file.tenancies).toContainEqual({ propertyAddress: property.address, tenantNames: 'Exported Tenant', startDate: day(-100), weeklyRent: 500.5, status: 'Active', renewalStatus: 'NotAsked' });
  const own = await api.importHub<PropertyHubImportResult>('preview', file);
  expect([own.buildings, own.propertyDetails, own.tenancies].map(list => list.new + list.filled)).toEqual([0, 0, 0]);
  expect(own.conflicts).toEqual([]);
});

test('a program with the MCP key can read the export and nothing else', async () => {
  const visitor = (key: string) => request.newContext({ baseURL: process.env.E2E_BASE_URL, extraHTTPHeaders: { Authorization: `Bearer ${key}` }, storageState: { cookies: [], origins: [] } });
  const program = await visitor(process.env.E2E_MCP_KEY!);
  const response = await program.get('/api/property-hub/export');
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toBe('no-store');
  expect((await program.post('/api/property-hub/export')).status()).toBe(405);
  expect((await program.get('/api/buildings')).status()).toBe(401);
  expect((await program.post('/api/property-hub/import')).status()).toBe(401);
  const stranger = await visitor(`${process.env.E2E_MCP_KEY}x`);
  expect((await stranger.get('/api/property-hub/export')).status()).toBe(401);
  await Promise.all([program.dispose(), stranger.dispose()]);
});

test('write, read, edit and archive a note of a building @phone', async ({ page }) => {
  const property = await api.addProperty('Notes');
  const building = await api.addBuilding();
  await api.updateDetails(property.id, { buildingId: building.id });
  await api.addRecord({ title: 'Own note', propertyId: property.id });

  await openPage(page, `/buildings/${building.id}`);
  const notes = section(page, 'Notes & rules');
  await expect(notes.getByText('Nothing recorded')).toBeVisible();
  await notes.getByRole('button', { name: 'Add note or rule' }).click();
  await page.getByLabel('Title').fill('Moving');
  await page.getByLabel('Text', { exact: true }).fill('# Lift\n\n- Book **early**\n\n<img src=x onerror="document.title=\'hacked\'"> <script>document.title=\'hacked\'</script>');
  await saveForm(page, 'Add');

  // The note of the building is on the property's page too, with its own.
  await openPage(page, `/properties/${property.id}`);
  await expect(notes.getByRole('button', { name: /^Own note/ })).toBeVisible();
  const row = notes.getByRole('button', { name: /^Moving ?Building/ });
  await row.click();
  await expect(notes.getByRole('heading', { name: 'Lift' })).toBeVisible();
  await expect(notes.locator('li strong')).toHaveText('early');
  await expect(notes.getByText('<script>')).toBeVisible();
  await expect(notes.locator('.markdown-text img, .markdown-text script')).toHaveCount(0);
  expect(await page.title()).not.toBe('hacked');

  await notes.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Text', { exact: true }).fill('Book the lift late');
  await saveForm(page);
  await expect(notes.getByText('Book the lift late')).toBeVisible();

  await notes.getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(row).toBeHidden();
  await notes.getByLabel('Show archived').check();
  await expect(row).toBeVisible();
});

test('archiving a note that someone else has just changed shows their text, and then works', async ({ page }) => {
  const property = await api.addProperty('Changed note');
  const { id } = await api.addRecord({ title: 'Shared note', body: 'First text', propertyId: property.id });
  await openPage(page, `/properties/${property.id}`);
  const notes = section(page, 'Notes & rules');
  await notes.getByRole('button', { name: /^Shared note/ }).click();
  await expect(notes.getByText('First text')).toBeVisible();
  await api.send('PUT', `records/${id}`, { body: 'Second text' });

  const archive = notes.getByRole('button', { name: 'Archive', exact: true });
  await archive.click();
  await expect(page.getByText(/^Not saved: someone else has changed this/)).toBeVisible();
  await expect(notes.getByText('Second text')).toBeVisible();
  expect(await api.send<HubRecord>('GET', `records/${id}`)).toMatchObject({ isArchived: false });
  await archive.click();
  await expect(notes.getByRole('button', { name: /^Shared note/ })).toBeHidden();
});

test('today shows what needs attention, also when one part fails @phone', async ({ page }) => {
  const property = await api.addProperty('Today');
  const names = (name: string) => ({ tenantNames: `${name} ${property.id}`, startDate: day(-300) });
  await api.addTenancy(property.id, { ...names('Notice'), subUnit: 'A', endDate: day(22) });
  await api.addTenancy(property.id, { ...names('Calm'), subUnit: 'B', endDate: day(80) });
  await api.addTenancy(property.id, { ...names('Renewed'), subUnit: 'C', endDate: day(-2), status: 'Renewed' });
  await api.addTask(property.id, { scheduledAt: nzTime(-3, '10:00').toISOString() });
  await api.addTask(property.id, { scheduledAt: nzTime(0, '23:30').toISOString() });
  await api.addTask(property.id, { scheduledAt: nzTime(1, '10:00').toISOString() });

  // Other tests add their own, and each part shows the first five only.
  await page.route('**/api/today', async route => {
    const response = await route.fetch();
    const body = await response.json() as Today;
    const own = <T extends { propertyId: number }>(list: T[] | null) => list!.filter(item => item.propertyId === property.id);
    await route.fulfill({ response, json: {
      ...body, inspections: own(body.inspections), endingTenancies: own(body.endingTenancies), unrecordedRenewals: own(body.unrecordedRenewals), missingInfo: null,
    } });
  });
  await openPage(page, '/today');
  const inspections = section(page, 'Inspections').locator('.record-row');
  await expect(inspections).toHaveCount(2);
  await expect(inspections.first()).toContainText('11:30 pm');
  await expect(inspections.last().locator('.ant-tag-red')).toBeVisible();
  await expect(section(page, 'Notice to give soon').locator('.record-row')).toHaveText([new RegExp(`Notice ${property.id}.*Notice by ${shown(1)}`)]);
  await expect(section(page, 'Renewed, new tenancy not recorded').locator('.record-row')).toContainText(`Renewed ${property.id}`);
  await expect(section(page, 'To catch up on')).toContainText('Could not be loaded');
  await section(page, 'To catch up on').getByRole('link', { name: 'Missing info' }).click();
  await expect(page).toHaveURL(/missing-info/);
});

test('fill in what is missing, one after the other @phone', async ({ page }) => {
  const [first, second, third] = [await api.addProperty('Missing'), await api.addProperty('Missing'), await api.addProperty('Missing')];
  const names = { tenantNames: 'Missing Tenant', bond: 1000 };
  const tenancies = [
    await api.addTenancy(first.id, { ...names, endDate: day(200) }),
    await api.addTenancy(second.id, { ...names, endDate: day(20) }),
    await api.addTenancy(third.id, { ...names, weeklyRent: 400 }),
  ];
  const entry = (address: string) => page.locator('.missing-entry').filter({ hasText: address }).filter({ hasText: 'Missing Tenant' });
  const dialog = page.getByRole('dialog');
  const [earlier, later] = [first, second].sort((a, b) => a.address.localeCompare(b.address, 'en', { numeric: true }));

  await openPage(page, '/missing-info');
  await page.getByRole('button', { name: /^Weekly rent \d/ }).click();
  await expect(entry(third.address)).toBeHidden();
  await entry(earlier.address).click();
  await dialog.getByLabel('Weekly rent').fill('512.5');
  await dialog.getByRole('button', { name: 'Save & next' }).click();
  await expect(dialog.getByText(earlier.address)).toBeHidden();
  // Other tests have tenancies without a rent too.
  while (!await dialog.getByText(later.address).isVisible()) await dialog.getByRole('button', { name: 'Skip' }).click();
  await dialog.getByLabel('Not applicable').check();
  await dialog.getByRole('button', { name: 'Save & next' }).click();
  await expect(dialog.getByText(later.address)).toBeHidden();
  if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(entry(earlier.address)).toBeHidden();
  await expect(entry(later.address)).toBeHidden();
  const saved = async (property: { id: number }) => (await api.tenancies(property.id))[0];
  expect(await saved(earlier)).toMatchObject({ weeklyRent: 512.5, notApplicable: null });
  expect(await saved(later)).toMatchObject({ weeklyRent: null, notApplicable: 'weeklyRent' });

  await page.getByRole('button', { name: /^End date \d/ }).click();
  await entry(third.address).click();
  await dialog.getByLabel('Periodic, no end date').check();
  await dialog.getByRole('button', { name: 'Save & next' }).click();
  await expect.poll(async () => (await saved(third)).isPeriodic).toBe(true);
  expect(tenancies).toHaveLength(3);

  // A periodic tenancy is not on the lease expiry page, whatever end date it had.
  await api.send('PUT', `tenancies/${(await saved(second)).id}`, { isPeriodic: true });
  expect((await api.send<{ propertyId: number }[]>('GET', 'tenancies/expiring')).filter(t => t.propertyId === second.id)).toEqual([]);
});

test('files of a property and its building are listed with a path to copy @phone', async ({ page, context }) => {
  const [property, other] = [await api.addProperty('Files'), await api.addProperty('Files')];
  const building = await api.addBuilding();
  await api.updateDetails(property.id, { buildingId: building.id });
  const path = `Agreements/${property.address.replaceAll('/', ' ')}/租约 #1 2026.pdf`;
  const file = { version: 1, documents: [
    { path, propertyAddress: property.address, kind: 'Tenancy', title: 'Agreement 2026', documentDate: day(-100) },
    { path: `Buildings/${building.streetAddress}/Rules.pdf`, buildingStreetAddress: building.streetAddress, kind: 'Rules', title: 'House rules' },
    { path: `Agreements/${other.id}.pdf`, propertyAddress: other.address, title: 'Of another property' },
  ] };
  expect((await api.importHub<PropertyHubImportResult>('import', file)).documents.new).toBe(3);
  expect((await api.importHub<PropertyHubImportResult>('import', file)).documents.unchanged).toBe(3);
  expect(await api.send<object[]>('GET', `documents?query=${encodeURIComponent('租约 #1')}&propertyId=${property.id}&kind=Tenancy`)).toHaveLength(1);

  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openPage(page, `/properties/${property.id}`);
  const files = section(page, 'Files');
  await expect(files.locator('.hub-document')).toHaveText([/Agreement 2026.*Tenancy/, /House rules.*Building/]);
  await expect(files.getByRole('link')).toHaveCount(0);
  await files.getByRole('button', { name: /copy/i }).first().click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(path);
  await openPage(page, `/buildings/${building.id}`);
  await expect(files.locator('.hub-document')).toHaveText([/House rules/]);
});

test('a file entry is corrected, archived and restored, and an old file does not add it again @phone', async ({ page }) => {
  const property = await api.addProperty('Entry');
  const path = `Agreements/${property.id}.pdf`;
  const file = { version: 1, documents: [{ path, propertyAddress: property.address, title: 'Agreement', kind: 'Tenancy' }] };
  await api.importHub('import', file);

  await openPage(page, `/properties/${property.id}`);
  const files = section(page, 'Files');
  await files.getByRole('button', { name: 'Edit file Agreement' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Agreement 2026');
  await choose(page, dialog.getByLabel('Type'), 'Renewal');
  await typeTime(dialog.getByLabel('Date'), nzTime(-100, '00:00').format('D/M/YYYY'));
  await dialog.getByLabel('Path').fill('/Users/someone/a.pdf');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('The path must be relative to the shared folder.')).toBeVisible();
  await dialog.getByLabel('Path').fill(`Moved/${property.id}.pdf`);
  await saveForm(page);
  await expect(files.locator('.hub-document')).toHaveText([new RegExp(`Agreement 2026.*Renewal.*Moved/${property.id}\\.pdf`)]);

  const again = await api.importHub<PropertyHubImportResult>('import', file);
  expect(again.documents).toMatchObject({ new: 0, unchanged: 1 });
  expect(await api.send<object[]>('GET', `documents?propertyId=${property.id}`))
    .toMatchObject([{ title: 'Agreement 2026', kind: 'Renewal', documentDate: day(-100), filePath: `Moved/${property.id}.pdf` }]);

  await files.getByRole('button', { name: 'Archive file Agreement 2026' }).click();
  await expect(files).toContainText('No files recorded');
  await files.getByLabel('Show archived').check();
  await files.getByRole('button', { name: 'Restore file Agreement 2026' }).click();
  await files.getByLabel('Show archived').uncheck();
  await expect(files.locator('.hub-document')).toHaveCount(1);
});

test('find a rule for the whole company @phone', async ({ page }) => {
  const word = `w${Math.random().toString(36).slice(2)}`;
  const property = await api.addProperty('Rules');
  await api.addRecord({ title: 'Lending keys', body: `Write it down ${word}`, category: 'Rules' });
  await api.addRecord({ title: 'Payments', body: word, category: 'Payment' });
  await api.addRecord({ title: 'Of a property', body: word, propertyId: property.id });

  await openPage(page, '/rules');
  await page.getByLabel('Search rules').fill(word);
  await expect(page.getByText('2 entries')).toBeVisible();
  await choose(page, page.locator('.ant-select').filter({ hasText: 'All categories' }), 'Payment');
  await expect(page.getByText('1 entry')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Payments/ })).toBeVisible();
  await page.reload();
  await expect(page.getByText('2 entries')).toBeVisible();
});

test('records are searched, kept with what they belong to, and come back unchanged from an export', async () => {
  const [property, other] = [await api.addProperty('Records'), await api.addProperty('Records')];
  const building = await api.addBuilding();
  await api.updateDetails(property.id, { buildingId: building.id });
  const tenancy = await api.addTenancy(property.id, { startDate: day(-10) });
  const word = `w${Math.random().toString(36).slice(2)}`;
  const long = `${'x'.repeat(3000)} ${word} 100%_sure`;
  await api.addRecord({ title: 'Tower', body: long, buildingId: building.id, category: 'Access' });
  await api.addRecord({ title: 'Lease', body: word, tenancyId: tenancy.id });
  await api.addRecord({ title: `Room ${word}`, propertyId: property.id, category: 'Notes' });
  await api.addRecord({ title: 'Office', body: word, category: 'Rules' });
  const found = async (query: string) => (await api.send<HubRecordSummary[]>('GET', `records?${query}`)).map(r => r.title);
  expect(await found(`query=${word.toUpperCase()}`)).toEqual([`Room ${word}`, 'Office', 'Tower', 'Lease']);
  expect(await found(`query=${word}%20100%25_sure%20access`)).toEqual(['Tower']);
  expect(await found(`propertyId=${property.id}`)).toEqual([`Room ${word}`, 'Tower', 'Lease']);
  expect(await found(`companyWide=true&query=${word}`)).toEqual(['Office']);
  expect((await api.send<HubRecordSummary[]>('GET', `records?buildingId=${building.id}`))[0].snippet.length).toBeLessThan(250);

  const file = await api.send<{ records: object[] }>('GET', 'property-hub/export');
  expect(file.records).toContainEqual(expect.objectContaining({ title: 'Lease', propertyAddress: property.address, tenancyStartDate: day(-10) }));
  const own = await api.importHub<PropertyHubImportResult>('import', file);
  expect([own.records.new, own.records.filled, own.conflicts.length]).toEqual([0, 0, 0]);

  // Two imports of the same new record at once: one adds it, the other finds it.
  const record = { sourceKey: `key-${word}`, title: 'Imported', body: 'x', propertyAddress: other.address };
  const results = await Promise.all([1, 2].map(() => api.importHub<PropertyHubImportResult>('import', { version: 1, records: [record] })));
  expect(results.map(r => r.records.new).sort()).toEqual([0, 1]);
  expect(await api.status('DELETE', `properties/${other.id}`)).toBe(400);
});

test('a property with a tenancy cannot be deleted', async () => {
  const property = await api.addProperty('Delete');
  await api.addTenancy(property.id, { tenantNames: 'Tenant A', status: 'Ended' });
  expect(await api.status('DELETE', `properties/${property.id}`)).toBe(400);
});

test('every property hub endpoint needs a signed-in user', async () => {
  const visitor = await request.newContext({ baseURL: process.env.E2E_BASE_URL, storageState: { cookies: [], origins: [] } });
  const endpoints = [
    ['GET', 'buildings'], ['GET', 'buildings/1'], ['POST', 'buildings'], ['PUT', 'buildings/1'],
    ['GET', 'properties/1/details'], ['PUT', 'properties/1/details'],
    ['GET', 'properties/1/tenancies'], ['POST', 'properties/1/tenancies'], ['PUT', 'tenancies/1'], ['GET', 'tenancies/expiring'],
    ['GET', 'tenancies/unrecorded-renewals'],
    ['GET', 'documents'], ['GET', 'documents/1'], ['PUT', 'documents/1'], ['GET', 'missing-info'], ['GET', 'today'], ['GET', 'records'], ['GET', 'records/1'], ['POST', 'records'], ['PUT', 'records/1'],
    ['POST', 'property-hub/preview'], ['POST', 'property-hub/import'], ['GET', 'property-hub/export'],
  ];
  for (const [method, path] of endpoints) {
    const response = await visitor.fetch(`/api/${path}`, { method, data: method === 'GET' ? undefined : {} });
    expect(response.status(), `${method} ${path}`).toBe(401);
  }
  await visitor.dispose();
});
