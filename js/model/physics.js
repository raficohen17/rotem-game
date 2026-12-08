/**
 * Lightweight bounded rolling physics for playful balls (`ball` and `yarn_ball`).
 *
 * Velocity (`vx`) is strictly ephemeral and never persisted. It clears once
 * speed drops below `STOP_SPEED`, so `pace.js` returns immediately to 16 FPS.
 * Pure and testable — no DOM, no canvas.
 */

export const ROLLABLE = new Set(['ball', 'yarn_ball']);

const FRICTION = 0.94;
const STOP_SPEED = 4;
const WALL_MARGIN = 48;

export function isRollable(item) {
  return Boolean(item) && ROLLABLE.has(item.item);
}

/** Gives a ball a playful nudge across the floor. */
export function kickBall(item, dir = 1, speed = 340) {
  if (!isRollable(item)) return false;
  item.vx = (dir >= 0 ? 1 : -1) * speed;
  return true;
}

/**
 * Advances all rolling balls in a room by `dt` seconds.
 * @returns {boolean} true if any ball moved this frame
 */
export function stepBalls(items, dt, roomWidth = 1200) {
  let moved = false;
  const decay = Math.pow(FRICTION, Math.max(0.1, dt * 60));

  for (const item of items ?? []) {
    if (!isRollable(item) || !Number.isFinite(item.vx)) continue;
    item.x += item.vx * dt;
    item.vx *= decay;

    if (item.x < WALL_MARGIN) {
      item.x = WALL_MARGIN;
      item.vx = Math.abs(item.vx) * 0.72;
    } else if (item.x > roomWidth - WALL_MARGIN) {
      item.x = roomWidth - WALL_MARGIN;
      item.vx = -Math.abs(item.vx) * 0.72;
    }

    if (Math.abs(item.vx) < STOP_SPEED) delete item.vx;
    else moved = true;
  }
  return moved;
}
