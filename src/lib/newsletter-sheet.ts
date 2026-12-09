// The newsletter sheet (NewsletterSheet.astro): posts the form's own fields and answers in the
// status line. When the address is taken, the sheet folds into an envelope and leaves, then
// "check your inbox" takes its place, focused, so a screen reader hears it.
import { fill } from '../i18n/template';

type Outcome = 'address' | 'busy' | 'network';

interface Strings {
  sending: string;
  sent: string;
  errors: Record<Outcome, string>;
}

/** What the Worker's status means for the reader: a bad address, too many tries, or anything else. */
const OUTCOMES: Partial<Record<number, Outcome>> = { 400: 'address', 429: 'busy' };
const outcomeOf = (status: number): Outcome => OUTCOMES[status] ?? 'network';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const fieldsOf = (form: HTMLFormElement) =>
  [...new FormData(form)].filter((entry): entry is [string, string] => typeof entry[1] === 'string');

const initSheet = (root: HTMLElement) => {
  const strings = JSON.parse(root.dataset.strings ?? '{}') as Strings;
  const form = root.querySelector('form');
  const sheet = root.querySelector<HTMLElement>('.sheet');
  const status = root.querySelector<HTMLElement>('.status');
  const button = root.querySelector<HTMLButtonElement>('button[type="submit"]');
  const email = root.querySelector<HTMLInputElement>('input[type="email"]');
  const sent = root.querySelector<HTMLElement>('.sent');
  const sentText = root.querySelector<HTMLElement>('.sent-text');
  if (!form || !sheet || !status || !button || !email || !sent || !sentText) return;

  const say = (text: string, state?: 'busy' | 'error') => {
    status.textContent = text;
    if (state) root.dataset.state = state;
    else delete root.dataset.state;
  };
  const showSent = () => {
    sheet.hidden = true;
    sent.hidden = false;
    sent.focus();
  };
  const fold = (address: string) => {
    sentText.textContent = fill(strings.sent, { email: address });
    root.dataset.state = 'sent';
    if (reducedMotion()) return showSent();
    sheet.addEventListener('animationend', (event) => {
      if (event.animationName === 'newsletter-leave') showSent();
    });
  };

  // Typing again clears a refused address, and the line that said so.
  email.addEventListener('input', () => {
    if (email.getAttribute('aria-invalid') !== 'true') return;
    email.setAttribute('aria-invalid', 'false');
    say('');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    say(strings.sending, 'busy');
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new URLSearchParams(fieldsOf(form)),
      });
      if (response.status === 202) return fold(email.value.trim());
      const outcome = outcomeOf(response.status);
      say(strings.errors[outcome], 'error');
      // The address itself was refused: the field says so, and focus returns to it to fix.
      if (outcome === 'address') {
        email.setAttribute('aria-invalid', 'true');
        email.focus();
      }
    } catch {
      say(strings.errors.network, 'error');
    }
    button.disabled = false;
  });
};

export const initNewsletterSheets = () => {
  for (const root of document.querySelectorAll<HTMLElement>('[data-newsletter]')) initSheet(root);
};
