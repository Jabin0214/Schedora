import { splitUnit } from '../pages/tasks/agenda';
import type { DueInspection } from '../types/api';

export function summarizeDue(items: DueInspection[]) {
  return {
    overdue: items.filter(i => i.daysUntilDue != null && i.daysUntilDue < 0).length,
    dueSoon: items.filter(i => i.daysUntilDue != null && i.daysUntilDue >= 0).length,
    noHistory: items.filter(i => i.daysUntilDue == null).length,
  };
}

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

export function dueStatus(item: DueInspection): { label: string; color?: string } {
  if (item.daysUntilDue == null) return { label: 'No history' };
  if (item.daysUntilDue < 0) return { label: `${days(-item.daysUntilDue)} overdue`, color: 'error' };
  if (item.daysUntilDue === 0) return { label: 'Due today', color: 'gold' };
  return { label: `Due in ${days(item.daysUntilDue)}`, color: 'gold' };
}

export interface DueBuilding {
  building: string;
  items: DueInspection[];
}

/** Puts flats in the same building together, so they can be visited on one trip. Keeps the order of urgency. */
export function groupByBuilding(items: DueInspection[]): DueBuilding[] {
  const groups = new Map<string, DueBuilding>();
  for (const item of items) {
    const { building } = splitUnit(item.address);
    const key = building.toLowerCase().replace(/\s+/g, ' ');
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { building, items: [item] });
  }
  return Array.from(groups.values());
}
