import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import MarkdownText from './MarkdownText';

const html = (text: string) => renderToStaticMarkup(createElement(MarkdownText, { text }));

describe('Markdown text', () => {
  it('shows headings, lists, bold text and tables', () => {
    const result = html('# Moving\n\n- Book the **lift**\n\n| Day | Fee |\n| --- | --- |\n| Sat | $50 |');
    for (const part of ['<h3>Moving</h3>', '<li>Book the <strong>lift</strong></li>', '<td>Sat</td>']) expect(result).toContain(part);
  });

  it.each([
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    'Text <b onclick="alert(1)">bold</b>',
    '<iframe src="https://example.com"></iframe>',
    '<a href="javascript:alert(1)">x</a>',
  ])('shows HTML as text: %s', text => {
    expect(html(text)).not.toMatch(/<(script|img|b|iframe|a)[\s>]/);
    expect(html(text)).toContain('&lt;');
  });

  it('links to web addresses only, and loads no pictures', () => {
    expect(html('[site](https://example.com/a)')).toContain('<a href="https://example.com/a" target="_blank" rel="noreferrer">site</a>');
    for (const text of ['[x](javascript:alert(1))', '[x](data:text/html,1)', '[x](../other.md)', '[x](//example.com)', '![x](https://example.com/p.png)'])
      expect(html(text)).toContain('<p>x</p>');
  });
});
