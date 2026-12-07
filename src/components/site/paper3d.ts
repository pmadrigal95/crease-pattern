/**
 * The "Choose your paper" sheets in 3D (paper-scene.ts): each identity's figure lies open as its
 * crease pattern, seen from above on its paper, and folds up into the figure while it is looked at,
 * turning to its best view as the camera comes down to eye level. The same geometry and drawing as
 * the hero's figure (origami-figure3d.ts), one small view per sheet, drawn only while the scene is
 * open.
 */
import { PerspectiveCamera, Scene, Vector3, WebGLRenderer, type Mesh } from 'three';
import { makeFigure, type Figure } from '../inspector/origami-figure3d';
import { modelFor, VIEWS } from '../../lib/origami/marks';
import { isDark } from '../../lib/theme';
import type { VisualDirection } from '../../config/visual-direction';
import { cssColor } from '../three/stage';

interface Sheet {
  id: VisualDirection;
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  figure: Figure;
  u: number;
  target: number;
  scale: number;
  spin: number;
}
export interface Folds {
  /** Folds sheet i, opens the others; -1 opens all. */
  look(i: number): void;
  /** One full turn of sheet i, to show the chosen figure off. */
  spin(i: number): void;
  dispose(): void;
}

/** How far the camera rises over an open sheet, and its distance. */
const CAMERA = { low: 0.42, rise: 1.1, distance: 6.4, fov: 28 };
/** The share of the way left that the fold and the size cover each frame. */
const EASE = { fold: 0.07, size: 0.12 };
/** The figure's size against its paper: open it fills it, folded it stands this much larger. */
const FIT = { open: 0.98, folded: 0.27 };
/** The figures' idle life: a slow sway about their axis, and a bob while folded (radians, units). */
const SWAY = { periodMs: 1600, phase: 1.3, angle: 0.18 };
const BOB = { periodMs: 900, height: 0.04 };
/** One full turn of the chosen figure, as long as the paper's burst (paper-scene.ts, BEAT.burst). */
const SPIN_MS = 1100;

/** The figure in its identity's colours, read from its sheet (data-palette, tokens.css). */
const figureFor = (id: VisualDirection, slot: HTMLElement) => {
  const figure = makeFigure(modelFor(id, isDark()));
  figure.paint((name) => cssColor(name, slot));
  figure.setFlat(1);
  return figure;
};

export const mountFolds = (
  slots: HTMLElement[],
  papers: { id: VisualDirection }[],
  calm: () => boolean,
): Folds => {
  const sheets: Sheet[] = slots.map((slot, i) => {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    slot.querySelector('.stage')!.append(canvas);
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new Scene();
    const figure = figureFor(papers[i]!.id, slot);
    scene.add(figure.group);
    const camera = new PerspectiveCamera(CAMERA.fov, 1, 0.1, 50);
    return { id: papers[i]!.id, renderer, scene, camera, figure, u: 1, target: 1, scale: 1, spin: 0 };
  });

  const resize = () =>
    sheets.forEach((s) => {
      const { width, height } = s.renderer.domElement.getBoundingClientRect();
      s.renderer.setSize(width, height, false);
      s.camera.aspect = width / Math.max(height, 1);
      s.camera.updateProjectionMatrix();
    });
  const sized = new ResizeObserver(resize);
  sized.observe(slots[0]!.parentElement!);

  const centre = new Vector3();
  const draw = (s: Sheet, i: number, now: number) => {
    const still = calm();
    s.u = still || Math.abs(s.target - s.u) < 0.001 ? s.target : s.u + (s.target - s.u) * EASE.fold;
    s.figure.pose(s.u);
    const sphere = (s.figure.group.children[0] as Mesh).geometry.boundingSphere!;
    // Open, the pattern stays on its paper; folded, the figure stands a little larger.
    const fit = (FIT.open + FIT.folded * (1 - s.u)) / sphere.radius;
    s.scale = still ? fit : s.scale + (fit - s.scale) * EASE.size;
    s.figure.group.scale.setScalar(s.scale);
    s.figure.group.position.copy(centre.copy(sphere.center).multiplyScalar(-s.scale));
    const sway = still ? 0 : Math.sin(now / SWAY.periodMs + i * SWAY.phase) * SWAY.angle;
    s.figure.group.rotation.y = VIEWS[modelFor(s.id, isDark())].yaw * (1 - s.u) + sway + s.spin;
    if (!still) s.figure.group.position.y += Math.sin(now / BOB.periodMs + i) * BOB.height * (1 - s.u);
    const elevation = CAMERA.low + CAMERA.rise * s.u;
    s.camera.position.set(0, Math.sin(elevation) * CAMERA.distance, Math.cos(elevation) * CAMERA.distance);
    s.camera.lookAt(0, 0, 0);
    s.renderer.render(s.scene, s.camera);
  };
  let frame = 0;
  const loop = (now: number) => {
    sheets.forEach((s, i) => draw(s, i, now));
    frame = requestAnimationFrame(loop);
  };
  resize();
  frame = requestAnimationFrame(loop);

  return {
    look(i) {
      sheets.forEach((s, j) => (s.target = j === i ? 0 : 1));
    },
    spin(i) {
      const s = sheets[i];
      if (!s || calm()) return;
      const start = performance.now();
      const turn = (now: number) => {
        const k = Math.min(1, (now - start) / SPIN_MS);
        s.spin = Math.PI * 2 * (1 - (1 - k) ** 3);
        if (k < 1) requestAnimationFrame(turn);
      };
      requestAnimationFrame(turn);
    },
    dispose() {
      cancelAnimationFrame(frame);
      sized.disconnect();
      sheets.forEach((s) => {
        s.figure.dispose();
        s.renderer.dispose();
      });
    },
  };
};
