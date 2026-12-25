import dayjs from 'dayjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openWorkReport } from './workReport';

const period: [dayjs.Dayjs, dayjs.Dayjs] = [dayjs('2026-12-01'), dayjs('2026-12-14')];

afterEach(() => vi.unstubAllGlobals());

describe('openWorkReport', () => {
  it('prints from the page, after writing a report without scripts', () => {
    const calls: string[] = [];
    let html = '';
    vi.stubGlobal('window', {
      open: () => ({
        document: {
          write: (text: string) => { html += text; calls.push('write'); },
          close: () => calls.push('close'),
        },
        focus: () => calls.push('focus'),
        print: () => calls.push('print'),
      }),
    });

    expect(openWorkReport([], [], period)).toBe(true);
    expect(calls).toEqual(['write', 'close', 'focus', 'print']);
    // The site's content security policy blocks both forms.
    expect(html).not.toMatch(/<script|\son\w+\s*=/i);
  });

  it('reports a blocked window', () => {
    vi.stubGlobal('window', { open: () => null });

    expect(openWorkReport([], [], period)).toBe(false);
  });
});
