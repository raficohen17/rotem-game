/**
 * Boot, shared state and the frame loop.
 */

import { View } from './core/view.js';
import { Input } from './core/input.js';
import { createAudio } from './core/audio.js';
import { createJuice } from './core/juice.js';
import { loadCatalog } from './render/catalog.js';
import { createStore, createUnlockStore, createUnseenStore, replaceWorld } from './model/storage.js';
import { createMenu } from './scenes/menu.js';
import { createHouse } from './scenes/house.js';
import { createStreet } from './scenes/street.js';
import { createArtSheet } from './scenes/artsheet.js';
import { stepWalk } from './model/travel.js';
import { stepCat, isDue } from './model/catlife.js';
import { stepBalls } from './model/physics.js';
import { cookOn, isOverHeat, utensils, clearProgress } from './model/recipes.js';
import { isOn, canUse, useFor, beginUse, actOnce, isInstant, ACTIONS } from './model/using.js';
import {
  stepMoods, triggerArrivalWave, triggerHug, fulfillThought, activeGesture, triggerEmote,
} from './model/moods.js';
import { renderStreetThumbnail } from './render/building.js';
import { drawRotatePrompt } from './ui/rotate.js';
import { readyToDraw, isBusy, STIRRED } from './core/pace.js';
import { HOUSE_LAYOUT, STREET, roomsOf } from './model/world.js';
import { ROOM_W, FLOOR_BAND } from './render/room.js';

/** Where a cat's paws go when it is walking rather than sitting on something. */
const CAT_FLOOR_Y = FLOOR_BAND.bottom - 40;

/** What the cats' clock counts from. Wall time, so it runs while the app does not. */
const catEpoch = Date.now();

const canvas = document.getElementById('stage');
const view = new View(canvas);

let scene = null;
let lastFrame = 0;

/**
 * localStorage throws outright in some privacy modes rather than merely
 * failing to persist, so it is probed once and swapped for a memory-backed
 * stand-in. The game stays playable either way; only saving is lost.
 */
function safeStorage() {
  try {
    const probe = '__rotem_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    const memory = new Map();
    return {
      getItem: (k) => (memory.has(k) ? memory.get(k) : null),
      setItem: (k, v) => memory.set(k, v),
    };
  }
}

const backend = safeStorage();
const store = createStore(backend);
const unlockStore = createUnlockStore(backend);
const unseenStore = createUnseenStore(backend);
const audio = createAudio(backend);
const juice = createJuice();

