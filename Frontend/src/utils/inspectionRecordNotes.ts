// Separates what was written on the task (keys, phone numbers) from the saved inspection record.
const RECORD_HEADING = '【检查记录】';

const splitNotes = (notes: string): { original: string; record: string | null } => {
  const text = notes.trim();
  const index = text.indexOf(RECORD_HEADING);
  if (index >= 0) {
    return {
      original: text.slice(0, index).trim(),
      record: text.slice(index + RECORD_HEADING.length).trim(),
    };
  }
  // Records saved before the heading existed replaced the whole note.
  if (/^\W*General Notes\b/i.test(text)) return { original: '', record: text };
  return { original: text, record: null };
};

/** Saves a record below the original notes, replacing only an earlier record. */
export const withInspectionRecord = (notes: string, record: string): string => {
  const { original } = splitNotes(notes);
  return original ? `${original}\n\n${RECORD_HEADING}\n${record.trim()}` : record.trim();
};

/** The record without the original notes, or all the notes when no record was saved. */
export const getInspectionRecord = (notes: string): string => {
  const { original, record } = splitNotes(notes);
  return record ?? original;
};

export const hasInspectionRecord = (notes: string): boolean => splitNotes(notes).record !== null;
