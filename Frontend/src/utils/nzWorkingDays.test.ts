import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { countNzWorkingDays, getNzHolidays, getNzHolidaysInRange } from './nzWorkingDays';

describe('getNzHolidays', () => {
  it('lists the observed 2026 Auckland public holidays', () => {
    expect(getNzHolidays(2026)).toEqual([
      { date: '2026-01-01', name: "New Year's Day" },
      { date: '2026-01-02', name: "Day after New Year's Day" },
      { date: '2026-01-26', name: 'Auckland Anniversary Day' },
      { date: '2026-02-06', name: 'Waitangi Day' },
      { date: '2026-04-03', name: 'Good Friday' },
      { date: '2026-04-06', name: 'Easter Monday' },
      { date: '2026-04-27', name: 'ANZAC Day' },
      { date: '2026-06-01', name: "King's Birthday" },
      { date: '2026-07-10', name: 'Matariki' },
      { date: '2026-10-26', name: 'Labour Day' },
      { date: '2026-12-25', name: 'Christmas Day' },
      { date: '2026-12-28', name: 'Boxing Day' },
    ]);
  });

  it('moves weekend Christmas and Boxing Day to the following weekdays', () => {
    const dates = (y: number) => getNzHolidays(y).filter(h => h.date.startsWith(`${y}-12`)).map(h => h.date);
    expect(dates(2027)).toEqual(['2027-12-27', '2027-12-28']); // Sat + Sun
    expect(dates(2022)).toEqual(['2022-12-26', '2022-12-27']); // Sun + Mon
  });

  it('moves weekend New Year days to the following weekdays', () => {
    const jan = getNzHolidays(2028).filter(h => h.name.includes('New Year')).map(h => h.date);
    expect(jan).toEqual(['2028-01-03', '2028-01-04']); // Sat + Sun
  });
});

describe('countNzWorkingDays', () => {
  it('counts a normal fortnight as 10 days', () => {
    expect(countNzWorkingDays(dayjs('2026-11-09'), dayjs('2026-11-22'))).toBe(10);
  });

  it('excludes public holidays over Christmas', () => {
    // 21 Dec 2026 – 3 Jan 2027: 10 weekdays minus Christmas, Boxing (28th), 1 Jan
    expect(countNzWorkingDays(dayjs('2026-12-21'), dayjs('2027-01-03'))).toBe(7);
    expect(getNzHolidaysInRange(dayjs('2026-12-21'), dayjs('2027-01-03')).map(h => h.name))
      .toEqual(['Christmas Day', 'Boxing Day', "New Year's Day"]);
  });

  it('excludes Easter and Matariki', () => {
    expect(countNzWorkingDays(dayjs('2026-03-30'), dayjs('2026-04-12'))).toBe(8);
    expect(countNzWorkingDays(dayjs('2026-07-06'), dayjs('2026-07-12'))).toBe(4);
  });
});
