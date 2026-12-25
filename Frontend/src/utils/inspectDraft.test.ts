import { describe, expect, it } from 'vitest';
import { clearInspectDraft, readInspectDraft, writeInspectDraft, hasUnsavedDraft } from './inspectDraft';

const createStorage = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
};

const draft = {
  tenantNotes: '请清洁厨房',
  landlordNotes: '浴室需要维修',
  aiResult: {
    englishGeneralText: 'Bathroom maintenance required.',
    englishTenantText: 'Please clean the kitchen.',
    englishLandlordText: 'Please arrange bathroom repairs.',
    chineseReferenceText: '安排维修',
    summary: '检查记录',
  },
};

describe('Inspect draft persistence', () => {
  it('restores audience notes and AI results after a fresh read', () => {
    const storage = createStorage();
    expect(writeInspectDraft('alice', 12, draft, storage)).toBe(true);
    expect(readInspectDraft('alice', 12, storage)).toEqual(draft);
  });

  it('keeps different tasks and accounts separate', () => {
    const storage = createStorage();
    writeInspectDraft('alice', 12, draft, storage);
    expect(readInspectDraft('alice', 13, storage)).toEqual({ tenantNotes: '', landlordNotes: '', aiResult: null });
    expect(readInspectDraft('bob', 12, storage)).toEqual({ tenantNotes: '', landlordNotes: '', aiResult: null });
  });

  it('persists edits including clearing an input', () => {
    const storage = createStorage();
    writeInspectDraft('alice', 12, draft, storage);
    writeInspectDraft('alice', 12, { ...draft, tenantNotes: '' }, storage);
    expect(readInspectDraft('alice', 12, storage).tenantNotes).toBe('');
  });

  it('clears only the finished task draft', () => {
    const storage = createStorage();
    writeInspectDraft('alice', 12, draft, storage);
    writeInspectDraft('alice', 13, draft, storage);
    clearInspectDraft('alice', 12, storage);
    expect(readInspectDraft('alice', 12, storage)).toEqual({ tenantNotes: '', landlordNotes: '', aiResult: null });
    expect(readInspectDraft('alice', 13, storage)).toEqual(draft);
    expect(() => clearInspectDraft('alice', 12, { removeItem: () => { throw new Error('blocked'); } })).not.toThrow();
  });

  it('handles invalid saved data without breaking the page', () => {
    expect(readInspectDraft('alice', 12, { getItem: () => '{broken' }).tenantNotes).toBe('');
    expect(readInspectDraft('alice', 12, { getItem: () => JSON.stringify({ tenantNotes: 7, aiResult: {} }) })).toEqual({ tenantNotes: '', landlordNotes: '', aiResult: null });
  });

  it('reports unavailable storage so the page can warn about unsaved changes', () => {
    const storage = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('full'); },
    };
    expect(readInspectDraft('alice', 12, storage).aiResult).toBeNull();
    expect(writeInspectDraft('alice', 12, draft, storage)).toBe(false);
  });
});

describe('hasUnsavedDraft', () => {
  const aiResult = {
    englishGeneralText: 'General Notes\nTidy.', englishTenantText: '', englishLandlordText: '', chineseReferenceText: '', summary: '',
  };

  it.each([
    ['nothing written', { tenantNotes: '', landlordNotes: ' ', aiResult: null }, 'Key at office', false],
    ['notes only', { tenantNotes: 'oven', landlordNotes: '', aiResult: null }, '', true],
    ['an AI record that was not saved', { tenantNotes: 'oven', landlordNotes: '', aiResult }, 'Key at office', true],
    ['an AI record newer than the saved one', { tenantNotes: 'oven', landlordNotes: '', aiResult }, '【检查记录】\nGeneral Notes\nOld.', true],
    ['a saved AI record', { tenantNotes: 'oven', landlordNotes: '', aiResult }, 'Key at office\n\n【检查记录】\nGeneral Notes\nTidy.', false],
  ])('knows about %s', (_, draft, notes, expected) => {
    expect(hasUnsavedDraft(draft, notes)).toBe(expected);
  });
});
