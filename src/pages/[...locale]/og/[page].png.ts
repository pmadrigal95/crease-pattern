/**
 * Social preview images for the site's own pages (M4.4): home, About, Changelog and Colophon, each
 * with its title and description, in every language: /og/about.png, /es/og/about.png. Pages
 * without one of their own use the home card of their language (src/layouts/BaseLayout.astro).
 * Precrease posts have theirs at /precrease/og/<slug>.png.
 */
import type { APIRoute } from 'astro';
import { copyFor } from '../../../i18n/dictionary';
import { DEFAULT_LANG, LANGS, type Lang } from '../../../i18n/routing';
import { getProfile } from '../../../lib/profile';
import { getPage } from '../../../lib/pages';
import { ogPageImage } from '../../../lib/og-image';

/** The four cards in one language. */
const cardsIn = async (lang: Lang) => {
  const profile = await getProfile(lang);
  const copy = copyFor(lang);
  const page = async (id: 'about' | 'colophon') => {
    const entry = await getPage(id, lang);
    return { kicker: entry.data.title, title: entry.data.description };
  };
  const cards = {
    // The home page's own headline; the name is already the signature.
    home: { kicker: profile.role, title: copy.home.hero.title },
    about: await page('about'),
    changelog: { kicker: copy.changelogPage.title, title: copy.changelogPage.description },
    colophon: await page('colophon'),
  };
  return Object.entries(cards).map(([id, card]) => ({
    params: { locale: lang === DEFAULT_LANG ? undefined : lang, page: id },
    props: { ...card, name: profile.name },
  }));
};

export const getStaticPaths = async () => (await Promise.all(LANGS.map(cardsIn))).flat();

export const GET: APIRoute = async ({ props }) => {
  const { kicker, title, name } = props as { kicker: string; title: string; name: string };
  const png = await ogPageImage({ kicker, title, name });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
