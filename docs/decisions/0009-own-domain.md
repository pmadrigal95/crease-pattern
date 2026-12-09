# 0009 · The site on its own domain

Status: accepted · 2026-12-07

## Context

The site went live on `crease-pattern.pablomadrigal-1995.workers.dev`. Canonical links, the
sitemap, `robots.txt`, Open Graph and the feed all carried that host, and Web Analytics counted
visits only there. `pablomadrigal.dev` is now registered in the same Cloudflare account and
attached to the Worker as a custom domain. The old host may
already sit in shared posts or a CV, so it can't simply go dark.

## Decision

- **One origin.** `site.config.ts` `url` is `https://pablomadrigal.dev`; everything absolute is
  built from it. Web Analytics loads only on that host.
- **The old host moves for good.** `worker/canonical.ts` answers a GET or HEAD on the former
  host with a 301 to the same path and query on the domain. Other methods pass through, so a POST
  to `/api` isn't turned into a GET. Preview hosts (`<alias>-crease-pattern.…workers.dev`) are
  other hostnames and stay as they are.
- **The Worker runs first for pages, not for what they load.** `assets.run_worker_first` matches
  every path except the asset folders (`/_astro`, `/pagefind`, `/textures`, `/wasm`, `/og`,
  `/topo`). Only a page asked for on the old host has to move; its files never are.
- **Subdomains are dashboard rules, not code.** `www.` goes to the root and `precrease.` to
  `/precrease`, both 301s that keep the query, as Cloudflare Redirect Rules on proxied `AAAA 100::`
  records. They are outside the repository because they never reach the Worker.

## Consequences

- Each page view now runs the Worker once (a hostname check, then the assets). The asset files
  don't, so the count stays near one per page.
- The Worker keeps its own copy of the two hosts so it still bundles alone (ADR 0007);
  `tests/unit/canonical.test.ts` fails if it and `site.config.ts` disagree.
- The Web Analytics site in Cloudflare keeps its workers.dev name; its token counts visits on any
  host, and a new site would have started the history from zero.
