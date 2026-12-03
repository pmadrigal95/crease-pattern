/**
 * A figure the visitor can spin by dragging (the Work star, src/components/site/work3d.ts): the
 * drag sets a speed, the speed decays, and once the spin has died down the figure eases back to
 * its pose. Pure: one frame's step, so it can be tested without a renderer.
 */
export interface Turn {
  /** Radians away from the pose. */
  yaw: number;
  pitch: number;
  /** Radians per frame. */
  vYaw: number;
  vPitch: number;
  /** A pointer holds the figure. */
  held: boolean;
  /** Where the pointer last was (px). */
  x: number;
  y: number;
  /** When the pointer let go (ms, performance.now()). */
  letGo: number;
}

/** How much speed is left after each frame. */
const DRAG = 0.94;
/** How much of the way back to the pose remains after each frame, once it eases back. */
const RETURN = 0.97;
/** The spin counts as over below this speed... */
const STILL_SPEED = 0.002;
/** ...and the figure waits this long after a let go before easing back. */
const RETURN_AFTER_MS = 1600;
/** Tipped no further than this, either way. */
const MAX_PITCH = 0.7;

export const restingTurn = (): Turn => ({
  yaw: 0,
  pitch: 0,
  vYaw: 0,
  vPitch: 0,
  held: false,
  x: 0,
  y: 0,
  letGo: 0,
});

/** Advances `turn` one frame at `now`; returns whether it still moves. */
export const stepTurn = (turn: Turn, now: number): boolean => {
  if (!turn.held) {
    turn.yaw += turn.vYaw;
    turn.pitch += turn.vPitch;
    turn.vYaw *= DRAG;
    turn.vPitch *= DRAG;
    if (Math.abs(turn.vYaw) + Math.abs(turn.vPitch) < STILL_SPEED && now - turn.letGo > RETURN_AFTER_MS) {
      turn.yaw *= RETURN;
      turn.pitch *= RETURN;
    }
  }
  turn.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, turn.pitch));
  return (
    turn.held ||
    Math.abs(turn.vYaw) + Math.abs(turn.vPitch) + Math.abs(turn.yaw) + Math.abs(turn.pitch) > 0.001
  );
};

/** A drag from the last pointer position to (x, y) sets the speed and turns the figure that far. */
export const dragTurn = (turn: Turn, x: number, y: number): void => {
  turn.vYaw = (x - turn.x) * 0.008;
  turn.vPitch = (y - turn.y) * 0.008;
  turn.yaw += turn.vYaw;
  turn.pitch += turn.vPitch;
  turn.x = x;
  turn.y = y;
};
