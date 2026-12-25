import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import { defaultExecutionDate } from './executionDate';

describe('defaultExecutionDate', () => {
  const now = dayjs('2026-12-25T14:40');
  it.each([
    ['2026-12-22T14:30', '2026-12-22T14:30'],
    ['2026-12-25T10:00', '2026-12-25T10:00'],
    ['2026-12-25T15:30', '2026-12-25T14:40'],
    ['2026-12-28T10:00', '2026-12-25T14:40'],
    ['2026-12-25T00:00', '2026-12-25T14:40'],
    ['2026-12-24T00:00', '2026-12-24T00:00'],
    [undefined, '2026-12-25T14:40'],
  ])('fills in for a task planned at %s the time %s', (planned, expected) => {
    expect(defaultExecutionDate(planned, now).format('YYYY-MM-DDTHH:mm')).toBe(expected);
  });
});
