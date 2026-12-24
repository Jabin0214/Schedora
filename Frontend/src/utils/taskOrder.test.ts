import { describe, expect, it } from 'vitest';
import { bySchedule } from './taskOrder';

describe('bySchedule', () => {
  it('puts the nearest task first and unscheduled tasks last', () => {
    const tasks = [
      { scheduledAt: undefined },
      { scheduledAt: '2027-03-01T01:00:00Z' },
      { scheduledAt: '2027-01-05T09:00:00+13:00' },
      { scheduledAt: '2027-01-04T21:00:00Z' },
    ];

    expect([...tasks].sort(bySchedule).map(task => task.scheduledAt)).toEqual([
      '2027-01-05T09:00:00+13:00',
      '2027-01-04T21:00:00Z',
      '2027-03-01T01:00:00Z',
      undefined,
    ]);
  });
});
