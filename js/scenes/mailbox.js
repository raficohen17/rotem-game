/**
 * Street Mailbox — unwrapping Dad's secret 6-letter gift codes.
 *
 * Unlike Character Creator locks, the parcel stays wrapped until its code is
 * typed so Rotem doesn't see what is inside ahead of time. One shared keypad
 * matches any unredeemed gift via `redeemAnyGift`, pops confetti, and lights
 * up the golden sparkle breadcrumb in the Room drawer.
 */

import { button, hitTest, drawButtons, drawPanel, drawTitle, COLORS, TOUCH } from '../ui/widgets.js';
import { fillRR, fillCircle, roundRect, shade } from '../render/shapes.js';
import { drawIcon } from '../ui/icons.js';
import { drawItemArt } from '../render/catalog.js';
import { openTextField } from '../ui/textfield.js';
import {
  LOCKED_GIFTS, CODE_LENGTH, cleanCode, isGiftLocked, hasLockedGifts, redeemAnyGift,
} from '../model/unlocks.js';

const PANEL = { x: 110, y: 92, w: 1060, h: 566 };
const CARD = { x: 150, y: 148, w: 224, h: 286, gap: 28 };
const CODE_BOX = { x: 440, y: 500, w: 400, h: 76 };

export function createMailboxScene(game, onBack) {
  const back = button('back', 1186, 16, TOUCH, TOUCH, { icon: 'back', round: true });
  let field = null;
  let justUnwrapped = null;

  function cardRect(i) {
    return {
      x: CARD.x + i * (CARD.w + CARD.gap),
      y: CARD.y,
      w: CARD.w,
      h: CARD.h,
    };
  }

  function closeField() {
    if (!field) return;
    field.close();
    field = null;
  }

  function openCodeField() {
    closeField();
    if (!hasLockedGifts(game.unlocks)) return;
    field = openTextField(game.view, CODE_BOX, {
      maxLength: CODE_LENGTH,
      filter: cleanCode,
      keyboard: 'code',
      align: 'center',
      label: 'Secret gift code',
      placeholder: 'Secret code',
      onChange(value) {
        if (value.length < CODE_LENGTH) return;
        const result = redeemAnyGift(value, game.unlocks);
        if (result.gift && result.unlocked !== game.unlocks) {
          game.setUnlocks(result.unlocked);
          game.markUnseen?.(result.gift.itemId);
          justUnwrapped = result.gift.itemId;
          const idx = LOCKED_GIFTS.findIndex((g) => g.itemId === result.gift.itemId);
          const rect = cardRect(Math.max(0, idx));
          game.juice?.pop(result.gift.itemId, game.time, 'drop');
          game.juice?.burst(rect.x + rect.w / 2, rect.y + rect.h / 2, game.time, 'confetti', 'mailbox');
          game.audio?.play('unlockHarp');
          if (hasLockedGifts(game.unlocks)) {
            if (field?.element) field.element.value = '';
          } else {
            closeField();
          }
        } else {
          field?.shake();
        }
      },
    });
  }

  const allControls = () => [back];

  return {
    allControls,

    enter() {
      openCodeField();
    },

    leave() {
      closeField();
    },

    onTap(x, y) {
      const hit = hitTest(allControls(), x, y);
      if (hit?.id === 'back') {
        game.audio?.play('tap');
        onBack();
        return;
      }
      if (field && x >= CODE_BOX.x && x <= CODE_BOX.x + CODE_BOX.w
        && y >= CODE_BOX.y && y <= CODE_BOX.y + CODE_BOX.h) {
        field.focus();
      }
    },

    draw(ctx) {
      ctx.fillStyle = COLORS.backdrop;
      ctx.fillRect(0, 0, 1280, 720);

      drawTitle(ctx, 'Mailbox', PANEL.x, 62, 34);
      drawPanel(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, COLORS.panel, 28);

      LOCKED_GIFTS.forEach((gift, i) => {
        const r = cardRect(i);
        const locked = isGiftLocked(gift.itemId, game.unlocks);
        const pop = game.juice?.scaleFor(gift.itemId, game.time) ?? { sx: 1, sy: 1 };

        ctx.save();
        ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
        ctx.scale(pop.sx, pop.sy);
        ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));

        fillRR(ctx, r.x, r.y, r.w, r.h, 20, locked ? '#3b3340' : '#4a3e54');
        if (justUnwrapped === gift.itemId || !locked) {
          ctx.strokeStyle = justUnwrapped === gift.itemId ? '#f0c86a' : 'rgba(240, 200, 106, 0.35)';
          ctx.lineWidth = justUnwrapped === gift.itemId ? 4 : 2;
          roundRect(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 18);
          ctx.stroke();
        }

        if (locked) {
          drawWrappedParcel(ctx, r.x + r.w / 2, r.y + r.h / 2 + 8, gift.ribbon, game.time + i * 0.7);
        } else {
          const def = game.catalog?.get(gift.itemId);
          if (def) {
            const fit = Math.min(1, (r.w - 38) / def.w, (r.h - 86) / def.h);
            ctx.save();
            ctx.translate(r.x + r.w / 2, r.y + r.h - 62);
            ctx.scale(fit, fit);
            drawItemArt(ctx, def, 0);
            ctx.restore();
          }
          ctx.fillStyle = COLORS.ink;
          ctx.font = '600 20px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(gift.name, r.x + r.w / 2, r.y + r.h - 28);
        }
        ctx.restore();
      });

      if (hasLockedGifts(game.unlocks)) {
        drawIcon(ctx, 'parcel', CODE_BOX.x - 42, CODE_BOX.y + CODE_BOX.h / 2, COLORS.buttonActive, 0.95);
        // Subtle backing frame where the native text input sits.
        fillRR(ctx, CODE_BOX.x - 6, CODE_BOX.y - 6, CODE_BOX.w + 12, CODE_BOX.h + 12, 16, '#2a2430');
      } else {
        drawIcon(ctx, 'parcel', 640, 526, '#f0c86a', 1.35);
        ctx.fillStyle = COLORS.ink;
        ctx.font = '600 24px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('All gifts opened!', 640, 586);
      }

      game.juice?.drawBursts(ctx, game.time, 'mailbox');
      drawButtons(ctx, allControls());
    },
  };
}

