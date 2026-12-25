import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import { bucketTasks } from '../../hooks/taskBuckets';
import type { CombinedTask } from '../../types/api';
import {
  buildAgenda, findNextVisit, followUpTimes, formatTime, sameBuildingVisits, splitAddress, splitUnit, visitsOnDay,
} from './agenda';

// Tuesday
const now = dayjs(new Date(2027, 0, 5, 12, 0));
const task = (id: number, day?: number, hour = 10): CombinedTask => ({
  id,
  taskType: 'inspection',
  scheduledAt: day === undefined ? undefined : new Date(2027, 0, day, hour).toISOString(),
});
const agenda = (tasks: CombinedTask[]) => buildAgenda(bucketTasks(tasks, now), now);

describe('buildAgenda', () => {
  it('lists today even when nothing is planned, and leaves out unscheduled tasks', () => {
    expect(agenda([task(1)])).toEqual([
      { key: 'today', kind: 'today', title: 'Today', date: 'Tue 5 Jan', tasks: [] },
    ]);
  });

  it('puts past visits after today and groups later tasks by day', () => {
    const sections = agenda([task(1, 8, 14), task(2, 4), task(3, 6), task(4, 8, 9), task(5, 5)]);

    expect(sections.map(s => [s.title, s.tasks.map(t => t.id)])).toEqual([
      ['Today', [5]], ['To wrap up', [2]], ['Tomorrow', [3]], ['Fri 8 Jan', [4, 1]],
    ]);
  });

  it('labels only the first day of each later week', () => {
    const sections = agenda([task(1, 7), task(2, 11), task(3, 12), task(4, 20)]);

    expect(sections.map(s => s.weekLabel)).toEqual([
      undefined, undefined, 'Next week', undefined, '18 Jan – 24 Jan',
    ]);
  });
});

describe('splitAddress', () => {
  it.each([
    ['3/18 Test Road (Auckland City)', '3/18 Test Road', ''],
    ['18 Test Road (Manukau)', '18 Test Road', 'Manukau'],
    ['18 Test Road, Suburb, Auckland', '18 Test Road', 'Suburb, Auckland'],
    ['18 Test Road', '18 Test Road', ''],
    [undefined, 'No address', ''],
  ])('separates the street from the area in %s', (address, street, area) => {
    expect(splitAddress(address)).toEqual({ street, area });
  });
});

describe('splitUnit', () => {
  it.each([
    ['1207/8 Test Lane (Auckland City)', '1207', '8 Test Lane'],
    ['2B/18-20 Test Lane', '2B', '18-20 Test Lane'],
    ['18 Test Road', '', '18 Test Road'],
  ])('finds the building of %s', (address, unit, building) => {
    expect(splitUnit(address)).toEqual({ unit, building });
  });
});

describe('formatTime', () => {
  it('does not show midnight as a real time', () => {
    expect(formatTime(new Date(2027, 0, 5).toISOString())).toBe('Time TBC');
    expect(formatTime(new Date(2027, 0, 5, 13, 30).toISOString())).toBe('1:30 pm');
  });
});

describe('planning helpers', () => {
  const visit = (id: number, address: string, day: number, hour = 10) => ({ ...task(id, day, hour), propertyAddress: address });

  it('finds the next visit today and skips visits without a time', () => {
    expect(findNextVisit([task(1, 5, 0), task(2, 5, 9), task(3, 5, 14), task(4, 5, 16)], now)?.id).toBe(3);
    expect(findNextVisit([task(2, 5, 9)], now)).toBeUndefined();
  });

  it('lists the visits of one day in order', () => {
    expect(visitsOnDay([task(1, 6, 15), task(2, 7), task(3, 6, 9), task(4)], now.add(1, 'day')).map(t => t.id)).toEqual([3, 1]);
  });

  it('finds coming visits in the same building only', () => {
    const tasks = [
      visit(1, '5/8 Test Lane (Auckland City)', 8), visit(2, '9/8 test lane', 5, 9),
      visit(3, '5/8 Test Lane', 4), visit(4, '5/18 Test Lane', 8),
    ];
    expect(sameBuildingVisits(tasks, '12/8 Test Lane', now).map(t => t.id)).toEqual([2, 1]);
    expect(sameBuildingVisits(tasks, undefined, now)).toEqual([]);
  });

  it('suggests one time a day after the last visit in the building, and nothing in the past', () => {
    const tasks = [
      visit(1, '1/8 Test Lane', 5, 9), visit(2, '2/8 Test Lane', 8, 10),
      visit(3, '3/8 Test Lane', 8, 11), visit(4, '4/8 Test Lane', 9, 0),
    ];
    expect(followUpTimes(tasks, '12/8 Test Lane', now).map(t => t.format('D HH:mm'))).toEqual(['8 11:30', '9 00:00']);
  });
});
