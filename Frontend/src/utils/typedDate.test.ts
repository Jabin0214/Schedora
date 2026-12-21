import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { toRecentYear, toUpcomingYear } from './typedDate';

const day = (value: dayjs.Dayjs | null | undefined) => value?.format('YYYY-MM-DD HH:mm');

describe('typed dates without a year', () => {
  it('schedules January dates typed in December for next year', () => {
    const now = dayjs('2026-12-21T10:00');
    expect(day(toUpcomingYear(dayjs('2026-01-05T10:00'), now))).toBe('2027-01-05 10:00');
  });

  it('keeps recent overdue and future planned times', () => {
    const now = dayjs('2026-12-21T10:00');
    expect(day(toUpcomingYear(dayjs('2026-12-01T10:00'), now))).toBe('2026-12-01 10:00');
    expect(day(toUpcomingYear(dayjs('2027-06-21T10:00'), now))).toBe('2027-06-21 10:00');
    expect(toUpcomingYear(null, now)).toBeNull();
  });

  it('records December work typed in January for last year', () => {
    const now = dayjs('2027-01-04T10:00');
    expect(day(toRecentYear(dayjs('2027-12-30T10:00'), now))).toBe('2026-12-30 10:00');
    expect(day(toRecentYear(dayjs('2027-01-03T10:00'), now))).toBe('2027-01-03 10:00');
    expect(day(toRecentYear(dayjs('2026-12-30T10:00'), now))).toBe('2026-12-30 10:00');
  });
});
