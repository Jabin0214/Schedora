import { describe, expect, it } from 'vitest';
import { buildDirectionsLink, getTenantPhones } from './tenantPhone';

describe('getTenantPhones', () => {
  it('splits numbers, drops repeats and skips text that is not a number', () => {
    expect(getTenantPhones([
      { phone: '021 123 4567 / (09) 555-1234' },
      { phone: '0211234567' },
      { phone: '+64 21 765 4321' },
      { phone: 'n/a' },
      { phone: '' },
    ])).toEqual([
      { label: '021 123 4567', dial: '0211234567' },
      { label: '(09) 555-1234', dial: '095551234' },
      { label: '+64 21 765 4321', dial: '+64217654321' },
    ]);
  });
});

describe('buildDirectionsLink', () => {
  it('keeps unit numbers and special characters inside the destination', () => {
    expect(buildDirectionsLink(' 1401A/85 Test & Co Street '))
      .toBe('https://www.google.com/maps/dir/?api=1&destination=1401A%2F85%20Test%20%26%20Co%20Street%2C%20New%20Zealand');
  });
});
