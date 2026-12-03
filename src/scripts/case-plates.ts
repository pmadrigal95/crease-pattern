/**
 * A case study's plates (src/pages/[...locale]/work/[slug].astro), three progressive touches:
 * each plate unfolds as it comes into view, the local index marks the plate being read, and
 * reading a note points at its part of the diagram (case-figure.css). Without it the plates are
 * already open and the index still links to each.
 */
import { followReading } from '../lib/reading-spy';

/** Plates unfold as a fifth of them comes into view; with reduced motion they're simply open. */
const unfoldInView = (plates: HTMLElement, sheets: HTMLElement[]) => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  plates.classList.add('will-unfold');
  const unfold = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('unfolded');
        unfold.unobserve(e.target);
      }),
    { threshold: 0.2 },
  );
  sheets.forEach((s) => unfold.observe(s));
};

/** The index marks the plate whose top is past 45% of the view; above the first, none. */
const markReading = (sheets: HTMLElement[], links: HTMLAnchorElement[]) =>
  followReading(sheets, 0.45, (i) =>
    links.forEach((a) => {
      if (i >= 0 && a.hash === `#${sheets[i]?.id ?? ''}`) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    }),
  );

/** Pointing at a note lights its step in the plate's diagram. */
const pointNotes = (plates: HTMLElement) => {
  for (const note of plates.querySelectorAll<HTMLElement>('[data-step]')) {
    const plate = note.closest<HTMLElement>('[data-plate]');
    if (!plate) continue;
    note.addEventListener('pointerenter', () => (plate.dataset.focus = note.dataset.step ?? ''));
    note.addEventListener('pointerleave', () => delete plate.dataset.focus);
  }
};

export const initCasePlates = (): void => {
  const plates = document.querySelector<HTMLElement>('[data-plates]');
  if (!plates) return;
  const sheets = [...plates.querySelectorAll<HTMLElement>('[data-plate]')];
  unfoldInView(plates, sheets);
  markReading(sheets, [...document.querySelectorAll<HTMLAnchorElement>('[data-toc] a')]);
  pointNotes(plates);
};
