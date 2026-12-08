import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { cookOn, isOverHeat, utensils, recipeFor } from '../js/model/recipes.js';
import { isFood, isRaw, isEdible, catEats, wholePortions, FRIDGE_STOCK } from '../js/model/food.js';
import { switchFor, useFor, toggleSwitch, isOn } from '../js/model/using.js';
import {
  createBoard, startStroke, extendStroke, clampBoard,
  MAX_ART_STROKES, MAX_ART_POINTS,
} from '../js/model/board.js';
import { createWorld, placeItem, repairWorld, HOUSE_LAYOUT } from '../js/model/world.js';
import { isRollable, kickBall, stepBalls } from '../js/model/physics.js';
import { stepCat } from '../js/model/catlife.js';
import { createCatSpec } from '../js/model/cat.js';
import {
  LOCKED_GIFTS, giftId, isGiftLocked, hasLockedGifts, redeemAnyGift, cleanUnlocks,
} from '../js/model/unlocks.js';
import { createUnlockStore, createUnseenStore, UNLOCKS_KEY, UNSEEN_KEY } from '../js/model/storage.js';
import { createStreet } from '../js/scenes/street.js';
import { createMailboxScene } from '../js/scenes/mailbox.js';
import { createRoomScene } from '../js/scenes/room.js';
import { createBoardScene } from '../js/scenes/board.js';
import { stubCatalog, stubGame, withDocument, inputsCreated } from './helpers/stubs.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const GIFT_CODES = {
  fairy_lights: 'glowly',
  disco_ball: 'boogie',
  unicorn_plush: 'unicon',
  birthday_banner: 'hooray',
};

test('oven baking: dough in baking_tray over lit stove cooks into 3-portion cupcakes', () => {
  assert.ok(utensils().includes('baking_tray'), 'baking_tray is a registered utensil');
  assert.equal(switchFor('baking_tray'), null, 'baking_tray has no switch (rules.test invariant)');
  assert.ok(FRIDGE_STOCK.includes('dough'), 'dough is stocked in fridges');
  assert.equal(isRaw('dough'), true);
  const cupcakesEntry = placeItem('cupcakes', 400, 470);
  assert.equal(isFood(cupcakesEntry), true);
  assert.equal(isEdible(cupcakesEntry), true);
  assert.equal(wholePortions('cupcakes'), 3);
  assert.equal(catEats('cupcakes'), false, 'cats ignore sweet cupcakes');

  const recipe = recipeFor('dough', 'baking_tray');
  assert.equal(recipe?.makes, 'cupcakes');
  assert.equal(recipe?.takes, 16);

  const stove = placeItem('stove', 500, 470);
  stove.on = true;
  const tray = placeItem('baking_tray', 500, 300);
  const dough = placeItem('dough', 500, 280);
  dough.inside = tray.uid;

  assert.equal(isOverHeat(tray, [stove, tray, dough], isOn), true);
  assert.equal(cookOn(tray, dough, 8, true), null, 'halfway through baking');
  assert.equal(cookOn(tray, dough, 8.1, true), 'cupcakes', 'finishes baking into cupcakes');
});

