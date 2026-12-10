import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { confirmationEmail } from '../../worker/email/confirmation';
import { essayEmail, type EssayMessage } from '../../worker/email/essay';
import { AUTHOR, PALETTE, SITE_NAME } from '../../worker/email/layout';

// The Precrease emails (worker/email/): the identity they wear, the words they say in each
// language, and what every one of them must carry. `pnpm preview:emails` shows them in a browser.

const SITE = 'https://pablomadrigal.dev';
const confirmUrl = `${SITE}/api/confirm?token=abc&lang=es`;
const post: EssayMessage = {
  lang: 'en',
  number: 3,
  format: 'Essay',
  title: 'One unit, thirty shapes',
  description: 'Thirty <units> & one star.',
  url: `${SITE}/precrease/one-unit-thirty-shapes`,
  image: `${SITE}/precrease/og/one-unit-thirty-shapes.png`,
  unsubscribeUrl: `${SITE}/api/unsubscribe?token=xyz&lang=en`,
  languageUrl: `${SITE}/api/language?token=xyz&lang=es`,
};
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

describe('every email', () => {
  const emails = [
    confirmationEmail({ to: 'ana@example.com', lang: 'en', confirmUrl }),
    confirmationEmail({ to: 'ana@example.com', lang: 'es', confirmUrl }),
    essayEmail(post),
    essayEmail({ ...post, lang: 'es', format: 'Ensayo' }),
  ];

  test('wears the Contour Lines colours, light and dark', () => {
    const tokens = json('tokens/directions/contour-lines.json');
    for (const scheme of ['light', 'dark'] as const)
      for (const [name, value] of Object.entries(PALETTE[scheme]))
        expect(value.toLowerCase(), `${scheme}.${name}`).toBe(tokens[scheme][name].$value.toLowerCase());
  });

  test('is signed by Pablo, carries the mark, and leaves no placeholder behind', () => {
    for (const email of emails) {
      expect(email.html).toContain(AUTHOR);
      expect(email.html).toContain(SITE_NAME);
      expect(email.html).toContain(`${SITE}/email/mark.png`);
      expect(email.text).toContain(AUTHOR);
      expect(`${email.text}${email.html}`).not.toMatch(/\{\w+\}/);
    }
  });

  test('links to where its data use is explained, in its language', () => {
    expect(emails[0]?.html).toContain(`${SITE}/privacy#newsletter`);
    expect(emails[1]?.html).toContain(`${SITE}/es/privacy#newsletter`);
    expect(emails[3]?.html).toContain(`${SITE}/es/privacy#newsletter`);
  });
});

describe('the confirmation', () => {
  test('names the address and carries the link, escaped in the HTML', () => {
    const email = confirmationEmail({ to: 'ana@example.com', lang: 'es', confirmUrl });
    expect(email.subject).toBe('Confirma tu suscripción a Precrease');
    expect(email.html).toContain('<b>ana@example.com</b>');
    expect(email.html).toContain('token=abc&amp;lang=es');
    expect(email.html).not.toContain('token=abc&lang');
    expect(email.text).toContain(confirmUrl);
  });
});

describe('a post', () => {
  test('numbers it as the site does, in each language', () => {
    const en = json('src/i18n/locales/en/ui.json');
    const es = json('src/i18n/locales/es/ui.json');
    const number = (copy: { precrease: { number: string } }) =>
      copy.precrease.number.replace('{number}', '003');
    expect(essayEmail(post).text).toContain(`${number(en)} · Essay`);
    expect(essayEmail({ ...post, lang: 'es', format: 'Ensayo' }).text).toContain(`${number(es)} · Ensayo`);
  });

  test('escapes what the post says, and gives this reader their own way out', () => {
    const email = essayEmail(post);
    expect(email.subject).toBe(post.title);
    expect(email.html).toContain('Thirty &lt;units&gt; &amp; one star.');
    expect(email.html).toContain(`href="${SITE}/api/unsubscribe?token=xyz&amp;lang=en"`);
    expect(email.text).toContain(post.unsubscribeUrl);
  });

  test('offers the other language, in that language', () => {
    const english = essayEmail(post);
    expect(english.html).toContain(`href="${SITE}/api/language?token=xyz&amp;lang=es"`);
    expect(english.html).toContain('Recibirlo en español');
    expect(english.text).toContain(`Recibirlo en español: ${post.languageUrl}`);
    const spanish = essayEmail({
      ...post,
      lang: 'es',
      languageUrl: `${SITE}/api/language?token=xyz&lang=en`,
    });
    expect(spanish.html).toContain('Get it in English');
  });
});