/** Everything the scenes share. */
const game = {
  view,
  audio,
  juice,
  catalog: null,
  time: 0,
  worlds: [],
  world: null,
  /** The building whose inside is open, or null when she is on the street. */
  building: null,

  /**
   * Parts unlocked with a code, on this device.
   *
   * Read once at boot rather than per scene: it belongs to the machine, not to
   * a world, and every world on it sees the same list.
   */
  unlocks: unlockStore.load(),

  setUnlocks(next) {
    game.unlocks = next;
    unlockStore.save(next);
  },

  /** Newly unwrapped Mailbox item ids still glowing with ✨ in the Room drawer. */
  unseen: unseenStore.load(),

  markUnseen(itemId) {
    if (!itemId || game.unseen.includes(itemId)) return;
    game.unseen = [...game.unseen, itemId];
    unseenStore.save(game.unseen);
  },

  clearUnseen(itemId) {
    if (!game.unseen.includes(itemId)) return;
    game.unseen = game.unseen.filter((id) => id !== itemId);
    unseenStore.save(game.unseen);
  },

  setScene(next) {
    if (scene?.leave) scene.leave();
    scene = next;
    if (scene?.enter) scene.enter();
  },

  /**
   * Writes the current world through to storage. Called after every change
   * rather than on the way out, so closing the app mid-play loses nothing.
   */
  persist() {
    if (game.world) game.worlds = replaceWorld(game.worlds, game.world);
    store.save(game.worlds);
  },

  /**
   * Saves at most a few times a second.
   *
   * A walk moves a character every frame, and writing the whole world to
   * storage sixty times a second would be wasteful for a position that is
   * only interesting once she stops.
   */
  persistSoon() {
    game.pendingSave = true;
  },

  /**
   * Re-renders the picture of the house shown in the menu.
   *
   * This used to happen only when leaving the house by its home button, so a
   * world closed any other way — or simply never left — showed a blank slot on
   * the shelf. It now refreshes on a timer while a world is open, which costs a
   * small canvas render every few seconds and means the menu always shows the
   * house as it currently stands.
   */
  captureThumb() {
    if (!game.world || !game.catalog) return;
    // The street, because that is what a world is: a thumbnail of one of its
    // buildings said the same thing about two worlds that look nothing alike.
    game.world.thumb = renderStreetThumbnail(game.world);
    game.pendingSave = true;
  },

  openWorld(world) {
    game.world = world;
    game.building = null;
    game.setScene(createStreet(game));
    // A brand new world gets a picture straight away, so its slot is never
    // blank even if she backs straight out again.
    game.captureThumb();
  },

  goMenu() {
    game.captureThumb();
    game.persist();
    game.world = null;
    game.building = null;
    game.setScene(createMenu(game));
  },

  /** Opens the inside of a building. */
  openBuilding(building) {
    game.building = building;
    game.setScene(createHouse(game));
  },

  /** Back out to the street the buildings stand on. */
  goStreet() {
    game.captureThumb();
    game.building = null;
    game.setScene(createStreet(game));
  },

  /**
   * Whoever is in this room of the building that is open.
   *
   * The building matters as much as the room: two houses on a street both have
   * a kitchen, and without it everybody in the world turned up in both.
   */
  charactersIn(roomId, buildingId = game.building?.id) {
    if (!game.world) return [];
    return game.world.characters.filter((c) => c.room === roomId && c.building === buildingId);
  },

  catsIn(roomId, buildingId = game.building?.id) {
    if (!game.world) return [];
    return (game.world.cats ?? []).filter((c) => c.room === roomId && c.building === buildingId);
  },

  /** Whoever is outside, between the buildings. */
  charactersOutside() {
    if (!game.world) return [];
    return game.world.characters.filter((c) => c.room === STREET);
  },
};

// No scene while the phone is upright, so nothing can be tapped behind the
// rotate prompt — a stray tap on a control she cannot see would act on the
// house she cannot see either.
new Input(canvas, view, () => (view.isPortrait() ? null : scene));

/*
 * A touch means she is doing something, and something she is doing has to be
 * drawn as fast as the game can. The listener is separate from Input so that
 * every gesture counts, including ones a scene ignores.
 */
for (const kind of ['pointerdown', 'pointermove', 'pointerup']) {
  canvas.addEventListener(kind, () => {
    touchedUntil = game.time + STIRRED;
    if (kind === 'pointerdown') audio.resume();
  }, { passive: true });
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.suspend();
});
window.addEventListener('resize', () => view.resize());
window.addEventListener('orientationchange', () => view.resize());

let sinceDraw = 0;
let touchedUntil = 0;