test('framed wall art: picture and poster persist strokes via clampBoard and cap at 60 strokes', () => {
  const world = createWorld('Art House');
  const room = world.buildings[0].rooms[HOUSE_LAYOUT[0]];
  const pic = placeItem('picture', 300, 220);
  const board = createBoard();
  for (let i = 0; i < MAX_ART_STROKES + 10; i += 1) {
    startStroke(board, i % 8, 100 + i, 200, MAX_ART_STROKES);
    for (let j = 0; j < MAX_ART_POINTS + 10; j += 1) {
      extendStroke(board, 100 + j * 14, 220, MAX_ART_POINTS);
    }
  }
  assert.equal(board.strokes.length, MAX_ART_STROKES);
  assert.equal(board.strokes[0].p.length, MAX_ART_POINTS * 2);

  pic.design = board;
  room.items.push(pic);

  const repaired = repairWorld(JSON.parse(JSON.stringify(world)));
  const savedPic = repaired.buildings[0].rooms[HOUSE_LAYOUT[0]].items.find((i) => i.item === 'picture');
  assert.ok(Array.isArray(savedPic.design.strokes), 'picture design kept strokes, not overwritten by clampBook');
  assert.equal(savedPic.design.strokes.length, MAX_ART_STROKES);

  const clamped = clampBoard({ strokes: [{ c: 7, p: [10, 20, 30, 40] }] }, MAX_ART_STROKES, MAX_ART_POINTS);
  assert.equal(clamped.strokes.length, 1);

  // Full 8-color paintbox opens on picture with zero classroom markers.
  const game = stubGame();
  const boardScene = createBoardScene(game, pic, [], () => {}, () => {}, null, {
    palette: [0, 1, 2, 3, 4, 5, 6, 7],
    maxStrokes: MAX_ART_STROKES,
    maxPoints: MAX_ART_POINTS,
  });
  const markerBtns = boardScene.allControls().filter((c) => c.id.startsWith('marker:'));
  assert.equal(markerBtns.length, 8, 'all 8 colors available without classroom markers');
});

test('mini shop kit and yarn_ball physics + cat batting', () => {
  assert.equal(switchFor('cash_register'), 'ring');
  const reg = placeItem('cash_register', 400, 470);
  assert.equal(toggleSwitch(reg), true);
  assert.equal(isOn(reg), true);

  assert.equal(useFor('shopping_bag'), 'hold');
  assert.equal(useFor('unicorn_plush'), 'hold');
  assert.equal(switchFor('fairy_lights'), 'light');
  assert.equal(switchFor('disco_ball'), 'party');

  const yarn = placeItem('yarn_ball', 500, 470);
  assert.equal(isRollable(yarn), true);
  kickBall(yarn, 1, 300);
  assert.equal(stepBalls([yarn], 0.1, 1200), true);
  assert.ok(yarn.x > 500, 'yarn ball rolls across floor');

  // Cat bats a stationary yarn_ball on decision tick when random passes stay check and hits bat chance.
  const cat = { uid: 'c1', spec: createCatSpec(), room: HOUSE_LAYOUT[0], x: 480, y: 470, pose: 'stand', dueAt: 0 };
  const idleYarn = placeItem('yarn_ball', 520, 470);
  const catCatalog = stubCatalog();
  const rolls = [0.5, 0.9, 0.1, 0.2];
  const acted = stepCat(cat, [idleYarn], (id) => catCatalog.get(id), 100, () => rolls.shift() ?? 0.5, {
    rooms: HOUSE_LAYOUT, width: 1200, floorY: 470,
  });
  assert.equal(acted, true);
  assert.ok(Math.abs(idleYarn.vx ?? 0) > 0, 'cat batted yarn_ball into motion');
});

