/**
 * The street the buildings stand on.
 *
 * A world used to be one house, and the way out of it was the shelf of worlds.
 * Now the way out is here: three plots side by side, a pavement in front of
 * them, and a road. Tapping a building opens its cutaway; anybody standing on
 * the pavement can be sent into any of them.
 *
 * The buildings are drawn at about a third of the size a room is, which is the
 * same trick the cutaway plays — small enough that three fit, large enough
 * that a child can tell a school from a house.
 */

import { button, hitTest, drawButtons, drawTitle, COLORS, TOUCH } from '../ui/widgets.js';
import { fillRR, fillCircle, fillEllipse, strokeLine, shade, setPaperShadows } from '../render/shapes.js';
import { drawIcon } from '../ui/icons.js';
import { drawFront, drawPlot } from '../render/building.js';
import { drawCharacter, charHeight, CHAR_H, CHAR_W } from '../render/character.js';
import { CLOTH_COLORS } from '../model/character.js';
import { createBuilding, MAX_BUILDINGS, FRONT_ROOM, TIMES_OF_DAY } from '../model/world.js';
import { planEntry, beginTrip, isWalking } from '../model/travel.js';
import { ROOM_W } from '../render/room.js';
import { hasLockedGifts } from '../model/unlocks.js';
import { createExterior } from './exterior.js';
import { createMailboxScene } from './mailbox.js';

/** The street in its own coordinates, the way a room has its own. */
export const STREET_W = 1200;

/** Where the street sits on the screen. */
const ORIGIN_X = 40;

/** The line the buildings and the people stand on. */
export const PAVEMENT_Y = 452;

/** Where a character's feet go on the pavement. */
export const WALK_Y = 512;

/** People are drawn small out here, so that a building can tower over them. */
const PEOPLE_SCALE = 0.46;

const PLOT = { w: 370, gap: 30, top: 116, x: 20 };

/** The plot boxes, in street coordinates. */
export function plotBox(index) {
  return {
    x: PLOT.x + index * (PLOT.w + PLOT.gap),
    y: PLOT.top,
    w: PLOT.w,
    h: PAVEMENT_Y - PLOT.top,
  };
}

/** Where a building's front door meets the pavement, in street coordinates. */
export function doorX(index) {
  const box = plotBox(index);
  return box.x + box.w / 2;
}

/** Street coordinates to screen. */
function toScreen(box) {
  return { ...box, x: box.x + ORIGIN_X };
}

