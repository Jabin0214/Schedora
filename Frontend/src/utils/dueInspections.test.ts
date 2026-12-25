import { describe, expect, it } from 'vitest';
import type { DueInspection } from '../types/api';
import { dueStatus, groupByBuilding, summarizeDue } from './dueInspections';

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

describe('groupByBuilding', () => {
  it('puts flats of one building together at the place of the most urgent one', () => {
    const at = (propertyId: number, address: string) => ({ ...item(propertyId), propertyId, address });
    const groups = groupByBuilding([at(1, '5/8 Test Lane (Auckland City)'), at(2, '9 Other Road'), at(3, '12/8 Test Lane')]);

    expect(groups.map(g => [g.building, g.items.map(i => i.propertyId)])).toEqual([
      ['8 Test Lane', [1, 3]], ['9 Other Road', [2]],
    ]);
  });
});
