/**
 * The page's inspectable parts, as the Inspector lists them: every element with a `data-inspect`
 * id, how deep it sits among the others, its name, and what the manifest knows about its file
 * (scripts/build-inspector-manifest.ts).
 */
import { ref } from 'vue';
import type { Manifest } from './InspectorPanel.vue';

export const usePageParts = (manifest: Manifest) => {
  const elements = ref<HTMLElement[]>([]);
  /** Collects the parts; called once the panel is up. */
  const collect = () => {
    elements.value = [...document.querySelectorAll<HTMLElement>('[data-inspect]')];
  };
  const idOf = (el: Element | null) => el?.getAttribute('data-inspect') ?? '';
  /** How many inspectable parts hold this one: the layer list draws it as a tree. */
  const depthOf = (el: Element) => {
    let depth = 0;
    for (
      let p = el.parentElement?.closest('[data-inspect]');
      p;
      p = p.parentElement?.closest('[data-inspect]')
    )
      depth++;
    return depth;
  };
  /** "Masthead", "home · hero": a part's id as the list shows it. */
  const label = (id: string) => id.replace('#', ' · ');
  /** The part's file and facts, or nothing for an element the manifest doesn't know. */
  const part = (el: Element | null) => {
    const id = idOf(el);
    const file = manifest.parts[id];
    const facts = file ? manifest.files[file] : undefined;
    return file && facts
      ? { id, file, kind: file.startsWith('src/pages/') ? 'section' : 'component', ...facts }
      : undefined;
  };
  return { elements, collect, idOf, depthOf, label, part };
};
