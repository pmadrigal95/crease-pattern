/**
 * The site's mark as a PNG, for email: Gmail and Outlook don't show SVG. The favicon's own drawing
 * (public/favicon.svg), light sheet, at 3× the 48 px it's shown at (worker/email/layout.ts).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { APIRoute } from 'astro';
import { Resvg } from '@resvg/resvg-js';

/** The favicon without its dark-scheme rule: an email image can't follow the reader's scheme. */
const lightMark = () =>
  readFileSync(join(process.cwd(), 'public', 'favicon.svg'), 'utf8').replace(
    /@media \(prefers-color-scheme: dark\) \{[\s\S]*?\}\s*\}/,
    '',
  );

export const GET: APIRoute = () =>
  new Response(
    new Uint8Array(new Resvg(lightMark(), { fitTo: { mode: 'width', value: 144 } }).render().asPng()),
    {
      headers: { 'Content-Type': 'image/png' },
    },
  );