function frame(now) {
  const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 0;
  lastFrame = now;
  game.time += dt;
  sinceDraw += dt;

  game.saveTimer = (game.saveTimer ?? 0) + dt;
  if (game.pendingSave && game.saveTimer > 0.4) {
    game.pendingSave = false;
    game.saveTimer = 0;
    game.persist();
  }

  // Held upright, the game is asked for rather than drawn. Everything above
  // this line still runs — a save in flight is not stranded by a rotation —
  // but the world stops where it is until the phone comes back round.
  if (view.isPortrait()) {
    view.beginScreen();
    drawRotatePrompt(view.ctx, view.cssW, view.cssH, game.time);
    requestAnimationFrame(frame);
    return;
  }

  // Keep the menu's picture of the house roughly current, so closing the app
  // mid-play still leaves a recognisable slot on the shelf.
  game.thumbTimer = (game.thumbTimer ?? 0) + dt;
  if (game.world && game.thumbTimer > 5) {
    game.thumbTimer = 0;
    game.captureThumb();
  }

  // Characters keep walking whichever scene is showing, so a journey started
  // in the house view carries on after zooming into a room.
  if (game.world) {
    let moved = false;
    for (const character of game.world.characters) {
      if (character.walk) {
        stepWalk(character, dt, ROOM_W);
        moved = true;
      }
      if (character.justArrived) {
        const arrived = character.justArrived;
        delete character.justArrived;
        const room = roomsOf(game.world, character.building)[character.room];
        const mates = game.charactersIn(character.room, character.building);
        if (arrived.kind === 'use' && room) {
          const target = room.items.find((i) => i.uid === arrived.uid);
          const taken = target && ['sleep', 'shower', 'bathe'].includes(useFor(target.item))
            && mates.some((m) => m !== character && m.using?.uid === target.uid);
          if (target && canUse(target) && !taken) {
            if (isInstant(target.item)) {
              actOnce(character, target, game.time);
              audio.play(useFor(target.item) === 'drink' ? 'pour' : 'munch');
            } else {
              beginUse(character, target);
              audio.play(useFor(target.item) === 'shower' ? 'shower' : 'tap');
            }
            if (fulfillThought(character, target.uid, game.time)) audio.play('cheer');
          }
        } else if (arrived.kind === 'hug') {
          const other = mates.find((m) => m.uid === arrived.uid && m !== character);
          if (other) {
            triggerHug(character, other, game.time, ROOM_W);
            audio.play('cheer');
          }
        } else if (room) {
          triggerArrivalWave(character, mates, game.time, arrived.suppressWave === true);
        }
        moved = true;
      }
      if (activeGesture(character, game.time)) game.stirred = true;
    }

    // Calm Living Cast: checked once per second so idle frames cost one compare.
    game.moodTimer = (game.moodTimer ?? 0) + dt;
    if (game.moodTimer >= 1.0) {
      game.moodTimer = 0;
      for (const b of game.world.buildings) {
        const castIn = game.world.characters.filter((c) => c.building === b.id);
        if (stepMoods(castIn, b, game.world.cats ?? [], game.time, {
          timeOfDay: game.world.timeOfDay,
          rain: game.world.rain,
        })) {
          game.stirred = true;
        }
      }
    }
    /*
     * Anything on the stove cooks. Cheap by the same argument as the cats: a
     * pan with nothing in it or a cold stove is one lookup and a skip, and
     * there are only ever a handful of pans in a house.
     */
    for (const room of game.world.buildings.flatMap((b) => Object.values(b.rooms))) {
      if (stepBalls(room.items, dt, ROOM_W)) moved = true;
      for (const utensil of room.items) {
        if (!utensils().includes(utensil.item)) continue;
        const contents = room.items.find((i) => i.inside === utensil.uid);
        if (!contents) { clearProgress(utensil); continue; }
        const made = cookOn(utensil, contents, dt, isOverHeat(utensil, room.items, isOn));
        if (made) {
          // The ingredient becomes the thing it was cooked into, in place, so
          // it stays in the pan she put it in.
          contents.item = made;
          delete contents.left;
          juice.pop(contents.uid, game.time, 'drop');
          juice.burst(contents.x, contents.y - 24, game.time, 'sparkle', room.id);
          audio.play('ovenDing');
          moved = true;
        }
      }
    }

    // Cats think for themselves every twenty seconds or so. On every other
    // frame this is one comparison each and an early return, which is the
    // whole reason a house full of them costs nothing.
    const house = { rooms: HOUSE_LAYOUT, width: ROOM_W, floorY: CAT_FLOOR_Y };
    /*
     * Cats keep their own clock, off the wall rather than off the frames.
     *
     * game.time only advances while the game is drawing, so a phone in a
     * pocket freezes it — and Rotem's phone spends most of its life in a
     * pocket. Measured that way the cat had barely aged a minute between one
     * look and the next, which is why it appeared to sit in the same room for
     * hours. Off the wall clock it carries on living while she is away, and
     * has moved by the time she looks again, which is the whole idea of it.
     */
    const catNow = (Date.now() - catEpoch) / 1000;
    for (const cat of game.world.cats ?? []) {
      // On its way to another room: the same stepper the people use, since it
      // only ever needed something with a room, an x and a walk.
      if (cat.walk) {
        stepWalk(cat, dt, ROOM_W);
        if (!cat.walk) cat.dueAt = 0; // arrived — find somewhere to sit
        moved = true;
        continue;
      }
      if (!isDue(cat, catNow)) continue;
      const room = roomsOf(game.world, cat.building)[cat.room];
      const occupiedUids = new Set(
        game.charactersIn(cat.room, cat.building)
          .filter((c) => c.using?.uid)
          .map((c) => c.using.uid),
      );
      if (stepCat(cat, room?.items ?? [], (id) => game.catalog?.get(id),
        catNow, Math.random, house, { timeOfDay: game.world.timeOfDay, occupiedUids })) {
        moved = true;
      }
    }

    if (moved) {
      game.persistSoon();
      // Somebody is walking, a cat is crossing a room, an omelette is
      // finishing: draw at the full rate until it stops.
      game.stirred = true;
    }
  }

  if (scene?.update) scene.update(dt);
  if (juice.hasActive(game.time)) game.stirred = true;

  // Everything above has happened; only the drawing is rationed.
  if (!readyToDraw(sinceDraw, isBusy(game.stirred, game.time, touchedUntil))) {
    requestAnimationFrame(frame);
    return;
  }
  sinceDraw = 0;
  game.stirred = false;

  view.begin();
  if (scene?.draw) scene.draw(view.ctx);

  requestAnimationFrame(frame);
}

