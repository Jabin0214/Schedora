import dayjs, { Dayjs } from 'dayjs';

/**
 * New Zealand public holidays and working-day counting.
 *
 * Covers the national public holidays (with "Mondayisation" of weekend
 * holidays) plus Auckland Anniversary Day, which applies to the Auckland
 * region where Schedora is used.
 */

export interface NzHoliday {
  /** ISO date (YYYY-MM-DD) on which the holiday is observed. */
  date: string;
  name: string;
}

// Matariki dates are set by the Te Kāhui o Matariki Public Holiday Act 2022.
const MATARIKI: Record<number, string> = {
  2022: '06-24', 2023: '07-14', 2024: '06-28', 2025: '06-20', 2026: '07-10',
  2027: '06-25', 2028: '07-14', 2029: '07-06', 2030: '06-21', 2031: '07-11',
  2032: '07-02', 2033: '06-24', 2034: '07-07', 2035: '06-29', 2036: '07-18',
  2037: '07-10', 2038: '06-25', 2039: '07-15', 2040: '07-06', 2041: '07-19',
  2042: '07-11', 2043: '07-03', 2044: '06-24', 2045: '07-07', 2046: '06-29',
  2047: '07-19', 2048: '07-03', 2049: '06-25', 2050: '07-15', 2051: '06-30',
  2052: '06-21',
};

// One-off public holidays.
const ONE_OFF: NzHoliday[] = [
  { date: '2022-09-26', name: 'Queen Elizabeth II Memorial Day' },
];

const FORMAT = 'YYYY-MM-DD';

const isWeekend = (d: Dayjs): boolean => d.day() === 0 || d.day() === 6;

const ymd = (year: number, month: number, day: number): Dayjs =>
  dayjs(new Date(year, month - 1, day));

/** Next Monday if the date falls on a weekend (Waitangi Day, ANZAC Day). */
const mondayise = (d: Dayjs): Dayjs => {
  if (d.day() === 6) return d.add(2, 'day');
  if (d.day() === 0) return d.add(1, 'day');
  return d;
};

/**
 * Paired holidays (Christmas/Boxing Day, 1–2 January) are observed on the
 * first two weekdays on or after the first date.
 */
const mondayisePair = (first: Dayjs): [Dayjs, Dayjs] => {
  const observed: Dayjs[] = [];
  let cur = first;
  while (observed.length < 2) {
    if (!isWeekend(cur)) observed.push(cur);
    cur = cur.add(1, 'day');
  }
  return [observed[0], observed[1]];
};

/** nth (1-based) Monday of a month. */
const nthMonday = (year: number, month: number, n: number): Dayjs => {
  const first = ymd(year, month, 1);
  const offset = (8 - first.day()) % 7;
  return first.add(offset + (n - 1) * 7, 'day');
};

/** Monday closest to the given date. */
const nearestMonday = (d: Dayjs): Dayjs => {
  let delta = (1 - d.day() + 7) % 7;
  if (delta > 3) delta -= 7;
  return d.add(delta, 'day');
};

/** Easter Sunday (Gregorian, anonymous algorithm). */
const easterSunday = (year: number): Dayjs => {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(year, month, day);
};

const cache = new Map<number, NzHoliday[]>();

/** Observed NZ public holidays (national + Auckland Anniversary) for a year. */
export const getNzHolidays = (year: number): NzHoliday[] => {
  const cached = cache.get(year);
  if (cached) return cached;

  const list: Array<[Dayjs, string]> = [];
  const [newYear, dayAfterNewYear] = mondayisePair(ymd(year, 1, 1));
  list.push([newYear, "New Year's Day"], [dayAfterNewYear, "Day after New Year's Day"]);
  list.push([nearestMonday(ymd(year, 1, 29)), 'Auckland Anniversary Day']);
  list.push([mondayise(ymd(year, 2, 6)), 'Waitangi Day']);
  const easter = easterSunday(year);
  list.push([easter.subtract(2, 'day'), 'Good Friday'], [easter.add(1, 'day'), 'Easter Monday']);
  list.push([mondayise(ymd(year, 4, 25)), 'ANZAC Day']);
  list.push([nthMonday(year, 6, 1), "King's Birthday"]);
  const matariki = MATARIKI[year];
  if (matariki) list.push([dayjs(`${year}-${matariki}`), 'Matariki']);
  list.push([nthMonday(year, 10, 4), 'Labour Day']);
  const [christmas, boxing] = mondayisePair(ymd(year, 12, 25));
  list.push([christmas, 'Christmas Day'], [boxing, 'Boxing Day']);

  const holidays = list
    .map(([d, name]) => ({ date: d.format(FORMAT), name }))
    .concat(ONE_OFF.filter(h => h.date.startsWith(`${year}-`)))
    .sort((a, b) => a.date.localeCompare(b.date));
  cache.set(year, holidays);
  return holidays;
};

/** Observed NZ public holidays that fall on a weekday within [start, end]. */
export const getNzHolidaysInRange = (start: Dayjs, end: Dayjs): NzHoliday[] => {
  const from = start.format(FORMAT);
  const to = end.format(FORMAT);
  const result: NzHoliday[] = [];
  for (let y = start.year(); y <= end.year(); y++) {
    for (const h of getNzHolidays(y)) {
      if (h.date >= from && h.date <= to) result.push(h);
    }
  }
  return result;
};

/** Monday–Friday days in [start, end], excluding NZ public holidays. */
export const countNzWorkingDays = (start: Dayjs, end: Dayjs): number => {
  const holidays = new Set(getNzHolidaysInRange(start, end).map(h => h.date));
  let count = 0;
  let cur = start.startOf('day');
  const last = end.startOf('day');
  while (!cur.isAfter(last)) {
    if (!isWeekend(cur) && !holidays.has(cur.format(FORMAT))) count++;
    cur = cur.add(1, 'day');
  }
  return count;
};
