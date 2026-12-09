/**
 * What Precrease by email can send: every published edition, in its own language, with what its
 * email shows (worker/email/essay.ts). The Worker reads this from the site's own assets once an
 * hour and mails an edition dated in the last few days to the confirmed addresses of its language
 * (worker/delivery.ts). Everything here is already public on the post itself.
 */
import type { APIRoute } from 'astro';
import { getEditions, postHref, postKind } from '../../lib/precrease';

/** One edition, as worker/delivery.ts reads it. */
export interface NewsletterEdition {
  /** The edition's slug: unique across languages, so it also names the send. */
  slug: string;
  lang: string;
  number: number;
  /** "Essay", "Ensayo", or "Basic Folds · part 3", in the edition's language. */
  kind: string;
  title: string;
  description: string;
  /** YYYY-MM-DD, the day it comes out. */
  date: string;
  /** Root-relative: the post and its share image. */
  path: string;
  image: string;
  live: boolean;
}

export const GET: APIRoute = async () => {
  const editions: NewsletterEdition[] = (await getEditions()).map((post) => ({
    slug: post.id,
    lang: post.lang,
    number: post.number,
    kind: postKind(post.entry, post.lang),
    title: post.entry.data.title,
    description: post.entry.data.description,
    date: post.date.toISOString().slice(0, 10),
    path: postHref(post),
    image: `/precrease/og/${post.id}.png`,
    live: post.live,
  }));
  return new Response(JSON.stringify({ editions }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
