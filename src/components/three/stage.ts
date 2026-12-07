/**
 * What every three.js scene on the site shares (the hero's figure, src/components/inspector/
 * scene3d.ts; the Work star, src/components/site/work3d.ts; the changelog's relief,
 * src/components/site/changelog3d.ts): the canvas, a renderer set up the same way, the page's
 * colours, and a camera that follows its stage's size. Each scene keeps its own models, lights
 * and choreography.
 */
import { Color, SRGBColorSpace, WebGLRenderer, type PerspectiveCamera } from 'three';

/**
 * A colour token (`--color-ink`) as a three.js colour, the page's or, given `from`, as that element
 * wears it (a [data-palette] sheet of "Choose your paper"); grey if it has none.
 */
export const cssColor = (name: string, from: Element = document.documentElement): Color =>
  new Color(getComputedStyle(from).getPropertyValue(name).trim() || '#888');

/** A hidden canvas laid over `stage`, fading in over `fadeMs` once a scene sets its opacity to 1. */
export const overlayCanvas = (stage: HTMLElement, fadeMs: number): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  // CSSOM, which the Content Security Policy allows; no inline style attribute.
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    opacity: '0',
    transition: `opacity ${fadeMs}ms ease-out`,
  });
  stage.append(canvas);
  return canvas;
};

/**
 * Device pixels per CSS pixel, at most: sharp on a laptop, never the full cost of a 3× phone or a 4K
 * monitor. The Work star draws thin creases at a small size and keeps 2.
 */
export const MAX_PIXEL_RATIO = { scene: 1.75, fineLines: 2 } as const;

/** A transparent, antialiased, low-power renderer in sRGB, on `canvas` or its own. */
export const createRenderer = (maxPixelRatio: number, canvas?: HTMLCanvasElement): WebGLRenderer => {
  const renderer = new WebGLRenderer({
    ...(canvas ? { canvas } : {}),
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, maxPixelRatio));
  renderer.outputColorSpace = SRGBColorSpace;
  return renderer;
};

/**
 * Keeps the renderer and the camera at `stage`'s size, now and whenever it changes, then calls
 * `resized` (to draw a frame). Returns the function that stops following it.
 */
export const followSize = (
  stage: HTMLElement,
  view: { renderer: WebGLRenderer; camera: PerspectiveCamera },
  resized: () => void,
): (() => void) => {
  const resize = () => {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    view.renderer.setSize(width, height, false);
    view.camera.aspect = width / height;
    view.camera.updateProjectionMatrix();
    resized();
  };
  const watch = new ResizeObserver(resize);
  watch.observe(stage);
  resize();
  return () => watch.disconnect();
};

/** Frees the GPU: the renderer, its context, and the canvas. */
export const releaseRenderer = (renderer: WebGLRenderer): void => {
  renderer.dispose();
  renderer.forceContextLoss();
  renderer.domElement.remove();
};
