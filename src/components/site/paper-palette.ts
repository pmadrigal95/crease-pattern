/**
 * Each identity's colours for "Choose your paper", light and dark, read from the design tokens at
 * build time: the invitation's fanned papers (PaperInvite.astro) and the scene's sheets
 * (PaperScene.astro, painted from paper-scene.ts) show the same paper.
 */
import tokens from '../../generated/tokens.json';
import { mixOklab } from '../../../scripts/oklab';
import type { VisualDirection } from '../../config/visual-direction';
import type { PaperColors } from './paper-colors';

export const paletteOf = (id: VisualDirection, theme: 'light' | 'dark'): PaperColors => {
  const c = tokens.directions[id][theme];
  return {
    bg: c.bg,
    surface: c.surface,
    ink: c.ink,
    rule: c.rule,
    accent: c.accent,
    accentUi: c['accent-ui'],
    paper: theme === 'light' ? c.surface : mixOklab(c.ink, c.surface, 0.9),
    dark: theme === 'light' ? c.ink : c.bg,
  };
};
