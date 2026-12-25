import { describe, expect, it } from 'vitest';
import type { DueInspection } from '../types/api';
import { dueStatus, summarizeDue } from './dueInspections';

const item = (daysUntilDue: number | null): DueInspection => ({
  propertyId: 1,
  address: '12 Queen Street',
  cycleMonths: 3,
  daysUntilDue,
});

describe('due inspections', () => {
  it('counts overdue, due soon and properties without history separately', () => {
    expect(summarizeDue([item(-3), item(0), item(12), item(null)]))
      .toEqual({ overdue: 1, dueSoon: 2, noHistory: 1 });
  });

  it('describes when an inspection is due', () => {
    expect([-1, -9, 0, 1, 30, null].map(d => dueStatus(item(d)).label)).toEqual([
      '1 day overdue', '9 days overdue', 'Due today', 'Due in 1 day', 'Due in 30 days', 'No history',
    ]);
  });
});
