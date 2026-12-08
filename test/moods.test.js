import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_BUBBLES, SOCIAL_COOLDOWN, HUG_STEP,
  stepMoods, pickThought, triggerHug, triggerArrivalWave, fulfillThought, activeThought, activeGesture, activeEmote,
} from '../js/model/moods.js';
import { promptHands, tableHasFood, gatherForMeal } from '../js/model/classroom.js';
import { beginWalk, stepWalk } from '../js/model/travel.js';
import { useFor, ACTIONS } from '../js/model/using.js';
import { createWorld, migrateWorld, placeItem, placeCharacter, HOUSE_LAYOUT } from '../js/model/world.js';
import { createCharacterSpec } from '../js/model/character.js';
import { drawCharacter } from '../js/render/character.js';
import { createRoomScene } from '../js/scenes/room.js';
import { createHouse } from '../js/scenes/house.js';
import { stubGame } from './helpers/stubs.js';
import { recordingContext } from './helpers/recorder.js';

test('hold action lets characters carry teddy, school_bag and ball cleanly', () => {
  for (const id of ['teddy', 'school_bag', 'ball']) {
    assert.equal(useFor(id), 'hold');
  }
  assert.equal(ACTIONS.hold.carried, true);
  assert.equal(ACTIONS.hold.gesture, 'hold');
});

test('all 5 expressive character poses draw cleanly at both sizes', () => {
  for (const size of [0, 1]) {
    const spec = { ...createCharacterSpec(), size };
    for (const gesture of ['wave', 'hug', 'cheer', 'hold', 'yawn']) {
      const rec = recordingContext();
      rec.ctx.translate(640, 620);
      drawCharacter(rec.ctx, spec, 1.2, { gesture, facing: 1 });
      const b = rec.bounds();
      assert.ok(b.minX >= 0 && b.maxX <= 1280 && b.minY >= 0 && b.maxY <= 720,
        `pose ${gesture} size ${size} stays in design space`);
    }
  }
});

test('thought bubbles cap at MAX_BUBBLES and fade calmly without penalty', () => {
  const game = stubGame();
  const home = game.building;
  const cast = [];
  for (let i = 0; i < 4; i += 1) {
    cast.push(placeCharacter(createCharacterSpec(), HOUSE_LAYOUT[0], 200 + i * 100, 470, home.id));
  }

  for (let t = 1; t <= 40; t += 1) {
    stepMoods(cast, home, [], t, {}, () => 0.1);
  }
  const active = cast.filter((c) => activeThought(c, 40));
  assert.ok(active.length >= 1 && active.length <= MAX_BUBBLES,
    `active bubbles (${active.length}) capped at ${MAX_BUBBLES}`);

  // Ignoring bubbles causes zero penalty and they expire cleanly.
  stepMoods(cast, home, [], 100, {}, () => 0.99);
  assert.equal(cast.filter((c) => activeThought(c, 100)).length, 0);
});

test('Drop-to-Hug triggers hug + hearts and steps the dropped doll cleanly aside', () => {
  const a = placeCharacter(createCharacterSpec(), 'living', 505, 470, 'b1');
  const b = placeCharacter(createCharacterSpec(), 'living', 500, 470, 'b1');
  triggerHug(a, b, 10, 1200);

  assert.equal(activeGesture(a, 10.5), 'hug');
  assert.equal(activeGesture(b, 10.5), 'hug');
  assert.equal(activeEmote(a, 10.5), 'hearts');
  assert.ok(Math.abs(a.x - b.x) >= HUG_STEP - 1, 'dolls stand cleanly side-by-side after hug');
});

test('Arrival Wave respects 25s cooldown and group gather suppression', () => {
  const a = placeCharacter(createCharacterSpec(), 'living', 300, 470, 'b1');
  const b = placeCharacter(createCharacterSpec(), 'living', 600, 470, 'b1');

  assert.equal(triggerArrivalWave(a, [a, b], 10, true), false, 'suppressed during group gather');
  assert.equal(triggerArrivalWave(a, [a, b], 10, false), true, 'waves on first arrival');
  assert.equal(activeGesture(a, 10.5), 'wave');
  assert.equal(triggerArrivalWave(a, [a, b], 10 + SOCIAL_COOLDOWN - 5, false), false, 'respects cooldown');
  assert.equal(triggerArrivalWave(a, [a, b], 10 + SOCIAL_COOLDOWN + 1, false), true, 'waves again after cooldown');
});

test('beginWalk carries ephemeral then payload and delivers justArrived on completion', () => {
  const c = placeCharacter(createCharacterSpec(), 'living', 400, 470, 'b1');
  beginWalk(c, 'living', 420, 1200, { kind: 'use', uid: 'bed-1' });
  assert.ok(c.walk.then);

  while (stepWalk(c, 0.1, 1200)) { /* walk */ }
  assert.equal(c.walk, undefined);
  assert.deepEqual(c.justArrived, { kind: 'use', uid: 'bed-1' });
});

test('promptHands raises seated students hands when teacher writes at whiteboard', () => {
  const teacher = placeCharacter(createCharacterSpec(), 'living', 600, 470, 'b1');
  const s1 = { ...placeCharacter(createCharacterSpec(), 'living', 300, 470, 'b1'), using: { uid: 'd1', action: 'sit' } };
  const s2 = { ...placeCharacter(createCharacterSpec(), 'living', 400, 470, 'b1'), using: { uid: 'd2', action: 'sit' } };
  const s3 = { ...placeCharacter(createCharacterSpec(), 'living', 500, 470, 'b1'), using: { uid: 'd3', action: 'sit' } };

  const count = promptHands([teacher, s1, s2, s3], teacher.uid, 2);
  assert.equal(count, 2);
  assert.equal(s1.hand, true);
  assert.equal(s2.hand, true);
  assert.equal(s3.hand, undefined);
});

