<script setup lang="ts">
/**
 * The Inspector panel (decision 44, M2a). Lists the page's inspectable parts, shows where the
 * pinned one comes from (file, last change, tokens), measures its text contrast, and reports the
 * page's accessibility outline and this visit's Web Vitals. Non-modal: the page stays readable.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { accessibilityOutline, lowestTextContrast } from './measure';
import { useVitals } from './use-vitals';
import { usePageParts } from './use-page-parts';
import { usePhoneSheet } from './use-phone-sheet';
import { explode, layersEnabled, markCurrent } from './layers';
import { useViews } from './use-views';
import InspectorViews from './InspectorViews.vue';
import InspectorIdentity from './InspectorIdentity.vue';
import { fill } from '../../i18n/template';
import { formatBox, formatDecimal } from '../../lib/format';
import { langOf } from '../../i18n/routing';
import { requiredRatio } from '../../lib/contrast';
import type { Copy } from '../../i18n/dictionary';

/** The panel's strings in the page's language, from the Inspect button (Masthead.astro). */
export type InspectorStrings = Copy['inspector'] & { identities: Copy['identities'] };

/** Built by scripts/build-inspector-manifest.ts: facts per file, and each part's file. */
export interface Manifest {
  repository: string;
  commit: string;
  files: Record<
    string,
    {
      tokens: string[];
      lines?: number;
      lastChange: { commit: string; date: string; subject: string } | null;
    }
  >;
  parts: Record<string, string>;
  identities: { tokenCount: number; swatches: Record<string, { light: string[]; dark: string[] }> };
}

const props = defineProps<{ manifest: Manifest; openedAt: number; strings: InspectorStrings }>();
const t = props.strings;
/** The page's language: the panel's numbers read the way its words do. */
const lang = langOf(document.documentElement.lang);
const emit = defineEmits<{ close: [] }>();
// The walkthrough points at the page itself, so the panel steps aside first.
const walk = () => {
  emit('close');
  void import('../site/walkthrough').then((m) => m.startWalkthrough());
};

const { elements, collect, idOf, depthOf, label, part } = usePageParts(props.manifest);
const { metrics, scripts } = useVitals(lang, props.openedAt);
const pinned = ref<HTMLElement | null>(null);
const hovered = ref<HTMLElement | null>(null);
const outline = ref(accessibilityOutline());
const announce = ref('');
const firstRun = ref(true);
const box = ref<DOMRect | null>(null);
// The 3D layer view (M2b); phones and reduced motion keep the flat outline.
const threeD = layersEnabled();
const heading = ref<HTMLElement | null>(null);
const layerButtons = ref<HTMLButtonElement[]>([]);

// Phones: a bottom sheet with two heights (use-phone-sheet.ts).
const { tall, toggleSheet, bringIntoView } = usePhoneSheet();
const current = computed(() => hovered.value ?? pinned.value);
const details = computed(() => {
  const el = current.value;
  const p = part(el);
  if (!el || !p) return null;
  const rect = el.getBoundingClientRect();
  const contrast = lowestTextContrast(el);
  const root = getComputedStyle(document.documentElement);
  return {
    ...p,
    size: formatBox(rect.width, rect.height, lang),
    source: `${props.manifest.repository}/blob/${props.manifest.commit || 'main'}/${p.file}`,
    contrast,
    contrastPasses: contrast ? contrast.ratio >= requiredRatio(contrast.large) : true,
    tokens: p.tokens.map((name) => ({
      name,
      value: root.getPropertyValue(`--${name}`).trim(),
      color: name.startsWith('color-'),
    })),
  };
});

const place = () => {
  if (threeD) markCurrent(elements.value, current.value);
  else box.value = current.value ? current.value.getBoundingClientRect() : null;
};

const pin = (el: HTMLElement, focusList = false) => {
  pinned.value = el;
  firstRun.value = false;
  announce.value = fill(t.selectedAnnouncement, { name: label(idOf(el)) });
  // Folded, the page doesn't scroll: the camera brings the part's section to the front instead.
  if (!bringForward(el)) bringIntoView(el);
  if (focusList) layerButtons.value[elements.value.indexOf(el)]?.focus();
  requestAnimationFrame(place);
};

