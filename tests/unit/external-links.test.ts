import { describe, expect, it } from 'vitest';
import { isExternal, markExternalLinks } from '../../src/lib/external-links';

const host = 'example.dev';
const note = 'opens in a new tab';
const mark = (html: string) => markExternalLinks(html, host, note);

describe('isExternal', () => {
  it('is true only for http(s) on another host', () => {
    expect(isExternal('https://github.com/x', host)).toBe(true);
    expect(isExternal('http://github.com', host)).toBe(true);
    expect(isExternal('https://example.dev/about', host)).toBe(false);
    expect(isExternal('/about', host)).toBe(false);
    expect(isExternal('mailto:a@b.c', host)).toBe(false);
    expect(isExternal('#top', host)).toBe(false);
  });
});

describe('markExternalLinks', () => {
  it('opens an external link in a new tab, with a note for screen readers', () => {
    expect(mark('<a href="https://github.com/x" class="k">GitHub</a>')).toBe(
      '<a href="https://github.com/x" class="k" target="_blank" rel="noopener noreferrer">GitHub' +
        '<span class="sr-only"> (opens in a new tab)</span></a>',
    );
  });

  it('leaves internal, own-host and mailto links alone', () => {
    const html =
      '<a href="/about">About</a><a href="https://example.dev/x">Own</a><a href="mailto:a@b.c">Mail</a>';
    expect(mark(html)).toBe(html);
  });

  it('keeps a target and rel the link already has', () => {
    const out = mark('<a href="https://x.org" target="_blank" rel="noopener">X</a>');
    expect(out.match(/target=/g)).toHaveLength(1);
    expect(out).toContain('rel="noopener"');
    expect(out).toContain('(opens in a new tab)</span></a>');
  });

  it('puts the note in aria-label when the label names the link', () => {
    const out = mark('<a href="https://maps.org" aria-label="Map of San José"><svg></svg></a>');
    expect(out).toContain('aria-label="Map of San José (opens in a new tab)"');
    expect(out).not.toContain('sr-only');
  });

  it('changes nothing the second time', () => {
    const once = mark(
      '<p><a href="https://x.org">X</a> and <a href="https://y.org" aria-label="Y">Y</a></p>',
    );
    expect(mark(once)).toBe(once);
  });
});
