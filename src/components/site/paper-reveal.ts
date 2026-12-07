/**
 * The reveal of "Choose your paper" (paper-scene.ts): the chosen sheet comes to the middle of the
 * screen, and paper is thrown from its figure. Everything stays inside the screen, whatever its
 * size: on a phone the sheet leaves the scrolling row that would clip it, and it grows only as far
 * as the screen allows.
 */

/** Where the chosen sheet's centre comes to rest, its largest growth, and how much of the screen it
 * may fill. */
const STAGE = { height: 0.44, grow: 1.7, fill: { width: 0.86, height: 0.56 } };
/** How many pieces are thrown, and how far: to this share of the screen's height, short of its edge. */
const CONFETTI = { pieces: 18, reach: 0.4, margin: 12 };

/** Paper triangles thrown from the chosen figure, as far as the screen allows once it has grown. */
export const confetti = (slot: HTMLElement, grow: number) => {
  const reach = (Math.min(innerWidth / 2, innerHeight * CONFETTI.reach) - CONFETTI.margin) / grow;
  const burst = document.createElement('span');
  burst.className = 'burst';
  for (let k = 0; k < CONFETTI.pieces; k++) {
    const piece = document.createElement('i');
    piece.style.setProperty('--a', `${(k * 360) / CONFETTI.pieces + (k % 3) * 7}deg`);
    piece.style.setProperty('--r', `${-reach * (0.6 + (k % 4) * 0.13)}px`);
    piece.style.setProperty('--s', `${0.6 + (k % 3) * 0.3}`);
    burst.append(piece);
  }
  slot.append(burst);
};

/**
 * Takes the chosen sheet out of its row to the middle of the screen: fixed where it stood, with a
 * spacer in its place, then moved and grown to fit. Returns how much it grew.
 */
export const bringForward = (slot: HTMLElement) => {
  const box = slot.getBoundingClientRect();
  const spacer = document.createElement('span');
  spacer.className = 'spacer';
  spacer.setAttribute('aria-hidden', 'true');
  spacer.style.setProperty('width', `${box.width}px`);
  spacer.style.setProperty('height', `${box.height}px`);
  slot.before(spacer);
  for (const [name, value] of Object.entries({
    left: box.left,
    top: box.top,
    width: box.width,
    height: box.height,
  }))
    slot.style.setProperty(name, `${value}px`);
  slot.classList.add('chosen');
  // The fixed box is in place before it moves, so the move is a transition.
  void slot.getBoundingClientRect();
  const grow = Math.min(
    STAGE.grow,
    (innerWidth * STAGE.fill.width) / box.width,
    (innerHeight * STAGE.fill.height) / box.height,
  );
  const dx = innerWidth / 2 - (box.left + box.width / 2);
  const dy = innerHeight * STAGE.height - (box.top + box.height / 2);
  slot.style.setProperty('translate', `${dx}px ${dy}px`);
  slot.style.setProperty('scale', String(grow));
  return grow;
};
