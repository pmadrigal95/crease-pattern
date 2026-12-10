/**
 * Precrease by email (M8): subscribe, confirm, switch language, leave. Double opt-in: an address gets posts only
 * once its owner opens the link mailed to it. Kept per address: the address, its language, whether
 * it's confirmed, and two token hashes (worker/tokens.ts). No IP, no user agent. Leaving deletes
 * the row, and an address never confirmed is deleted once its link expires.
 *
 *   POST /api/subscribe            email, lang → 303 to "check your email" (202 when asked for JSON)
 *   GET  /api/confirm?token&lang   → 303 to "confirmed" or "this link expired"
 *   GET  /api/unsubscribe?token    → 303 to the page that asks first, so a mail scanner opening
 *                                    the link unsubscribes no one
 *   POST /api/unsubscribe          token → 303 to "you left"; 200 for a mail app's one-click POST
 *   GET  /api/language?token&lang  → 303 to the page that asks first, in the language offered
 *   POST /api/language?lang        token → 303 to "now in this language"
 *
 * Written against a store, a limiter and a mailer, like worker/stats.ts, so unit tests run it
 * without Cloudflare. worker/index.ts wires it to D1, the rate limiter and Resend (worker/mail.ts).
 */
import { fromThisSite, json, visitor, type Limiter } from './http';
import { randomToken, sha256, unsubscribeToken } from './tokens';

export const LANGS = ['en', 'es'] as const;
export type Lang = (typeof LANGS)[number];

/** How long a confirmation link works, and how soon the same address can ask for another. */
export const CONFIRM_TTL_MS = 48 * 60 * 60 * 1000;
export const RESEND_GAP_MS = 5 * 60 * 1000;

/**
 * The site's page for each step, before the language prefix (/es). The site builds one per step
 * (src/pages/[...locale]/precrease/subscribe/[step].astro, from this same list).
 */
export const NEWSLETTER_STEPS = [
  'check',
  'confirmed',
  'expired',
  'switch',
  'switched',
  'leave',
  'left',
] as const;
export type NewsletterStep = (typeof NEWSLETTER_STEPS)[number];
export const stepPath = (step: NewsletterStep) => `/precrease/subscribe/${step}`;

export interface Subscriber {
  email: string;
  lang: Lang;
  confirmed: boolean;
  /** When the current confirmation link stops working; null once confirmed. */
  confirmExpires: number | null;
}

export interface PendingSubscriber {
  email: string;
  lang: Lang;
  confirmHash: string;
  confirmExpires: number;
  unsubscribeHash: string;
}

/** Where subscribers live. D1 in production (worker/d1.ts). */
export interface SubscriberStore {
  find(email: string): Promise<Subscriber | null>;
  /** Adds the address, or gives a pending one a new link. Never touches a confirmed address. */
  savePending(row: PendingSubscriber): Promise<void>;
  /** Confirms the address whose link this is, if it hasn't expired; returns its language. */
  confirm(confirmHash: string, now: number): Promise<Lang | null>;
  /** Deletes the address this unsubscribe link belongs to; returns its language. */
  remove(unsubscribeHash: string): Promise<Lang | null>;
  /** Moves the confirmed address this unsubscribe link belongs to into another language. */
  setLang(unsubscribeHash: string, lang: Lang): Promise<void>;
  /** Deletes addresses whose link expired without being confirmed. */
  purgeExpired(now: number): Promise<void>;
}

export interface Mailer {
  sendConfirmation(message: { to: string; lang: Lang; confirmUrl: string }): Promise<void>;
}

export interface NewsletterDeps {
  store: SubscriberStore;
  limiter: Limiter;
  mailer: Mailer;
  /** NEWSLETTER_SECRET (wrangler secret). Without it, or without a mailer, nobody can subscribe. */
  secret: string | undefined;
  now(): number;
  newToken?(): string;
}

type Route = (request: Request, url: URL, deps: NewsletterDeps) => Promise<Response>;

/** Handles the newsletter's routes; returns null for any other path. */
export const handleNewsletter = async (request: Request, deps: NewsletterDeps): Promise<Response | null> => {
  const url = new URL(request.url);
  const route = ROUTES.get(url.pathname);
  return route ? route(request, url, deps) : null;
};

const subscribe: Route = async (request, url, deps) => {
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, { Allow: 'POST' });
  if (!fromThisSite(request, url)) return json({ error: 'Not allowed.' }, 403);
  if (!deps.secret) return json({ error: 'Not open yet.' }, 503);
  if (!(await deps.limiter.allow(`subscribe:${visitor(request)}`)))
    return json({ error: 'Too many requests.' }, 429);
  const fields = await readFields(request);
  if (!fields) return json({ error: 'Too large.' }, 413);
  const lang = toLang(fields.get('lang'));
  // A person never sees the "website" field; only a bot fills it in. It's told the same as anyone.
  if (fields.get('website')) return accepted(request, url, lang);
  const email = toEmail(fields.get('email'));
  if (!email) return json({ error: 'Check the address.' }, 400);
  await deps.store.purgeExpired(deps.now());
  const known = await deps.store.find(email);
  if (!known?.confirmed && !sentRecently(known, deps.now())) {
    const sent = await mailConfirmation(email, lang, url, { ...deps, secret: deps.secret }).then(
      () => true,
      () => false,
    );
    if (!sent) return json({ error: 'The email could not be sent. Try again.' }, 502);
  }
  // The same answer whether the address is new, pending or confirmed: nobody learns who subscribed.
  return accepted(request, url, lang);
};

