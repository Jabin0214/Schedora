import { describe, expect, it } from 'vitest';
import { conflictFields, fieldLabel, importFailure, problemTitle, valueText } from './importText';

describe('import texts', () => {
  it('name the list, the row and the field the way the pages do', () => {
    expect(problemTitle({ list: 'propertyDetails', row: 3, address: '1A/10 Example Street' })).toBe('Room details, row 3: 1A/10 Example Street');
    expect(problemTitle({ list: 'tenancies', row: 1, address: null })).toBe('Tenancies, row 1');
    expect(fieldLabel('weeklyRent')).toBe('Weekly rent');
    expect(valueText(520.5, 'Agreement list', '2027-01-02')).toBe('520.5 · Agreement list · checked 2 Jan 2027');
    expect(valueText(0, null, null)).toBe('0');
  });

  it('offer every field that differs, the most frequent one first', () => {
    expect(conflictFields(['bond', 'weeklyRent', 'endDate', 'weeklyRent'].map(field => ({ field }))))
      .toEqual([{ field: 'weeklyRent', count: 2 }, { field: 'bond', count: 1 }, { field: 'endDate', count: 1 }]);
  });

  it('only promise that nothing changed when the server said so', () => {
    expect(importFailure({ status: 400, data: { message: 'Version 2 is not supported.' } })).toBe('The import failed and nothing was changed. Version 2 is not supported.');
    expect(importFailure({ status: 500, data: { message: 'x' } })).toBe('The import failed and nothing was changed.');
    expect(importFailure(undefined)).toContain('not certain');
    expect(importFailure({ status: 504 })).toContain('not certain');
  });
});