export function createStreet(game) {
  // Nudged to y=16 so top-right chrome keeps a 10px gap above Building 2's paint brush (y=98).
  const back = button('back', 1186, 16, TOUCH, TOUCH, { icon: 'home', round: true });
  const mute = () => button('mute', 1106, 16, TOUCH, TOUCH, {
    icon: game.audio?.isMuted?.() ? 'soundOff' : 'soundOn',
    round: true,
  });
  const rainBtn = () => button('rain', 1026, 16, TOUCH, TOUCH, {
    icon: 'rain',
    active: game.world.rain === true,
    round: true,
  });
  const timeBtn = () => {
    const tod = game.world.timeOfDay ?? 'day';
    const icon = tod === 'night' ? 'moon' : tod === 'sunset' ? 'sunset' : 'sun';
    return button('time', 946, 16, TOUCH, TOUCH, { icon, round: true });
  };
  const headerControls = () => [timeBtn(), rainBtn(), mute(), back];
  // Clamped inside x <= 1256 and sitting below plotBox(2) (bottom=452) so it never overlaps buildings.
  const mailboxBtn = () => (traveller
    ? []
    : [button('mailbox', 1182, PAVEMENT_Y + 2, TOUCH, TOUCH, {})]);

  /** The character picked up, waiting to be sent somewhere. */
  let traveller = null;

  const buildings = () => game.world.buildings;

  function plots() {
    const out = [];
    for (let i = 0; i < MAX_BUILDINGS; i += 1) {
      const box = toScreen(plotBox(i));
      const building = buildings()[i];
      out.push(button(building ? `enter:${building.id}` : `build:${i}`,
        box.x, box.y, box.w, box.h, { building, index: i }));
    }
    return out;
  }

  /** Somebody standing on the pavement, under this point. */
  function personAt(x, y) {
    const reach = Math.max(CHAR_W * PEOPLE_SCALE, TOUCH) / 2;
    return game.charactersOutside().find((c) => {
      const cx = ORIGIN_X + c.x;
      return x >= cx - reach && x <= cx + reach
        && y >= WALK_Y - charHeight(c.spec) * PEOPLE_SCALE && y <= WALK_Y + 10;
    }) ?? null;
  }

  /** A badge over each building she could be sent into. */
  function walkTargets() {
    if (!traveller) return [];
    return buildings().map((building, i) => {
      const box = toScreen(plotBox(i));
      return button(`walk:${building.id}`, box.x + box.w / 2 - TOUCH / 2,
        box.y + box.h * 0.52, TOUCH, TOUCH,
        { icon: 'walk', round: true, tone: 'good', iconScale: 1.15, building, index: i });
    });
  }

  /**
   * A paintbrush on each building, for designing its outside.
   *
   * On the building rather than on a bar somewhere: the same rule as the
   * controls that float over a selected object indoors — the button is next to
   * the thing it acts on.
   */
  function brushes() {
    if (traveller) return [];
    return buildings().map((building, i) => {
      const box = toScreen(plotBox(i));
      return button(`paint:${building.id}`, box.x + box.w - 64, box.y - 18, 56, 56,
        { icon: 'paint', round: true, tone: 'accent', iconScale: 0.75, building });
    });
  }

  function addBuilding(index) {
    if (buildings().length >= MAX_BUILDINGS) return;
    // Named for the plot it stands on, so two buildings are never both "House".
    const building = createBuilding(`House ${buildings().length + 1}`);
    game.world.buildings.push(building);
    game.persist();
    void index;
  }

  return {
    controls: [back],

    allControls: () => [...plots(), ...mailboxBtn(), ...brushes(), ...walkTargets(), ...headerControls()],

    onTap(x, y) {
      // Sending somebody somewhere beats opening what is underneath.
      const badge = hitTest(walkTargets(), x, y);
      if (badge) {
        const legs = planEntry(badge.building.id, doorX(badge.index), FRONT_ROOM, ROOM_W / 2, ROOM_W);
        beginTrip(traveller, legs);
        traveller = null;
        game.audio?.play('tap');
        game.persist();
        return;
      }

      const brush = hitTest(brushes(), x, y);
      if (brush) {
        game.audio?.play('tap');
        game.setScene(createExterior(game, brush.building,
          () => game.setScene(createStreet(game))));
        return;
      }

      const person = personAt(x, y);
      if (person) {
        traveller = traveller === person ? null : person;
        game.audio?.play('tap');
        return;
      }
      if (traveller) { traveller = null; return; }

      const hit = hitTest([...plots(), ...mailboxBtn(), ...headerControls()], x, y);
      if (!hit) return;
      if (hit.id === 'mailbox') {
        game.audio?.play('tap');
        game.setScene(createMailboxScene(game, () => game.setScene(createStreet(game))));
        return;
      }
      if (hit.id === 'time') {
        const idx = TIMES_OF_DAY.indexOf(game.world.timeOfDay ?? 'day');
        game.world.timeOfDay = TIMES_OF_DAY[(idx + 1) % TIMES_OF_DAY.length];
        game.audio?.play('switch');
        game.captureThumb();
        game.persist();
        return;
      }
      if (hit.id === 'rain') {
        if (game.world.rain) delete game.world.rain;
        else game.world.rain = true;
        game.audio?.play('switch');
        game.persist();
        return;
      }
      if (hit.id === 'mute') { game.audio?.toggleMute?.(); return; }
      if (hit.id === 'back') { game.audio?.play('tap'); game.goMenu(); return; }

      const [kind] = hit.id.split(':');
      if (kind === 'build') { game.audio?.play('drop'); addBuilding(hit.index); return; }
      if (kind === 'enter') { game.audio?.play('tap'); game.openBuilding(hit.building); }
    },

    draw(ctx) {
      const tod = game.world.timeOfDay ?? 'day';
      const rain = game.world.rain === true;
      drawSky(ctx, tod, rain, game.time);
      drawRoad(ctx, rain, game.time);

      for (let i = 0; i < MAX_BUILDINGS; i += 1) {
        const box = toScreen(plotBox(i));
        const building = buildings()[i];
        if (building) drawFront(ctx, building, box);
        else drawPlot(ctx, box);
      }
      drawStreetFurniture(ctx, hasLockedGifts(game.unlocks), game.time);

      // Empty plots get a plus, drawn after the buildings so it is never behind
      // one, and only while there is somewhere to put another building.
      for (let i = buildings().length; i < MAX_BUILDINGS; i += 1) {
        const box = toScreen(plotBox(i));
        drawIcon(ctx, 'plus', box.x + box.w / 2, box.y + box.h * 0.76, '#7d7078', 1.8);
      }

      // People on the pavement are drawn at 46%, where the paper shadow is a
      // smudge and costs more than everything else about them.
      setPaperShadows(false);
      for (const person of game.charactersOutside()) {
        ctx.save();
        ctx.translate(ORIGIN_X + person.x, WALK_Y);
        ctx.scale(PEOPLE_SCALE, PEOPLE_SCALE);
        drawCharacter(ctx, person.spec, game.time, {
          walking: isWalking(person),
          facing: person.facing ?? 1,
          pose: 'stand',
        });
        if (rain) {
          drawUmbrella(ctx, CLOTH_COLORS[person.spec?.topColor ?? 0] ?? '#e0708a', charHeight(person.spec));
        }
        ctx.restore();
        if (rain && isWalking(person)) {
          drawSplash(ctx, ORIGIN_X + person.x, WALK_Y, game.time);
        }
        if (person === traveller) drawPickedUp(ctx, person);
      }

      setPaperShadows(true);
      if (rain) drawStreetRain(ctx, game.time);

      drawTitle(ctx, game.world.name, 40, 66, 34);
      if (traveller) drawButtons(ctx, walkTargets());
      drawButtons(ctx, [...brushes(), ...headerControls()]);
    },
  };
}

