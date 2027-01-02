import { describe, expect, it } from 'vitest';
import type { Building, ExpiringTenancy } from '../../types/propertyHub';
import { buildingTitle, matchesBuilding, splitExpiring } from './buildingText';

const building = { name: 'Example Tower', streetAddress: '10 Example Street', suburb: 'Testville', managerName: 'Manager A' } as Building;

describe('buildings', () => {
  it('uses the address when there is no name', () => {
    expect(buildingTitle(building)).toBe('Example Tower');
    expect(buildingTitle({ ...building, name: null })).toBe('10 Example Street');
  });

  it('finds every word in any order, across fields', () => {
    expect(matchesBuilding(building, 'testville 10')).toBe(true);
    expect(matchesBuilding(building, ' MANAGER ')).toBe(true);
    expect(matchesBuilding(building, '')).toBe(true);
    expect(matchesBuilding(building, 'example 11')).toBe(false);
  });
});

describe('splitExpiring', () => {
  it('counts a tenancy that ends today as not yet overdue', () => {
    const { overdue, upcoming } = splitExpiring([-1, 0, 1].map(daysLeft => ({ daysLeft }) as ExpiringTenancy));
    expect(overdue.map(t => t.daysLeft)).toEqual([-1]);
    expect(upcoming.map(t => t.daysLeft)).toEqual([0, 1]);
  });
});
