/**
 * Precrease by email, sending (ADR 0010): once an hour (wrangler.jsonc, triggers), the Worker
 * reads the editions the site has published (/precrease/newsletter.json) and mails each one dated
 * in the last few days to the confirmed addresses of its language, once.
 *
 * - Only recent editions: the window matches scheduled publishing (scripts/due-today.ts), so a
 *   missed run still sends, and posts from before sending began never go out.
 * - Once per edition: a row in newsletter_sends keeps how far the send got, in address order.
 *   Each batch moves it forward only after Resend takes the batch, so a run that stops halfway
 *   resumes where it left off, and nobody gets the same post twice.
 * - Each email carries that reader's own way out, in the body and as one-click headers
 *   (RFC 8058), which Gmail and Yahoo ask of anything sent in bulk.
 *
 * Written against a store and a mailer, like worker/newsletter.ts, so unit tests run it without
 * Cloudflare or Resend.
 */
import { essayEmail } from './email/essay';
import type { Lang } from './newsletter';
import { unsubscribeToken } from './tokens';

/** How many days back an edition still goes out: the same window as scripts/due-today.ts. */
export const WINDOW_DAYS = 3;
/** Resend's batch limit. */
export const BATCH_SIZE = 100;

/** An edition as /precrease/newsletter.json lists it (src/pages/precrease/newsletter.json.ts). */
export interface Edition {
  slug: string;
  lang: string;
  number: number;
  kind: string;
  title: string;
  description: string;
  date: string;
  path: string;
  image: string;
  live: boolean;
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
}

export interface DeliveryStore {
  /**
   * Starts this edition's send, or returns where it got to. null once it has finished, so it's
   * never sent again.
   */
  begin(edition: string, lang: Lang, now: number): Promise<{ cursor: string } | null>;
  /** The next confirmed addresses in this language, in address order, after `cursor`. */
  recipients(lang: Lang, cursor: string, limit: number): Promise<string[]>;
  advance(edition: string, cursor: string): Promise<void>;
  finish(edition: string, now: number): Promise<void>;
}

export interface BatchMailer {
  /** Sends every email or none; throws when the batch isn't taken. `key` makes a retry safe. */
  sendBatch(emails: OutgoingEmail[], key: string): Promise<void>;
}

export interface DeliveryDeps {
  editions(): Promise<Edition[]>;
  store: DeliveryStore;
  mailer: BatchMailer;
  /** NEWSLETTER_SECRET: signs each reader's unsubscribe link (worker/tokens.ts). */
  secret: string;
  origin: string;
  now(): number;
}

const DAY_MS = 86_400_000;

const isLang = (lang: string): lang is Lang => lang === 'en' || lang === 'es';

/** Out, and dated today or in the few days before. */
export const isDue = (edition: Edition, now: number): boolean => {
  const today = new Date(now).toISOString().slice(0, 10);
  const earliest = new Date(now - (WINDOW_DAYS - 1) * DAY_MS).toISOString().slice(0, 10);
  return edition.live && isLang(edition.lang) && edition.date >= earliest && edition.date <= today;
};

const emailFor = async (
  edition: Edition,
  lang: Lang,
  to: string,
  deps: DeliveryDeps,
): Promise<OutgoingEmail> => {
  const token = await unsubscribeToken(deps.secret, to);
  const unsubscribe = new URL('/api/unsubscribe', deps.origin);
  unsubscribe.search = new URLSearchParams({ token, lang }).toString();
  // The same token, offering the other language.
  const language = new URL('/api/language', deps.origin);
  language.search = new URLSearchParams({ token, lang: lang === 'es' ? 'en' : 'es' }).toString();
  const email = essayEmail({
    lang,
    number: edition.number,
    format: edition.kind,
    title: edition.title,
    description: edition.description,
    url: new URL(edition.path, deps.origin).toString(),
    image: new URL(edition.image, deps.origin).toString(),
    unsubscribeUrl: unsubscribe.toString(),
    languageUrl: language.toString(),
  });
  return {
    to,
    ...email,
    headers: {
      'List-Unsubscribe': `<${unsubscribe.toString()}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
};

/** Sends one edition to everyone it hasn't reached yet. */
const deliverEdition = async (edition: Edition, lang: Lang, deps: DeliveryDeps) => {
  const started = await deps.store.begin(edition.slug, lang, deps.now());
  if (!started) return 0;
  let { cursor } = started;
  let sent = 0;
  for (;;) {
    const batch = await deps.store.recipients(lang, cursor, BATCH_SIZE);
    if (batch.length === 0) break;
    const emails = await Promise.all(batch.map((to) => emailFor(edition, lang, to, deps)));
    await deps.mailer.sendBatch(emails, `${edition.slug}:${cursor}`);
    cursor = batch.at(-1)!;
    await deps.store.advance(edition.slug, cursor);
    sent += batch.length;
  }
  await deps.store.finish(edition.slug, deps.now());
  return sent;
};

/** The hourly run: every due edition, each to its own language's readers. Returns how many were mailed. */
export const deliverDueEditions = async (deps: DeliveryDeps): Promise<number> => {
  let sent = 0;
  for (const edition of await deps.editions()) {
    if (isDue(edition, deps.now()) && isLang(edition.lang))
      sent += await deliverEdition(edition, edition.lang, deps);
  }
  return sent;
};