function drawSky(ctx, tod = 'day', rain = false, time = 0) {
  const sky = ctx.createLinearGradient(0, 0, 0, PAVEMENT_Y);
  if (tod === 'night') {
    sky.addColorStop(0, '#18203c');
    sky.addColorStop(1, '#364468');
  } else if (tod === 'sunset') {
    sky.addColorStop(0, '#6a4b74');
    sky.addColorStop(0.55, '#d47c6a');
    sky.addColorStop(1, '#f0ba78');
  } else {
    sky.addColorStop(0, rain ? '#58708a' : '#68a2d4');
    sky.addColorStop(1, rain ? '#8fa4b8' : '#bddcf0');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, PAVEMENT_Y);

  if (tod === 'night') {
    // Moon and gentle stars.
    fillCircle(ctx, 820, 74, 24, '#f7e8c4');
    fillCircle(ctx, 830, 68, 20, '#1e2746');
    for (const [sx, sy, r] of [[150, 72, 2.5], [340, 52, 2], [520, 86, 2.8], [710, 44, 2.2], [900, 94, 2.4]]) {
      const tw = 0.55 + Math.sin(time * 2 + sx) * 0.3;
      ctx.save();
      ctx.globalAlpha = tw;
      fillCircle(ctx, sx, sy, r, '#f7e8c4');
      ctx.restore();
    }
  } else if (!rain) {
    // Cheerful sun (high at day, low warm orb at sunset).
    const sy = tod === 'sunset' ? 148 : 82;
    fillCircle(ctx, 790, sy, tod === 'sunset' ? 36 : 28, tod === 'sunset' ? '#f7c873' : '#f7dc7a');
  }

  ctx.save();
  ctx.globalAlpha = rain ? 0.34 : 0.24;
  const cloudColor = rain ? '#cdd6e0' : '#f6f1e8';
  for (const [x, y, r] of [[210, 108, 34], [252, 118, 26], [620, 92, 30], [662, 102, 24]]) {
    fillCircle(ctx, x, y, r, cloudColor);
  }
  ctx.restore();
}

