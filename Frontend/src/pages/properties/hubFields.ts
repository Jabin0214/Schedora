import dayjs, { type Dayjs } from 'dayjs';
import type { BuildingUpdate, DocumentKind, HubDocumentInput, HubRecordInput, PropertyDetailsUpdate, TenancyInput, RecordCategory, RenewalStatus, TenancyStatus, UnitType } from '../../types/propertyHub';

export interface HubField<K extends string = string> {
  name: K;
  label: string;
  kind: 'text' | 'area' | 'number' | 'money' | 'day' | 'select' | 'check';
  /** The longest text the server accepts. */
  max?: number;
  required?: boolean;
  options?: { value: string | number; label: string }[];
  /** A select that can be left empty. */
  clearable?: boolean;
  extra?: string;
}

const options = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }));

export const UNIT_TYPES: Record<UnitType, string> = { Room: 'Room', Carpark: 'Carpark', Storage: 'Storage' };
export const TENANCY_STATUSES: Record<TenancyStatus, string> = { Draft: 'Draft', Active: 'Active', Renewed: 'Renewed', Ended: 'Ended' };
export const RENEWAL_STATUSES: Record<RenewalStatus, string> = {
  NotAsked: 'Not asked', Waiting: 'Waiting for answer', Renewing: 'Renewing', NotRenewing: 'Not renewing',
};
export const RENEWAL_OPTIONS = options(RENEWAL_STATUSES);

const CATEGORIES: Record<RecordCategory, string> = {
  Rules: 'Rules', Notes: 'Notes', Payment: 'Payment', History: 'History',
  Utilities: 'Utilities', Condition: 'Condition', Tenancy: 'Tenancy', Access: 'Access',
};
export const RECORD_CATEGORIES = options(CATEGORIES);

const ORIGIN = [
  { name: 'source', label: 'Source', kind: 'text', max: 300, extra: 'Where this information comes from' },
  { name: 'verifiedOn', label: 'Checked on', kind: 'day' },
] as const satisfies HubField[];

export const TENANCY_FIELDS: HubField<keyof TenancyInput>[] = [
  { name: 'tenantNames', label: 'Tenants', kind: 'text', max: 500 },
  { name: 'subUnit', label: 'Part of the property', kind: 'text', max: 50, extra: 'Only when it is let in parts, for example Unit 1' },
  { name: 'startDate', label: 'Start', kind: 'day' },
  { name: 'endDate', label: 'End', kind: 'day' },
  { name: 'isPeriodic', label: 'Periodic, goes on without an end date', kind: 'check' },
  { name: 'weeks', label: 'Weeks', kind: 'number' },
  { name: 'weeklyRent', label: 'Weekly rent', kind: 'money' },
  { name: 'bond', label: 'Bond', kind: 'money' },
  { name: 'rentInAdvance', label: 'Rent in advance', kind: 'money' },
  { name: 'status', label: 'Status', kind: 'select', options: options(TENANCY_STATUSES) },
  { name: 'renewalStatus', label: 'Renewal', kind: 'select', options: RENEWAL_OPTIONS },
  { name: 'documentPath', label: 'Agreement file', kind: 'text', max: 500, extra: 'Path inside the agreements folder' },
  { name: 'notes', label: 'Notes', kind: 'area' },
  ...ORIGIN,
];

export const ACCESS_FIELDS: HubField<keyof PropertyDetailsUpdate>[] = [
  { name: 'doorKeys', label: 'Door keys', kind: 'text', max: 300 },
  { name: 'accessTag', label: 'Access tag', kind: 'text', max: 300 },
  { name: 'letterbox', label: 'Letterbox', kind: 'text', max: 300 },
  { name: 'carpark', label: 'Carpark', kind: 'text', max: 300 },
  { name: 'carparkRemote', label: 'Carpark remote', kind: 'text', max: 300 },
];

export const UTILITY_FIELDS: HubField<keyof PropertyDetailsUpdate>[] = [
  { name: 'utilityOverrides', label: 'Different from the building', kind: 'area', extra: 'Only what is different for this property' },
];

export const unitFields = (buildings: { id: number; name: string | null; streetAddress: string }[]): HubField<keyof PropertyDetailsUpdate>[] => [
  {
    name: 'buildingId', label: 'Building', kind: 'select', clearable: true,
    options: buildings.map(b => ({ value: b.id, label: b.name ? `${b.name} · ${b.streetAddress}` : b.streetAddress })),
  },
  { name: 'unitNumber', label: 'Unit number', kind: 'text', max: 50 },
  { name: 'unitType', label: 'Type', kind: 'select', options: options(UNIT_TYPES) },
  { name: 'dwellingType', label: 'Dwelling type', kind: 'text', max: 50 },
  { name: 'bedrooms', label: 'Bedrooms', kind: 'number' },
  { name: 'maxPersons', label: 'Maximum people', kind: 'number' },
  { name: 'paymentReference', label: 'Payment reference', kind: 'text', max: 50, extra: 'Leave empty to use the unit number and the building code' },
  { name: 'chattels', label: 'Chattels', kind: 'area' },
  ...ORIGIN,
];

