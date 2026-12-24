import { describe, expect, it } from 'vitest';
import { getInspectionRecord, withInspectionRecord } from './inspectionRecordNotes';

const first = 'General Notes\n\nMaintenance:\nTap drips.';
const second = '**General Notes:**\n\nMaintenance:\nTap fixed.';

describe('inspection record in task notes', () => {
  it('keeps the original notes and replaces only an earlier record', () => {
    const saved = withInspectionRecord('带钥匙 021 000 000', first);
    expect(saved).toBe(`带钥匙 021 000 000\n\n【检查记录】\n${first}`);
    expect(withInspectionRecord(saved, second)).toBe(`带钥匙 021 000 000\n\n【检查记录】\n${second}`);
  });

  it('saves the record alone when there were no notes or only an older record', () => {
    expect(withInspectionRecord('  ', first)).toBe(first);
    expect(withInspectionRecord(first, second)).toBe(second);
    expect(withInspectionRecord(second, first)).toBe(first);
  });

  it('copies the record without the original notes', () => {
    expect(getInspectionRecord(withInspectionRecord('带钥匙', first))).toBe(first);
    expect(getInspectionRecord(first)).toBe(first);
    expect(getInspectionRecord('手写记录')).toBe('手写记录');
  });
});
