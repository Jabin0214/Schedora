import { describe, expect, it } from 'vitest';
import { shortAddress, splitAddress, splitUnit } from './address';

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
