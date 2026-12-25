import type { AiInspectionPolishResponse } from '../types/api';
import { getInspectionRecord, hasInspectionRecord } from './inspectionRecordNotes';

export interface InspectDraft {
  tenantNotes: string;
  landlordNotes: string;
  aiResult: AiInspectionPolishResponse | null;
}

const draftKey = (username: string, taskId: number) =>
  `schedora:inspect-draft:v1:${encodeURIComponent(username)}:${taskId}`;

const isAiResult = (value: unknown): value is AiInspectionPolishResponse => {
  if (!value || typeof value !== 'object') return false;
  return ['englishGeneralText', 'englishTenantText', 'englishLandlordText', 'chineseReferenceText', 'summary']
    .every(key => typeof (value as Record<string, unknown>)[key] === 'string');
};

export function readInspectDraft(
  username: string,
  taskId: number,
  storage?: Pick<Storage, 'getItem'>,
): InspectDraft {
  const empty = { tenantNotes: '', landlordNotes: '', aiResult: null };
  try {
    const raw = (storage ?? window.localStorage).getItem(draftKey(username, taskId));
    if (!raw) return empty;
    const value = JSON.parse(raw);
    return {
      tenantNotes: typeof value?.tenantNotes === 'string' ? value.tenantNotes : '',
      landlordNotes: typeof value?.landlordNotes === 'string' ? value.landlordNotes : '',
      aiResult: isAiResult(value?.aiResult) ? value.aiResult : null,
    };
  } catch {
    return empty;
  }
}

export function clearInspectDraft(
  username: string,
  taskId: number,
  storage?: Pick<Storage, 'removeItem'>,
): void {
  try {
    (storage ?? window.localStorage).removeItem(draftKey(username, taskId));
  } catch {
    // Storage is unavailable, so there is no draft to remove.
  }
}

export function writeInspectDraft(
  username: string,
  taskId: number,
  draft: InspectDraft,
  storage?: Pick<Storage, 'setItem'>,
): boolean {
  try {
    (storage ?? window.localStorage).setItem(draftKey(username, taskId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** Whether completing the task would lose something that is not in its saved notes. */
export function hasUnsavedDraft({ tenantNotes, landlordNotes, aiResult }: InspectDraft, savedNotes: string): boolean {
  if (!tenantNotes.trim() && !landlordNotes.trim() && !aiResult) return false;
  return !hasInspectionRecord(savedNotes)
    || getInspectionRecord(savedNotes) !== aiResult?.englishGeneralText.trim();
}