test('Mealtime Gather calls free characters and never disturbs sleepers or baths', () => {
  const table = placeItem('table_dining', 600, 470);
  const cake = placeItem('cake', 600, 340);
  const chair = placeItem('chair', 500, 470);
  assert.equal(tableHasFood(table, [table, cake, chair], () => ({ w: 300, h: 145 })), true);

  const free1 = placeCharacter(createCharacterSpec(), 'bedroom', 300, 470, 'b1');
  const free2 = placeCharacter(createCharacterSpec(), 'living', 400, 470, 'b1');
  const sleeper = { ...placeCharacter(createCharacterSpec(), 'bedroom', 500, 470, 'b1'), using: { uid: 'bed1', action: 'sleep' } };
  const bather = { ...placeCharacter(createCharacterSpec(), 'bath', 400, 470, 'b1'), using: { uid: 'tub1', action: 'bathe' } };

  const called = gatherForMeal([free1, free2, sleeper, bather], table, 'kitchen', [table, cake, chair], 1200);
  assert.equal(called, 2);
  assert.ok(free1.walk && free2.walk, 'free characters walk to the meal');
  assert.equal(sleeper.walk, undefined, 'sleeper is not woken');
  assert.equal(bather.walk, undefined, 'bather is not interrupted');
});

test('Direct Drag-to-Feed feeds edible food and ignores raw ingredients', () => {
  const game = stubGame();
  const room = game.building.rooms[HOUSE_LAYOUT[0]];
  const her = game.world.characters[0];
  her.room = HOUSE_LAYOUT[0];
  her.x = 600;
  her.y = 470;
  const cake = placeItem('cake', 300, 470);
  cake.left = 4;
  const egg = placeItem('egg', 200, 470);
  room.items = [cake, egg];

  const scene = createRoomScene(game, HOUSE_LAYOUT[0]);
  // Drag cake onto character.
  scene.onPointerDown(20 + 300 * 1.033, 22 + 440 * 1.033);
  scene.onPointerMove(20 + 600 * 1.033, 22 + 380 * 1.033);
  scene.onPointerUp(20 + 600 * 1.033, 22 + 380 * 1.033);

  assert.equal(cake.left, 3, 'edible cake fed the character');
  assert.equal(Math.round(cake.x), 300, 'plate snapped cleanly back to its spot');

  // Drag raw egg onto character — should NOT be eaten.
  scene.onPointerDown(20 + 200 * 1.033, 22 + 450 * 1.033);
  scene.onPointerMove(20 + 600 * 1.033, 22 + 380 * 1.033);
  scene.onPointerUp(20 + 600 * 1.033, 22 + 380 * 1.033);
  assert.equal(egg.left, undefined, 'raw egg was not eaten');
});

test('Birthday cake candles light, persist, and blow out with cheer', () => {
  const game = stubGame();
  const room = game.building.rooms[HOUSE_LAYOUT[0]];
  const cake = placeItem('cake', 500, 470);
  room.items = [cake];
  const scene = createRoomScene(game, HOUSE_LAYOUT[0]);

  scene.onPointerDown(20 + 500 * 1.033, 22 + 440 * 1.033);
  scene.onPointerUp(20 + 500 * 1.033, 22 + 440 * 1.033);

  const flame = scene.allControls().find((c) => c.id === 'candles');
  assert.ok(flame, 'whole cake offers candle flame pip');
  scene.onTap(flame.x + flame.w / 2, flame.y + flame.h / 2);
  assert.equal(cake.candles, true);

  // Persists through save/reload.
  const reloaded = migrateWorld(JSON.parse(JSON.stringify(game.world)));
  assert.equal(reloaded.buildings[0].rooms[HOUSE_LAYOUT[0]].items[0].candles, true);

  // Tapping again blows them out and cheers nearby characters.
  scene.onTap(flame.x + flame.w / 2, flame.y + flame.h / 2);
  assert.equal(cake.candles, undefined);
  assert.equal(activeGesture(game.world.characters[0], game.time + 0.2), 'cheer');
});

test('1-gesture Cutaway Walk & Use plans a walk directly to a bed in another room', () => {
  const game = stubGame();
  const bed = placeItem('bed_single', 600, 470);
  game.building.rooms.living.items = [bed];
  const her = game.world.characters[0];
  her.room = 'bedroom';
  her.x = 320;
  her.y = 470;

  const scene = createHouse(game);
  const scale = 516 / 1200;
  // Pick her up in bedroom (index 0: top-left).
  scene.onTap(85 + 20 + her.x * scale, 168 + 20 + (her.y - 140) * scale);
  // Tap the bed in living room (index 2: bottom-left).
  const bedScreenX = 85 + 20 + bed.x * scale;
  const bedScreenY = 168 + 20 + (224 + 24) + (bed.y - 75) * scale;
  scene.onTap(bedScreenX, bedScreenY);

  assert.ok(her.walk, 'walk started toward the bed');
  assert.deepEqual(her.walk.then, { kind: 'use', uid: bed.uid });
});

test('fulfillThought clears bubble and celebrates with cheer + hearts', () => {
  const c = placeCharacter(createCharacterSpec(), 'living', 500, 470, 'b1');
  c.thought = { icon: 'eat', targetUid: 'cake-1', roomId: 'living', until: 30 };
  assert.equal(fulfillThought(c, 'cake-1', 12), true);
  assert.equal(c.thought, undefined);
  assert.equal(activeGesture(c, 12.5), 'cheer');
  assert.equal(activeEmote(c, 12.5), 'hearts');
});
