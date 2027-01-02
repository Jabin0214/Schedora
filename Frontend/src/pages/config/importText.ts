import dayjs from 'dayjs';
import type { PropertyHubImportConflict, PropertyHubImportProblem } from '../../types/propertyHub';

export const IMPORT_LISTS: ['buildings' | 'propertyDetails' | 'tenancies', string][] = [
  ['buildings', 'Buildings'], ['propertyDetails', 'Room details'], ['tenancies', 'Tenancies'],
];

/** "Tenancies, row 3: 1A/10 Example Street". */
export const problemTitle = ({ list, row, address }: Pick<PropertyHubImportProblem, 'list' | 'row' | 'address'>) =>
  `${IMPORT_LISTS.find(([name]) => name === list)?.[1] ?? list}, row ${row}${address ? `: ${address}` : ''}`;

/** "doorKeys" becomes "Door keys". */
export const fieldLabel = (field: string) => {
  const words = field.replace(/([A-Z])/g, ' $1').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** "520 · Agreement list · checked 2 Jan 2027". */
export const valueText = (value: unknown, source: string | null, verifiedOn: string | null) =>
  [String(value), source, verifiedOn && `checked ${dayjs(verifiedOn).format('D MMM YYYY')}`].filter(Boolean).join(' · ');

/** Every field that differs somewhere, the most frequent one first. */
export function conflictFields(conflicts: Pick<PropertyHubImportConflict, 'field'>[]): { field: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const { field } of conflicts) counts.set(field, (counts.get(field) ?? 0) + 1);
  return [...counts].map(([field, count]) => ({ field, count })).sort((a, b) => b.count - a.count || a.field.localeCompare(b.field));
}

/** An import is saved as a whole or not at all, but without an answer nobody knows which of the two it was. */
export function importFailure(response?: { status: number; data?: unknown }): string {
  if (!response || response.status === 502 || response.status === 504)
    return 'No answer came back, so it is not certain whether the import was saved. Choose the file again: the preview shows what is still missing.';
  const reason = (response.data as { message?: string } | undefined)?.message;
  return `The import failed and nothing was changed.${reason && response.status < 500 ? ` ${reason}` : ''}`;
}

