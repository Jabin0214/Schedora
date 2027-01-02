import { readFileSync } from 'node:fs';
import { expect, request } from '@playwright/test';
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';
import utc from 'dayjs/plugin/utc.js';
import type { InspectionRecordDto, InspectionTaskDto, TenantContact } from '../src/types/api';
import type { Building, BuildingCreate, ExpiringTenancy, HubRecord, HubRecordInput, PropertyDetails, PropertyDetailsUpdate, Tenancy, TenancyInput } from '../src/types/propertyHub';

dayjs.extend(utc);
dayjs.extend(timezone);

const NZ = 'Pacific/Auckland';

/** A New Zealand time, counted in days from today. */
export const nzTime = (daysFromToday: number, time: string) =>
  dayjs.tz(`${dayjs().tz(NZ).add(daysFromToday, 'day').format('YYYY-MM-DD')} ${time}`, NZ);

// ── Data, straight from the server: what is really saved, whatever the page shows ─────────────

/** The API as the signed-in user. Use one per test and dispose of it with the test. */
export class Api {
  private readonly http: APIRequestContext;
  private constructor(http: APIRequestContext) { this.http = http; }

  static async open(): Promise<Api> {
    const session = JSON.parse(readFileSync('node_modules/.tmp/e2e-session.json', 'utf8'));
    const token = session.origins[0].localStorage[0].value;
    return new Api(await request.newContext({
      baseURL: process.env.E2E_BASE_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${token}` },
    }));
  }

  close = () => this.http.dispose();

  async send<T = void>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: object): Promise<T> {
    const response = await this.http.fetch(`/api/${path}`, { method, data });
    const body = await response.text();
    if (!response.ok()) throw new Error(`${method} ${path} answered ${response.status()}: ${body}`);
    return (body ? JSON.parse(body) : undefined) as T;
  }

  status = async (method: 'PUT' | 'POST' | 'DELETE', path: string, data?: object) =>
    (await this.http.fetch(`/api/${path}`, { method, data })).status();

  /** Every test works on properties of its own, so tests can run side by side. */
  async addProperty(name: string, billingPolicy = 'ThreeMonthToggle') {
    const address = `${Math.floor(Math.random() * 1e6)} ${name} Lane`;
    // Properties of one owner share a billing policy, so each gets its own owner.
    const { id } = await this.send<{ id: number }>('POST', 'properties', { address, billingPolicy, ownerName: `E2E ${address}` });
    return { id, address };
  }

  addTask = (propertyId: number, task: Partial<InspectionTaskDto> = {}) =>
    this.send<InspectionTaskDto>('POST', 'inspectiontasks', { propertyId, type: 2, isBillable: false, ...task });

  updateTask = (task: InspectionTaskDto, changes: Partial<InspectionTaskDto>) =>
    this.send('PUT', `inspectiontasks/${task.id}`, { ...task, ...changes });

  tasks = async (propertyId: number) =>
    (await this.send<InspectionTaskDto[]>('GET', 'inspectiontasks')).filter(t => t.propertyId === propertyId);

  records = (propertyId: number) =>
    this.send<InspectionRecordDto[]>('GET', `inspectionrecords?propertyId=${propertyId}`);

  contacts = (propertyId: number) =>
    this.send<TenantContact[]>('GET', `tenantcontacts/property/${propertyId}`);

  /** With an address of its own, because a street address can only be used once. */
  addBuilding = (values: Partial<BuildingCreate> = {}) =>
    this.send<Building>('POST', 'buildings', { streetAddress: `${Math.floor(Math.random() * 1e6)} Tower Road`, ...values });

  details = (propertyId: number) => this.send<PropertyDetails>('GET', `properties/${propertyId}/details`);

  updateDetails = (propertyId: number, changes: PropertyDetailsUpdate) =>
    this.send<PropertyDetails>('PUT', `properties/${propertyId}/details`, changes);

  tenancies = (propertyId: number) => this.send<Tenancy[]>('GET', `properties/${propertyId}/tenancies`);

  addTenancy = (propertyId: number, values: TenancyInput) =>
    this.send<Tenancy>('POST', `properties/${propertyId}/tenancies`, { status: 'Active', ...values });

  updateTenancy = (id: number, changes: TenancyInput) => this.send<Tenancy>('PUT', `tenancies/${id}`, changes);

  addRecord = (values: HubRecordInput) => this.send<HubRecord>('POST', 'records', { body: 'Text', ...values });

  addContact = (address: string, phone: string) =>
    this.importContacts(`Property Address Full,Tenant Group Phone 1,Tenant Group Email,Tenant Group Lease Date Ended\r\n"${address}","${phone}","",""`);

  async importContacts(csv: string) {
    const response = await this.http.post('/api/tenantcontacts/import', {
      multipart: { file: { name: 'tenants.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) } },
    });
    if (!response.ok()) throw new Error(`The contact import answered ${response.status()}: ${await response.text()}`);
  }

  expiring = async (propertyId: number) =>
    (await this.send<ExpiringTenancy[]>('GET', 'tenancies/expiring')).filter(t => t.propertyId === propertyId);

  /** Uploads a property hub file, the way the import is used. */
  async importHub<T>(action: 'preview' | 'import', file: object): Promise<T> {
    const response = await this.http.post(`/api/property-hub/${action}`, {
      multipart: { file: { name: 'property-hub.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) } },
    });
    if (!response.ok()) throw new Error(`${action} answered ${response.status()}: ${await response.text()}`);
    return await response.json() as T;
  }
}

// ── Pages. Everything that knows how a page is laid out is here, so a redesign is fixed here ──

/** Opens a page as if it were 9 am today, so "today" and "later today" do not depend on when the tests run. */
export async function openPage(page: Page, path: string) {
  await page.clock.install({ time: nzTime(0, '09:00').toDate() });
  await page.goto(path);
}

export const taskRow = (page: Page, address: string): Locator =>
  page.locator('.task-row').filter({ hasText: address });

async function chooseAction(page: Page, row: Locator, action: string) {
  await row.getByRole('button', { name: /^More actions/ }).click();
  await page.getByRole('menuitem', { name: new RegExp(`${action}$`) }).click();
}

export const chooseTaskAction = (page: Page, address: string, action: string) =>
  chooseAction(page, taskRow(page, address), action);

export const inspectCard = (page: Page, taskId: number): Locator => page.locator(`#inspect-task-${taskId}`);

export const historyRow = (page: Page, address: string): Locator =>
  page.locator('.history-row').filter({ hasText: address });

export const chooseRecordAction = (page: Page, address: string, action: string) =>
  chooseAction(page, historyRow(page, address), action);

/** Chooses a CSV file on the Contacts page and waits for the summary of what would change. */
export async function checkContactsCsv(page: Page, csv: string): Promise<Locator> {
  await page.getByRole('button', { name: /Import CSV$/ }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'tenants.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('contact rows ready');
  return dialog;
}

/** Types over a time field and leaves it at that: no Enter, no OK, like someone in a hurry. */
export async function typeTime(field: Locator, text: string) {
  await field.click();
  await field.fill(text);
}

/** Opens the list of a select. On a phone its value lies over its input, so the click goes to the field around it. */
export const openList = (field: Locator) =>
  field.locator('xpath=ancestor-or-self::div[contains(concat(" ", @class, " "), " ant-select ")][1]').click();

/** Picks an option of a dropdown by typing part of its name, or by its exact name. */
export async function choose(page: Page, field: Locator, option: string, search = false) {
  await openList(field);
  if (search) await field.fill(option);
  await page.locator('.ant-select-item-option').filter({ hasText: option }).click();
}

/** One block of the property or building page, by its heading. */
export const section = (page: Page, title: string): Locator => page.getByRole('region', { name: title, exact: true });

export const leaseRow = (page: Page, text: string): Locator => page.locator('.lease-row').filter({ hasText: text });

/** Saves the open form and waits until it is gone. */
export async function saveForm(page: Page, button = 'Save') {
  // A question can follow in a window of its own.
  const save = page.getByRole('dialog').getByRole('button', { name: button, exact: true });
  await save.click();
  await expect(save).toBeHidden();
}

/** After a tenancy is saved, the question whether to plan the inspection. */
export async function declineInspection(page: Page, name: 'move-in' | 'move-out') {
  const question = page.getByRole('dialog').filter({ hasText: `Plan the ${name} inspection?` });
  await question.getByRole('button', { name: 'Not now' }).click();
  await expect(question).toBeHidden();
}
