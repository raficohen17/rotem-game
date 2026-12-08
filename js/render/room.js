/**
 * Drawing a room's interior.
 *
 * A room is authored in its own 1200x520 local space with the wall above
 * FLOOR_Y and the floor below it, so the same function draws a room whether it
 * is filling the screen or shrunk into a quarter of the cutaway house. The
 * caller supplies the transform; this module knows nothing about either view.
 */

import { drawItem, drawItemArt } from './catalog.js';
import { MARKER_COLORS } from '../model/board.js';
import { holds, drinkColor } from '../model/drink.js';
import { drawBookOpen, drawBookFlat } from './book.js';
import {
  resolveUse, carriedItems, isOn, switchFor, isEating, handIsUp, SIT_BEHIND, CHEW_TIME,
} from '../model/using.js';
import { utensils, isOverHeat, cookingProgress } from '../model/recipes.js';
import { drawCharacter, CHAR_H, charHeight } from './character.js';
import { drawCat } from './cat.js';
import { drawIcon } from '../ui/icons.js';
import { activeEmote, activeGesture } from '../model/moods.js';
import { drawOrder } from '../model/geometry.js';
import {
  shade, deepen, fillRR, fillEllipse, fillCircle, fillPoly, roundRect, strokeLine,
  setPaperShadows, paperShadows, shadowsOn, worthStroking, worthDrawing,
} from './shapes.js';
import { litFill } from './materials.js';
import { partitionSide } from '../model/travel.js';

export const ROOM_W = 1200;
export const ROOM_H = 520;

/** Where the wall meets the floor. Below this is walkable depth. */
export const FLOOR_Y = 380;

/** Baselines are clamped into this band so nothing lands out of reach. */
export const FLOOR_BAND = { top: FLOOR_Y + 10, bottom: ROOM_H - 10 };

/**
 * The empty room: wall, skirting and floor.
 *
 * This is behind every screen in the game, so it carries more weight than any
 * single piece of furniture. It used to be two flat rectangles. It now has a
 * wall that falls off toward the floor, a proper skirting board with a lip,
 * and floorboards that shorten toward the back — the cheapest depth cue there
 * is, and the one that stops the floor reading as a stripe of colour.
 */
export function drawRoomShell(ctx, room, context = {}) {
  const skirtH = 22;
  const skirtY = FLOOR_Y - skirtH;

  // Wall, brightest at the top where the light comes from.
  // Backyard Sky-Blue walls dynamically shift with Sunset and Night.
  const tod = context?.timeOfDay ?? 'day';
  if (room.wall === '#a9cfe8' && tod === 'night') {
    const g = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
    g.addColorStop(0, '#1e284a');
    g.addColorStop(1, '#374772');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ROOM_W, FLOOR_Y);
    for (const [sx, sy, r] of [[140, 62, 3], [340, 96, 2.4], [580, 48, 3.2], [820, 84, 2.5], [1040, 56, 3]]) {
      fillCircle(ctx, sx, sy, r, '#f7e8c4');
    }
  } else if (room.wall === '#a9cfe8' && tod === 'sunset') {
    const g = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
    g.addColorStop(0, '#7c5c82');
    g.addColorStop(0.55, '#d88872');
    g.addColorStop(1, '#f0be82');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ROOM_W, FLOOR_Y);
  } else {
    ctx.fillStyle = litFill(ctx, 0, FLOOR_Y, room.wall, 0.1);
    ctx.fillRect(0, 0, ROOM_W, FLOOR_Y);
  }
  drawWallPattern(ctx, room.wall, room.wallStyle ?? 'plain');

  // Floor, with boards running away from the viewer.
  ctx.fillStyle = litFill(ctx, FLOOR_Y, ROOM_H - FLOOR_Y, room.floor, 0.08);
  ctx.fillRect(0, FLOOR_Y, ROOM_W, ROOM_H - FLOOR_Y);
  drawFloorPattern(ctx, room.floor, room.floorStyle);

  // Skirting board: a face, a lip along the top, and a shadow it casts down
  // onto the floor.
  ctx.fillStyle = shade(room.wall, -0.16);
  ctx.fillRect(0, skirtY, ROOM_W, skirtH);
  ctx.fillStyle = shade(room.wall, 0.16);
  ctx.fillRect(0, skirtY, ROOM_W, 4);
  ctx.fillStyle = shade(room.wall, -0.3);
  ctx.fillRect(0, FLOOR_Y - 3, ROOM_W, 3);

  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, FLOOR_Y, ROOM_W, 14);
  ctx.restore();

  if (room.id) drawOpenings(ctx, room);
}

/** Door height and width, in room coordinates. */
const DOOR = { w: 140, h: 250 };

/**
 * The doorway through the partition, flush with the edge of the room.
 *
 * Only the door is drawn here. The staircase spans two floors and a slab, so
 * it belongs to the house frame — drawn inside one room it rose to that room's
 * own ceiling and connected nothing, which is exactly as odd as it sounds.
 */
function drawOpenings(ctx, room) {
  const side = partitionSide(room.id);
  const doorX = side === 'right' ? ROOM_W - DOOR.w : 0;
  const top = FLOOR_Y - DOOR.h;

  // Light falls out of the opening onto this room's floor before anything
  // else is drawn, so furniture stands on top of the spill rather than under
  // it. A hole that throws light is the thing that stops it reading as a grey
  // panel stuck to the wall.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, FLOOR_Y, ROOM_W, ROOM_H - FLOOR_Y);
  ctx.clip();
  const spill = ctx.createLinearGradient(0, FLOOR_Y, 0, ROOM_H);
  spill.addColorStop(0, 'rgba(255, 246, 224, 0.34)');
  spill.addColorStop(1, 'rgba(255, 246, 224, 0)');
  ctx.fillStyle = spill;
  ctx.beginPath();
  const inner = side === 'right' ? doorX : DOOR.w;
  const outer = side === 'right' ? ROOM_W : 0;
  ctx.moveTo(inner, FLOOR_Y);
  ctx.lineTo(outer, FLOOR_Y);
  ctx.lineTo(outer + (side === 'right' ? 46 : -46), ROOM_H);
  ctx.lineTo(inner + (side === 'right' ? -80 : 80), ROOM_H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(doorX, top, DOOR.w, DOOR.h);
  ctx.clip();

  // The room beyond, falling away into shadow. A smooth ramp rather than the
  // two flat bands it used to be — a hard edge across the middle of a dark
  // rectangle is exactly what a raised panel looks like.
  const depth = ctx.createLinearGradient(0, top, 0, FLOOR_Y);
  depth.addColorStop(0, deepen(room.wall, 0.88));
  depth.addColorStop(0.55, deepen(room.wall, 0.74));
  depth.addColorStop(1, deepen(room.wall, 0.58));
  ctx.fillStyle = depth;
  ctx.fillRect(doorX, top, DOOR.w, DOOR.h);

  // Its floor, running away from us and catching a little light.
  ctx.fillStyle = deepen(room.floor, 0.58);
  ctx.fillRect(doorX, FLOOR_Y - 34, DOOR.w, 34);
  ctx.fillStyle = deepen(room.floor, 0.38);
  ctx.fillRect(doorX, FLOOR_Y - 12, DOOR.w, 12);

  // A wedge of light down the far jamb, so the opening has a near side and a
  // far side instead of being uniformly dark.
  const wedge = ctx.createLinearGradient(
    side === 'right' ? doorX + DOOR.w : doorX, 0,
    side === 'right' ? doorX + DOOR.w * 0.35 : doorX + DOOR.w * 0.65, 0,
  );
  wedge.addColorStop(0, 'rgba(255, 244, 220, 0.22)');
  wedge.addColorStop(1, 'rgba(255, 244, 220, 0)');
  ctx.fillStyle = wedge;
  ctx.fillRect(doorX, top, DOOR.w, DOOR.h);
  ctx.restore();

  // The casing: an architrave around the opening, mitred at the corner. The
  // old door had a jamb on one side only, which read as a picture frame with a
  // missing edge.
  const CASE = 14;
  const jambX = side === 'right' ? doorX - CASE : doorX + DOOR.w;
  ctx.fillStyle = litFill(ctx, top - CASE, CASE + 4, shade(room.wall, 0.2), 0.24);
  ctx.fillRect(
    side === 'right' ? doorX - CASE : doorX, top - CASE,
    DOOR.w + CASE, CASE + 4,
  );
  ctx.fillStyle = shade(room.wall, side === 'right' ? 0.02 : 0.14);
  ctx.fillRect(jambX, top - CASE, CASE, DOOR.h + CASE);

  // A shadow the casing casts onto the wall beside it.
  ctx.fillStyle = 'rgba(60, 44, 40, 0.1)';
  ctx.fillRect(side === 'right' ? jambX - 7 : jambX + CASE, top - CASE, 7, DOOR.h + CASE);

  // The threshold, worn lighter than the floor it interrupts.
  ctx.fillStyle = shade(room.floor, 0.2);
  ctx.fillRect(doorX, FLOOR_Y - 7, DOOR.w, 7);
  ctx.fillStyle = deepen(room.floor, 0.45);
  ctx.fillRect(doorX, FLOOR_Y - 8, DOOR.w, 1.5);
}

/**
 * A patch of floor for the pattern chips in the drawer.
 *
 * Given its own rectangle rather than the room's, because the chip is 94px
 * wide and the room is 1200. Scaling the room down into the chip squashed
 * every seam to a sixth of a pixel, which is why four of the six patterns used
 * to look like blank cream tiles — there was nothing to choose between them.
 */
export function drawFloorSample(ctx, color, style, area) {
  drawFloorPattern(ctx, color, style, area);
}

/** A patch of wallpaper for the pattern chips in the Wall Paint drawer. */
export function drawWallSample(ctx, color, style, area) {
  drawWallPattern(ctx, color, style, area);
}

const WALL_AREA = { x: 0, y: 0, w: ROOM_W, h: FLOOR_Y - 22 };

/**
 * Cut-paper wallpaper patterns, subtle enough to sit behind furniture and
 * gated by worthStroking/worthDrawing so cutaway frames stay fast and crisp.
 */
function drawWallPattern(ctx, color, style, area = WALL_AREA) {
  if (!style || style === 'plain') return;
  const isChip = area !== WALL_AREA;
  if (!isChip && !worthStroking(ctx, WALL_WEIGHT[style] ?? 2)) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.w, area.h);
  ctx.clip();

  const painter = WALL_PAINTERS[style];
  if (painter) painter(ctx, color, area, isChip);
  ctx.restore();
}

