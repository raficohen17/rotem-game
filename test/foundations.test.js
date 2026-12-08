import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createWorld, migrateWorld, placeItem, placeCharacter, HOUSE_LAYOUT, WALL_STYLES,
} from '../js/model/world.js';
import { createAudio, CUES, MUTED_KEY } from '../js/core/audio.js';
import { createJuice } from '../js/core/juice.js';
import { createRoomScene } from '../js/scenes/room.js';
import { createHouse } from '../js/scenes/house.js';
import { createStreet } from '../js/scenes/street.js';
import { createMenu } from '../js/scenes/menu.js';
import { tabRow } from '../js/ui/widgets.js';
import { stubGame, withDocument } from './helpers/stubs.js';
import { recordingContext } from './helpers/recorder.js';

function tapControl(scene, control) {
  scene.onTap(control.x + control.w / 2, control.y + control.h / 2);
}

test('selecting a multi-colour item offers a colour pip that cycles every tint including all 8 marker colours', () => {
  const game = stubGame();
  const room = game.building.rooms[HOUSE_LAYOUT[0]];
  const marker = placeItem('marker', 600, 470);
  room.items.push(marker);

  const scene = createRoomScene(game, HOUSE_LAYOUT[0]);
  const sx = 20 + marker.x * 1.033;
  const sy = 22 + (marker.y - 20) * 1.033;
  scene.onPointerDown(sx, sy);
  scene.onPointerUp(sx, sy);

  const seen = new Set([marker.tint]);
  for (let i = 0; i < 8; i += 1) {
    const colorBtn = scene.allControls().find((c) => c.id === 'color');
    assert.ok(colorBtn, 'colour cycle pip is offered on marker');
    tapControl(scene, colorBtn);
    seen.add(marker.tint);
  }
  assert.equal(seen.size, 8, 'all 8 marker colours are reachable');
  assert.equal(marker.tint, 0, 'wraps cleanly back to tint 0');
});

test('a single-colour item does not offer a colour pip', () => {
  const game = stubGame();
  const room = game.building.rooms[HOUSE_LAYOUT[0]];
  room.items = [placeItem('glass', 500, 470)];
  const scene = createRoomScene(game, HOUSE_LAYOUT[0]);
  const sx = 20 + 500 * 1.033;
  const sy = 22 + (470 - 20) * 1.033;
  scene.onPointerDown(sx, sy);
  scene.onPointerUp(sx, sy);

  assert.equal(scene.allControls().find((c) => c.id === 'color'), undefined);
});

test('play pips and arrange pips are separated by an 18px gap on a switchable item', () => {
  const game = stubGame();
  const room = game.building.rooms[HOUSE_LAYOUT[0]];
  const stove = placeItem('stove', 600, 470);
  room.items = [stove];
  const scene = createRoomScene(game, HOUSE_LAYOUT[0]);
  scene.onPointerDown(20 + 600 * 1.033, 22 + 400 * 1.033);
  scene.onPointerUp(20 + 600 * 1.033, 22 + 400 * 1.033);

  const controls = scene.allControls();
  const flick = controls.find((c) => c.id === 'flick');
  const color = controls.find((c) => c.id === 'color');
  assert.ok(flick && color, 'both play and arrange pips exist');
  assert.equal(Math.round(color.x - (flick.x + flick.w)), 18);
});

test('wallStyle persists through save/load and repairs invalid values to plain', () => {
  const world = createWorld('Walls');
  world.buildings[0].rooms.bedroom.wallStyle = 'stars';
  world.buildings[0].rooms.kitchen.wallStyle = 'nonsense';

  const reloaded = migrateWorld(JSON.parse(JSON.stringify(world)));
  assert.equal(reloaded.buildings[0].rooms.bedroom.wallStyle, 'stars');
  assert.equal(reloaded.buildings[0].rooms.kitchen.wallStyle, 'plain');
  assert.ok(WALL_STYLES.includes('stripes') && WALL_STYLES.includes('brick'));
});

