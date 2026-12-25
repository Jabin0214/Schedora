import { describe, expect, it } from 'vitest';
import type { CombinedTask, InspectionTaskDto } from '../types/api';
import { mergeTaskEdit } from './mergeTaskEdit';

const opened = {
  id: 1, taskType: 'inspection', propertyId: 7, type: 2, isBillable: false,
  scheduledAt: '2026-12-26T21:00:00.0000000+00:00', notes: 'Key 12',
} as CombinedTask;
const latest = {
  id: 1, propertyId: 7, type: 2, isBillable: true,
  scheduledAt: '2026-12-27T21:00:00.0000000+00:00', notes: 'Key 12\n\nreport',
} as InspectionTaskDto;
// What the form sends when nothing was changed.
const untouched = { propertyId: 7, type: 2 as const, isBillable: false, scheduledAt: '2026-12-26T21:00:00.000Z', notes: 'Key 12' };

describe('mergeTaskEdit', () => {
  it('keeps what was saved elsewhere in the fields that were not edited', () => {
    expect(mergeTaskEdit(opened, { ...untouched, type: 1 }, latest)).toEqual({
      propertyId: 7, type: 1, isBillable: true, scheduledAt: latest.scheduledAt, notes: latest.notes,
    });
  });

  it('saves edited fields, also when they were cleared', () => {
    const merged = mergeTaskEdit(opened, { ...untouched, scheduledAt: undefined }, latest);
    expect(merged?.scheduledAt).toBeUndefined();
    expect(merged?.notes).toBe(latest.notes);
  });

  it('refuses when the notes were edited in both places', () => {
    expect(mergeTaskEdit(opened, { ...untouched, notes: 'Key 13' }, latest)).toBeNull();
  });

  it('saves edited notes when they were not changed elsewhere', () => {
    expect(mergeTaskEdit(opened, { ...untouched, notes: '' }, { ...latest, notes: 'Key 12' })?.notes).toBe('');
  });

  it('treats missing and empty notes as the same', () => {
    const withoutNotes = { ...opened, notes: undefined };
    expect(mergeTaskEdit(withoutNotes, { ...untouched, notes: '' }, latest)?.notes).toBe(latest.notes);
  });
});
