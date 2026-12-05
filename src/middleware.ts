/**
 * Every rendered page passes through here once, at build time (the site is static): links that
 * leave the site open in a new tab, with a note for screen readers in the page's language
 * (src/lib/external-links.ts). Endpoints that aren't HTML (feeds, cards, JSON) pass untouched.
 */
import { defineMiddleware } from 'astro:middleware';
import site from '../site.config';
import { copyFor } from './i18n/dictionary';
import { langOf } from './i18n/routing';
import { markExternalLinks } from './lib/external-links';

const siteHost = new URL(site.url).host;

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  const note = copyFor(langOf(context.currentLocale)).labels.newTab;
  const html = markExternalLinks(await response.text(), siteHost, note);
  return new Response(html, { status: response.status, headers: response.headers });
});
