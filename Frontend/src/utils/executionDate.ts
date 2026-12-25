import dayjs, { type Dayjs } from 'dayjs';

/** When a task was most likely done: at its planned time, unless that is still ahead or not known yet. */
export function defaultExecutionDate(scheduledAt: string | undefined, now: Dayjs = dayjs()): Dayjs {
  if (!scheduledAt) return now;
  const planned = dayjs(scheduledAt);
  const isDayOnly = planned.isSame(planned.startOf('day'));
  if (planned.isAfter(now) || (isDayOnly && planned.isSame(now, 'day'))) return now;
  return planned;
}
