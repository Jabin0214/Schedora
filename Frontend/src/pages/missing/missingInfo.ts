import type { Building, BuildingUpdate, MissingInfo, PropertyDetailsUpdate, TenancyInput } from '../../types/propertyHub';
import { ACCESS_FIELDS, BUILDING_FIELDS, TENANCY_FIELDS, unitFields, type HubField, type HubValue } from '../properties/hubFields';

type AnyField = HubField<keyof BuildingUpdate | keyof PropertyDetailsUpdate | keyof TenancyInput>;

export const KINDS: Record<MissingInfo['kind'], string> = { Building: 'Buildings', Property: 'Rooms', Tenancy: 'Tenancies' };

/** How to enter the fields of one kind of record, the same as on its own page. */
export const fieldsOf = (kind: MissingInfo['kind'], buildings: Building[] = []): AnyField[] =>
  kind === 'Building' ? BUILDING_FIELDS : kind === 'Tenancy' ? TENANCY_FIELDS : [...unitFields(buildings), ...ACCESS_FIELDS];

const ORDER: [MissingInfo['kind'], string][] = [
  ['Tenancy', 'weeklyRent'], ['Tenancy', 'endDate'], ['Tenancy', 'tenantNames'], ['Tenancy', 'bond'],
  ['Building', 'coldWater'], ['Building', 'hotWater'], ['Building', 'power'], ['Building', 'paymentReferenceCode'],
  ['Property', 'buildingId'], ['Property', 'doorKeys'],
];

/** Every field that is missing somewhere, and how often. */
export const countMissing = (entries: MissingInfo[]) =>
  ORDER.map(([kind, field]) => ({
    field,
    label: field === 'endDate' ? 'End date' : fieldsOf(kind).find(f => f.name === field)!.label,
    count: entries.filter(entry => entry.missing.includes(field)).length,
  })).filter(({ count }) => count > 0);

/** The entries to work through: one field, or all; in the order of buildings, rooms and tenancies, 2A before 10A. */
export const selectEntries = (entries: MissingInfo[], field: string | null, withNotApplicable: boolean) => {
  const isShown = (names: string[]) => field ? names.includes(field) : names.length > 0;
  const kinds = Object.keys(KINDS);
  return entries
    .filter(entry => isShown(entry.missing) || (withNotApplicable && isShown(entry.notApplicable)))
    .sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.title.localeCompare(b.title, 'en', { numeric: true }) || a.id - b.id);
};

/**
 * What to save for the fields of an entry that are shown: the values that were entered, and the new list of
 * fields that do not apply. An end date that does not apply means a periodic tenancy. Null when nothing was changed.
 */
export function missingChanges(
  entry: MissingInfo, fields: string[], values: Record<string, HubValue>, notApplicable: string[],
): Record<string, HubValue> | null {
  const isPeriodic = notApplicable.includes('endDate') && entry.missing.includes('endDate');
  const filled = Object.fromEntries(Object.entries(values)
    .filter(([name, value]) => fields.includes(name) && !notApplicable.includes(name) && value !== null && value !== undefined));
  const marked = [
    ...entry.notApplicable.filter(name => !fields.includes(name)),
    ...fields.filter(name => notApplicable.includes(name) && !(isPeriodic && name === 'endDate')),
  ].sort();
  const isSame = marked.join() === [...entry.notApplicable].sort().join();
  if (isSame && !isPeriodic && Object.keys(filled).length === 0) return null;
  return { ...filled, ...(isPeriodic && { isPeriodic }), ...(!isSame && { notApplicable: marked.join(', ') || null }) };
}
