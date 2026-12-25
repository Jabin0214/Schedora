import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import { describeLeaseEnd } from './leaseDate';

describe('describeLeaseEnd', () => {
  const now = dayjs('2026-12-25T21:00');
  it.each([
    ['15/08/2026', 'Lease ended 15/08/2026'],
    ['1/2/2026', 'Lease ended 1/2/2026'],
    ['2026-08-15', 'Lease ended 2026-08-15'],
    ['25/12/2026', 'Lease ends 25/12/2026'],
    ['01/02/2027', 'Lease ends 01/02/2027'],
    ['periodic', 'Lease ends periodic'],
  ])('describes %s', (text, expected) => {
    expect(describeLeaseEnd(text, now)).toBe(expected);
  });
});
