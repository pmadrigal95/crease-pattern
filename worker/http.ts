/** Small pieces every route of the Worker answers with. */

export const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });

/** Only this site's own pages may write: browsers mark cross-site requests, and those are refused. */
export const fromThisSite = (request: Request, url: URL): boolean => {
  const site = request.headers.get('Sec-Fetch-Site');
  const origin = request.headers.get('Origin');
  return !(site && site !== 'same-origin') && !(origin && origin !== url.origin);
};

/** The visitor, for the rate limiter only: it lives in memory there and is never written down. */
export const visitor = (request: Request): string => request.headers.get('CF-Connecting-IP') ?? 'unknown';

/** Answers whether a key may act now. Cloudflare's rate-limiting binding in production. */
export interface Limiter {
  allow(key: string): Promise<boolean>;
}
