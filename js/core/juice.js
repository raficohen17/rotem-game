/**
 * Ephemeral cut-paper juice: brief (<0.6s) drop squash-and-stretch, switch
 * bounce, cooking sparkles and unlock confetti.
 *
 * Strictly in-memory and never saved. Only active bursts stir `pace.js`, so
 * the game drops right back to 16 FPS as soon as a pop finishes.
 */

import { fillCircle, fillRR } from '../render/shapes.js';

const POP_DURATION = 0.34;
const BURST_DURATION = 0.56;

const SPARKLE_COLORS = ['#f0c86a', '#f7e8c4', '#e0708a', '#6fa8dc', '#5fc4bd', '#c98ad0'];

export function createJuice() {
  /** @type {Map<string, {start: number, kind: string}>} */
  const pops = new Map();
  /** @type {{x: number, y: number, start: number, kind: string, roomId: string|null}[]} */
  let bursts = [];

  function prune(now) {
    for (const [uid, pop] of pops) {
      if (now - pop.start >= POP_DURATION || now < pop.start) pops.delete(uid);
    }
    if (bursts.length) {
      bursts = bursts.filter((b) => now >= b.start && now - b.start < BURST_DURATION);
    }
  }

  return {
    /** Triggers a gentle squash-and-stretch pop on a placed item. */
    pop(uid, now, kind = 'drop') {
      if (!uid) return;
      pops.set(uid, { start: now, kind });
    },

    /** Triggers a brief sparkle or confetti burst at (x, y). */
    burst(x, y, now, kind = 'sparkle', roomId = null) {
      bursts.push({ x, y, start: now, kind, roomId });
      if (bursts.length > 16) bursts.shift();
    },

    /** Returns { sx, sy } multiplier for an item, or null when settled. */
    scaleFor(uid, now) {
      const pop = pops.get(uid);
      if (!pop) return null;
      const t = (now - pop.start) / POP_DURATION;
      if (t < 0 || t >= 1) {
        pops.delete(uid);
        return null;
      }
      // Damped spring: slight squash on landing, gentle rebound, back to 1.
      const amp = pop.kind === 'switch' ? 0.1 : 0.14;
      const wave = Math.sin(t * Math.PI * 2.2) * (1 - t) * amp;
      return { sx: 1 + wave, sy: 1 - wave };
    },

    /** True only while an animation is in flight, so pace.js stays cool at idle. */
    hasActive(now) {
      prune(now);
      return pops.size > 0 || bursts.length > 0;
    },

    /** Draws active bursts belonging to `roomId` (or screen-level when null). */
    drawBursts(ctx, now, roomId = null) {
      prune(now);
      for (const b of bursts) {
        if (b.roomId !== roomId) continue;
        const t = (now - b.start) / BURST_DURATION;
        if (t < 0 || t >= 1) continue;
        drawBurst(ctx, b, t);
      }
    },
  };
}

function drawBurst(ctx, burst, t) {
  const count = burst.kind === 'confetti' ? 14 : 8;
  const maxDist = burst.kind === 'confetti' ? 92 : 52;
  const ease = 1 - (1 - t) * (1 - t);
  const alpha = Math.max(0, 1 - t * t);

  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + (i % 2 ? 0.22 : -0.1);
    const dist = maxDist * ease * (0.7 + (i % 3) * 0.15);
    const px = burst.x + Math.cos(angle) * dist;
    const py = burst.y + Math.sin(angle) * dist + t * t * (burst.kind === 'confetti' ? 44 : -14);
    const color = SPARKLE_COLORS[i % SPARKLE_COLORS.length];

    if (burst.kind === 'confetti') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle + t * 5);
      fillRR(ctx, -6, -3.5, 12, 7, 2, color);
      ctx.restore();
    } else {
      const r = (5.5 - (i % 3)) * (1 - t * 0.4);
      fillCircle(ctx, px, py, Math.max(1.5, r), color);
    }
  }
  ctx.restore();
}