const onListKey = (e: KeyboardEvent, index: number) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  const edge = { Home: 0, End: elements.value.length - 1 }[e.key];
  if (step === undefined && edge === undefined) return;
  e.preventDefault();
  const next = edge ?? (index + (step ?? 0) + elements.value.length) % elements.value.length;
  layerButtons.value[next]?.focus();
  hovered.value = elements.value[next] ?? null;
  place();
};

// Inspect mode on the page itself: hovering previews a part, clicking pins it.
const onPointerOver = (e: PointerEvent) => {
  const el = (e.target as Element).closest<HTMLElement>('[data-inspect]');
  if (el && !el.closest('#pm-inspector')) {
    hovered.value = el;
    place();
  }
};
const onClick = (e: MouseEvent) => {
  const el = (e.target as Element).closest<HTMLElement>('[data-inspect]');
  if (!el || el.closest('#pm-inspector')) return;
  e.preventDefault();
  e.stopPropagation();
  hovered.value = null;
  pin(el);
};
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') emit('close');
};

// ---------- Views: the layers, the folded page, its crease pattern; and the tour ----------
const { view, touring, chooseView, tour, downloadPattern, bringForward, close } = useViews({
  layers: {
    on: () => (settle = explode(elements.value)),
    off: () => {
      settle();
      settle = () => {};
    },
  },
  hooks: {
    name: (el) => label(idOf(el)),
    facts: (el) => {
      const p = part(el);
      return { lines: p?.lines, tokens: p?.tokens.length ?? 0, date: p?.lastChange?.date };
    },
    onHover: (el) => {
      hovered.value = el;
      place();
    },
    onPick: (el) => pin(el),
  },
  t,
  pin: (el) => pin(el),
  title: () => `${document.title} · ${t.views.pattern}`,
});

let settle = () => {};
// The page itself, while the panel is open: one signal ends every listener on it.
const listening = new AbortController();
onMounted(async () => {
  collect();
  const { signal } = listening;
  document.addEventListener('pointerover', onPointerOver, { signal });
  document.addEventListener('click', onClick, { capture: true, signal });
  document.addEventListener('keydown', onKey, { signal });
  addEventListener('scroll', place, { passive: true, signal });
  addEventListener('resize', place, { signal });
  if (threeD) settle = explode(elements.value);
  await nextTick();
  heading.value?.focus();
});
onBeforeUnmount(() => {
  close();
  settle();
  listening.abort();
});
</script>

