import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { Api, choose, nzTime, openList, openPage, saveForm, taskRow } from './app';

let api: Api;
test.beforeEach(async () => { api = await Api.open(); });
test.afterEach(() => api.close());

/** Picks an option while the page behind the window scrolls, which a browser can do at any moment. */
async function chooseWhileThePageScrolls(page: Page, field: Locator, option: string) {
  await page.evaluate(() => { document.body.style.minHeight = '3000px'; });
  await openList(field);
  const target = page.locator('.ant-select-item-option').filter({ hasText: option });
  await target.hover();
  await page.mouse.down();
  await page.evaluate(async () => {
    window.scrollTo(0, 300);
    for (let frame = 0; frame < 10; frame++) await new Promise(requestAnimationFrame);
  });
  await page.mouse.up();
}

test('an option stays under the pointer when the page behind a window scrolls @phone', async ({ page }) => {
  const property = await api.addProperty('Scroll');
  const tenant = `Tenant ${property.id}`;
  const tenancy = await api.addTenancy(property.id, { tenantNames: tenant });
  await api.addContact(property.address, '021 000 811');
  await openPage(page, `/properties/${property.id}`);

  await page.getByRole('button', { name: 'Whose contact is 021 000 811?' }).click();
  await chooseWhileThePageScrolls(page, page.getByRole('dialog').getByLabel('Tenancy'), tenant);
  await saveForm(page);
  await expect(page.locator('.property-contact')).toContainText(tenant);
  expect(await api.contacts(property.id)).toMatchObject([{ tenancyId: tenancy.id }]);

  await page.getByRole('button', { name: new RegExp(`^Edit tenancy of ${tenant}`) }).click();
  await chooseWhileThePageScrolls(page, page.getByRole('dialog').getByLabel('Status'), 'Draft');
  await saveForm(page);
  await expect.poll(() => api.tenancies(property.id)).toMatchObject([{ status: 'Draft' }]);
});

test('an option stays under the pointer in the task panel too @phone', async ({ page }) => {
  const property = await api.addProperty('Panel');
  await api.addTask(property.id, { scheduledAt: nzTime(0, '14:00').toISOString() });
  await openPage(page, '/tasks');
  await taskRow(page, property.address).locator('.task-street').click();
  const panel = page.locator('.task-drawer');
  await chooseWhileThePageScrolls(page, panel.getByLabel('Type'), 'Move Out');
  await panel.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => api.tasks(property.id)).toMatchObject([{ type: 1 }]);
});

test('a window and its lists do not move while they open @phone', async ({ page }) => {
  const property = await api.addProperty('Opening');
  await api.addTenancy(property.id, { tenantNames: 'Tenant A' });
  await openPage(page, `/properties/${property.id}`);
  // Where a field of the window and an option of its list are, in every frame they are shown.
  await page.evaluate(() => {
    const places: Record<string, string[]> = { window: [], list: [] };
    Object.assign(window, { places });
    const note = (list: string[], element: Element | null | undefined) => {
      const { top, height } = element?.getBoundingClientRect() ?? { top: 0, height: 0 };
      const place = `${Math.round(top)} ${Math.round(height)}`;
      if (element?.checkVisibility() && list.at(-1) !== place) list.push(place);
    };
    const look = () => {
      if (!document.querySelector('.ant-select-dropdown')) note(places.window, document.querySelector('[role=dialog] .ant-select'));
      note(places.list, document.querySelector('.ant-select-item-option'));
      requestAnimationFrame(look);
    };
    look();
  });

  await page.getByRole('button', { name: /^Edit tenancy of Tenant A/ }).click();
  const field = page.getByRole('dialog').getByLabel('Status');
  await expect(field).toBeVisible();
  await page.waitForTimeout(500);
  await openList(field);
  await page.waitForTimeout(500);
  const places = await page.evaluate(() => (window as unknown as { places: Record<string, string[]> }).places);
  expect(places.list).toHaveLength(1);
  expect(places.window.length).toBeLessThanOrEqual(2); // The second is where the page scrolled the field into view.
});

test('saving a form without a change says so and sends nothing @phone', async ({ page }) => {
  const property = await api.addProperty('Unchanged');
  await api.addTenancy(property.id, { tenantNames: 'Tenant A' });
  await api.addContact(property.address, '021 000 812');
  await openPage(page, `/properties/${property.id}`);
  const sent: string[] = [];
  page.on('request', request => { if (request.method() !== 'GET') sent.push(`${request.method()} ${request.url()}`); });

  for (const name of ['Whose contact is 021 000 812?', /^Edit tenancy of Tenant A/, /^(edit )?Edit$/]) {
    await page.getByRole('button', { name }).first().click();
    await saveForm(page);
    await expect(page.locator('.ant-message').getByText('No changes')).toBeVisible();
    await expect(page.locator('.ant-message').getByText('No changes')).toBeHidden();
  }
  expect(sent).toEqual([]);

  // A change is still saved, and says that.
  await page.getByRole('button', { name: /^Edit tenancy of Tenant A/ }).click();
  await choose(page, page.getByRole('dialog').getByLabel('Status'), 'Draft');
  await saveForm(page);
  await expect(page.locator('.ant-message').getByText('Saved')).toBeVisible();
});