test('locked gifts stay hidden until redeemed via redeemAnyGift and never leak codes in shipped files', () => {
  const catalog = stubCatalog();
  const lockedDecor = catalog.inCategory('decor', []).map((i) => i.id);
  for (const gift of LOCKED_GIFTS) {
    assert.equal(lockedDecor.includes(gift.itemId), false, `${gift.itemId} hidden while locked`);
    assert.equal(isGiftLocked(gift.itemId, []), true);
  }
  assert.equal(hasLockedGifts([]), true);

  let unlocked = [];
  for (const gift of LOCKED_GIFTS) {
    const res = redeemAnyGift(GIFT_CODES[gift.itemId], unlocked);
    assert.equal(res.gift?.itemId, gift.itemId);
    assert.notEqual(res.unlocked, unlocked);
    unlocked = res.unlocked;
    assert.equal(isGiftLocked(gift.itemId, unlocked), false);
  }
  assert.equal(hasLockedGifts(unlocked), false);

  const openDecor = catalog.inCategory('decor', unlocked).map((i) => i.id);
  for (const gift of LOCKED_GIFTS) {
    assert.equal(openDecor.includes(gift.itemId), true, `${gift.itemId} visible once unlocked`);
  }

  // Wrong code does nothing.
  const bad = redeemAnyGift('zzzzzz', unlocked);
  assert.equal(bad.gift, null);
  assert.equal(bad.unlocked, unlocked);

  // rotem.unlocks stays a plain string[] forever; rotem.unseen is isolated.
  const map = new Map();
  const backend = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };
  const unlockStore = createUnlockStore(backend);
  const unseenStore = createUnseenStore(backend);
  unlockStore.save(unlocked);
  unseenStore.save(['disco_ball']);
  assert.deepEqual(JSON.parse(map.get(UNLOCKS_KEY)), unlocked);
  assert.deepEqual(JSON.parse(map.get(UNSEEN_KEY)), ['disco_ball']);
  assert.deepEqual(cleanUnlocks(unlocked), unlocked);

  // Sweep shipped files to guarantee zero gift codes leaked.
  function shippedFiles(dir = ROOT, out = []) {
    for (const name of readdirSync(dir)) {
      if (['node_modules', '.git', 'test', 'openspec', 'tools', 'assets', 'changes'].includes(name)) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) shippedFiles(full, out);
      else if (/\.(js|json|html|css|webmanifest)$/.test(name)) out.push(full);
    }
    return out;
  }
  for (const file of shippedFiles()) {
    const text = readFileSync(file, 'utf8');
    for (const code of Object.values(GIFT_CODES)) {
      assert.equal(text.includes(code), false, `${code} must not appear in ${file}`);
    }
  }
});

test('street mailbox phone-fit bounds, unboxing flow, and unseen sparkle breadcrumb clearing', () => {
  const game = stubGame();
  const street = createStreet(game);
  const boxBtn = street.allControls().find((c) => c.id === 'mailbox');
  assert.ok(boxBtn, 'street exposes tappable mailbox button');
  assert.ok(boxBtn.w >= 72 && boxBtn.h >= 72, 'mailbox hitbox is phone-sized');
  assert.ok(boxBtn.x + boxBtn.w <= 1256, 'mailbox stays inside right edge clamp');

  withDocument(() => {
    const mailbox = createMailboxScene(game, () => {});
    mailbox.enter();
    const [input] = inputsCreated();
    assert.ok(input, 'mailbox opens the code text field');
    input.typeIn('zzzzzz');
    assert.equal(input.shakes, 1, 'wrong code shakes with zero lockout');
    assert.equal(game.unlocks.length, 0);

    input.typeIn(GIFT_CODES.disco_ball);
    assert.ok(game.unlocks.includes(giftId('disco_ball')), 'valid code unlocks disco_ball');
    assert.ok(game.unseen.includes('disco_ball'), 'newly unlocked gift is marked unseen');
    mailbox.leave();
  });

  // Placing the unlocked gift clears its unseen sparkle breadcrumb.
  const roomScene = createRoomScene(game, HOUSE_LAYOUT[0], { open: true, tab: 'decor' });
  const decorTab = roomScene.allControls().find((c) => c.id === 'tab:decor');
  assert.equal(decorTab?.hasUnseen, true, 'Decor tab glows while disco_ball is unseen');

  // Paginate to page 2 where newly unlocked decor items sit.
  const nextBtn = roomScene.allControls().find((c) => c.id === 'pageNext');
  assert.ok(nextBtn, 'decor drawer paginates once unlocked items push count over 10');
  assert.equal(nextBtn.hasUnseen, true, 'pageNext glows because unseen gift is on page 2');
  roomScene.onTap(nextBtn.x + nextBtn.w / 2, nextBtn.y + nextBtn.h / 2);

  const discoTile = roomScene.allControls().find((c) => c.id === 'item:disco_ball');
  assert.ok(discoTile, 'disco_ball appears on page 2');
  assert.equal(discoTile.isUnseen, true, 'disco_ball tile glows until placed');

  // Drag disco_ball into the room.
  roomScene.onPointerDown(discoTile.x + discoTile.w / 2, discoTile.y + discoTile.h / 2);
  roomScene.onPointerMove(640, 180);
  roomScene.onPointerUp(640, 180);
  assert.equal(game.unseen.includes('disco_ball'), false, 'placing gift clears unseen sparkle');
});
