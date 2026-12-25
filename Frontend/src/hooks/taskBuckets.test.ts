import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import type { CombinedTask } from '../types/api';
import { bucketTasks } from './taskBuckets';

const makeTask = (id: number, scheduledAt?: string): CombinedTask => ({
  id,
  taskType: 'inspection',
  scheduledAt,
});

describe('bucketTasks', () => {
  it('separates tomorrow tasks from later upcoming tasks', () => {
    const now = dayjs('2026-07-06T09:00:00');
    const tasks = [
      makeTask(1, '2026-07-06T14:00:00'),
      makeTask(2, '2026-07-07T10:00:00'),
      makeTask(3, '2026-07-08T11:00:00'),
      makeTask(4),
    ];

    const buckets = bucketTasks(tasks, now);

    expect(buckets.todayTasks.map(task => task.id)).toEqual([1]);
    expect(buckets.tomorrowTasks.map(task => task.id)).toEqual([2]);
    expect(buckets.upcomingTasks.map(task => task.id)).toEqual([3]);
    expect(buckets.unscheduledTasks.map(task => task.id)).toEqual([4]);
  });

  it('sets waiting tasks aside until their day, then lists them first', () => {
    const waiting = (id: number, waitUntil: string, scheduledAt?: string) => ({ ...makeTask(id, scheduledAt), waitUntil });
    const tasks = [
      makeTask(1),
      waiting(2, '2027-01-12'),
      waiting(3, '2027-01-05'),
      waiting(4, '2026-12-30'),
      waiting(5, '2027-01-12', '2027-01-04T10:00:00'),
    ];
    const ids = (now: string) => {
      const buckets = bucketTasks(tasks, dayjs(now));
      return [buckets.unscheduledTasks, buckets.waitingTasks].map(list => list.map(task => task.id));
    };

    expect(ids('2027-01-04T23:59:00')).toEqual([[4, 1], [3, 2]]);
    expect(ids('2027-01-05T00:00:00')).toEqual([[4, 3, 1], [2]]);
    expect(bucketTasks(tasks, dayjs('2027-01-04')).todayTasks.map(task => task.id)).toEqual([5]);
  });
});
