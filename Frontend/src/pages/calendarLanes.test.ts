import { describe, expect, it } from 'vitest';
import { assignLanes } from './calendarLanes';

describe('assignLanes', () => {
  it('keeps full width for cards that do not overlap', () => {
    expect(assignLanes([0, 32, 100], 32)).toEqual([
      { lane: 0, lanes: 1 }, { lane: 0, lanes: 1 }, { lane: 0, lanes: 1 },
    ]);
  });

  it('puts inspections at the same time side by side', () => {
    expect(assignLanes([64, 64, 200], 32)).toEqual([
      { lane: 0, lanes: 2 }, { lane: 1, lanes: 2 }, { lane: 0, lanes: 1 },
    ]);
  });

  it('reuses a free lane within a chain of overlaps', () => {
    expect(assignLanes([0, 20, 40], 32)).toEqual([
      { lane: 0, lanes: 2 }, { lane: 1, lanes: 2 }, { lane: 0, lanes: 2 },
    ]);
  });

  it('handles an empty day', () => {
    expect(assignLanes([], 32)).toEqual([]);
  });
});