test('wide furniture is clamped inside room walls', () => {
  const game = stubGame();
  const room = game.building.rooms[HOUSE_LAYOUT[0]];
  const bunk = placeItem('bunk_bed', 500, 470);
  room.items = [bunk];
  const scene = createRoomScene(game, HOUSE_LAYOUT[0]);

  scene.onPointerDown(20 + 500 * 1.033, 22 + 350 * 1.033);
  scene.onPointerMove(20 + 5 * 1.033, 22 + 350 * 1.033);
  scene.onPointerUp(20 + 5 * 1.033, 22 + 350 * 1.033);

  assert.ok(bunk.x >= 150, `bunk_bed left edge stays inside wall (x=${bunk.x})`);
});

test('drawer pages cleanly when a tab holds more than 10 entries and clears the close button', () => {
  const game = stubGame();
  const home = game.building.id;
  for (let i = 0; i < 11; i += 1) {
    game.world.characters.push({
      ...placeCharacter(undefined, HOUSE_LAYOUT[0], 200 + i * 70, 470),
      building: home,
    });
  }
  const scene = createRoomScene(game, HOUSE_LAYOUT[0]);
  scene.onTap(1240, 676); // open drawer
  const row = tabRow(3 + game.catalog.categories.length);
  scene.onTap(row.at(0) + row.w / 2, row.y + row.h / 2); // people tab

  const next = scene.allControls().find((c) => c.id === 'pageNext');
  const drawerBtn = scene.allControls().find((c) => c.id === 'drawer');
  assert.ok(next, 'next page arrow appears when >10 entries');
  assert.ok(next.x + next.w + 24 <= drawerBtn.x, 'pageNext leaves >=24px gap before drawer close');
  assert.equal(scene.allControls().find((c) => c.id === 'pagePrev'), undefined, 'no prev on page 0');

  tapControl(scene, next);
  assert.ok(scene.allControls().find((c) => c.id === 'pagePrev'), 'prev arrow appears on page 1');
});

test('eating food from the cutaway house consumes a slice via actOnce instead of occupying the plate', () => {
  const game = stubGame();
  const room = game.building.rooms[HOUSE_LAYOUT[0]];
  const cake = placeItem('cake', 330, 470);
  cake.left = 4;
  room.items = [cake];
  const her = game.world.characters[0];
  her.room = HOUSE_LAYOUT[0];
  her.x = 320;
  her.y = 470;

  const scene = createHouse(game);
  // Tap character in top-left room (bedroom) to pick her up.
  const scale = 516 / 1200;
  scene.onTap(85 + 20 + her.x * scale, 168 + 20 + (her.y - 140) * scale);

  const eatBtn = scene.allControls().find((c) => c.id === `do:${cake.uid}`);
  assert.ok(eatBtn, 'eat action button is offered in the cutaway');
  tapControl(scene, eatBtn);

  assert.equal(cake.left, 3, 'a slice of cake was eaten');
  assert.equal(her.using, undefined, 'character is not stuck occupying the cake');
});

test('cutaway house exterior reflects building.front wall and roof colours', () => {
  const captureStops = (front) => {
    const game = stubGame();
    game.building.front = front;
    const rec = recordingContext();
    const stops = [];
    const origGrad = rec.ctx.createLinearGradient.bind(rec.ctx);
    rec.ctx.createLinearGradient = (...args) => {
      const g = origGrad(...args);
      const origStop = g.addColorStop.bind(g);
      g.addColorStop = (offset, color) => { stops.push(color); return origStop(offset, color); };
      return g;
    };
    createHouse(game).draw(rec.ctx);
    return stops;
  };

  const stopsA = captureStops({ wall: 0, roof: 0, roofStyle: 0, door: 0, window: 0 });
  const stopsB = captureStops({ wall: 5, roof: 1, roofStyle: 0, door: 0, window: 0 });

  assert.notDeepEqual(stopsA, stopsB, 'changing building.front changes the rendered cutaway colours');
});

