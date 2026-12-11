# 0010 · Precrease by email: who subscribes

Status: accepted · 2026-12-08

## Context

M8 lets a reader get each Precrease post by email, in their language, the morning it comes out.
That means keeping email addresses: the first personal data the site stores. Costa Rica's Ley 8968
and the GDPR both ask for consent that can be shown, only the data the purpose needs, and a way
out that is as easy as the way in.

This record covers who subscribes, and how the confirmation email is sent.

## Decision

- **Double opt-in.** `POST /api/subscribe` keeps the address as pending and mails a link. The
  address gets posts only once that link is opened (`GET /api/confirm`), within 48 hours, once.
- **Only what sending needs.** One row per address in D1 (`worker/migrations/0002_subscribers.sql`):
  the address, its language (that of the page where it subscribed), when it was confirmed, and two
  token hashes. No IP, no user agent, no open or click tracking. The IP reaches only the rate
  limiter, in memory, as it does for reader counts (ADR 0007).
- **No token is stored as mailed.** The confirmation token is random and kept as a SHA-256 hash.
  The unsubscribe token is an HMAC of the address under `NEWSLETTER_SECRET`, so every post can carry
  the link without it being stored; only its hash is kept, to find the row.
- **Leaving deletes.** `POST /api/unsubscribe` removes the row; an address never confirmed is
  removed once its link expires. Nothing stays behind but a count of who left each month, for
  the monthly report (ADR 0011). The link in a mail (`GET`) only opens a page
  that asks first, so a mail scanner opening it can't unsubscribe anyone. A mail app's one-click
  `POST` (RFC 8058, `List-Unsubscribe=One-Click`) works directly, from any site.
- **One language, switched from any email.** Each address gets the language of the page it
  subscribed on. Every essay email offers the other one; the link carries the reader's unsubscribe
  token and, like leaving, only opens a page that asks first (`/precrease/subscribe/switch`). Its
  button posts to `POST /api/language`, same-site only, which moves a confirmed address.
- **Nobody learns who subscribed.** Subscribing answers the same for a new, pending or confirmed
  address. A confirmed address is never changed or mailed again by subscribing. A pending one gets a
  new link at most every five minutes.
- **Abuse.** Same-site form posts only, a hidden field bots fill in, the existing rate limiter, and
  a 4 KB body limit.
- **Sending.** The confirmation email goes through Resend's HTTP API (`worker/mail.ts`, no SDK),
  from `precrease@mail.pablomadrigal.dev`. A subdomain keeps the site's own domain free for other
  mail. Resend's open and click tracking are off for it. The email is sent before the row is kept:
  if Resend refuses it, subscribing answers 502, nothing is kept, and the reader can try again at
  once.
- **The emails.** `worker/email/` holds them: a shared shell (tables and inline styles, the
  Contour Lines colours, a dark palette where the client reads it, fonts the reader already has),
  the confirmation, and the post email (share image, title, description, a link to read it on the
  site, and this reader's own way out). Each is signed by Pablo, under the site's mark
  (`/email/mark.png`, rendered from the favicon at build). `pnpm preview:emails` writes them all
  for a browser.
- **Each post, once.** Once an hour (`wrangler.jsonc`, `triggers`) the Worker reads the editions
  the build published (`/precrease/newsletter.json`) and mails each one dated in the last three
  days, the window of scheduled publishing, to the confirmed addresses of its language
  (`worker/delivery.ts`). Posts from before sending began are older than that and never go out.
  `newsletter_sends` (`worker/migrations/0003_newsletter_sends.sql`) keeps how far each edition's
  send got, in address order, and moves only after Resend takes a batch of 100 (with an
  idempotency key), so a run that stops halfway resumes and nobody gets a post twice. Every email
  carries the reader's own unsubscribe link, in the body and as one-click headers (RFC 8058).
- **Where it's offered.** The sheet (`NewsletterSheet.astro`) closes each post and the Precrease
  index, and sits on `/precrease/subscribe`. Pressing "This helped" reveals "Want the next one?",
  a link to the sheet below. The home page's Precrease block, the footer and the command menu link
  to the subscribe page. Nothing else: no pop-ups, no banners, nothing on Work or About.
- **Closed until set up.** Without `NEWSLETTER_SECRET` or `RESEND_API_KEY`, subscribing answers 503.

## Setup (once, by the site owner)

1. `pnpm exec wrangler d1 migrations apply crease-pattern-readers --remote` (again whenever a
   migration is added, such as `0003_newsletter_sends.sql`)
2. `pnpm exec wrangler secret put NEWSLETTER_SECRET`, with a long random value (for example the
   output of `openssl rand -base64 48`). Changing it later breaks the unsubscribe links already
   mailed, so it is set once.
3. Verify `mail.pablomadrigal.dev` in Resend (its DKIM, SPF and return-path records in Cloudflare
   DNS, not proxied; DMARC on the root domain), create an API key with sending access to that
   domain only, and `pnpm exec wrangler secret put RESEND_API_KEY`.

## Consequences

- The reader-count database now holds subscribers too. One database keeps one set of bindings and
  one migration path; the name stays because renaming a D1 database means recreating it.
- `/privacy#newsletter` says what is kept, why, for how long, who sends the email and how to
  delete it.
- The pages each step lands on (`NEWSLETTER_STEPS` in `worker/newsletter.ts`) live under
  `/precrease/subscribe/`. The site builds them from the same list, and shows the sheet only once
  `newsletter.open` is set in `site.config.ts`, in the change that starts sending.