function drawMessage(message) {
  view.begin();
  const { ctx } = view;
  ctx.fillStyle = '#e8e2f5';
  ctx.font = '600 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, 640, 360);
}

async function start() {
  drawMessage('Loading…');
  try {
    game.catalog = await loadCatalog();
  } catch (error) {
    drawMessage('Could not load the catalog');
    console.error(error);
    return;
  }

  game.worlds = store.load();

  // ?dev=art is a contact sheet of every item, used to check placeholder art
  // and to see how a new drawing sits next to the rest of the set.
  const dev = new URLSearchParams(location.search).get('dev');
  game.setScene(dev === 'art' ? createArtSheet(game) : createMenu(game));

  requestAnimationFrame(frame);
}

/*
 * The service worker is what makes the app work offline, and the reload below
 * is what stops a cached copy from serving an old build forever. The flag
 * guards against a reload loop if activation fires more than once.
 */
const IS_LOCAL = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Caching during development means every edit is served stale until the
    // version is bumped, so the worker is left off locally. It still needs
    // testing — that happens against the deployed HTTPS site, which is the
    // only place it behaves the way Rotem's phone will.
    if (IS_LOCAL) {
      navigator.serviceWorker.getRegistrations()
        .then((all) => all.forEach((registration) => registration.unregister()))
        .catch(() => { /* nothing registered */ });
      return;
    }

    navigator.serviceWorker.register('sw.js').then((registration) => {
      if (!registration) return;

      /*
       * Ask whether there is a new build, rather than waiting to be told.
       *
       * Registering alone only checks on a fresh navigation. Rotem does not
       * navigate — she opens the app from her home screen and Android resumes
       * it from the app switcher, which is not a load, so a phone could sit on
       * an old build for as long as she never fully closed it. Checking when
       * the app comes back to the foreground is what makes an update arrive
       * without her having to know what a cache is.
       */
      let lastCheck = 0;
      const checkForUpdate = () => {
        const now = Date.now();
        // Not on every glance at the screen; a deploy takes longer than this.
        if (now - lastCheck < 60000) return;
        lastCheck = now;
        registration.update().catch(() => { /* offline, which is fine */ });
      };

      checkForUpdate();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdate();
      });
    }).catch(() => { /* file:// */ });

    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      // Whatever she has just done is worth more than the update. The throttled
      // save can be up to a moment behind, and a reload would take that with it.
      try { game.persist(); } catch { /* nothing open yet */ }
      location.reload();
    });
  });
}

start();