test('mute buttons on Menu and Street stay clear of Delete and Paint Brush controls', () => {
  const game = stubGame();
  game.worlds = Array.from({ length: 5 }, (_, i) => ({ ...game.world, id: `w${i}`, name: `House ${i + 1}` }));
  const menu = createMenu(game);
  const menuMute = menu.controls.find((c) => c.id === 'mute');
  const slot4Delete = menu.controls.find((c) => c.id === 'delete:4');
  assert.ok(menuMute && slot4Delete);
  assert.ok(menuMute.x + menuMute.w < slot4Delete.x, 'Menu mute clears Slot 4 delete horizontally');
  assert.ok(menuMute.y + menuMute.h < slot4Delete.y, 'Menu mute clears Slot 4 delete vertically');

  const streetGame = stubGame();
  while (streetGame.world.buildings.length < 3) {
    streetGame.world.buildings.push({ ...streetGame.world.buildings[0], id: `b${streetGame.world.buildings.length}` });
  }
  const street = createStreet(streetGame);
  const streetMute = street.allControls().find((c) => c.id === 'mute');
  const lastBrush = street.allControls().find((c) => c.id === `paint:${streetGame.world.buildings[2].id}`);
  assert.ok(streetMute && lastBrush);
  assert.ok(lastBrush.y - (streetMute.y + streetMute.h) >= 10, 'Street chrome clears Building 2 paint brush by >=10px');
});

test('procedural Web Audio respects mute persistence, plays all 11 cues and degrades safely without AudioContext', () => {
  const mem = new Map();
  const backend = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v),
  };

  let createdOscillators = 0;
  class FakeAudioContext {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; }
    resume() { this.state = 'running'; }
    suspend() { this.state = 'suspended'; }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createOscillator() {
      createdOscillators += 1;
      return {
        type: 'sine',
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}, start() {}, stop() {},
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
    createBufferSource() { return { buffer: null, connect() {}, start() {}, stop() {} }; }
    createBiquadFilter() {
      return {
        type: 'bandpass',
        frequency: { setValueAtTime() {} },
        Q: { setValueAtTime() {} },
        connect() {},
      };
    }
  }

  const audio = createAudio(backend, FakeAudioContext);
  assert.equal(audio.isMuted(), false);
  for (const cue of CUES) {
    assert.equal(audio.play(cue), true, `cue ${cue} plays`);
  }
  assert.ok(createdOscillators > 0);

  audio.setMuted(true);
  assert.equal(mem.get(MUTED_KEY), '1');
  assert.equal(audio.play('tap'), false, 'muted audio does not play');

  // Re-created instance reads persisted mute state.
  const reloaded = createAudio(backend, FakeAudioContext);
  assert.equal(reloaded.isMuted(), true);

  // Missing AudioContext fails silently without throwing.
  const silent = createAudio(null, null);
  assert.equal(silent.play('drop'), false);
});

test('ephemeral cut-paper juice activates briefly and settles cleanly back to idle', () => {
  const juice = createJuice();
  assert.equal(juice.hasActive(1), false);

  juice.pop('item-1', 1.0, 'drop');
  juice.burst(300, 300, 1.0, 'confetti', 'bedroom');
  assert.equal(juice.hasActive(1.1), true);

  const scale = juice.scaleFor('item-1', 1.08);
  assert.ok(scale && scale.sx !== 1 && scale.sy !== 1);

  const rec = recordingContext();
  withDocument(() => juice.drawBursts(rec.ctx, 1.2, 'bedroom'));
  assert.ok(rec.ops.length > 0, 'active burst draws particles');

  assert.equal(juice.hasActive(2.0), false, 'expires cleanly so pace.js drops back to 16 FPS');
  assert.equal(juice.scaleFor('item-1', 2.0), null);
});
