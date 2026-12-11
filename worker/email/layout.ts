/**
 * The shell every Precrease email shares: the paper, the lake-blue rule along the top (as on the
 * posts' share images), the masthead (the site's mark, "Precrease", and who writes it), the
 * content, Pablo's signature, and a quiet footer. The mark is a PNG the build renders from the
 * favicon (src/pages/email/mark.png.ts): Gmail and Outlook don't show SVG.
 *
 * Email is not the web. Clients drop <link>, CSS variables and most of <style>, and Outlook lays
 * out with Word, so the shell is tables with inline styles, colours written out (the Contour
 * Lines identity, tokens/directions/contour-lines.json; tests/unit/newsletter-email.test.ts
 * keeps them in step) and fonts the reader already has: no web font is fetched, so opening an
 * email tells no font host anything. Clients that read <style> (Apple Mail, iOS, Outlook.com)
 * also get the dark palette; the rest keep the light one, or invert it themselves.
 */

export const PALETTE = {
  light: {
    bg: '#EFF1EC',
    surface: '#FAFBF8',
    ink: '#18211D',
    mute: '#56605A',
    rule: '#D9DED6',
    accent: '#245F86',
  },
  dark: {
    bg: '#101512',
    surface: '#172019',
    ink: '#E6ECE7',
    mute: '#9DA9A1',
    rule: '#26302A',
    accent: '#7DB8E0',
  },
} as const;

const { light, dark } = PALETTE;

export const SERIF = "'Newsreader', 'Iowan Old Style', 'Palatino Linotype', Georgia, serif";
export const SANS = "-apple-system, 'Segoe UI', system-ui, Roboto, 'Helvetica Neue', Arial, sans-serif";

export const escapeHtml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

/** Dark mode, for the clients that honour it. Classes, because inline styles can't hold media queries. */
const DARK_CSS = `
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .pc-bg { background: ${dark.bg} !important; }
  .pc-sheet { background: ${dark.surface} !important; border-color: ${dark.rule} !important; }
  .pc-ink { color: ${dark.ink} !important; }
  .pc-mute { color: ${dark.mute} !important; }
  .pc-accent { color: ${dark.accent} !important; }
  .pc-rule { border-color: ${dark.rule} !important; }
  .pc-bar { background: ${dark.accent} !important; }
  .pc-button { background: ${dark.accent} !important; color: ${dark.bg} !important; }
}
@media (max-width: 600px) {
  .pc-pad { padding-left: 24px !important; padding-right: 24px !important; }
}`;

/** "Precrease" as on the share images: "Pre" light italic, "crease" bold in lake blue. */
export const wordmark = (href: string) =>
  `<a href="${escapeHtml(href)}" style="text-decoration:none;font:400 22px/1 ${SERIF};color:${light.ink}" class="pc-ink"><i style="font-weight:400">Pre</i><b class="pc-accent" style="font-weight:700;color:${light.accent}">crease</b></a>`;

/** A filled, pill-shaped link that holds up in Outlook (the padding sits on the cell, not the link). */
export const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="pc-button" style="border-radius:999px;background:${light.accent}">
<a class="pc-button" href="${escapeHtml(href)}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:${light.accent};color:#FFFFFF;font:600 16px/1 ${SANS};text-decoration:none">${escapeHtml(label)}</a>
</td></tr></table>`;

export const paragraph = (html: string, tone: 'ink' | 'mute' = 'ink', size = 17) =>
  `<p class="pc-${tone}" style="margin:0 0 18px;font:400 ${size}px/1.6 ${SERIF};color:${light[tone]}">${html}</p>`;

/** Who writes Precrease, and the site it lives on. Names, so the same in every language. */
export const AUTHOR = 'Pablo Madrigal';
export const SITE_NAME = 'Crease Pattern';

const SIGNOFF = { en: 'Warmly,', es: 'Un abrazo,' } as const;

/** The masthead: the mark, "Precrease", and under it who writes it and where. */
const masthead = (
  origin: string,
  home: string,
) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px"><tr>
<td style="padding:0 14px 0 0;vertical-align:middle"><a href="${escapeHtml(home)}"><img src="${escapeHtml(`${origin}/email/mark.png`)}" width="44" height="44" alt="" style="display:block;width:44px;height:44px;border:0"></a></td>
<td style="vertical-align:middle">${wordmark(home)}
<div class="pc-mute" style="margin:6px 0 0;font:400 13px/1.3 ${SANS};color:${light.mute}">${AUTHOR} · ${SITE_NAME}</div></td>
</tr></table>`;

/** Pablo's signature at the end of every email: the person behind it, and the site. */
const signature = (
  lang: 'en' | 'es',
  origin: string,
) => `<div class="pc-rule" style="margin:32px 0 0;padding:24px 0 0;border-top:1px solid ${light.rule}">
<p class="pc-mute" style="margin:0 0 6px;font:italic 400 16px/1.4 ${SERIF};color:${light.mute}">${SIGNOFF[lang]}</p>
<p class="pc-ink" style="margin:0 0 4px;font:600 19px/1.3 ${SERIF};color:${light.ink}">${AUTHOR}</p>
<p class="pc-mute" style="margin:0;font:400 13px/1.4 ${SANS};color:${light.mute}">${SITE_NAME} · <a class="pc-accent" href="${escapeHtml(lang === 'es' ? `${origin}/es` : origin)}" style="color:${light.accent};text-decoration:none">pablomadrigal.dev</a></p>
</div>`;

/** The same signature in the plain-text part. */
export const textSignature = (lang: 'en' | 'es') => `${SIGNOFF[lang]}
${AUTHOR}
${SITE_NAME} · pablomadrigal.dev`;

interface Shell {
  lang: 'en' | 'es';
  /** The site's origin, for the mark and the signature's link. */
  origin: string;
  /** The <title>, which some clients show. */
  title: string;
  /** The line inbox lists show after the subject; hidden in the email itself. */
  preheader: string;
  /** Where the wordmark links. */
  home: string;
  /** The sheet's content, already HTML. */
  body: string;
  /** Small print under the sheet, already HTML. */
  footer: string;
  /** Ends with Pablo's signature; off for the monthly report, which Pablo sends himself. */
  signed?: boolean;
}

export const emailShell = ({
  lang,
  origin,
  title,
  preheader,
  home,
  body,
  footer,
  signed = true,
}: Shell) => `<!doctype html>
<html lang="${lang}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(title)}</title>
<style>${DARK_CSS}</style>
</head>
<body class="pc-bg" style="margin:0;padding:0;background:${light.bg};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}</div>
<table role="presentation" class="pc-bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${light.bg}">
<tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td class="pc-bar" style="height:6px;line-height:6px;font-size:0;background:${light.accent};border-radius:10px 10px 0 0">&nbsp;</td></tr>
<tr><td class="pc-sheet pc-pad" style="padding:36px 48px 40px;background:${light.surface};border:1px solid ${light.rule};border-top:0;border-radius:0 0 10px 10px">
${masthead(origin, home)}
${body}
${signed ? signature(lang, origin) : ''}
</td></tr>
<tr><td class="pc-pad" style="padding:24px 48px 0">${footer}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

/** Footer lines: small, quiet, sans. */
export const smallPrint = (html: string) =>
  `<p class="pc-mute" style="margin:0 0 10px;font:400 13px/1.55 ${SANS};color:${light.mute}">${html}</p>`;

export const link = (href: string, label: string) =>
  `<a class="pc-mute" href="${escapeHtml(href)}" style="color:${light.mute};text-decoration:underline">${escapeHtml(label)}</a>`;
