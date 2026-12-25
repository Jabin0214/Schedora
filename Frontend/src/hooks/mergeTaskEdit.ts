import dayjs from 'dayjs';
import type { CombinedTask, InspectionTaskDto, InspectionTaskUpdateRequest } from '../types/api';

type Field = keyof InspectionTaskUpdateRequest;

const isSame = (field: Field, a: unknown, b: unknown): boolean => {
  if (field === 'scheduledAt' && a && b) return dayjs(a as string).isSame(b as string);
  return (a || null) === (b || null);
};

/**
 * Saving replaces the whole task, and a page can stay open for hours. Keeps what was saved elsewhere
 * since the task was opened (such as an inspection record written on the phone) in every field the
 * user did not change. Returns null when the notes were changed in both places: neither may be lost.
 */
export function mergeTaskEdit(
  opened: CombinedTask,
  edited: InspectionTaskUpdateRequest,
  latest: InspectionTaskDto,
): InspectionTaskUpdateRequest | null {
  const wasEdited = (field: Field) => !isSame(field, edited[field], opened[field]);
  if (wasEdited('notes') && !isSame('notes', latest.notes, opened.notes) && !isSame('notes', latest.notes, edited.notes)) {
    return null;
  }
  const kept = (Object.keys(edited) as Field[]).filter(field => !wasEdited(field));
  return { ...edited, ...Object.fromEntries(kept.map(field => [field, latest[field]])) };
}
