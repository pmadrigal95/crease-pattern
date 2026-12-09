/**
 * The email that carries a new Precrease post to a confirmed address: its share image, title and
 * description, a link to read it on the site, and a way out. The post itself stays on the site,
 * where its figures, folds and code run; email can't hold them.
 *
 * Nothing sends it yet: the step that mails each new post to every confirmed address comes next
 * (ADR 0010). That step also adds the one-click unsubscribe headers (RFC 8058) next to this body.
 */
import { fill } from '../../src/i18n/template.ts';
import type { Lang } from '../newsletter';
import {
  SERIF,
  SANS,
  PALETTE,
  button,
  emailShell,
  escapeHtml,
  link,
  paragraph,
  smallPrint,
  textSignature,
} from './layout.ts';

const COPY = {
  en: {
    eyebrow: 'Crease No. {number} · {format}',
    read: 'Read it on the site',
    why: 'You get Precrease because you confirmed this address at pablomadrigal.dev. One email per post, nothing else.',
    leave: 'Unsubscribe',
    privacy: "What's kept, and why",
  },
  es: {
    eyebrow: 'Pliegue n.º {number} · {format}',
    read: 'Leer en el sitio',
    why: 'Recibes Precrease porque confirmaste esta dirección en pablomadrigal.dev. Un correo por entrada, nada más.',
    leave: 'Darme de baja',
    privacy: 'Qué se guarda y por qué',
  },
} satisfies Record<Lang, Record<string, string>>;

export interface EssayMessage {
  lang: Lang;
  /** The post's number, unpadded (3 becomes "003"). */
  number: number;
  /** The post's format, already in the reader's language ("Essay", "Ensayo"). */
  format: string;
  title: string;
  description: string;
  /** The post on the site, absolute. */
  url: string;
  /** Its share image (1200×630), absolute. */
  image: string;
  /** This reader's own unsubscribe link, absolute. */
  unsubscribeUrl: string;
}

export const essayEmail = (post: EssayMessage) => {
  const t = COPY[post.lang];
  const { light } = PALETTE;
  const eyebrow = fill(t.eyebrow, { number: String(post.number).padStart(3, '0'), format: post.format });
  const privacy = `${new URL(post.lang === 'es' ? '/es/privacy' : '/privacy', post.url)}#newsletter`;
  const body = [
    `<a href="${escapeHtml(post.url)}" style="display:block;margin:0 0 28px"><img src="${escapeHtml(post.image)}" width="504" alt="" class="pc-rule" style="display:block;width:100%;max-width:504px;height:auto;border:1px solid ${light.rule};border-radius:6px"></a>`,
    `<p class="pc-mute" style="margin:0 0 14px;font:500 13px/1.4 ${SANS};letter-spacing:0.02em;color:${light.mute}">${escapeHtml(eyebrow)}</p>`,
    `<h1 style="margin:0 0 16px;font:600 34px/1.1 ${SERIF};letter-spacing:-0.015em"><a class="pc-ink" href="${escapeHtml(post.url)}" style="color:${light.ink};text-decoration:none">${escapeHtml(post.title)}</a></h1>`,
    paragraph(escapeHtml(post.description), 'mute', 18),
    '<div style="height:10px;line-height:10px;font-size:0">&nbsp;</div>',
    button(post.url, t.read),
  ].join('\n');
  const footer = [
    smallPrint(escapeHtml(t.why)),
    smallPrint(`${link(post.unsubscribeUrl, t.leave)} &nbsp;·&nbsp; ${link(privacy, t.privacy)}`),
  ].join('\n');
  const text = [
    eyebrow,
    post.title,
    post.description,
    `${t.read}: ${post.url}`,
    textSignature(post.lang),
    t.why,
    `${t.leave}: ${post.unsubscribeUrl}`,
  ].join('\n\n');
  return {
    subject: post.title,
    text: `${text}\n`,
    html: emailShell({
      lang: post.lang,
      origin: new URL(post.url).origin,
      title: post.title,
      preheader: post.description,
      home: new URL(post.lang === 'es' ? '/es/precrease' : '/precrease', post.url).toString(),
      body,
      footer,
    }),
  };
};
