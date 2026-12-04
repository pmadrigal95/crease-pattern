/**
 * A requestAnimationFrame loop that runs only while something moves: `frame(now)` advances
 * everything and draws one frame, returning true while anything still moves; `wake()` starts it
 * again. At rest nothing runs, so a still scene costs nothing. Every 3D scene and the hero's pointer
 * effects draw through it.
 *
 * `now` is performance.now(), the clock the scenes' tweens start on (a frame's own timestamp can
 * run on another time base).
 */
export const frameLoop = (frame: (now: number) => boolean) => {
  let running = false;
  let handle = 0;
  const tick = () => {
    if (!running) return;
    if (frame(performance.now())) handle = requestAnimationFrame(tick);
    else running = false;
  };
  return {
    wake: () => {
      if (running) return;
      running = true;
      handle = requestAnimationFrame(tick);
    },
    stop: () => {
      running = false;
      cancelAnimationFrame(handle);
    },
  };
};

export type FrameLoop = ReturnType<typeof frameLoop>;
