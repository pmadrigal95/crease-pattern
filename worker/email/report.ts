/**
 * The monthly report as an email (worker/report.ts, ADR 0011), in Spanish: it goes to Pablo only.
 * Same paper and masthead as the newsletter (layout.ts), with no signature, since Pablo sends it
 * to himself. Plain tables with inline styles, like every email here.
 */
import type { SiteTraffic, Top, Vitals } from '../analytics.ts';
import type { PostTotals, Report } from '../report.ts';
import { SANS, SERIF, PALETTE, emailShell, escapeHtml, paragraph, smallPrint } from './layout.ts';

const { light } = PALETTE;
const number = new Intl.NumberFormat('es-CR');
const n = (value: number) => number.format(value);

const monthName = (month: string, withYear = true) =>
  new Intl.DateTimeFormat('es-CR', {
    month: 'long',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`));

/** An error as the end of a sentence: one period, never two. */
const sentence = (text: string | null) => `${(text ?? 'sin datos').replace(/\.+$/, '')}.`;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "▲ 12 %", "▼ 3 %", "▲ desde 0", or nothing when there's no earlier month to compare with. */
export const change = (now: number, before: number | null | undefined): string => {
  if (before === null || before === undefined) return '';
  if (before === 0) return now > 0 ? '▲ desde 0' : '';
  const percent = Math.round(((now - before) / before) * 100);
  if (percent === 0) return '= igual';
  return `${percent > 0 ? '▲' : '▼'} ${Math.abs(percent)} %`;
};

/** Web Vitals as Google grades them at the 75th percentile. */
type Grade = 'bueno' | 'mejorable' | 'malo';
const grade = (value: number, good: number, poor: number): Grade =>
  value <= good ? 'bueno' : value <= poor ? 'mejorable' : 'malo';

export const vitalsRows = (vitals: Vitals) =>
  [
    vitals.lcpMs === null
      ? null
      : {
          name: 'LCP (carga)',
          value: `${(vitals.lcpMs / 1000).toLocaleString('es-CR', { maximumFractionDigits: 1 })} s`,
          grade: grade(vitals.lcpMs, 2500, 4000),
        },
    vitals.inpMs === null
      ? null
      : {
          name: 'INP (respuesta)',
          value: `${n(Math.round(vitals.inpMs))} ms`,
          grade: grade(vitals.inpMs, 200, 500),
        },
    vitals.cls === null
      ? null
      : {
          name: 'CLS (estabilidad)',
          value: vitals.cls.toLocaleString('es-CR', { maximumFractionDigits: 2 }),
          grade: grade(vitals.cls, 0.1, 0.25),
        },
  ].filter((row) => row !== null);

const readRate = (row: Pick<PostTotals, 'views' | 'reads'>) =>
  row.views > 0 ? `${Math.round((row.reads / row.views) * 100)} %` : '—';

const regions = new Intl.DisplayNames(['es'], { type: 'region' });
/** Web Analytics names countries by ISO code ("CR"); the email spells them out. */
const countryName = (code: string) => {
  try {
    return /^[A-Z]{2}$/.test(code) ? (regions.of(code) ?? code) : code;
  } catch {
    return code;
  }
};

const sourceName = (host: string) => (host === '' ? 'Directo o apps' : host.replace(/^www\./, ''));

const plural = (count: number, one: string, many: string) =>
  count === 1 ? `1 ${one}` : `${n(count)} ${many}`;
const postName = (post: { number: number | null; title: string }) =>
  post.number ? `No. ${String(post.number).padStart(3, '0')} · ${post.title}` : post.title;

const bestPostLine = (report: Report) => {
  const [best] = report.posts;
  return best && best.reads > 0
    ? `Ensayo del mes: ${postName(best)}, con ${plural(best.reads, 'lectura completa', 'lecturas completas')}.`
    : null;
};

const bestSourceLine = (report: Report) => {
  const [source] = report.traffic?.referrers.filter((row) => row.name !== '') ?? [];
  return source
    ? `La red o sitio que más gente trajo: ${sourceName(source.name)}, con ${n(source.count)} páginas vistas.`
    : null;
};

/** The lines at the top: the month in three or four sentences. */
export const highlights = (report: Report): string[] => {
  const { joined, left } = report.newsletter;
  const alerts = (report.traffic ? vitalsRows(report.traffic.vitals) : [])
    .filter((row) => row.grade !== 'bueno')
    .map((row) => `Alerta: ${row.name} está en ${row.value}, ${row.grade}.`);
  return [
    bestPostLine(report),
    bestSourceLine(report),
    `Newsletter: ${plural(joined, 'suscriptor nuevo', 'suscriptores nuevos')} y ${plural(left, 'baja', 'bajas')}.`,
    ...alerts,
  ].filter((line) => line !== null);
};

const heading = (text: string) =>
  `<h2 class="pc-ink" style="margin:32px 0 12px;font:600 20px/1.3 ${SERIF};color:${light.ink}">${escapeHtml(text)}</h2>`;

const cell = (html: string, align: 'left' | 'right' = 'right', strong = false) =>
  `<td class="pc-ink pc-rule" style="padding:8px 0 8px ${align === 'right' ? '10px' : '0'};border-bottom:1px solid ${light.rule};text-align:${align};font:${strong ? 600 : 400} 14px/1.4 ${SANS};color:${light.ink}">${html}</td>`;

const headCell = (text: string, align: 'left' | 'right' = 'right') =>
  `<th class="pc-mute pc-rule" style="padding:0 0 6px ${align === 'right' ? '10px' : '0'};border-bottom:1px solid ${light.rule};text-align:${align};font:600 12px/1.3 ${SANS};color:${light.mute}">${escapeHtml(text)}</th>`;

const table = (head: string, rows: string[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px"><tr>${head}</tr>${rows.join('')}</table>`;

/** A big number with its label and the change against the month before. */
const stat = (
  label: string,
  value: number,
  before: number | null | undefined,
) => `<td style="padding:0 24px 0 0;vertical-align:top">
<div class="pc-ink" style="font:600 28px/1.1 ${SERIF};color:${light.ink}">${n(value)}</div>
<div class="pc-mute" style="margin:4px 0 0;font:400 13px/1.3 ${SANS};color:${light.mute}">${escapeHtml(label)}${change(value, before) ? ` · ${change(value, before)}` : ''}</div>
</td>`;

const stats = (cells: string[]) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px"><tr>${cells.join('')}</tr></table>`;

const topTable = (title: string, rows: Top[], name: (row: Top) => string = (row) => row.name) =>
  rows.length === 0
    ? ''
    : table(
        `${headCell(title, 'left')}${headCell('Páginas vistas')}`,
        rows.map((row) => `<tr>${cell(escapeHtml(name(row)), 'left')}${cell(n(row.count))}</tr>`),
      );

const devices = (traffic: SiteTraffic) => {
  const total = traffic.devices.reduce((all, row) => all + row.count, 0);
  if (total === 0) return '';
  const label: Record<string, string> = { desktop: 'Escritorio', mobile: 'Móvil', tablet: 'Tableta' };
  return paragraph(
    escapeHtml(
      traffic.devices
        .map((row) => `${label[row.name] ?? row.name} ${Math.round((row.count / total) * 100)} %`)
        .join(' · '),
    ),
    'mute',
    15,
  );
};

const siteSection = (report: Report) => {
  const { traffic, previousTraffic } = report;
  if (!traffic)
    return `${heading('El sitio')}${paragraph(escapeHtml(`No se pudo leer la analítica de Cloudflare: ${sentence(report.trafficError)}`), 'mute', 15)}`;
  const vitals = vitalsRows(traffic.vitals);
  return [
    heading('El sitio'),
    stats([
      stat('Visitas', traffic.visits, previousTraffic?.visits),
      stat('Páginas vistas', traffic.pageViews, previousTraffic?.pageViews),
    ]),
    topTable('Páginas más vistas', traffic.pages),
    topTable('De dónde llegan', traffic.referrers, (row) => sourceName(row.name)),
    topTable('Países', traffic.countries, (row) => countryName(row.name)),
    devices(traffic),
    vitals.length === 0
      ? ''
      : table(
          `${headCell('Velocidad (p75)', 'left')}${headCell('Valor')}${headCell('Nota')}`,
          vitals.map((row) => `<tr>${cell(row.name, 'left')}${cell(row.value)}${cell(row.grade)}</tr>`),
        ),
  ].join('');
};

const postsSection = (report: Report) => {
  const total = report.postTotals;
  const rows = report.posts.map(
    (post) =>
      `<tr>${cell(escapeHtml(postName(post)), 'left')}${cell(n(post.views))}${cell(n(post.reads))}${cell(readRate(post))}${cell(n(post.helped))}${cell(n(post.shared))}</tr>`,
  );
  rows.push(
    `<tr>${cell('Total', 'left', true)}${cell(n(total.views), 'right', true)}${cell(n(total.reads), 'right', true)}${cell(readRate(total), 'right', true)}${cell(n(total.helped), 'right', true)}${cell(n(total.shared), 'right', true)}</tr>`,
  );
  const before = report.previousPostTotals;
  return [
    heading('Precrease'),
    report.posts.length === 0
      ? paragraph('Ningún ensayo tuvo vistas este mes.', 'mute', 15)
      : table(
          `${headCell('Ensayo', 'left')}${headCell('Vistas')}${headCell('Lecturas')}${headCell('Terminan')}${headCell('Me sirvió')}${headCell('Compartido')}`,
          rows,
        ),
    before
      ? paragraph(
          escapeHtml(
            `Contra el mes anterior: vistas ${change(total.views, before.views) || '—'}, lecturas ${change(total.reads, before.reads) || '—'}.`,
          ),
          'mute',
          15,
        )
      : '',
    paragraph(
      escapeHtml(
        `Desde el inicio: ${n(report.allTime.views)} vistas, ${n(report.allTime.reads)} lecturas completas, ${n(report.allTime.helped)} "me sirvió" y ${n(report.allTime.shared)} veces compartido.`,
      ),
      'mute',
      15,
    ),
  ].join('');
};

const newsletterSection = (report: Report) => {
  const { newsletter } = report;
  const confirmed = newsletter.confirmed.en + newsletter.confirmed.es;
  return [
    heading('Newsletter'),
    stats([
      stat('Suscriptores', confirmed, null),
      stat('Nuevos', newsletter.joined, newsletter.previousJoined),
      stat('Bajas', newsletter.left, newsletter.previousLeft),
    ]),
    paragraph(
      escapeHtml(
        `En español ${n(newsletter.confirmed.es)}, en inglés ${n(newsletter.confirmed.en)}. Sin confirmar: ${n(newsletter.pending)}. Ensayos enviados este mes: ${n(newsletter.editionsSent)}.`,
      ),
      'mute',
      15,
    ),
  ].join('');
};

export interface ReportEmail {
  subject: string;
  html: string;
  text: string;
}

export const reportEmail = (report: Report, origin: string, test = false): ReportEmail => {
  const month = capital(monthName(report.month));
  const subject = `${test ? 'Prueba · ' : ''}Informe de ${monthName(report.month)} · Crease Pattern`;
  const notes = [
    report.partial
      ? `Mes en curso: datos hasta el ${new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'long', timeZone: 'America/Costa_Rica' }).format(new Date(report.asOf))}.`
      : '',
    report.sinceStart ? 'Los números de Precrease cuentan desde que empezaron los contadores.' : '',
  ].filter(Boolean);
  const lines = highlights(report);
  const preheader = [
    report.traffic ? `${n(report.traffic.visits)} visitas` : '',
    `${n(report.postTotals.reads)} lecturas completas`,
    `${n(report.newsletter.confirmed.en + report.newsletter.confirmed.es)} suscriptores`,
  ]
    .filter(Boolean)
    .join(' · ');

  const body = [
    `<p class="pc-mute" style="margin:0 0 6px;font:600 12px/1.3 ${SANS};letter-spacing:.08em;text-transform:uppercase;color:${light.mute}">Informe mensual</p>`,
    `<h1 class="pc-ink" style="margin:0 0 16px;font:400 34px/1.15 ${SERIF};color:${light.ink}">${escapeHtml(month)}</h1>`,
    ...notes.map((note) => paragraph(escapeHtml(note), 'mute', 15)),
    `<ul style="margin:0 0 8px;padding:0 0 0 20px">${lines.map((line) => `<li class="pc-ink" style="margin:0 0 8px;font:400 16px/1.5 ${SERIF};color:${light.ink}">${escapeHtml(line)}</li>`).join('')}</ul>`,
    siteSection(report),
    postsSection(report),
    newsletterSection(report),
  ].join('\n');

  const footer = smallPrint(
    'Lo envía el Worker de pablomadrigal.dev el día 1 de cada mes. Son totales: no guarda nada de cada persona.',
  );

  const traffic = report.traffic;
  const text = [
    `Informe mensual · ${month}`,
    ...notes,
    '',
    ...lines.map((line) => `- ${line}`),
    '',
    'EL SITIO',
    traffic
      ? `Visitas ${n(traffic.visits)} ${change(traffic.visits, report.previousTraffic?.visits)}\nPáginas vistas ${n(traffic.pageViews)} ${change(traffic.pageViews, report.previousTraffic?.pageViews)}\nDe dónde llegan: ${traffic.referrers.map((row) => `${sourceName(row.name)} ${n(row.count)}`).join(', ')}`
      : `No se pudo leer la analítica de Cloudflare: ${sentence(report.trafficError)}`,
    '',
    'PRECREASE',
    ...report.posts.map(
      (post) =>
        `${post.title}: ${n(post.views)} vistas, ${n(post.reads)} lecturas (${readRate(post)}), ${n(post.helped)} me sirvió, ${n(post.shared)} compartido`,
    ),
    `Total: ${n(report.postTotals.views)} vistas, ${n(report.postTotals.reads)} lecturas`,
    '',
    'NEWSLETTER',
    `Suscriptores ${n(report.newsletter.confirmed.en + report.newsletter.confirmed.es)} (ES ${n(report.newsletter.confirmed.es)}, EN ${n(report.newsletter.confirmed.en)}), nuevos ${n(report.newsletter.joined)}, bajas ${n(report.newsletter.left)}, sin confirmar ${n(report.newsletter.pending)}`,
  ].join('\n');

  return {
    subject,
    text,
    html: emailShell({
      lang: 'es',
      origin,
      title: subject,
      preheader,
      home: `${origin}/es/precrease`,
      body,
      footer,
      signed: false,
    }),
  };
};
