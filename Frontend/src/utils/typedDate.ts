import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';

// Dates typed without a year ("01/05 10am") are read as this year, which is wrong
// around New Year. These move an implausible year to the one that was meant.

/** For planned times: more than 90 days in the past means next year. */
export function toUpcomingYear<T extends Dayjs | null | undefined>(value: T, now = dayjs()): T {
  if (value && value.isSame(now, 'year') && value.isBefore(now.subtract(90, 'day'))) {
    return value.add(1, 'year') as T;
  }
  return value;
}

/** For completed work: more than 90 days in the future means last year. */
export function toRecentYear<T extends Dayjs | null | undefined>(value: T, now = dayjs()): T {
  if (value && value.isSame(now, 'year') && value.isAfter(now.add(90, 'day'))) {
    return value.subtract(1, 'year') as T;
  }
  return value;
}
