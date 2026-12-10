/**
 * Writes every Precrease email, in each language, to .wrangler/email-preview/ (git-ignored) so
 * they can be opened in a browser: `pnpm preview:emails`. Sample data only; nothing is sent.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { confirmationEmail } from '../worker/email/confirmation.ts';
import { essayEmail } from '../worker/email/essay.ts';

const out = join('.wrangler', 'email-preview');
mkdirSync(out, { recursive: true });
const site = 'https://pablomadrigal.dev';
/** The share image from the last build when there is one, so the preview shows it offline. */
const shareImage = (slug: string) => {
  const built = resolve('dist', 'precrease', 'og', `${slug}.png`);
  return existsSync(built) ? pathToFileURL(built).toString() : `${site}/precrease/og/${slug}.png`;
};

const samples = {
  'confirmation-en': confirmationEmail({
    to: 'ana@example.com',
    lang: 'en',
    confirmUrl: `${site}/api/confirm?token=sample&lang=en`,
  }),
  'confirmation-es': confirmationEmail({
    to: 'ana@example.com',
    lang: 'es',
    confirmUrl: `${site}/api/confirm?token=sample&lang=es`,
  }),
  'essay-en': essayEmail({
    lang: 'en',
    number: 3,
    format: 'Essay',
    title: 'One unit, thirty shapes',
    description:
      'A Sonobe unit is one square of paper folded the same way every time. Thirty of them make a star. What that says about components, and what this site’s own components say back.',
    url: `${site}/precrease/one-unit-thirty-shapes`,
    image: shareImage('one-unit-thirty-shapes'),
    unsubscribeUrl: `${site}/api/unsubscribe?token=sample&lang=en`,
    languageUrl: `${site}/api/language?token=sample&lang=es`,
  }),
  'essay-es': essayEmail({
    lang: 'es',
    number: 3,
    format: 'Ensayo',
    title: 'Una unidad, treinta formas',
    description:
      'Una unidad Sonobe es un cuadrado de papel doblado siempre igual. Treinta forman una estrella. Lo que eso dice de los componentes, y lo que los componentes de este sitio responden.',
    url: `${site}/es/precrease/una-unidad-treinta-formas`,
    image: shareImage('una-unidad-treinta-formas'),
    unsubscribeUrl: `${site}/api/unsubscribe?token=sample&lang=es`,
    languageUrl: `${site}/api/language?token=sample&lang=en`,
  }),
};

for (const [name, email] of Object.entries(samples)) {
  writeFileSync(join(out, `${name}.html`), email.html);
  writeFileSync(join(out, `${name}.txt`), `Subject: ${email.subject}\n\n${email.text}`);
}
console.log(`Wrote ${Object.keys(samples).length} emails to ${out}`);
