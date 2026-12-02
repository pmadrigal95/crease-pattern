/**
 * Which part of a page is being read: the last of `targets` whose top has scrolled past `line` (a
 * fraction of the view's height, from its top), or -1 while the first is still below it. Past the
 * last target, the last stays read.
 *
 * Used by a case study's plates (work/[slug].astro) and the colophon's plan; a post's contents
 * (PostToc.astro) spell the same observer out, to stay within the post's budget. No scroll listener and no layout reads: an IntersectionObserver whose root is
 * everything above the line (reaching far above the view, as BaseLayout's reveal does) reports a
 * target as intersecting exactly while its top is above the line, so every crossing is an event,
 * even a jump.
 */

/** Pure: the last index marked as passed, or -1. */
export const readingIndex = (passed: readonly boolean[]): number => passed.lastIndexOf(true);

/** Calls `onRead(index)` once the observer first reports, and whenever the part read changes. */
export const followReading = (
  targets: readonly Element[],
  line: number,
  onRead: (index: number) => void,
): (() => void) => {
  const passed = targets.map(() => false);
  let last: number | undefined;
  const watch = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) passed[targets.indexOf(entry.target)] = entry.isIntersecting;
      const index = readingIndex(passed);
      if (index === last) return;
      last = index;
      onRead(index);
    },
    { rootMargin: `100000px 0px -${Math.round((1 - line) * 1000) / 10}% 0px` },
  );
  for (const el of targets) watch.observe(el);
  return () => watch.disconnect();
};
