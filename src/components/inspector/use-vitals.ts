/**
 * The Inspector's Performance section: this visit's Web Vitals, watched while the panel is open,
 * and the JavaScript the page loaded before the panel, each written in the page's language and
 * judged against Google's "good" thresholds (measure.ts).
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { GOOD, observeVitals, scriptBytes, type Vitals } from './measure';
import { formatKb, formatMs, formatScore } from '../../lib/format';
import type { Lang } from '../../i18n/config';

export const useVitals = (lang: Lang, openedAt: number) => {
  const vitals = ref<Vitals>({ lcp: null, cls: 0, inp: null });
  let stop = () => {};
  onMounted(() => (stop = observeVitals((v) => (vitals.value = v))));
  onBeforeUnmount(() => stop());

  const ms = (v: number | null) => (v === null ? null : formatMs(v, lang));
  const metrics = computed(() => [
    {
      name: 'LCP',
      value: ms(vitals.value.lcp),
      good: vitals.value.lcp !== null && vitals.value.lcp <= GOOD.lcp,
    },
    { name: 'CLS', value: formatScore(vitals.value.cls, lang), good: vitals.value.cls <= GOOD.cls },
    {
      name: 'INP',
      value: ms(vitals.value.inp),
      good: vitals.value.inp !== null && vitals.value.inp <= GOOD.inp,
    },
  ]);
  /** The page's own JavaScript, before the Inspector: "12.4 KB". */
  const scripts = formatKb(scriptBytes(openedAt) / 1024, lang);
  return { metrics, scripts };
};