function drawRoad(ctx, rain = false, time = 0) {
  // Pavement, kerb, road.
  ctx.fillStyle = '#b9b2a6';
  ctx.fillRect(0, PAVEMENT_Y, 1280, 88);
  ctx.fillStyle = shade('#b9b2a6', -0.12);
  ctx.fillRect(0, PAVEMENT_Y, 1280, 6);
  ctx.fillStyle = '#8f887f';
  ctx.fillRect(0, PAVEMENT_Y + 88, 1280, 10);
  ctx.fillStyle = '#4a4650';
  ctx.fillRect(0, PAVEMENT_Y + 98, 1280, 720 - PAVEMENT_Y - 98);

  // Paving joints, so the pavement is a surface and not a band of colour.
  ctx.save();
  ctx.globalAlpha = 0.25;
  for (let x = 40; x < 1280; x += 96) {
    ctx.fillStyle = '#8f887f';
    ctx.fillRect(x, PAVEMENT_Y + 8, 3, 78);
  }
  ctx.restore();

  if (rain) {
    // Rippling puddles along the pavement.
    ctx.save();
    for (const [px, py, rx] of [[280, PAVEMENT_Y + 56, 36], [760, PAVEMENT_Y + 64, 42], [1080, PAVEMENT_Y + 54, 30]]) {
      fillEllipse(ctx, px, py, rx, 7, 'rgba(130, 178, 212, 0.45)');
      const ring = ((time * 24 + px) % rx);
      ctx.strokeStyle = 'rgba(220, 240, 255, 0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(px, py, ring, ring * 0.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The centre line of the road.
  ctx.save();
  ctx.globalAlpha = 0.7;
  for (let x = 30; x < 1280; x += 140) {
    fillRR(ctx, x, 660, 76, 8, 4, '#e8dfc8');
  }
  ctx.restore();
}

/** A colourful cut-paper umbrella held over a character walking in the rain. */
function drawUmbrella(ctx, color, height) {
  const topY = -height - 34;
  strokeLine(ctx, 22, -height * 0.45, 22, topY + 6, '#3f3a45', 5);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(22, topY + 18, 72, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  fillCircle(ctx, 22, topY - 56, 6, shade(color, 0.25));
}

function drawSplash(ctx, x, y, time) {
  const r = 6 + ((time * 36) % 14);
  ctx.save();
  ctx.strokeStyle = 'rgba(200, 232, 250, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y + 2, r, r * 0.3, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Lightweight clipped diagonal rain streaks (fixed pool, 16 FPS safe). */
function drawStreetRain(ctx, time) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 1280, 720);
  ctx.clip();
  ctx.strokeStyle = 'rgba(220, 238, 252, 0.42)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 18; i += 1) {
    const rx = ((i * 79 + time * 60) % 1280);
    const ry = ((i * 53 + time * 260) % 700);
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 8, ry + 22);
    ctx.stroke();
  }
  ctx.restore();
}

/** The ring round whoever is picked up, so it is obvious who will be sent. */
function drawPickedUp(ctx, person) {
  ctx.save();
  ctx.strokeStyle = COLORS.buttonActive;
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 8]);
  const w = CHAR_W * PEOPLE_SCALE;
  const h = CHAR_H * PEOPLE_SCALE;
  ctx.strokeRect(ORIGIN_X + person.x - w / 2, WALK_Y - h, w, h + 8);
  ctx.restore();
}

