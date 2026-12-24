import type { CombinedTask } from '../types/api';

type Scheduled = Pick<CombinedTask, 'scheduledAt'>;

/** Earliest first, with unscheduled tasks at the end. */
export const bySchedule = (a: Scheduled, b: Scheduled): number => {
  if (!a.scheduledAt || !b.scheduledAt) return Number(!a.scheduledAt) - Number(!b.scheduledAt);
  return new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
};
