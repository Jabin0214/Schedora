import { describe, expect, it } from 'vitest';
import { compareAddresses, groupByBuilding, shortAddress, splitAddress, splitUnit } from './address';

describe('splitAddress', () => {
  it.each([
    ['3/18 Test Road (Auckland City)', '3/18 Test Road', ''],
    ['18 Test Road (Manukau)', '18 Test Road', 'Manukau'],
    ['18 Test Road, Suburb, Auckland', '18 Test Road', 'Suburb, Auckland'],
    ['18 Test Road', '18 Test Road', ''],
    [undefined, 'No address', ''],
  ])('separates the street from the area in %s', (address, street, area) => {
    expect(splitAddress(address)).toEqual({ street, area });
  });
});

describe('splitUnit', () => {
  it.each([
    ['1207/8 Test Lane (Auckland City)', '1207', '8 Test Lane'],
    ['2B/18-20 Test Lane', '2B', '18-20 Test Lane'],
    ['18 Test Road', '', '18 Test Road'],
  ])('finds the building of %s', (address, unit, building) => {
    expect(splitUnit(address)).toEqual({ unit, building });
  });
});

describe('shortAddress', () => {
  it('drops only the city that nearly every address has', () => {
    expect(shortAddress('3/18 Test Road (Auckland City)')).toBe('3/18 Test Road');
    expect(shortAddress('18 Test Road (Manukau)')).toBe('18 Test Road, Manukau');
  });
});

describe('groupByBuilding', () => {
  it('puts flats of one building together at the place of the first one', () => {
    const at = (id: number, address: string) => ({ id, address });
    const groups = groupByBuilding([at(1, '5/8 Test Lane (Auckland City)'), at(2, '9 Other Road'), at(3, '12/8 Test Lane')]);

    expect(groups.map(g => [g.building, g.items.map(i => i.id)])).toEqual([
      ['8 Test Lane', [1, 3]], ['9 Other Road', [2]],
    ]);
  });
});

describe('compareAddresses', () => {
  it('orders by street, then number, then unit', () => {
    expect(['10/8 Test Lane', '12 Test Lane', '9 Alpha Road', '2/8 Test Lane', 'Beta House'].sort(compareAddresses))
      .toEqual(['9 Alpha Road', 'Beta House', '2/8 Test Lane', '10/8 Test Lane', '12 Test Lane']);
  });
});
