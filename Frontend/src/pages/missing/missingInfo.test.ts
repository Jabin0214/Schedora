import { describe, expect, it } from 'vitest';
import type { MissingInfo } from '../../types/propertyHub';
import { countMissing, missingChanges, selectEntries } from './missingInfo';

const entry = (values: Partial<MissingInfo>): MissingInfo =>
  ({ kind: 'Tenancy', id: 1, propertyId: 1, title: '1A/10 Example Street', detail: null, missing: [], notApplicable: [], updatedAt: '2027-01-01T00:00:00Z', ...values });

describe('missing information', () => {
  const entries = [
    entry({ id: 1, title: '10A/10 Example Street', missing: ['weeklyRent', 'bond'] }),
    entry({ id: 2, title: '2A/10 Example Street', missing: ['weeklyRent'] }),
    entry({ id: 3, kind: 'Building', title: 'Example Tower', notApplicable: ['power'] }),
  ];

  it('counts each field under the name that its form uses', () => {
    expect(countMissing(entries)).toEqual([{ field: 'weeklyRent', label: 'Weekly rent', count: 2 }, { field: 'bond', label: 'Bond', count: 1 }]);
  });

  it('selects by field, and shows what does not apply only when asked', () => {
    expect(selectEntries(entries, 'weeklyRent', false).map(e => e.id)).toEqual([2, 1]);
    expect(selectEntries(entries, null, false).map(e => e.id)).toEqual([2, 1]);
    expect(selectEntries(entries, null, true).map(e => e.id)).toEqual([3, 2, 1]);
  });

  it('saves only what was entered or marked', () => {
    const tenancy = entry({ missing: ['weeklyRent', 'bond', 'endDate'], notApplicable: ['tenantNames'] });
    expect(missingChanges(tenancy, ['weeklyRent', 'bond'], { weeklyRent: null }, [])).toBeNull();
    expect(missingChanges(tenancy, ['weeklyRent', 'bond'], { weeklyRent: 500 }, [])).toEqual({ weeklyRent: 500 });
    expect(missingChanges(tenancy, ['weeklyRent', 'bond'], { weeklyRent: 500, bond: 5 }, ['bond'])).toEqual({ weeklyRent: 500, notApplicable: 'bond, tenantNames' });
    expect(missingChanges(tenancy, ['endDate'], {}, ['endDate'])).toEqual({ isPeriodic: true });
    expect(missingChanges(tenancy, ['tenantNames'], {}, [])).toEqual({ notApplicable: null });
  });
});