<template>
  <!-- Prefixed: a page's own anchors are content (a case plate is #inspector), so the panel's id must not be one of them. -->
  <aside id="pm-inspector" :aria-label="t.title">
    <div class="inspector-panel">
      <button
        type="button"
        class="grab"
        :aria-label="tall ? t.sheetShrink : t.sheetExpand"
        :aria-expanded="tall"
        @click="toggleSheet"
      ></button>
      <header class="top">
        <h2 ref="heading" tabindex="-1">{{ t.title }}</h2>
        <div class="top-actions">
          <button type="button" class="help" :aria-label="t.walkthrough" :title="t.walkthrough" @click="walk">
            ?
          </button>
          <button type="button" class="close" :aria-label="t.close" @click="emit('close')">×</button>
        </div>
      </header>
      <!-- First use: how the panel works, and the walkthrough for anyone new to inspecting. -->
      <div v-if="firstRun" class="intro">
        <p class="intro-pointer">{{ t.intro }}</p>
        <p class="intro-touch">{{ t.introTouch }}</p>
        <button type="button" class="intro-walk" @click="walk">
          {{ t.walkthroughInvite }} <span aria-hidden="true">→</span>
        </button>
      </div>
      <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>

      <InspectorIdentity :t="t" :identities="manifest.identities" />

      <InspectorViews
        v-if="threeD"
        :t="t"
        :view="view"
        :touring="touring"
        @choose="chooseView"
        @tour="tour"
        @download="downloadPattern"
      />

      <section aria-labelledby="inspector-layers">
        <h3 id="inspector-layers">{{ t.layers }}</h3>
        <ul class="layers">
          <li v-for="(el, i) in elements" :key="idOf(el)" :style="{ '--d': depthOf(el) }">
            <button
              :ref="(b) => (layerButtons[i] = b as HTMLButtonElement)"
              type="button"
              :aria-pressed="pinned === el"
              :tabindex="(pinned ? pinned === el : i === 0) ? 0 : -1"
              @click="pin(el)"
              @keydown="onListKey($event, i)"
              @focus="
                hovered = el;
                place();
              "
              @blur="
                hovered = null;
                place();
              "
            >
              {{ label(idOf(el)) }}
            </button>
          </li>
        </ul>
      </section>

      <section aria-labelledby="inspector-selected">
        <h3 id="inspector-selected">{{ t.selected }}</h3>
        <p v-if="!details" class="muted">{{ t.nothingSelected }}</p>
        <dl v-else class="facts">
          <dt>{{ details.kind === 'component' ? t.component : t.section }}</dt>
          <dd>
            <strong>{{ label(details.id) }}</strong>
            · <a :href="details.source" target="_blank" rel="noopener">{{ t.source }}</a>
          </dd>
          <template v-if="details.lastChange">
            <dt>{{ t.lastChange }}</dt>
            <dd>
              <time :datetime="details.lastChange.date">{{ details.lastChange.date }}</time> ·
              {{ details.lastChange.subject }}
            </dd>
          </template>
          <dt>{{ t.size }}</dt>
          <dd>{{ details.size }}</dd>
          <dt>{{ t.contrast }}</dt>
          <dd>
            <template v-if="details.contrast">
              {{
                fill(details.contrastPasses ? t.contrastPass : t.contrastFail, {
                  ratio: formatDecimal(details.contrast.ratio, lang),
                })
              }}
            </template>
            <template v-else>{{ t.noText }}</template>
          </dd>
          <dt>{{ t.tokens }}</dt>
          <dd>
            <ul class="tokens">
              <li v-for="token in details.tokens" :key="token.name">
                <span
                  v-if="token.color"
                  class="swatch"
                  :style="{ background: token.value }"
                  aria-hidden="true"
                ></span>
                <code>--{{ token.name }}</code>
              </li>
            </ul>
          </dd>
        </dl>
      </section>

      <section aria-labelledby="inspector-outline">
        <h3 id="inspector-outline">{{ t.outline }}</h3>
        <h4>{{ t.landmarks }}</h4>
        <ul class="plain">
          <li v-for="(item, i) in outline.landmarks" :key="i">{{ item.label }}</li>
        </ul>
        <h4>{{ t.headings }}</h4>
        <ul class="plain">
          <li v-for="(item, i) in outline.headings" :key="i" :class="`h${item.level}`">
            <span class="level">h{{ item.level }}</span> {{ item.label }}
          </li>
        </ul>
      </section>

      <section aria-labelledby="inspector-metrics">
        <h3 id="inspector-metrics">{{ t.metrics }}</h3>
        <p class="muted">{{ t.metricsNote }}</p>
        <dl class="metrics">
          <div v-for="m in metrics" :key="m.name">
            <dt>{{ m.name }}</dt>
            <dd>
              <template v-if="m.value">{{ m.value }} · {{ m.good ? t.pass : t.fail }}</template>
              <template v-else>{{ t.waiting }}</template>
            </dd>
          </div>
          <div>
            <dt>{{ t.scripts }}</dt>
            <dd>{{ scripts }}</dd>
          </div>
        </dl>
      </section>
    </div>
  </aside>

  <!-- Beside the panel, not in it: inside, the outline would paint over the panel (phones). -->
  <div
    v-if="box"
    class="highlight"
    aria-hidden="true"
    :style="{
      transform: `translate(${box.left}px, ${box.top}px)`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    }"
  >
    <span>{{ label(idOf(current)) }}</span>
  </div>
</template>
