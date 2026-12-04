/**
 * How the site writes a value for people to read: dates, month ranges, numbers, measures (ms, KB,
 * px), counts and Crease numbers. Pages and components never format on their own; `tests/unit/guards.test.ts` fails if
 * they call `Intl`, pad numbers or put a unit after `toFixed` by hand, and says to use this module.
 *
 * Data stays raw (Date, `YYYY-MM`, numbers) everywhere else. Format only where a value is shown,
 * never to sort or compare.
 *
 * Each formatter takes the page's language (English when left out). Depends on nothing but `Intl`,
 * ./template and src/i18n/config, so browser scripts can use it too.
 */
import { fill } from '../i18n/template';
import { DEFAULT_LANG, LOCALES, type Lang } from '../i18n/config';

/**
 * Each formatter is built the first time a language uses it. Building one loads locale data, which
 * on a slow phone costs tens of milliseconds; browser scripts that import this module use one or
 * two of them, and shouldn't pay for all of them while the page loads.
 */
const lazy = <T>(make: (locale: string) => T): ((lang: Lang) => T) => {
  const made = new Map<Lang, T>();
  return (lang) => {
    let value = made.get(lang);
    if (value === undefined) made.set(lang, (value = make(LOCALES[lang].intl)));
    return value;
  };
};
// Dates are calendar days, stored at midnight UTC: formatting in local time would show the day before.
const longDate = lazy((l) => new Intl.DateTimeFormat(l, { dateStyle: 'long', timeZone: 'UTC' }));
const shortMonth = lazy((l) => new Intl.DateTimeFormat(l, { month: 'short', timeZone: 'UTC' }));
const integer = lazy((l) => new Intl.NumberFormat(l));
/** A fixed number of decimals, one formatter per (language, digits). */
const decimals = (digits: number) =>
  lazy((l) => new Intl.NumberFormat(l, { minimumFractionDigits: digits, maximumFractionDigits: digits }));
const oneDecimal = decimals(1);
const threeDecimals = decimals(3);
const andList = lazy((l) => new Intl.ListFormat(l, { type: 'conjunction' }));
// The owner's clock: Costa Rica keeps one zone all year, with no daylight saving.
const costaRicaTime = lazy(
  (l) => new Intl.DateTimeFormat(l, { hour: 'numeric', minute: '2-digit', timeZone: 'America/Costa_Rica' }),
);

/** "November 11, 2026". */
export const formatDate = (date: Date, lang: Lang = DEFAULT_LANG): string => longDate(lang).format(date);

/** The time it is now where the owner lives: "5:49 PM", "17:49". */
export const formatOwnerTime = (now: Date, lang: Lang = DEFAULT_LANG): string =>
  costaRicaTime(lang).format(now);

/** The same time in two pieces, for tight spaces: { time: "5:57", period: "p. m." } (period "" in 24 h). */
export const formatOwnerTimeParts = (
  now: Date,
  lang: Lang = DEFAULT_LANG,
): { time: string; period: string } => {
  const parts = costaRicaTime(lang).formatToParts(now);
  const period = parts.find((p) => p.type === 'dayPeriod')?.value ?? '';
  const time = parts
    .filter(
      (p) => p.type === 'hour' || p.type === 'minute' || (p.type === 'literal' && p.value.trim() === ':'),
    )
    .map((p) => p.value)
    .join('');
  return { time, period };
};

/** "Sep 2019" from `2019-09`; a bare year stays as it is. */
export const formatMonth = (value: string, lang: Lang = DEFAULT_LANG): string => {
  const [year, month] = value.split('-').map(Number);
  return month
    ? `${shortMonth(lang).format(new Date(Date.UTC(year ?? 0, month - 1, 1)))} ${year}`
    : String(year);
};

/** "Sep 2019 – Jul 2022", "Jul 2024 – Present" or "2015 – 2017". */
export const formatRange = (
  start: string,
  end: string | null | undefined,
  present: string,
  lang: Lang = DEFAULT_LANG,
): string => {
  return `${formatMonth(start, lang)} – ${end ? formatMonth(end, lang) : present}`;
};

/** "3,432". */
export const formatNumber = (value: number, lang: Lang = DEFAULT_LANG): string => integer(lang).format(value);

/** "2.4": speedups and milliseconds in the Threads essay, always one decimal. */
export const formatDecimal = (value: number, lang: Lang = DEFAULT_LANG): string =>
  oneDecimal(lang).format(value);

/** "0.123": ratios read to the precision their thresholds use (CLS is judged at 0.1). */
export const formatScore = (value: number, lang: Lang = DEFAULT_LANG): string =>
  threeDecimals(lang).format(value);

/** "1,240 ms": a measured duration, rounded to the millisecond. */
export const formatMs = (ms: number, lang: Lang = DEFAULT_LANG): string =>
  `${formatNumber(Math.round(ms), lang)} ms`;

/** "2.4 ms": a timed run in the Threads essay, to a tenth of a millisecond. */
export const formatMsPrecise = (ms: number, lang: Lang = DEFAULT_LANG): string =>
  `${formatDecimal(ms, lang)} ms`;

/** "2.4×": a speedup, one decimal. */
export const formatSpeedup = (times: number, lang: Lang = DEFAULT_LANG): string =>
  `${formatDecimal(times, lang)}×`;

/** "12.4 KB": a size in kilobytes (1 KB = 1,024 bytes), one decimal. */
export const formatKb = (kb: number, lang: Lang = DEFAULT_LANG): string => `${formatDecimal(kb, lang)} KB`;

/** "320 px": a measured length on screen, rounded to the pixel. */
export const formatPx = (px: number, lang: Lang = DEFAULT_LANG): string =>
  `${formatNumber(Math.round(px), lang)} px`;

/** "320 × 180 px": a measured box. */
export const formatBox = (width: number, height: number, lang: Lang = DEFAULT_LANG): string =>
  `${formatNumber(Math.round(width), lang)} × ${formatPx(height, lang)}`;

/** "English, Spanish and Japanese". */
export const formatList = (items: readonly string[], lang: Lang = DEFAULT_LANG): string =>
  andList(lang).format(items);

/** Fixed-width serials: 1 → "001". */
export const padNumber = (value: number, digits = 3): string => String(value).padStart(digits, '0');

/** Picks the sentence for a count: `zero` (optional), `one`, or `many` with `{count}`. */
export const formatCount = (
  count: number,
  forms: { zero?: string; one: string; many: string },
  lang: Lang = DEFAULT_LANG,
): string => {
  if (count === 0 && forms.zero) return forms.zero;
  if (count === 1) return forms.one;
  return fill(forms.many, { count: formatNumber(count, lang) });
};
