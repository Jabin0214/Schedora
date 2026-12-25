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
