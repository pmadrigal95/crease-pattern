/**
 * The site's traffic for the monthly report (worker/report.ts, ADR 0011), read from Cloudflare
 * Web Analytics through its GraphQL API. Web Analytics is the cookieless beacon the site already
 * loads (src/components/site/WebAnalytics.astro), so the report asks nothing new of visitors.
 *
 * Needs a token that may only read account analytics (CF_ANALYTICS_TOKEN), the account's ID and
 * the Web Analytics site tag, all Worker secrets. No SDK: one POST per query.
 */

const GRAPHQL = 'https://api.cloudflare.com/client/v4/graphql';

/** One row of a "top" list: what (a path, a host, a country) and how many page views. */
export interface Top {
  name: string;
  count: number;
}

/** Core Web Vitals at the 75th percentile; null where the month had no measurements. */
export interface Vitals {
  lcpMs: number | null;
  inpMs: number | null;
  cls: number | null;
}

export interface SiteTraffic {
  visits: number;
  pageViews: number;
  pages: Top[];
  referrers: Top[];
  countries: Top[];
  devices: Top[];
  vitals: Vitals;
}

/** The traffic between two moments, end excluded. */
export type TrafficSource = (from: Date, to: Date) => Promise<SiteTraffic>;

export interface AnalyticsConfig {
  token: string;
  accountTag: string;
  siteTag: string;
  /** The site's own host, left out of the referrers (moving between its own pages). */
  ownHost: string;
}

const TOP = 8;

const PAGELOADS = `query Traffic($account: string!, $filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject!) {
  viewer { accounts(filter: { accountTag: $account }) {
    total: rumPageloadEventsAdaptiveGroups(limit: 1, filter: $filter) { count sum { visits } }
    pages: rumPageloadEventsAdaptiveGroups(limit: ${TOP}, orderBy: [count_DESC], filter: $filter) { count dimensions { name: requestPath } }
    referrers: rumPageloadEventsAdaptiveGroups(limit: ${TOP + 2}, orderBy: [count_DESC], filter: $filter) { count dimensions { name: refererHost } }
    countries: rumPageloadEventsAdaptiveGroups(limit: ${TOP}, orderBy: [count_DESC], filter: $filter) { count dimensions { name: countryName } }
    devices: rumPageloadEventsAdaptiveGroups(limit: 5, orderBy: [count_DESC], filter: $filter) { count dimensions { name: deviceType } }
  } }
}`;

const VITALS = `query Vitals($account: string!, $filter: AccountRumWebVitalsEventsAdaptiveGroupsFilter_InputObject!) {
  viewer { accounts(filter: { accountTag: $account }) {
    vitals: rumWebVitalsEventsAdaptiveGroups(limit: 1, filter: $filter) {
      quantiles { largestContentfulPaintP75 interactionToNextPaintP75 cumulativeLayoutShiftP75 }
    }
  } }
}`;

interface Group {
  count: number;
  sum?: { visits: number };
  dimensions?: { name: string };
}

/** Web Analytics gives LCP and INP in microseconds. */
const microsToMs = (value: number | null | undefined) =>
  value === null || value === undefined ? null : value / 1000;

const tops = (groups: Group[] = []): Top[] =>
  groups.map((group) => ({ name: group.dimensions?.name ?? '', count: group.count }));

export const cloudflareTraffic =
  (config: AnalyticsConfig, send: typeof fetch = fetch): TrafficSource =>
  async (from, to) => {
    const ask = async <T>(query: string): Promise<T> => {
      const response = await send(GRAPHQL, {
        method: 'POST',
        headers: {
          // A secret pasted with a stray space or line break makes Cloudflare answer 400.
          Authorization: `Bearer ${config.token.trim()}`,
          'Content-Type': 'application/json',
          'User-Agent': 'crease-pattern-monthly-report',
        },
        body: JSON.stringify({
          query,
          variables: {
            account: config.accountTag,
            filter: {
              siteTag: config.siteTag,
              datetime_geq: from.toISOString(),
              datetime_lt: to.toISOString(),
            },
          },
        }),
      });
      if (!response.ok) {
        // Cloudflare says why in the body ("Invalid format for Authorization header"); keep it.
        const why = await response
          .json()
          .then((body) => (body as { errors?: { message: string }[] }).errors?.[0]?.message)
          .catch(() => undefined);
        throw new Error(`Cloudflare analytics answered ${response.status}${why ? `: ${why}` : ''}`);
      }
      const body = (await response.json()) as {
        data?: { viewer: { accounts: T[] } };
        errors?: { message: string }[] | null;
      };
      const account = body.data?.viewer.accounts[0];
      if (body.errors?.length || !account)
        throw new Error(`Cloudflare analytics: ${body.errors?.[0]?.message ?? 'no account in the answer'}`);
      return account;
    };

    const traffic =
      await ask<Record<'total' | 'pages' | 'referrers' | 'countries' | 'devices', Group[]>>(PAGELOADS);
    // Vitals come from their own dataset; without them the rest of the report still stands.
    const vitals = await ask<{ vitals: { quantiles: Record<string, number | null> }[] }>(VITALS)
      .then(({ vitals: [row] }) => ({
        lcpMs: microsToMs(row?.quantiles.largestContentfulPaintP75),
        inpMs: microsToMs(row?.quantiles.interactionToNextPaintP75),
        cls: row?.quantiles.cumulativeLayoutShiftP75 ?? null,
      }))
      .catch(() => ({ lcpMs: null, inpMs: null, cls: null }));

    const [total] = traffic.total;
    return {
      visits: total?.sum?.visits ?? 0,
      pageViews: total?.count ?? 0,
      pages: tops(traffic.pages),
      // An empty host is a visit typed in or from an app that sends no referrer: "direct".
      referrers: tops(traffic.referrers)
        .filter((row) => row.name !== config.ownHost)
        .slice(0, TOP),
      countries: tops(traffic.countries),
      devices: tops(traffic.devices),
      vitals,
    };
  };
