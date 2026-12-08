import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createWorld, migrateWorld, placeItem, placeCharacter, HOUSE_LAYOUT,
} from '../js/model/world.js';
import { createCharacterSpec } from '../js/model/character.js';
import {
  OUTFIT_KEYS, applyOutfit, saveEditedOutfit, specForSlot,
} from '../js/model/wardrobe.js';
import { kickBall, stepBalls } from '../js/model/physics.js';
import { chooseSpot } from '../js/model/catlife.js';
import { createStreet } from '../js/scenes/street.js';
import { createHouse } from '../js/scenes/house.js';
import { createRoomScene } from '../js/scenes/room.js';
import { stubGame, stubCatalog } from './helpers/stubs.js';

function tap(scene, btn) {
  scene.onTap(btn.x + btn.w / 2, btn.y + btn.h / 2);
}

test('Time and Rain are two independent controls that persist and clear the chimney and brush', () => {
  const game = stubGame();
  const street = createStreet(game);
  const timeBtn = street.allControls().find((c) => c.id === 'time');
  const rainBtn = street.allControls().find((c) => c.id === 'rain');
  assert.ok(timeBtn && rainBtn);
  assert.equal(timeBtn.x, 946, 'clears cutaway chimney (x=880..940)');
  assert.equal(timeBtn.y, 16, 'clears Building 2 paint brush');

  assert.equal(game.world.timeOfDay, 'day');
  tap(street, timeBtn);
  assert.equal(game.world.timeOfDay, 'sunset');
  tap(street, timeBtn);
  assert.equal(game.world.timeOfDay, 'night');
  tap(street, timeBtn);
  assert.equal(game.world.timeOfDay, 'day', 'wraps cleanly without forcing rain');

  tap(street, rainBtn);
  assert.equal(game.world.rain, true);
  const reloaded = migrateWorld(JSON.parse(JSON.stringify(game.world)));
  assert.equal(reloaded.rain, true);
});

test('Wardrobe stores garment-only OUTFIT_KEYS so hair/skin edits stay unified across all 3 hangers', () => {
  const c = placeCharacter({ ...createCharacterSpec(), hair: 3, skin: 2 }, 'bedroom', 400, 470, 'b1');
  const originalTop = c.spec.top;

  // Switch to Cozy Pajamas (Slot 1).
  applyOutfit(c, 1);
  assert.equal(c.activeOutfit, 1);
  assert.equal(c.spec.hair, 3, 'identity preserved on outfit swap');

  // Edit hair (identity) AND bottomColor (outfit) while editing Slot 1.
  const edited = { ...specForSlot(c, 1), hair: 9, skin: 5, bottomColor: 7 };
  saveEditedOutfit(c, 1, edited);
  assert.equal(c.spec.hair, 9);
  assert.equal(c.spec.bottomColor, 7);

  // Switch back to Slot 0 (Everyday): hair & skin STAY 9 & 5, while clothes restore Everyday!
  applyOutfit(c, 0);
  assert.equal(c.spec.hair, 9, 'hair edit persisted across hangers');
  assert.equal(c.spec.skin, 5, 'skin edit persisted across hangers');
  assert.equal(c.spec.top, originalTop, 'everyday top restored');

  // Survives save/reload.
  const world = createWorld('Wardrobe');
  world.characters.push({ ...c, building: world.buildings[0].id });
  const reloaded = migrateWorld(JSON.parse(JSON.stringify(world)));
  assert.equal(reloaded.characters[0].outfits.length, 3);
  assert.equal(Object.keys(reloaded.characters[0].outfits[0]).length, OUTFIT_KEYS.length);
});

test('lit TV cycles through 3 channels and persists', () => {
  const game = stubGame();
  const room = game.building.rooms[HOUSE_LAYOUT[0]];
  const tv = placeItem('tv', 500, 470);
  tv.on = true;
  room.items = [tv];

  const scene = createRoomScene(game, HOUSE_LAYOUT[0]);
  scene.onPointerDown(20 + 500 * 1.033, 22 + 400 * 1.033);
  scene.onPointerUp(20 + 500 * 1.033, 22 + 400 * 1.033);

  const chBtn = scene.allControls().find((c) => c.id === 'tvChannel');
  assert.ok(chBtn, 'lit TV offers channel pip');
  tap(scene, chBtn);
  assert.equal(tv.channel, 1);
  tap(scene, chBtn);
  assert.equal(tv.channel, 2);

  const reloaded = migrateWorld(JSON.parse(JSON.stringify(game.world)));
  assert.equal(reloaded.buildings[0].rooms[HOUSE_LAYOUT[0]].items[0].channel, 2);
});

test('ball kicks roll smoothly, bounce inside room walls, and settle cleanly to idle', () => {
  const ball = placeItem('ball', 1100, 470);
  assert.equal(kickBall(ball, 1, 360), true);
  let steps = 0;
  while (stepBalls([ball], 1 / 30, 1200) && steps < 400) {
    assert.ok(ball.x >= 48 && ball.x <= 1200 - 48, `ball stays inside walls (${ball.x})`);
    steps += 1;
  }
  assert.ok(steps > 5 && steps < 400, 'rolls naturally then settles to idle');
  assert.equal(ball.vx, undefined, 'ephemeral velocity cleared when settled');
});

test('Room-only cat petting triggers purr without selecting the cat or showing controls', () => {
  const game = stubGame();
  const room = game.building.rooms[HOUSE_LAYOUT[0]];
  room.items = [];
  const cat = game.world.cats[0];
  cat.room = HOUSE_LAYOUT[0];
  cat.x = 500;
  cat.y = 470;

  const scene = createRoomScene(game, HOUSE_LAYOUT[0]);
  const before = scene.allControls().length;
  scene.onTap(20 + 500 * 1.033, 22 + 445 * 1.033);

  assert.ok(cat.purrUntil > game.time, 'cat starts purring');
  assert.equal(scene.allControls().length, before, 'zero controls appear for the cat');
});

test('Night Bedtime Cat Snuggle gives 3x weight to beds occupied by a character', () => {
  const catalog = stubCatalog();
  const bed = placeItem('bed_single', 300, 470);
  const chair = placeItem('chair', 800, 470);
  const occupied = new Set([bed.uid]);

  let bedPicks = 0;
  const N = 200;
  for (let i = 0; i < N; i += 1) {
    const spot = chooseSpot([bed, chair], (id) => catalog.get(id), () => i / N, true, {
      timeOfDay: 'night', occupiedUids: occupied,
    });
    if (spot.item.uid === bed.uid) bedPicks += 1;
  }
  // 3 weighted slots vs 1 = 75% of uniform samples.
  assert.equal(bedPicks, 150);
});

test('Cutaway house header toggles Time and Rain cleanly', () => {
  const game = stubGame();
  const house = createHouse(game);
  const timeBtn = house.allControls().find((c) => c.id === 'time');
  const rainBtn = house.allControls().find((c) => c.id === 'rain');
  tap(house, timeBtn);
  tap(house, rainBtn);
  assert.equal(game.world.timeOfDay, 'sunset');
  assert.equal(game.world.rain, true);
});
