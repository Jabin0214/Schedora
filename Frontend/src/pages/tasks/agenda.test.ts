import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import { bucketTasks } from '../../hooks/taskBuckets';
import type { CombinedTask } from '../../types/api';
import { buildAgenda, formatTime, splitAddress, splitUnit } from './agenda';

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