/**
 * What stands along the pavement between the buildings.
 *
 * Placed in the gaps rather than anywhere: a tree in front of a door is a tree
 * she has to walk through, and it would hide the one thing on a building that
 * says how to get in. Fixed rather than random, so the street she comes back to
 * is the street she left.
 */
function drawStreetFurniture(ctx, hasGifts = false, time = 0) {
  const gaps = [];
  for (let i = 0; i < MAX_BUILDINGS - 1; i += 1) {
    const box = plotBox(i);
    gaps.push(ORIGIN_X + box.x + box.w + PLOT.gap / 2);
  }
  const ends = [ORIGIN_X + plotBox(0).x - 14, ORIGIN_X + plotBox(MAX_BUILDINGS - 1).x
    + plotBox(0).w + 14];

  drawTree(ctx, gaps[0], PAVEMENT_Y + 34);
  drawLamp(ctx, gaps[1] ?? ends[1], PAVEMENT_Y + 34);
  drawBench(ctx, ends[0] + 40, PAVEMENT_Y + 62);
  drawPostBox(ctx, ends[1] - 26, PAVEMENT_Y + 68, hasGifts, time);
}

function drawTree(ctx, x, y) {
  fillRR(ctx, x - 7, y - 74, 14, 76, 4, '#7a5a44');
  for (const [dx, dy, r] of [[0, -104, 40], [-26, -86, 28], [26, -88, 26], [0, -74, 26]]) {
    fillCircle(ctx, x + dx, y + dy, r, '#4f7a4a');
  }
  fillCircle(ctx, x - 14, y - 112, 16, shade('#4f7a4a', 0.16));
}

/**
 * A street lamp, its arm reaching back over the pavement it stands on.
 *
 * Leaning the other way put the lantern over the next plot, which is a lamp
 * post belonging to a building it is not standing in front of.
 */
function drawLamp(ctx, x, y) {
  fillRR(ctx, x - 5, y - 150, 10, 152, 4, '#4a4650');
  fillRR(ctx, x - 30, y - 156, 34, 8, 4, '#4a4650');
  fillRR(ctx, x - 40, y - 150, 22, 16, 5, '#f0c86a');
  // The pool of light it casts, which is what makes it a lamp and not a pole.
  ctx.save();
  ctx.globalAlpha = 0.18;
  fillCircle(ctx, x - 29, y - 130, 46, '#f0c86a');
  ctx.restore();
}

function drawBench(ctx, x, y) {
  fillRR(ctx, x - 46, y - 22, 92, 10, 4, '#8a6a4a');
  fillRR(ctx, x - 46, y - 44, 92, 9, 4, '#8a6a4a');
  for (const dx of [-38, 38]) fillRR(ctx, x + dx - 4, y - 22, 8, 24, 3, '#5b5266');
}

function drawPostBox(ctx, x, y, hasGifts = false, time = 0) {
  fillRR(ctx, x - 16, y - 62, 32, 62, 6, '#b04a4a');
  fillRR(ctx, x - 18, y - 70, 36, 12, 6, shade('#b04a4a', -0.2));
  fillRR(ctx, x - 9, y - 50, 18, 5, 2, '#2f2b33');
  if (hasGifts) {
    // Raised bright flag + gentle golden shimmer inviting Rotem to tap for surprise parcels.
    const pulse = 0.6 + 0.4 * Math.sin(time * 4);
    fillRR(ctx, x + 16, y - 72, 4, 26, 2, '#f0e6d2');
    fillRR(ctx, x + 16, y - 72, 16, 10, 3, '#e04f5f');
    ctx.save();
    ctx.globalAlpha = pulse;
    fillCircle(ctx, x + 22, y - 78, 5, '#f0c86a');
    ctx.restore();
  }
}