const confirm: Route = async (request, url, deps) => {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return json({ error: 'Use GET.' }, 405, { Allow: 'GET, HEAD' });
  const token = url.searchParams.get('token');
  const lang = token ? await deps.store.confirm(await sha256(token), deps.now()) : null;
  return lang
    ? redirect(url, lang, 'confirmed')
    : redirect(url, toLang(url.searchParams.get('lang')), 'expired');
};

const unsubscribe: Route = async (request, url, deps) => {
  const lang = toLang(url.searchParams.get('lang'));
  if (request.method === 'GET' || request.method === 'HEAD') {
    const ask = new URL(page(url, lang, 'leave'));
    ask.search = url.search;
    return Response.redirect(ask.toString(), 303);
  }
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, { Allow: 'GET, HEAD, POST' });
  // No same-site check here: a mail app's one-click POST comes from elsewhere. The token is the key.
  const fields = (await readFields(request)) ?? new Map<string, string>();
  const token = url.searchParams.get('token') ?? fields.get('token');
  if (token) await deps.store.remove(await sha256(token));
  if (fields.get('List-Unsubscribe') === 'One-Click') return new Response(null, { status: 200 });
  return redirect(url, lang, 'left');
};

/**
 * Each essay email offers the other language (worker/email/essay.ts). The link carries the same
 * token as leaving does, and, like leaving, opening it only reaches a page that asks first.
 */
const language: Route = async (request, url, deps) => {
  const lang = toLang(url.searchParams.get('lang'));
  if (request.method === 'GET' || request.method === 'HEAD') {
    const ask = new URL(page(url, lang, 'switch'));
    ask.search = url.search;
    return Response.redirect(ask.toString(), 303);
  }
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, { Allow: 'GET, HEAD, POST' });
  if (!fromThisSite(request, url)) return json({ error: 'Not allowed.' }, 403);
  const token = (await readFields(request))?.get('token');
  if (token) await deps.store.setLang(await sha256(token), lang);
  return redirect(url, lang, 'switched');
};

const ROUTES = new Map<string, Route>([
  ['/api/subscribe', subscribe],
  ['/api/confirm', confirm],
  ['/api/unsubscribe', unsubscribe],
  ['/api/language', language],
]);

const mailConfirmation = async (
  email: string,
  lang: Lang,
  url: URL,
  deps: NewsletterDeps & { secret: string },
) => {
  const token = deps.newToken?.() ?? randomToken();
  const confirmUrl = new URL('/api/confirm', url.origin);
  confirmUrl.search = new URLSearchParams({ token, lang }).toString();
  // Mailed first, kept after: when the email can't be sent, nothing is kept and the reader can
  // simply try again, instead of waiting out the pause for a link that never left.
  await deps.mailer.sendConfirmation({ to: email, lang, confirmUrl: confirmUrl.toString() });
  await deps.store.savePending({
    email,
    lang,
    confirmHash: await sha256(token),
    confirmExpires: deps.now() + CONFIRM_TTL_MS,
    unsubscribeHash: await sha256(await unsubscribeToken(deps.secret, email)),
  });
};

/** A pending address that was mailed a link a moment ago isn't mailed another. */
const sentRecently = (known: Subscriber | null, now: number) =>
  known?.confirmExpires != null && now < known.confirmExpires - CONFIRM_TTL_MS + RESEND_GAP_MS;

const MAX_BODY = 4096;

/** The posted fields, from a form or JSON; null when the body is too large to be a subscription. */
const readFields = async (request: Request): Promise<Map<string, string> | null> => {
  const text = await request.text().catch(() => '');
  if (text.length > MAX_BODY) return null;
  const type = request.headers.get('Content-Type') ?? '';
  try {
    const entries = type.includes('application/json')
      ? Object.entries(JSON.parse(text) as Record<string, unknown>)
      : [...new URLSearchParams(text)];
    return new Map(entries.filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  } catch {
    return new Map();
  }
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The address as it will be stored: trimmed, lowercased, and plausibly an address. */
export const toEmail = (value: string | undefined): string | null => {
  const email = value?.trim().toLowerCase() ?? '';
  return email.length <= 254 && EMAIL.test(email) ? email : null;
};

const toLang = (value: string | null | undefined): Lang => (value === 'es' ? 'es' : 'en');

const page = (url: URL, lang: Lang, step: NewsletterStep) =>
  new URL(`${lang === 'es' ? '/es' : ''}${stepPath(step)}`, url.origin).toString();

const redirect = (url: URL, lang: Lang, step: NewsletterStep) =>
  Response.redirect(page(url, lang, step), 303);

const accepted = (request: Request, url: URL, lang: Lang) =>
  (request.headers.get('Accept') ?? '').includes('application/json')
    ? json({ ok: true }, 202)
    : redirect(url, lang, 'check');
