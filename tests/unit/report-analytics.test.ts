import { expect, test } from 'vitest';
import { cloudflareTraffic } from '../../worker/analytics';

// The Web Analytics client (worker/analytics.ts) against answers shaped like the real API's
// (checked by hand on 2026-12-11): LCP and INP come in microseconds, and moving between the
// site's own pages shows up as a referrer that the report leaves out.

const answers = [
  {
    total: [{ count: 240, sum: { visits: 50 } }],
    pages: [{ count: 60, dimensions: { name: '/es' } }],
    referrers: [
      { count: 190, dimensions: { name: 'pablomadrigal.dev' } },
      { count: 40, dimensions: { name: '' } },
      { count: 10, dimensions: { name: 'www.facebook.com' } },
    ],
    countries: [{ count: 220, dimensions: { name: 'CR' } }],
    devices: [{ count: 200, dimensions: { name: 'desktop' } }],
  },
  {
    vitals: [
      {
        quantiles: {
          largestContentfulPaintP75: 562000,
          interactionToNextPaintP75: 16000,
          cumulativeLayoutShiftP75: 0,
        },
      },
    ],
  },
];

const fake = (bodies: unknown[]) => {
  const sent: { auth: string | null; body: { variables: { filter: Record<string, string> } } }[] = [];
  const send = (async (_url: string, init: RequestInit) => {
    sent.push({
      auth: new Headers(init.headers).get('Authorization'),
      body: JSON.parse(init.body as string) as never,
    });
    return Response.json(bodies.shift());
  }) as typeof fetch;
  return { send, sent };
};

const config = { token: 't0k', accountTag: 'acc', siteTag: 'site', ownHost: 'pablomadrigal.dev' };

test('reads the month, in milliseconds, without the site itself as a referrer', async () => {
  const { send, sent } = fake(
    answers.map((account) => ({ data: { viewer: { accounts: [account] } }, errors: null })),
  );
  const traffic = await cloudflareTraffic(config, send)(
    new Date('2026-11-01T00:00:00Z'),
    new Date('2026-12-01T00:00:00Z'),
  );
  expect(traffic).toMatchObject({ visits: 50, pageViews: 240 });
  expect(traffic.referrers.map((row) => row.name)).toEqual(['', 'www.facebook.com']);
  expect(traffic.vitals).toEqual({ lcpMs: 562, inpMs: 16, cls: 0 });
  expect(sent[0]!.auth).toBe('Bearer t0k');
  expect(sent[0]!.body.variables.filter).toEqual({
    siteTag: 'site',
    datetime_geq: '2026-11-01T00:00:00.000Z',
    datetime_lt: '2026-12-01T00:00:00.000Z',
  });
});

test('fails on an API error, but missing vitals only leave them empty', async () => {
  const { send } = fake([{ data: null, errors: [{ message: 'not authorized' }] }]);
  await expect(cloudflareTraffic(config, send)(new Date(0), new Date(1))).rejects.toThrow('not authorized');

  const partial = fake([
    { data: { viewer: { accounts: [answers[0]] } }, errors: null },
    { data: null, errors: [{ message: 'no vitals' }] },
  ]);
  const traffic = await cloudflareTraffic(config, partial.send)(new Date(0), new Date(1));
  expect(traffic.vitals).toEqual({ lcpMs: null, inpMs: null, cls: null });
});

test("trims the token, and keeps Cloudflare's reason when it refuses", async () => {
  const seen: (string | null)[] = [];
  const send = (async (_url: string, init: RequestInit) => {
    seen.push(new Headers(init.headers).get('Authorization'));
    return Response.json(
      { errors: [{ message: 'Invalid format for Authorization header' }] },
      { status: 400 },
    );
  }) as typeof fetch;
  await expect(
    cloudflareTraffic({ ...config, token: ' t0k\r\n' }, send)(new Date(0), new Date(1)),
  ).rejects.toThrow('Cloudflare analytics answered 400: Invalid format for Authorization header');
  expect(seen[0]).toBe('Bearer t0k');
});
