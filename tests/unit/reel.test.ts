import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readEdition, reelPrompt } from '../../scripts/reel';

const post = (front: string) => `---\n${front}\n---\n\nBody.\n`;
const en = readEdition(
  'a-post',
  post(`number: 7
title: A post
date: 2027-03-02
lang: en
reel:
  hook: "In 2022: one line."
  beats:
    - First beat.
    - 'It''s the second.'
    - Third beat.
  close: Close line.`),
);
const es = readEdition(
  'un-post',
  post(`number: 7
title: Un post
date: 2027-03-02
lang: es
translationOf: a-post
reel:
  teaser:
    - Primera línea.
    - Mañana cuento el resto.
  hook: Gancho.
  beats:
    - Uno.
    - Dos.
    - Tres.
  close: Cierre.`),
);

describe('readEdition', () => {
  it('reads plain, single and double quoted lines of the reel block', () => {
    expect(en.reel).toEqual({
      teaser: undefined,
      hook: 'In 2022: one line.',
      beats: ['First beat.', "It's the second.", 'Third beat.'],
      close: 'Close line.',
    });
    expect(es).toMatchObject({ lang: 'es', translationOf: 'a-post', number: 7, date: '2027-03-02' });
    expect(es.reel?.teaser).toEqual(['Primera línea.', 'Mañana cuento el resto.']);
  });

  it('reads every reel block the posts actually have', () => {
    const real = readEdition(
      'escribe-la-decision',
      readFileSync('src/content/precrease/es/escribe-la-decision.mdx', 'utf8'),
    );
    expect(real.reel?.beats).toHaveLength(3);
    expect(real.reel?.teaser?.[0]).toBe('Una regla que nadie sigue es peor que no tener regla.');
  });
});

describe('reelPrompt', () => {
  const prompt = reelPrompt(en, es);

  it('puts the teaser the night before and the summary on the day, with both languages', () => {
    expect(prompt).toContain('Adelanto del lunes 1 de marzo, 7:30 p. m.');
    expect(prompt).toContain('Resumen del martes 2 de marzo, 7:30 a.m.');
    expect(prompt).toContain('"Primera línea."');
    expect(prompt).toContain('"Gancho." /\n           "In 2022: one line."');
    expect(prompt).toContain(`"Dos." /\n           "It's the second."`);
  });

  it('names the three files by date and points at both local pages', () => {
    expect(prompt).toContain(
      'video-01mar-adelanto-es-9x16.mp4, video-02mar-resumen-es-9x16.mp4, video-02mar-resumen-en-4x5.mp4',
    );
    expect(prompt).toContain('http://localhost:4321/es/precrease/un-post');
    expect(prompt).toContain('http://localhost:4321/precrease/a-post');
  });

  it('falls back to the hook when the Spanish edition has no teaser', () => {
    const noTeaser = { ...es, reel: { ...es.reel!, teaser: undefined } };
    expect(reelPrompt(en, noTeaser)).toMatch(/0-7 s .*\n\s+"Gancho\."/);
  });

  it('refuses a post without a reel block in both editions', () => {
    expect(() => reelPrompt({ ...en, reel: undefined }, es)).toThrow(/reel block in both editions/);
  });
});
