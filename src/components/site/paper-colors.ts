/**
 * The colours each "Choose your paper" sheet wears (PaperScene.astro): its identity's own, light
 * or dark with the page, whatever the page's identity. The sprite drawing (paper-scene.ts) and the
 * 3D figure (paper3d.ts) read the same names, so the two never disagree.
 */
import { isDark } from '../../lib/theme';

export interface PaperColors {
  bg: string;
  surface: string;
  ink: string;
  rule: string;
  accent: string;
  accentUi: string;
  paper: string;
  dark: string;
}
export type PaperPalette = { light: PaperColors; dark: PaperColors };

/** The palette's colours for the page's current theme. */
export const forTheme = (palette: PaperPalette): PaperColors => palette[isDark() ? 'dark' : 'light'];

/** Each colour under the custom property the site's drawings read it from. */
export const cssVars = (c: PaperColors): Record<string, string> => ({
  '--color-bg': c.bg,
  '--color-surface': c.surface,
  '--color-ink': c.ink,
  '--color-rule': c.rule,
  '--color-accent': c.accent,
  '--color-accent-ui': c.accentUi,
  '--origami-paper': c.paper,
  '--origami-dark': c.dark,
});