const WALL_WEIGHT = {
  stripes: 2.2, dots: 2.2, stars: 2.4, wainscot: 2.4, brick: 2,
};

function drawWallStripes(ctx, color, area, isChip) {
  const step = isChip ? area.w / 6 : 64;
  ctx.fillStyle = shade(color, -0.07);
  for (let x = area.x; x < area.x + area.w; x += step * 2) {
    ctx.fillRect(x, area.y, step, area.h);
  }
}

function drawWallDots(ctx, color, area, isChip) {
  const step = isChip ? 18 : 68;
  const r = isChip ? 3 : 6.5;
  if (!isChip && !worthDrawing(ctx, r * 2, 4)) return;
  const tint = shade(color, -0.14);
  ctx.globalAlpha = 0.55;
  let row = 0;
  for (let y = area.y + step * 0.45; y < area.y + area.h; y += step) {
    const off = (row % 2) * (step / 2);
    for (let x = area.x + off + step * 0.35; x < area.x + area.w; x += step) {
      fillCircle(ctx, x, y, r, tint);
    }
    row += 1;
  }
  ctx.globalAlpha = 1;
}

function drawStar(ctx, cx, cy, outer, inner, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? outer : inner;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawWallStars(ctx, color, area, isChip) {
  const step = isChip ? 24 : 96;
  const outer = isChip ? 5 : 11;
  if (!isChip && !worthDrawing(ctx, outer * 2, 5)) return;
  const tint = shade(color, 0.28);
  const shadow = shade(color, -0.14);
  let row = 0;
  for (let y = area.y + step * 0.45; y < area.y + area.h; y += step) {
    const off = (row % 2) * (step / 2);
    for (let x = area.x + off + step * 0.4; x < area.x + area.w; x += step) {
      ctx.globalAlpha = 0.45;
      drawStar(ctx, x + 1, y + 1.5, outer, outer * 0.45, shadow);
      ctx.globalAlpha = 0.72;
      drawStar(ctx, x, y, outer, outer * 0.45, tint);
    }
    row += 1;
  }
  ctx.globalAlpha = 1;
}

function drawWallWainscot(ctx, color, area, isChip) {
  const railY = area.y + area.h * 0.56;
  const lowerH = area.y + area.h - railY;
  // Painted lower wood panelling with chair rail lip.
  ctx.fillStyle = shade(color, -0.1);
  ctx.fillRect(area.x, railY, area.w, lowerH);
  ctx.fillStyle = shade(color, 0.22);
  ctx.fillRect(area.x, railY - (isChip ? 2 : 5), area.w, isChip ? 3 : 7);
  ctx.fillStyle = shade(color, -0.24);
  ctx.fillRect(area.x, railY + (isChip ? 1 : 2), area.w, isChip ? 1.5 : 3);

  const count = isChip ? 3 : 8;
  const panelW = area.w / count;
  const pad = isChip ? 4 : 16;
  ctx.strokeStyle = shade(color, -0.22);
  ctx.lineWidth = isChip ? 1.5 : 2.5;
  for (let i = 0; i < count; i += 1) {
    const px = area.x + i * panelW + pad;
    const py = railY + (isChip ? 6 : 16);
    const pw = panelW - pad * 2;
    const ph = lowerH - (isChip ? 10 : 28);
    if (pw > 2 && ph > 2) ctx.strokeRect(px, py, pw, ph);
  }
}

function drawWallBrick(ctx, color, area, isChip) {
  const rows = isChip ? 4 : 9;
  const rowH = area.h / rows;
  const brickW = isChip ? area.w / 3 : 96;
  ctx.strokeStyle = shade(color, -0.18);
  ctx.lineWidth = isChip ? 1.5 : 2.2;
  ctx.globalAlpha = 0.55;
  for (let r = 0; r < rows; r += 1) {
    const y = area.y + r * rowH;
    ctx.beginPath();
    ctx.moveTo(area.x, y);
    ctx.lineTo(area.x + area.w, y);
    ctx.stroke();
    const off = (r % 2) * (brickW / 2);
    for (let x = area.x + off; x < area.x + area.w; x += brickW) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

const WALL_PAINTERS = {
  stripes: drawWallStripes,
  dots: drawWallDots,
  stars: drawWallStars,
  wainscot: drawWallWainscot,
  brick: drawWallBrick,
};

/**
 * The floor surface.
 *
 * Every pattern uses the same trick: rows get taller toward the front, so the
 * floor recedes. It is the cheapest depth cue available and the reason the
 * floor stops reading as a stripe of colour. The colour is chosen separately,
 * so six patterns and ten colours give sixty floors.
 *
 * Every feature size is a fraction of the area rather than a pixel count, so
 * the same code draws a plank floor across a 1200px room and across a 94px
 * chip with the same number of planks in both. Only the stroke widths are
 * absolute — a hairline has to stay a hairline at either size.
 */
function drawFloorPattern(ctx, color, style, area = FLOOR_AREA) {
  if (style === 'plain') return;
  /*
   * The floor is a pattern of lines, and in the cutaway a floorboard seam is
   * two thirds of a real pixel: a faint haze over the colour, for hundreds of
   * strokes a frame across four rooms.
   *
   * Grass is measured by its fattest tuft rather than its thinnest, because it
   * is the one pattern that means something — it is what says a room is
   * outside rather than painted green — and it is worth keeping for longer.
   */
  if (!worthStroking(ctx, PATTERN_WEIGHT[style] ?? 2)) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.w, area.h);
  ctx.clip();

  // Row boundaries, each band taller than the one behind it — the front of
  // the floor is nearer, so it takes up more room.
  const rows = 5;
  const bands = [];
  let y = area.y;
  for (let row = 0; row < rows; row += 1) {
    const h = (area.h / rows) * (0.62 + row * 0.19);
    bands.push({ top: y, height: h, row });
    y += h;
  }

  const painter = PATTERNS[style] ?? drawBoards;
  painter(ctx, color, bands, area);
  ctx.restore();
}

/** The floor band of a full-size room. */
const FLOOR_AREA = { x: 0, y: FLOOR_Y, w: ROOM_W, h: ROOM_H - FLOOR_Y };

/** A horizontal rule at the back of a band, where one row meets the next. */
function bandLine(ctx, band, area) {
  ctx.beginPath();
  ctx.moveTo(area.x, band.top + band.height);
  ctx.lineTo(area.x + area.w, band.top + band.height);
  ctx.stroke();
}

/** Long planks with staggered end joints. */
function drawBoards(ctx, color, bands, area) {
  ctx.strokeStyle = shade(color, -0.22);
  ctx.lineWidth = 2;

  for (const band of bands) {
    ctx.globalAlpha = 0.7;
    bandLine(ctx, band, area);

    ctx.globalAlpha = 0.45;
    const boardW = area.w * (0.158 + band.row * 0.025);
    const offset = (band.row % 2) * boardW * 0.5;
    for (let x = area.x + offset; x < area.x + area.w; x += boardW) {
      ctx.beginPath();
      ctx.moveTo(x, band.top);
      ctx.lineTo(x, band.top + band.height);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/** Square tiles with a grout line, aligned row to row. */
function drawTiles(ctx, color, bands, area) {
  ctx.strokeStyle = shade(color, -0.26);
  ctx.lineWidth = 2.5;
  ctx.globalAlpha = 0.65;

  for (const band of bands) {
    bandLine(ctx, band, area);

    const tileW = area.w * (0.08 + band.row * 0.013);
    for (let x = area.x; x < area.x + area.w; x += tileW) {
      ctx.beginPath();
      ctx.moveTo(x, band.top);
      ctx.lineTo(x, band.top + band.height);
      ctx.stroke();
    }
    // A highlight along the top of each row, so they read as glazed.
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(area.x, band.top + 2, area.w, Math.max(2, area.h * 0.02));
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** Two-tone squares in a chequerboard. */
function drawChecker(ctx, color, bands, area) {
  const dark = shade(color, -0.24);

  for (const band of bands) {
    const tileW = area.w * (0.08 + band.row * 0.013);
    let i = band.row % 2;
    for (let x = area.x; x < area.x + area.w; x += tileW) {
      if (i % 2 === 0) {
        ctx.fillStyle = dark;
        ctx.fillRect(x, band.top, tileW, band.height);
      }
      i += 1;
    }
  }

  ctx.strokeStyle = shade(color, -0.34);
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.5;
  for (const band of bands) bandLine(ctx, band, area);
  ctx.globalAlpha = 1;
}

/** Short planks laid at alternating angles. */
function drawHerringbone(ctx, color, bands, area) {
  ctx.strokeStyle = shade(color, -0.24);
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.6;

  for (const band of bands) {
    const bottom = band.top + band.height;
    const step = area.w * (0.045 + band.row * 0.008);
    for (let x = area.x - step; x < area.x + area.w + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, bottom);
      ctx.lineTo(x + step * 0.5, band.top);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, band.top);
      ctx.lineTo(x + step * 0.5, bottom);
      ctx.stroke();
    }
    bandLine(ctx, band, area);
  }
  ctx.globalAlpha = 1;
}

/** Flecked pile, with no seams at all. */
function drawCarpet(ctx, color, bands, area) {
  ctx.globalAlpha = 0.4;
  for (const band of bands) {
    const step = area.w * (0.0217 - band.row * 0.0017);
    const size = Math.max(1.5, step * 0.14);
    for (let x = area.x + ((band.row * 11) % step); x < area.x + area.w; x += step) {
      for (let y = band.top + step / 2; y < band.top + band.height; y += step) {
        const shift = ((x / step) | 0) % 2 ? step / 2 : 0;
        ctx.fillStyle = ((x + y) | 0) % 3 ? shade(color, -0.14) : shade(color, 0.14);
        ctx.fillRect(x, y + shift, size, size);
      }
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Grass: tufts, thicker at the front.
 *
 * A room painted green is a green room. What makes it read as outside is that
 * the floor has things growing out of it.
 */
function drawGrass(ctx, color, bands, area) {
  ctx.strokeStyle = shade(color, -0.26);
  ctx.lineCap = 'round';
  for (const band of bands) {
    const blade = 5 + band.row * 2.2;
    const step = 16 + band.row * 5;
    ctx.lineWidth = 1.6 + band.row * 0.5;
    for (let x = area.x + (band.row % 2 ? step / 2 : 0); x < area.x + area.w; x += step) {
      const foot = band.top + band.height;
      ctx.beginPath();
      ctx.moveTo(x, foot);
      ctx.quadraticCurveTo(x + blade * 0.4, foot - blade * 0.7, x + blade * 0.2, foot - blade);
      ctx.stroke();
    }
  }
  // A lighter wash at the back, so the far grass reads as further away.
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = shade(color, 0.3);
  ctx.fillRect(area.x, area.y, area.w, area.h * 0.24);
  ctx.restore();
}

/** The line each pattern is made of, for deciding when it stops being one. */
const PATTERN_WEIGHT = {
  boards: 2, tiles: 2.5, herringbone: 2, carpet: 2, checker: 6, grass: 3.6,
};

const PATTERNS = {
  boards: drawBoards,
  grass: drawGrass,
  tiles: drawTiles,
  checker: drawChecker,
  herringbone: drawHerringbone,
  carpet: drawCarpet,
};

/**
 * Everything standing in the room, back to front.
 *
 * Characters and furniture share one ordering so a character can stand behind
 * a sofa or in front of it depending on where she is.
 */
export function roomContents(room, characters, catalog, cats = []) {
  const items = room.items.map((placed) => ({ kind: 'item', placed }));
  const cast = characters.map((character) => ({ kind: 'character', placed: character }));
  // Cats sort by where they are standing like everything else, so one on a
  // sofa draws in front of it and one behind a table draws behind it.
  const pets = cats.map((cat) => ({ kind: 'cat', placed: cat }));

  const lookup = (id) => catalog.get(id);
  const orderedItems = drawOrder(room.items, lookup);
  const rank = new Map(orderedItems.map((placed, index) => [placed, index]));
  const byUidEarly = new Map(room.items.map((item) => [item.uid, item]));
  // Characters rank after every item, so a tie on the baseline puts her in
  // front of the furniture rather than behind it. Without this they all fell
  // back to rank 0 and anything placed after the first item drew over them —
  // which is why sitting on a sofa put her behind its back.
  // Anything inside something ranks just after it, so it draws in the doorway
  // rather than behind the door.
  for (const entry of items) {
    if (!entry.placed.inside) continue;
    const host = byUidEarly.get(entry.placed.inside);
    if (host) rank.set(entry.placed, (rank.get(host) ?? 0) + 0.5);
  }

  cast.forEach((entry, i) => rank.set(entry.placed, orderedItems.length + i));
  pets.forEach((entry, i) => rank.set(entry.placed, orderedItems.length + cast.length + i));

  /*
   * A cat sitting on something sorts with that thing, not with where its paws
   * are.
   *
   * Settled on a sofa its baseline is halfway up the sofa, which is a smaller
   * y than the sofa's own — so by the ordinary rule it drew behind the sofa
   * and disappeared. Borrowing the host's baseline puts it level with what it
   * is sitting on, and ranking after every item puts it in front.
   */
  const byUid = new Map(room.items.map((item) => [item.uid, item]));
  const baseline = (entry) => {
    if (entry.kind === 'cat' && entry.placed.on) {
      const host = byUid.get(entry.placed.on);
      if (host) return host.y;
    }
    // Something in the fridge sits high up its front, which is a smaller
    // baseline than the fridge itself — so by the ordinary rule the cake drew
    // behind the fridge and was invisible through its own open door.
    if (entry.kind === 'item' && entry.placed.inside) {
      const host = byUid.get(entry.placed.inside);
      if (host) return host.y;
    }
    return entry.placed.y;
  };

  return [...items, ...cast, ...pets].sort((a, b) => {
    const aWall = a.kind === 'item' && lookup(a.placed.item)?.surface === 'wall';
    const bWall = b.kind === 'item' && lookup(b.placed.item)?.surface === 'wall';
    if (aWall !== bWall) return aWall ? -1 : 1;
    const az = a.placed.z ?? 0;
    const bz = b.placed.z ?? 0;
    if (az !== bz) return az - bz;
    const ay = baseline(a);
    const by = baseline(b);
    if (ay !== by) return ay - by;
    return (rank.get(a.placed) ?? 0) - (rank.get(b.placed) ?? 0);
  });
}

/**
 * @param {object[]} characters those standing in this room
 * @param {object|null} selected highlighted with a halo
 */
export function drawRoomContents(ctx, room, characters, catalog, time, selected = null, cats = [], juice = null) {
  /*
   * Whether each kind of thing is worth a soft shadow here.
   *
   * Never more than whoever called us allowed: the cutaway turns shadows off
   * for everything it draws, and a room that turned them back on for its own
   * furniture undid exactly the saving the cutaway was making.
   */
  const allowed = paperShadows();
  const itemShadows = allowed && shadowsOn.items;
  const peopleShadows = allowed && shadowsOn.people;
  const carried = carriedItems(characters);
  const discoOn = (room.items ?? []).some((i) => i.item === 'disco_ball' && isOn(i));
  // Whoever is mid-mouthful, and what they are holding.
  const eatenBy = new Map();
  for (const c of characters) {
    if (isEating(c, time)) eatenBy.set(c.eating.uid, c);
  }

  for (const entry of roomContents(room, characters, catalog, cats)) {
    if (entry.kind === 'cat') {
      const purring = Boolean(entry.placed.purrUntil) && time < entry.placed.purrUntil;
      ctx.save();
      ctx.translate(entry.placed.x, entry.placed.y);
      drawCat(ctx, entry.placed.spec, time, entry.placed.pose, purring);
      ctx.restore();
      if (purring) drawEmote(ctx, entry.placed.x, Math.max(36, entry.placed.y - 72), 'hearts', time);
      continue;
    }

    if (entry.placed === selected) drawSelectionHalo(ctx, entry, catalog);

    if (entry.kind === 'item') {
      // Something in somebody's hands is drawn there, not here as well.
      if (carried.has(entry.placed.uid)) continue;
      setPaperShadows(itemShadows);
      if (entry.placed.inside) {
        const host = room.items.find((i) => i.uid === entry.placed.inside);
        if (!host) continue;
        // In a pan it sits on top and is drawn plainly — watching it cook is
        // the whole point. Shut in the fridge it is only drawn with the door
        // open, so a closed door really does hide what is in it.
        // A container with a door hides what is in it while the door is
        // shut. A tray has no door and never hides anything, which is what
        // makes the markers on a whiteboard part of the board.
        if (switchFor(host.item) === 'open' && !isOn(host)) continue;
        if (utensils().includes(host.item)) {
          const def = catalog.get(entry.placed.item);
          if (def) drawItem(ctx, entry.placed, def);
          drawCooking(ctx, host, entry.placed, room, time);
          continue;
        }
        if (switchFor(host.item)) {
          drawInside(ctx, entry.placed, host, catalog);
          continue;
        }
        const shelved = catalog.get(entry.placed.item);
        if (shelved) drawItem(ctx, entry.placed, shelved);
        continue;
      }
      const def = catalog.get(entry.placed.item);
      if (def) {
        const pop = juice?.scaleFor?.(entry.placed.uid, time);
        const bobY = entry.placed.item === 'balloons' ? Math.sin(time * 1.8 + entry.placed.x) * 5 : 0;
        if (pop || bobY) {
          ctx.save();
          ctx.translate(entry.placed.x, entry.placed.y + bobY);
          if (pop) ctx.scale(pop.sx, pop.sy);
          ctx.translate(-entry.placed.x, -entry.placed.y);
          drawItem(ctx, entry.placed, def);
          ctx.restore();
        } else {
          drawItem(ctx, entry.placed, def);
        }
      }
      if (def && entry.placed.item === 'fish_tank') drawFishLife(ctx, entry.placed, def, time);
      if (def && isOn(entry.placed)) drawSwitchedOn(ctx, entry.placed, def, time);
      if (def && entry.placed.candles === true) drawCakeCandles(ctx, entry.placed, def, time);
      const biter = eatenBy.get(entry.placed.uid);
      if (def && biter) drawBiting(ctx, entry.placed, def, time, biter.eating.until, biter.eating.drink);
    } else {
      setPaperShadows(peopleShadows);
      const doing = resolveUse(entry.placed, room.items);
      const host = doing ? catalog.get(doing.item.item) : null;
      // Anchored to the object she is on, not to a constant: a stool and a
      // sofa are not the same height, and a fixed figure floats above one and
      // sinks into the other.
      const seatY = doing?.seat && host
        ? ((doing.item.h ?? host.h) * doing.item.scale) * doing.seat
        : undefined;

      ctx.save();
      ctx.translate(entry.placed.x, entry.placed.y);
      if (doing?.item?.item === 'swing' && host) {
        // Gentle pendulum motion about the top crossbar while seated on a swing.
        const pivotY = -(host.h * doing.item.scale);
        ctx.translate(0, pivotY);
        ctx.rotate(Math.sin(time * 2.6) * 0.18);
        ctx.translate(0, -pivotY);
      } else if (doing?.item?.item === 'slide' && host) {
        // Playful repeating slide-down motion along the chute.
        const phase = (time * 0.55) % 1;
        const slideT = phase < 0.72 ? phase / 0.72 : 1;
        const w = host.w * doing.item.scale;
        const h = host.h * doing.item.scale;
        ctx.translate(slideT * w * 0.28, slideT * h * 0.42);
      }
      if (doing?.pose === 'lie') {
        // Lying is the standing figure turned on its side and laid on the
        // mattress, which needs no new joints at all. Turning about her feet
        // swings her whole length out to one side, so she is shifted half a
        // body first and ends up centred on the bed.
        //
        // Scaled to the bed she is on, because a 310-tall figure on a 300-wide
        // single bed hangs her feet off the end. A cot is shorter still.
        const bedW = host ? (doing.item.w ?? host.w) * doing.item.scale : CHAR_H;
        const fit = Math.min(1, (bedW * 0.94) / CHAR_H);
        ctx.translate((CHAR_H * fit) / 2, -(seatY ?? 0));
        ctx.rotate(-Math.PI / 2);
        ctx.scale(fit, fit);
      }
      const gesture = activeGesture(entry.placed, time)
        ?? doing?.gesture
        ?? (discoOn && !doing && !entry.placed.walk ? 'cheer' : null);
      drawCharacter(ctx, entry.placed.spec, time, {
        walking: Boolean(entry.placed.walk),
        facing: entry.placed.facing ?? 1,
        pose: doing?.pose === 'sit' ? 'sit' : 'stand',
        seatY,
        asleep: doing?.asleep === true,
        handUp: handIsUp(entry.placed),
        gesture,
      });
      if (doing?.action === 'read') drawReading(ctx, doing.item, host, time);
      if (doing?.action === 'hold') drawHolding(ctx, doing.item, host, time);
      if (doing?.action === 'write') drawWriting(ctx, doing.item, room, time);
      ctx.restore();
      // The desk she is sitting at, drawn again over her: she is behind it.
      if (doing && SIT_BEHIND.has(doing.item.item)) {
        const deskDef = catalog.get(doing.item.item);
        if (deskDef) drawItem(ctx, doing.item, deskDef);
      }
      if (doing?.action === 'shower') drawShowerRunning(ctx, doing.item, time);
      if (doing?.action === 'bathe') drawBathWater(ctx, doing.item, host, time);
      const emote = activeEmote(entry.placed, time) ?? (doing?.asleep ? 'zzz' : null);
      if (emote) {
        const topY = doing?.pose === 'lie'
          ? entry.placed.y - (seatY ?? 90) - 46
          : entry.placed.y - charHeight(entry.placed.spec) - 18;
        drawEmote(ctx, entry.placed.x, Math.max(36, topY), emote, time);
      }
    }
  }
  setPaperShadows(allowed);
  juice?.drawBursts?.(ctx, time, room.id);
}

/**
 * The book she is reading, held up in front of her.
 *
 * Her own design is drawn, not a generic one, so the book she made is the
 * book she is reading. Small and tilted, at about the height a person holds
 * something they are looking at.
 */
function drawReading(ctx, item, def, time) {
  // Cover out, not the flat pile drawing that was here first — that shows the
  // spine and the page edges, so the cover Rotem designed was the one thing
  // you could not see while she was reading it.
  const sway = Math.sin(time * 1.2) * 0.025;
  ctx.save();
  // Sized from the book itself: each panel is a third of the cover she made,
  // so the open pair is about a third of the object she picked up. Drawn any
  // larger it stops being something she is holding and becomes something she
  // is hiding behind.
  const w = (item.w ?? def?.w ?? 96) * item.scale;
  const h = (item.h ?? def?.h ?? 136) * item.scale;
  ctx.translate(0, -142);
  ctx.rotate(-0.04 + sway);
  drawBookOpen(ctx, item.design ?? {}, w * 0.6, h * 0.3);
  ctx.restore();
}

/** A held prop (teddy, school bag, ball) carried in front of her hands. */
function drawHolding(ctx, item, def, time) {
  if (!def) return;
  const sway = Math.sin(time * 1.6) * 0.04;
  const fit = Math.min(0.7, 74 / Math.max(def.w, def.h));
  ctx.save();
  ctx.translate(0, -124);
  ctx.rotate(sway);
  ctx.scale(fit, fit);
  drawItemArt(ctx, def, item.tint, item.design, item);
  ctx.restore();
}

/** Flickering birthday candles on top of a whole cake. */
function drawCakeCandles(ctx, cake, def, time) {
  const w = (cake.w ?? def.w) * cake.scale;
  const h = (cake.h ?? def.h) * cake.scale;
  const top = cake.y - h * 0.88;
  const colors = ['#e0708a', '#6fa8dc', '#f0c86a'];
  for (let i = -1; i <= 1; i += 1) {
    const cx = cake.x + i * (w * 0.22);
    fillRR(ctx, cx - 3, top - 18, 6, 18, 2, colors[i + 1]);
    const flick = Math.sin(time * 9 + i * 2.1) * 1.6;
    ctx.fillStyle = '#f0a03c';
    ctx.beginPath();
    ctx.ellipse(cx + flick * 0.4, top - 24, 4, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    fillCircle(ctx, cx + flick * 0.3, top - 23, 2.2, '#fff2b0');
  }
}

/**
 * Bold macro emotes legible even at 43% cutaway scale on a phone.
 * Supports: 'hearts', 'zzz', '!', 'stars', 'notes'.
 */
export function drawEmote(ctx, x, y, kind, time = 0) {
  const bob = Math.sin(time * 3.5) * 4;
  ctx.save();
  ctx.translate(x, y + bob);
  if (kind === 'hearts') {
    for (const [dx, dy, s] of [[-14, -4, 0.9], [14, -12, 0.72], [0, -20, 0.8]]) {
      ctx.fillStyle = '#e0708a';
      ctx.beginPath();
      ctx.arc(dx - 4 * s, dy, 5 * s, 0, Math.PI * 2);
      ctx.arc(dx + 4 * s, dy, 5 * s, 0, Math.PI * 2);
      ctx.moveTo(dx - 8.5 * s, dy + 2 * s);
      ctx.lineTo(dx, dy + 12 * s);
      ctx.lineTo(dx + 8.5 * s, dy + 2 * s);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'zzz') {
    drawIcon(ctx, 'sleep', 0, -6, '#e8e2f5', 0.85);
  } else if (kind === '!') {
    fillCircle(ctx, 0, -8, 16, '#f0c86a');
    fillRR(ctx, -3, -18, 6, 13, 3, '#2f2b33');
    fillCircle(ctx, 0, 0, 3.2, '#2f2b33');
  } else if (kind === 'notes') {
    for (const [dx, dy] of [[-12, -4], [10, -12]]) {
      fillCircle(ctx, dx, dy + 8, 5, '#6fa8dc');
      strokeLine(ctx, dx + 4, dy + 8, dx + 4, dy - 8, '#6fa8dc', 3.4);
      strokeLine(ctx, dx + 4, dy - 8, dx + 12, dy - 5, '#6fa8dc', 3.4);
    }
  } else {
    // 'stars'
    for (const [dx, dy, r] of [[-14, -6, 6], [14, -12, 5], [0, -20, 7]]) {
      fillCircle(ctx, dx, dy, r, '#f0c86a');
    }
  }
  ctx.restore();
}

/** Wordless cut-paper thought cloud, drawn at full crisp screen size. */
export function drawThoughtCloud(ctx, box, icon, time = 0) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2 + Math.sin(time * 2.4) * 2.5;
  ctx.save();
  fillCircle(ctx, cx - 12, cy + box.h * 0.42, 6, '#f6f1e8');
  fillCircle(ctx, cx - 20, cy + box.h * 0.56, 3.5, '#f6f1e8');
  fillRR(ctx, box.x + 2, cy - box.h / 2 + 2, box.w - 4, box.h - 4, box.h / 2, '#f6f1e8');
  ctx.strokeStyle = '#d98a4e';
  ctx.lineWidth = 3;
  roundRect(ctx, box.x + 2, cy - box.h / 2 + 2, box.w - 4, box.h - 4, box.h / 2);
  ctx.stroke();
  drawIcon(ctx, icon, cx, cy, '#3f3a45', 0.9);
  ctx.restore();
}

/**
 * The marker in her hand while she is at the board.
 *
 * In the colour of a marker actually in the tray, so the pen she is holding is
 * one of hers. It moves, because a hand at a board that never moves reads as a
 * figure stuck to the wall rather than as somebody writing.
 */
function drawWriting(ctx, board, room, time) {
  const marker = room.items.find((item) => item.inside === board.uid && item.item === 'marker');
  const color = MARKER_COLORS[marker?.tint ?? 0] ?? MARKER_COLORS[0];

  const bob = Math.sin(time * 3.4) * 9;
  const slide = Math.cos(time * 2.1) * 7;
  ctx.save();
  /*
   * Held out at arm's length, clear of her.
   *
   * Drawn at her shoulder first, where a hand actually is, and it was
   * invisible: a small dark marker against dark hair is nothing at all at the
   * size a room really is. Out beyond her arm it is against the wall, which
   * is the only place on a character where a small object reads.
   */
  ctx.translate(66 + slide, -CHAR_H * 0.66 + bob);
  ctx.rotate(-0.5);
  fillRR(ctx, -7, -22, 14, 27, 4, color);
  fillRR(ctx, -7, 3, 14, 4, 2, '#efe9df');
  fillPoly(ctx, [-5, 6, 5, 6, 3, 17, -3, 17], shade(color, -0.28));
  ctx.restore();
}

/**
 * The curtain pulled across the shower, with the water running.
 *
 * Drawn after she is, so she is behind it: a shower you can see straight
 * through is not a shower, and hiding her is the joke a child is after.
 */
function drawShowerRunning(ctx, item, time) {
  const w = (item.w ?? 180) * item.scale;
  const h = (item.h ?? 330) * item.scale;
  const left = item.x - w / 2;
  const top = item.y - h;

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, w, h);
  ctx.clip();

  // The curtain, closed, with folds.
  const curtain = 'rgba(214, 232, 240, 0.9)';
  fillRR(ctx, left + w * 0.1, top + h * 0.16, w * 0.86, h * 0.66, 4, curtain);
  ctx.strokeStyle = 'rgba(150, 180, 196, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 6; i += 1) {
    const x = left + w * 0.1 + (w * 0.86 * i) / 6;
    ctx.beginPath();
    ctx.moveTo(x, top + h * 0.16);
    ctx.lineTo(x, top + h * 0.82);
    ctx.stroke();
  }

  // Water last, so it runs down the front of the curtain. Behind it the
  // curtain hid it completely, which left a shower that was plainly not on.
  ctx.strokeStyle = 'rgba(150, 205, 226, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i += 1) {
    const x = left + w * (0.2 + (i / 9) * 0.62);
    const drop = (time * 260 + i * 53) % (h * 0.62);
    ctx.beginPath();
    ctx.moveTo(x, top + h * 0.2 + drop);
    ctx.lineTo(x, top + h * 0.2 + drop + 18);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * What a switched-on object looks like.
 *
 * Drawn over the item rather than baked into its art, so one placeholder
 * covers both states and Rotem's own drawing of a lamp would light up the same
 * way without her having to draw it twice.
 */
function drawSwitchedOn(ctx, placed, def, time) {
  const w = (placed.w ?? def.w) * placed.scale;
  const h = (placed.h ?? def.h) * placed.scale;
  const cx = placed.x;
  const top = placed.y - h;

  switch (switchFor(placed.item)) {
    case 'light': {
      if (placed.item === 'fairy_lights') {
        // Warm glowing bulbs along the fairy light curve.
        const tints = ['rgba(255,228,140,0.65)', 'rgba(245,175,205,0.6)', 'rgba(170,220,250,0.6)'];
        for (let i = 0; i < 7; i += 1) {
          const t = (i + 0.5) / 7;
          const bx = cx - w * 0.48 + t * w * 0.96;
          const by = top + h * 0.18 + 4 * t * (1 - t) * (h * 0.34) + 8;
          const pulse = 0.72 + Math.sin(time * 4 + i * 1.4) * 0.24;
          ctx.save();
          ctx.globalAlpha = pulse;
          fillCircle(ctx, bx, by, 18, tints[i % tints.length]);
          ctx.restore();
        }
        break;
      }
      // A pool of light on the floor and a glow at the shade. The radius has a
      // floor of its own, or a small table lamp lights almost nothing.
      const reach = Math.max(200, h * 1.1);
      const glow = ctx.createRadialGradient(cx, top + h * 0.2, 4, cx, top + h * 0.2, reach);
      glow.addColorStop(0, 'rgba(255, 226, 150, 0.55)');
      glow.addColorStop(0.45, 'rgba(255, 220, 140, 0.16)');
      glow.addColorStop(1, 'rgba(255, 214, 130, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, top + h * 0.2, reach, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'party': {
      // Spinning colourful disco beams across the room!
      const colors = ['rgba(224,112,138,0.22)', 'rgba(111,168,220,0.22)', 'rgba(240,200,106,0.24)', 'rgba(201,138,208,0.22)'];
      const oy = top + h * 0.62;
      ctx.save();
      for (let i = 0; i < 4; i += 1) {
        const a = time * 1.2 + (i * Math.PI) / 2;
        const dx = Math.cos(a) * 260;
        const dy = Math.abs(Math.sin(a * 0.7)) * 220 + 90;
        fillPoly(ctx, [cx, oy, cx + dx - 34, oy + dy, cx + dx + 34, oy + dy], colors[i]);
      }
      ctx.restore();
      break;
    }
    case 'ring': {
      // Cash register drawer popped open with cheerful play coins!
      fillRR(ctx, cx - w * 0.4, placed.y - h * 0.22, w * 0.8, h * 0.2, 4, '#4a4048');
      for (const ox of [-20, -4, 12, 24]) {
        fillCircle(ctx, cx + ox, placed.y - h * 0.16, 6, '#f0c86a');
      }
      break;
    }
    case 'watch': {
      // Three switchable cut-paper TV shows plus soft screen glow.
      const sx = cx - w * 0.36;
      const sy = top + h * 0.16;
      const sw = w * 0.72;
      const sh = h * 0.46;
      const ch = placed.channel ?? 0;
      ctx.save();
      ctx.beginPath();
      roundRect(ctx, sx, sy, sw, sh, 4);
      ctx.clip();
      drawTvShow(ctx, sx, sy, sw, sh, ch, time);
      ctx.restore();

      const spill = ctx.createRadialGradient(cx, top + h * 0.4, 6, cx, top + h * 0.4, w * 1.1);
      spill.addColorStop(0, 'rgba(180, 220, 245, 0.24)');
      spill.addColorStop(1, 'rgba(180, 220, 245, 0)');
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.arc(cx, top + h * 0.4, w * 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'open': {
      /*
       * The door swung open, and something behind it.
       *
       * This was a flat pale rectangle with three hairlines across it, which
       * read as a white box rather than as a fridge standing open. What sells
       * it is depth — a back wall further away than the sides, shelves with a
       * thickness you can see, and cold light falling out onto the floor.
       *
       * The shelves are drawn at the heights food is actually put on, so a
       * carton sits on a shelf rather than near one.
       */
      const left = cx - w * 0.3;
      const right = cx + w * 0.28;
      const inTop = top + h * 0.08;
      const inBottom = top + h * 0.93;

      // Light spilling out onto the floor in front of it.
      const spill = ctx.createLinearGradient(0, inBottom, 0, placed.y + 26);
      spill.addColorStop(0, 'rgba(206, 232, 240, 0.5)');
      spill.addColorStop(1, 'rgba(206, 232, 240, 0)');
      ctx.fillStyle = spill;
      fillPoly(ctx, [left, inBottom, right, inBottom,
        right + w * 0.16, placed.y + 26, left - w * 0.16, placed.y + 26]);

      // The cavity: back wall, then side and top walls angled in to it.
      const inset = w * 0.09;
      fillRR(ctx, left, inTop, right - left, inBottom - inTop, 5, '#b9ccd4');
      fillPoly(ctx, [left, inTop, right, inTop,
        right - inset, inTop + inset * 0.7, left + inset, inTop + inset * 0.7], '#a8bcc6');
      fillPoly(ctx, [left, inTop, left + inset, inTop + inset * 0.7,
        left + inset, inBottom - inset * 0.4, left, inBottom], '#c6d8de');
      fillPoly(ctx, [right, inTop, right - inset, inTop + inset * 0.7,
        right - inset, inBottom - inset * 0.4, right, inBottom], '#9fb4bf');
      // The back wall, lit.
      fillRR(ctx, left + inset, inTop + inset * 0.7,
        (right - left) - inset * 2, (inBottom - inTop) - inset * 1.1, 3, '#e4f2f6');

      // Shelves, at the heights things are actually put on.
      for (const at of [0.28, 0.5, 0.72]) {
        const y = top + h * at;
        fillRR(ctx, left + inset * 0.4, y - 3, (right - left) - inset * 0.8, 4, 2, '#f4fafc');
        ctx.save();
        ctx.globalAlpha = 0.3;
        fillRR(ctx, left + inset * 0.6, y + 1, (right - left) - inset * 1.2, 5, 2, '#7f98a4');
        ctx.restore();
      }

      // The door itself, swung wide to the right, seen edge on.
      const hinge = right + 2;
      const doorW = w * 0.2;
      fillPoly(ctx, [hinge, top + h * 0.04, hinge + doorW, top + h * 0.1,
        hinge + doorW, placed.y - h * 0.02, hinge, placed.y - h * 0.06], '#dfe8ec');
      fillPoly(ctx, [hinge, top + h * 0.04, hinge + doorW * 0.24, top + h * 0.055,
        hinge + doorW * 0.24, placed.y - h * 0.05, hinge, placed.y - h * 0.06], '#c2d0d6');
      // Its handle, on the inside face.
      fillRR(ctx, hinge + doorW * 0.55, top + h * 0.3, 5, h * 0.3, 2.5, '#9fb0b8');
      break;
    }

    case 'cook': {
      /*
       * A lit hob, and nothing else.
       *
       * This drew a pot with steam coming off it, which was fine when turning
       * the stove on was the whole of cooking. Now that pans are real objects
       * it put an imaginary pot beside the real one — so it shows the heat and
       * leaves the cooking to whatever is actually standing on it.
       */
      for (const side of [-1, 1]) {
        const rx = cx + side * w * 0.2;
        ctx.save();
        ctx.globalAlpha = 0.55 + Math.sin(time * 5 + side) * 0.12;
        const flame = ctx.createRadialGradient(rx, top + 8, 2, rx, top + 8, w * 0.22);
        flame.addColorStop(0, 'rgba(255, 190, 90, 0.95)');
        flame.addColorStop(1, 'rgba(255, 140, 60, 0)');
        ctx.fillStyle = flame;
        ctx.beginPath();
        ctx.arc(rx, top + 8, w * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    default:
      break;
  }
}

/**
 * The moment of eating or drinking, over the thing itself.
 *
 * Drawn where the food is, at the size the food is. Lifting it into her hands
 * at a smaller scale to show her holding it made the cake appear to shrink and
 * then grow back again when she finished, and a size that changes is read as
 * the amount of cake — so it said the opposite of what happened.
 *
 * A sip throws drops the colour of the drink rather than crumbs, because
 * crumbs off a glass of milk say the wrong thing about what just happened.
 */
function drawBiting(ctx, food, def, time, until, drinking = null) {
  const left = until - time;
  const swing = Math.sin(Math.max(0, Math.min(1, 1 - left / CHEW_TIME)) * Math.PI);
  if (swing <= 0) return;

  const drink = drinking ?? holds(food);
  const color = drink ? drinkColor(drink) : '#e2d3b6';
  const h = (food.h ?? def.h) * food.scale;
  ctx.save();
  ctx.globalAlpha = 0.8 * swing;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const spread = 14 + swing * 22;
    fillCircle(ctx, food.x + Math.cos(a) * spread,
      food.y - h * 0.6 + Math.sin(a) * spread * 0.6 + swing * 14,
      2.6 - i * 0.2, color);
  }
  ctx.restore();
}

/** The water she is sitting in, drawn over her so she is in it, not on it. */
function drawBathWater(ctx, item, def, time) {
  if (!def) return;
  const w = (item.w ?? def.w) * item.scale;
  const h = (item.h ?? def.h) * item.scale;
  const left = item.x - w / 2;
  const top = item.y - h;

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top + h * 0.3, w, h * 0.7);
  ctx.clip();
  ctx.globalAlpha = 0.72;
  fillRR(ctx, left + w * 0.06, top + h * 0.5, w * 0.88, h * 0.46, 8, '#a9d6e5');
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 4; i += 1) {
    const bob = Math.sin(time * 1.6 + i) * 3;
    fillEllipse(ctx, left + w * (0.2 + i * 0.2), top + h * 0.52 + bob, 11, 5, '#e8f4f8');
  }
  ctx.restore();
}

/**
 * That something is cooking, without a word of it written.
 *
 * A wait with nothing to watch is indistinguishable from a thing that is
 * broken — which is exactly how the cat read before it moved often enough to
 * be seen doing it.
 */
function drawCooking(ctx, utensil, contents, room, time) {
  if (!isOverHeat(utensil, room.items, isOn)) return;
  const progress = cookingProgress(utensil, contents);
  if (progress <= 0) return;

  // Oven baking: illuminate the stove's lower oven window with rising cupcakes!
  if (utensil.item === 'baking_tray') {
    const stove = room.items.find((i) => i.item === 'stove' && Math.abs(i.x - utensil.x) <= 90 && utensil.y <= i.y);
    if (stove) {
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(time * 5) * 0.1;
      fillRR(ctx, stove.x - 52, stove.y - 102, 104, 62, 6, '#f0a03c');
      // Rising cupcake mounds inside the warm glowing oven glass.
      const rise = 6 + progress * 14;
      for (const ox of [-26, 0, 26]) {
        fillEllipse(ctx, stove.x + ox, stove.y - 56 - rise * 0.4, 12, rise * 0.6, '#d98a4e');
      }
      ctx.restore();
    }
  }

  const top = contents.y - 26;

  // A little heat under the pan, so the stove is plainly doing the work.
  ctx.save();
  ctx.globalAlpha = 0.3 + Math.sin(time * 6) * 0.07;
  fillEllipse(ctx, utensil.x, utensil.y - 2, 34, 7, '#f0a03c');
  ctx.restore();

  // Steam.
  ctx.save();
  ctx.strokeStyle = 'rgba(240, 236, 228, 0.62)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i += 1) {
    const drift = Math.sin(time * 2.4 + i * 1.7) * 6;
    ctx.beginPath();
    ctx.moveTo(contents.x + i * 15, top);
    ctx.quadraticCurveTo(contents.x + i * 15 + drift + 5, top - 20,
      contents.x + i * 15 + drift, top - 42);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Something on a shelf in the fridge, seen through the open door.
 *
 * Drawn at the item's own position rather than at a shelf worked out here.
 * Computed in two places the two drifted apart, and she ended up tapping a
 * cake that was not where it looked.
 */
function drawInside(ctx, placed, host, catalog) {
  const hostDef = catalog.get(host.item);
  const def = catalog.get(placed.item);
  if (!hostDef || !def) return;

  const hw = (host.w ?? hostDef.w) * host.scale;
  const hh = (host.h ?? hostDef.h) * host.scale;
  const top = host.y - hh;

  ctx.save();
  // Clipped to the door opening, so nothing pokes out through the side.
  ctx.beginPath();
  ctx.rect(host.x - hw * 0.3, top + hh * 0.1, hw * 0.58, hh * 0.8);
  ctx.clip();
  ctx.translate(placed.x, placed.y);
  drawItemArt(ctx, def, placed.tint, placed.design, placed);
  ctx.restore();
}

function drawSelectionHalo(ctx, entry, catalog) {
  const { placed } = entry;
  let w = 120;
  let h = 260;

  if (entry.kind === 'item') {
    const def = catalog.get(placed.item);
    if (!def) return;
    // The placed item may override its size — a book laid flat on a pile is
    // a quarter the height of the same book standing up.
    w = (placed.w ?? def.w) * placed.scale;
    h = (placed.h ?? def.h) * placed.scale;
  }

  // A soft rounded glow rather than a hard dashed box — the old one looked
  // like a marquee tool sitting on top of drawn furniture.
  const x = placed.x - w / 2 - 12;
  const y = placed.y - h - 12;
  const bw = w + 24;
  const bh = h + 24;

  ctx.save();
  ctx.globalAlpha = 0.22;
  fillRR(ctx, x, y, bw, bh, 16, '#f0c86a');
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#f0c86a';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([13, 9]);
  roundRect(ctx, x, y, bw, bh, 16);
  ctx.stroke();
  ctx.restore();
}

/**
 * Warm twilight/sunset wash, window sky & rain streaks, and cheap radial light
 * pools (zero shadowBlur so cutaway frames stay cool on mobile).
 */
export function drawRoomAtmosphere(ctx, room, catalog, time, context = {}) {
  const tod = context?.timeOfDay ?? 'day';
  const rain = context?.rain === true;

  // Live window sky & rain streaks inside placed windows.
  for (const item of room.items ?? []) {
    if (item.item !== 'window') continue;
    const def = catalog.get('window');
    if (!def) continue;
    const w = (item.w ?? def.w) * item.scale;
    const h = (item.h ?? def.h) * item.scale;
    const lx = item.x - w * 0.41;
    const ly = item.y - h * 0.89;
    const lw = w * 0.82;
    const lh = h * 0.76;

    ctx.save();
    ctx.beginPath();
    ctx.rect(lx, ly, lw, lh);
    ctx.clip();
    if (tod === 'night') {
      ctx.fillStyle = 'rgba(20, 30, 68, 0.78)';
      ctx.fillRect(lx, ly, lw, lh);
      fillCircle(ctx, lx + lw * 0.72, ly + lh * 0.28, 8, '#f7e8c4');
      fillCircle(ctx, lx + lw * 0.26, ly + lh * 0.24, 2.2, '#f7e8c4');
      fillCircle(ctx, lx + lw * 0.44, ly + lh * 0.42, 1.8, '#f7e8c4');
    } else if (tod === 'sunset') {
      ctx.fillStyle = 'rgba(228, 134, 90, 0.42)';
      ctx.fillRect(lx, ly, lw, lh);
    }
    if (rain) {
      ctx.strokeStyle = 'rgba(220, 238, 250, 0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const rx = lx + ((i * 37 + time * 40) % lw);
        const ry = ly + ((i * 29 + time * 110) % lh);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 14);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Backyard rain streaks across outdoor rooms.
  if (rain && room.wall === '#a9cfe8') {
    ctx.save();
    ctx.strokeStyle = 'rgba(220, 238, 250, 0.45)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 16; i += 1) {
      const rx = ((i * 83 + time * 55) % ROOM_W);
      const ry = ((i * 61 + time * 210) % ROOM_H);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 7, ry + 20);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (tod === 'day') return;

  // Ambient wash capped at 0.32 indigo so dark skin & dark items stay legible.
  ctx.save();
  ctx.fillStyle = tod === 'night'
    ? 'rgba(20, 26, 58, 0.32)'
    : 'rgba(214, 122, 72, 0.12)';
  ctx.fillRect(0, 0, ROOM_W, ROOM_H);

  // Lit light sources punch warm golden pools through the twilight.
  if (tod === 'night') {
    ctx.globalCompositeOperation = 'lighter';
    for (const item of room.items ?? []) {
      if (!isOn(item)) continue;
      const sw = switchFor(item.item);
      if (!['light', 'watch', 'cook', 'party'].includes(sw)) continue;
      const def = catalog.get(item.item);
      if (!def) continue;
      const h = (item.h ?? def.h) * item.scale;
      const cy = item.y - h * (sw === 'light' ? 0.72 : 0.5);
      const r = sw === 'light' ? Math.max(240, h * 1.25) : 180;
      const glow = ctx.createRadialGradient(item.x, cy, 8, item.x, cy, r);
      glow.addColorStop(0, sw === 'watch' ? 'rgba(140, 200, 240, 0.24)' : 'rgba(255, 224, 140, 0.34)');
      glow.addColorStop(1, 'rgba(255, 224, 140, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(item.x, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Three cute procedural cut-paper TV channels (Space Rocket, Dancing Cat, Cooking Show). */
function drawTvShow(ctx, x, y, w, h, channel, time) {
  if (channel === 1) {
    // Channel 1: Dancing Cat on a pastel stage.
    ctx.fillStyle = '#f2c8d8';
    ctx.fillRect(x, y, w, h);
    const bounce = Math.abs(Math.sin(time * 4.5)) * 7;
    const cx = x + w * 0.5 + Math.sin(time * 2.2) * (w * 0.14);
    const cy = y + h * 0.68 - bounce;
    fillCircle(ctx, cx, cy, h * 0.18, '#d89a5c');
    fillPoly(ctx, [cx - 8, cy - 6, cx - 5, cy - 16, cx - 1, cy - 7], '#d89a5c');
    fillPoly(ctx, [cx + 8, cy - 6, cx + 5, cy - 16, cx + 1, cy - 7], '#d89a5c');
    fillCircle(ctx, cx - 4, cy - 2, 1.8, '#2f2b33');
    fillCircle(ctx, cx + 4, cy - 2, 1.8, '#2f2b33');
  } else if (channel === 2) {
    // Channel 2: Cooking Show pot bubbling.
    ctx.fillStyle = '#e8e2c8';
    ctx.fillRect(x, y, w, h);
    fillRR(ctx, x + w * 0.32, y + h * 0.48, w * 0.36, h * 0.36, 5, '#6f6a74');
    for (let i = -1; i <= 1; i += 1) {
      const rise = ((time * 28 + (i + 1) * 11) % 22);
      fillCircle(ctx, x + w * 0.5 + i * 12, y + h * 0.44 - rise, 3.5, '#f6f1e8');
    }
  } else {
    // Channel 0: Space Rocket cruising past stars.
    ctx.fillStyle = '#243054';
    ctx.fillRect(x, y, w, h);
    for (const [fx, fy] of [[0.18, 0.25], [0.76, 0.22], [0.62, 0.72], [0.28, 0.76]]) {
      fillCircle(ctx, x + w * fx, y + h * fy, 2, '#f7e8c4');
    }
    const rx = x + ((time * 36) % (w + 30)) - 15;
    const ry = y + h * 0.5 + Math.sin(time * 3) * 5;
    fillEllipse(ctx, rx, ry, 14, 7, '#f6f1e8');
    fillPoly(ctx, [rx + 10, ry - 6, rx + 20, ry, rx + 10, ry + 6], '#e0708a');
    fillCircle(ctx, rx - 14, ry, 4.5, '#f0a03c');
  }
}

/** Swimming fish and rising bubbles inside a fish_tank (darting upward when recently fed!). */
function drawFishLife(ctx, tank, def, time) {
  const w = (tank.w ?? def.w) * tank.scale;
  const h = (tank.h ?? def.h) * tank.scale;
  const left = tank.x - w * 0.4;
  const top = tank.y - h * 0.82;
  const iw = w * 0.8;
  const ih = h * 0.58;
  const fed = Boolean(tank.fedUntil) && time < tank.fedUntil;

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, iw, ih);
  ctx.clip();

  // Bubbles rising.
  for (let i = 0; i < 3; i += 1) {
    const bx = left + iw * (0.24 + i * 0.26);
    const by = top + ih - ((time * 24 + i * 19) % ih);
    fillCircle(ctx, bx, by, 2.4, 'rgba(240, 250, 255, 0.75)');
  }

  // Two colourful swimming fish.
  for (const [idx, color, speed] of [[0, '#f0a03c', 0.9], [1, '#e0708a', -0.75]]) {
    const phase = time * speed + idx * 2.1;
    const fx = left + iw * (0.5 + Math.sin(phase) * 0.34);
    const fy = fed
      ? top + ih * 0.22 + Math.sin(time * 6 + idx) * 4
      : top + ih * (0.42 + idx * 0.22) + Math.cos(phase * 1.4) * 5;
    const dir = Math.cos(phase) * speed >= 0 ? 1 : -1;
    fillEllipse(ctx, fx, fy, 9, 5, color);
    fillPoly(ctx, [fx - dir * 8, fy, fx - dir * 14, fy - 4.5, fx - dir * 14, fy + 4.5], color);
    fillCircle(ctx, fx + dir * 4, fy - 1, 1.3, '#2f2b33');
  }

  if (fed) {
    for (let i = 0; i < 4; i += 1) {
      fillCircle(ctx, left + iw * (0.25 + i * 0.16), top + 7 + Math.sin(time * 4 + i) * 2, 2.2, '#d9a24e');
    }
  }
  ctx.restore();
}

/**
 * Renders the whole house into a small JPEG for the menu.
 *
 * Kept deliberately small — ten of these live in localStorage alongside the
 * worlds themselves, and blowing the quota would cost Rotem her houses.
 *
 * @param {string[]} roomIds in cutaway order: top-left, top-right, then below
 */
export function renderHouseThumbnail(world, roomIds, catalog, width = 240, buildingId = null) {
  // A house at a tenth of its size: nothing about a soft shadow survives that.
  setPaperShadows(false);
  const building = world.buildings?.find((b) => b.id === buildingId) ?? world.buildings?.[0];
  if (!building) return null;
  const cellW = width / 2;
  const cellH = (cellW * ROOM_H) / ROOM_W;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(cellH * 2);

  const ctx = canvas.getContext('2d');
  roomIds.forEach((id, index) => {
    const room = building.rooms[id];
    if (!room) return;
    ctx.save();
    ctx.translate((index % 2) * cellW, Math.floor(index / 2) * cellH);
    ctx.beginPath();
    ctx.rect(0, 0, cellW, cellH);
    ctx.clip();
    ctx.scale(cellW / ROOM_W, cellH / ROOM_H);
    drawRoomShell(ctx, room);
    const cast = world.characters.filter((c) => c.room === id && c.building === building.id);
    drawRoomContents(ctx, room, cast, catalog, 0);
    ctx.restore();
  });

  setPaperShadows(true);
  return canvas.toDataURL('image/jpeg', 0.68);
}
