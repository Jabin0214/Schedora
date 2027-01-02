import { describe, expect, it } from 'vitest';
import { conflictText, importFailure, problemTitle } from './importText';

describe('import texts', () => {
  it('name the list, the row and the field the way the pages do', () => {
    expect(problemTitle({ list: 'propertyDetails', row: 3, address: '1A/10 Example Street' })).toBe('Room details, row 3: 1A/10 Example Street');
    expect(problemTitle({ list: 'tenancies', row: 1, address: null })).toBe('Tenancies, row 1');
    expect(conflictText({ list: 'tenancies', row: 1, address: null, field: 'weeklyRent', saved: 500, inFile: 520.5 }))
      .toBe('Weekly rent: saved “500”, in the file “520.5”');
  });

  it('only promise that nothing changed when the server said so', () => {
    expect(importFailure({ status: 400, data: { message: 'Version 2 is not supported.' } })).toBe('The import failed and nothing was changed. Version 2 is not supported.');
    expect(importFailure({ status: 500, data: { message: 'x' } })).toBe('The import failed and nothing was changed.');
    expect(importFailure(undefined)).toContain('not certain');
    expect(importFailure({ status: 504 })).toContain('not certain');
  });
});
