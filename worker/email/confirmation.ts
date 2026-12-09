/** The confirmation email: the one message an address gets before it's confirmed (ADR 0010). */
import { fill } from '../../src/i18n/template.ts';
import type { Lang } from '../newsletter';
import {
  SERIF,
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
    subject: 'Confirm your Precrease subscription',
    preheader: 'One click, and the next essay reaches you the morning it comes out.',
    heading: 'Confirm your subscription',
    ask: 'Someone, hopefully you, asked to get Precrease essays at {email}. Open the link within two days to confirm.',
    button: 'Confirm my subscription',
    fallback: "If the button doesn't work, paste this link into your browser:",
    until: "Until you confirm, nothing else arrives. If it wasn't you, you can ignore this email.",
    why: 'Sent by pablomadrigal.dev because this address was left in the Precrease form.',
    privacy: "What's kept, and why",
  },
  es: {
    subject: 'Confirma tu suscripción a Precrease',
    preheader: 'Un clic, y el próximo ensayo te llega la mañana que sale.',
    heading: 'Confirma tu suscripción',
    ask: 'Alguien, ojalá tú, pidió recibir los ensayos de Precrease en {email}. Abre el enlace en los próximos dos días para confirmarlo.',
    button: 'Confirmar mi suscripción',
    fallback: 'Si el botón no funciona, pega este enlace en tu navegador:',
    until: 'Hasta que confirmes, no te llega nada más. Si no fuiste tú, puedes ignorar este correo.',
    why: 'Lo envía pablomadrigal.dev porque esta dirección se dejó en el formulario de Precrease.',
    privacy: 'Qué se guarda y por qué',
  },
} satisfies Record<Lang, Record<string, string>>;

export interface ConfirmationMessage {
  to: string;
  lang: Lang;
  confirmUrl: string;
}

const siteUrl = (confirmUrl: string, lang: Lang, path: string) =>
  new URL(`${lang === 'es' ? '/es' : ''}${path}`, confirmUrl).toString();

export const confirmationEmail = ({ to, lang, confirmUrl }: ConfirmationMessage) => {
  const t = COPY[lang];
  const { light } = PALETTE;
  const body = [
    `<h1 class="pc-ink" style="margin:0 0 16px;font:600 30px/1.15 ${SERIF};letter-spacing:-0.01em;color:${light.ink}">${escapeHtml(t.heading)}</h1>`,
    paragraph(fill(escapeHtml(t.ask), { email: `<b>${escapeHtml(to)}</b>` })),
    `<div style="margin:28px 0 32px">${button(confirmUrl, t.button)}</div>`,
    paragraph(escapeHtml(t.until), 'mute', 15),
    `<div class="pc-rule" style="margin:28px 0 0;padding:20px 0 0;border-top:1px solid ${light.rule}">`,
    smallPrint(escapeHtml(t.fallback)),
    smallPrint(`<span style="word-break:break-all">${link(confirmUrl, confirmUrl)}</span>`),
    '</div>',
  ].join('\n');
  const footer = [
    smallPrint(escapeHtml(t.why)),
    smallPrint(link(`${siteUrl(confirmUrl, lang, '/privacy')}#newsletter`, t.privacy)),
  ].join('\n');
  const text = [t.heading, fill(t.ask, { email: to }), confirmUrl, t.until, textSignature(lang), t.why].join(
    '\n\n',
  );
  return {
    subject: t.subject,
    text: `${text}\n`,
    html: emailShell({
      lang,
      origin: new URL(confirmUrl).origin,
      title: t.subject,
      preheader: t.preheader,
      home: siteUrl(confirmUrl, lang, '/precrease'),
      body,
      footer,
    }),
  };
};