export const BUILDING_FIELDS: HubField<keyof BuildingUpdate>[] = [
  { name: 'name', label: 'Name', kind: 'text', max: 200 },
  { name: 'streetAddress', label: 'Street address', kind: 'text', max: 200, required: true },
  { name: 'suburb', label: 'Suburb', kind: 'text', max: 100 },
  { name: 'postcode', label: 'Postcode', kind: 'text', max: 10 },
  { name: 'managerName', label: 'Building manager', kind: 'text', max: 200 },
  { name: 'managerPhone', label: 'Manager phone', kind: 'text', max: 80 },
  { name: 'managerEmail', label: 'Manager email', kind: 'text', max: 500 },
  { name: 'accessNotes', label: 'Access', kind: 'area' },
  { name: 'coldWater', label: 'Cold water', kind: 'area' },
  { name: 'hotWater', label: 'Hot water', kind: 'area' },
  { name: 'power', label: 'Power', kind: 'area' },
  { name: 'internet', label: 'Internet', kind: 'area' },
  { name: 'bodyCorporateNumber', label: 'Body corporate number', kind: 'text', max: 50 },
  { name: 'paymentReferenceCode', label: 'Payment reference code', kind: 'text', max: 50, extra: 'Follows the unit number in payment references' },
  { name: 'notes', label: 'Notes', kind: 'area' },
  ...ORIGIN,
];

export const RECORD_FIELDS: HubField<Exclude<keyof HubRecordInput, 'isArchived'>>[] = [
  { name: 'title', label: 'Title', kind: 'text', max: 200, required: true },
  { name: 'category', label: 'Category', kind: 'select', options: RECORD_CATEGORIES, clearable: true },
  { name: 'body', label: 'Text', kind: 'area', required: true, extra: 'Markdown works: # heading, - list, **bold**' },
  ...ORIGIN,
];

const DOCUMENT_KINDS: Record<DocumentKind, string> = {
  Tenancy: 'Tenancy', Renewal: 'Renewal', Bond: 'Bond', Rules: 'Rules',
  Registration: 'Registration', Report: 'Report', Letter: 'Letter', Other: 'Other',
};

export const DOCUMENT_FIELDS: HubField<Exclude<keyof HubDocumentInput, 'isArchived'>>[] = [
  { name: 'title', label: 'Title', kind: 'text', max: 300, required: true },
  { name: 'kind', label: 'Type', kind: 'select', options: options(DOCUMENT_KINDS) },
  { name: 'documentDate', label: 'Date', kind: 'day' },
  { name: 'filePath', label: 'Path', kind: 'text', max: 500, required: true, extra: 'Inside the shared folder. This only changes the entry here, it does not move the file' },
];

export type HubValue = string | number | boolean | null | undefined;

/** A value of a form as it is saved. */
export const toSaved = (value: unknown): HubValue => {
  if (dayjs.isDayjs(value)) return value.format('YYYY-MM-DD');
  if (typeof value === 'string') return value.trim() === '' ? null : value.trim();
  return (value as HubValue) ?? null;
};

/** What the form starts with: days as date objects, empty fields left out. */
export function toFormValues<K extends string>(fields: HubField<K>[], saved: Partial<Record<K, HubValue>>): Record<string, unknown> {
  return Object.fromEntries(fields.map(({ name, kind }) => {
    const value = saved[name] ?? undefined;
    return [name, kind === 'day' && value ? dayjs(value as string) as Dayjs : value];
  }));
}

/**
 * Only the fields that were changed, so that saving one field never overwrites what someone else,
 * an import or an assistant changed in another.
 */
export function changedFields<K extends string>(
  fields: HubField<K>[], saved: Partial<Record<K, HubValue>>, values: Record<string, unknown>,
): Partial<Record<K, HubValue>> {
  const changes: Partial<Record<K, HubValue>> = {};
  for (const { name } of fields) {
    const value = toSaved(values[name]);
    if (value !== toSaved(saved[name])) changes[name] = value;
  }
  return changes;
}

/** The labels of changed fields that someone else has changed to another value since the form was opened. */
export function conflictingFields<K extends string>(
  fields: HubField<K>[], saved: Partial<Record<K, HubValue>>, changes: Partial<Record<K, HubValue>>,
  latest: Partial<Record<K, HubValue>>,
): string[] {
  return fields
    .filter(({ name }) => name in changes)
    .filter(({ name }) => ![toSaved(saved[name]), toSaved(changes[name])].includes(toSaved(latest[name])))
    .map(({ label }) => label);
}