/** A festive cut-paper parcel hiding what is inside until its code is typed. */
function drawWrappedParcel(ctx, cx, cy, ribbon, time) {
  const w = 112;
  const h = 96;
  const bob = Math.sin(time * 2.2) * 3;
  ctx.save();
  ctx.translate(cx, cy + bob);

  // Kraft paper box + lid.
  fillRR(ctx, -w / 2, -h / 2 + 12, w, h - 12, 10, '#e6d7be');
  fillRR(ctx, -w / 2 - 5, -h / 2, w + 10, 24, 8, '#f0e2c8');

  // Vertical and horizontal satin ribbon.
  fillRR(ctx, -10, -h / 2, 20, h, 3, ribbon);
  fillRR(ctx, -w / 2, -6, w, 16, 3, ribbon);

  // Cut-paper bow loops on top.
  ctx.fillStyle = shade(ribbon, 0.14);
  ctx.beginPath();
  ctx.ellipse(-18, -h / 2 - 8, 18, 10, -0.35, 0, Math.PI * 2);
  ctx.ellipse(18, -h / 2 - 8, 18, 10, 0.35, 0, Math.PI * 2);
  ctx.fill();
  fillCircle(ctx, 0, -h / 2 - 4, 8, shade(ribbon, -0.1));

  // Small lock glyph on the front knot.
  drawIcon(ctx, 'lock', 0, 14, '#5a4d60', 0.6);
  ctx.restore();
}
