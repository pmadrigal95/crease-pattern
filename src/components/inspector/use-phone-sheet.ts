/**
 * The Inspector on a phone: a bottom sheet with two heights, half the screen or most of it, and a
 * page that scrolls a part into the space left above the sheet rather than under it.
 */
import { ref } from 'vue';

const PANEL = 'pm-inspector';

export const usePhoneSheet = () => {
  const phone = matchMedia('(max-width: 720px)');
  const tall = ref(false);
  const toggleSheet = () => {
    tall.value = !tall.value;
    document.getElementById(PANEL)?.toggleAttribute('data-tall', tall.value);
  };
  /** Scrolls a part into view; on phones, into the space above the sheet that covers the bottom. */
  const bringIntoView = (el: HTMLElement) => {
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (!phone.matches) return el.scrollIntoView({ block: 'nearest', behavior });
    const sheet = document.getElementById(PANEL)?.getBoundingClientRect().height ?? 0;
    const rect = el.getBoundingClientRect();
    const free = innerHeight - sheet;
    scrollBy({ top: rect.top - Math.max(16, (free - rect.height) / 2), behavior });
  };
  return { tall, toggleSheet, bringIntoView };
};
