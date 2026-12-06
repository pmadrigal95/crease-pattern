/**
 * The figure that signs each paper of "Choose your paper", drawn from the origami sprite
 * (src/lib/origami/sprite.ts): Contour lines has a blue morpho by day and a red-eyed tree frog by
 * night (marks.ts, modelFor), shown by origami.css's .o-day and .o-night.
 */
import type { VisualDirection } from '../../config/visual-direction';
import type { ModelId } from '../../lib/origami/models';

interface Figure {
  model: ModelId;
  /** The class that shows it only by day or only at night; none when it signs at any hour. */
  hour: '' | 'o-day' | 'o-night';
}

export const figuresOf: Record<VisualDirection, readonly Figure[]> = {
  'contour-lines': [
    { model: 'morpho', hour: 'o-day' },
    { model: 'frog', hour: 'o-night' },
  ],
  'basalt-glacier': [{ model: 'fox', hour: '' }],
  'washi-asagi': [{ model: 'crane', hour: '' }],
};
