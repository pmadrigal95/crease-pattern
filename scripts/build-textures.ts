// Generates the identity surfaces in public/textures/: seamless SVG tiles the home hero uses as a
// CSS mask, one per visual identity (design debt fix 4), and the raster paper tiles laid under the
// site's paper objects (doc 43, src/styles/materials.css). Each generator is seeded, so the same
// code writes the same files; run `node scripts/build-textures.ts` after changing one and commit
// the result. The paper tiles are encoded to WebP by the Chromium Playwright already installs, so
// no image library is needed.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { basaltTile } from './textures/basalt.ts';
import { contourTile } from './textures/contours.ts';
import { paperTiles } from './textures/paper.ts';
import { washiTile } from './textures/washi.ts';

const out = join(import.meta.dirname, '..', 'public', 'textures');
mkdirSync(out, { recursive: true });

const tiles: [file: string, build: () => { svg: string; note: string }][] = [
  ['contours.svg', contourTile],
  ['basalt.svg', basaltTile],
  ['washi.svg', washiTile],
];
for (const [file, build] of tiles) {
  const { svg, note } = build();
  writeFileSync(join(out, file), svg);
  console.log(`texture: ${file}, ${note}, ${(svg.length / 1024).toFixed(1)} KB`);
}

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { file, size, rgba } of paperTiles()) {
  const base64 = await page.evaluate(
    ([bytes, size]) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const data = Uint8ClampedArray.from(atob(bytes), (c) => c.charCodeAt(0));
      canvas.getContext('2d')!.putImageData(new ImageData(data, size, size), 0, 0);
      return canvas.toDataURL('image/webp', 0.6).split(',')[1] ?? '';
    },
    [Buffer.from(rgba).toString('base64'), size] as const,
  );
  const webp = Buffer.from(base64, 'base64');
  writeFileSync(join(out, file), webp);
  console.log(`texture: ${file}, ${size} px, ${(webp.length / 1024).toFixed(1)} KB`);
}
await browser.close();
