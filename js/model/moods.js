/**
 * Calm Living Cast: wordless thought bubbles, bounded social beats and
 * zero-stress character presence.
 *
 * Pure and testable — no DOM, no canvas. All state set here (thought, emote,
 * gesture, socialAt) is strictly ephemeral and never persisted to storage.
 */

import { isEdible, isPutAway } from './food.js';
import { sipsLeft } from './drink.js';
import { useFor, isUsing, ACTIONS } from './using.js';

/** At most two characters per building show a thought bubble at once. */
export const MAX_BUBBLES = 2;

/** Minimum seconds between spontaneous social beats per character. */
export const SOCIAL_COOLDOWN = 25;

/** How long a thought bubble stays before calmly fading away with zero penalty. */
export const BUBBLE_DURATION = 18;

/** How far apart two dolls step after a Drop-to-Hug so they never stay stacked. */
export const HUG_STEP = 65;

export function triggerEmote(character, kind, now, duration = 1.6) {
  if (!character) return;
  character.emote = { kind, until: now + duration };
}

export function triggerGesture(character, kind, now, duration = 1.5) {
  if (!character) return;
  character.gesture = { kind, until: now + duration };
}

export function activeEmote(character, now) {
  if (!character?.emote || now >= character.emote.until) return null;
  return character.emote.kind;
}

export function activeGesture(character, now) {
  if (!character?.gesture || now >= character.gesture.until) return null;
  return character.gesture.kind;
}

export function activeThought(character, now) {
  if (!character?.thought || now >= character.thought.until) return null;
  return character.thought;
}

/**
 * Picks one gentle, context-aware wordless want for a character based on what
 * actually exists in the building (and current time/weather when available).
 * Returns null if nothing fits or she is already busy/walking.
 */
export function pickThought(character, building, cats = [], context = {}, random = Math.random) {
  if (!character || !building || character.walk || isUsing(character)) return null;

  const candidates = [];
  const rooms = Object.values(building.rooms ?? {});
  const allItems = rooms.flatMap((r) => (r.items ?? []).map((item) => ({ roomId: r.id, item })));

  const addIf = (entry, icon, weight = 1) => {
    if (!entry) return;
    for (let i = 0; i < weight; i += 1) {
      candidates.push({ icon, targetUid: entry.item.uid, roomId: entry.roomId });
    }
  };

  // Night strongly nudges sleepy bed wants; Rain nudges cosy lamp or soup wants.
  const bed = allItems.find(({ item }) => !isPutAway(item) && useFor(item.item) === 'sleep');
  const edible = allItems.find(({ item }) => !isPutAway(item) && isEdible(item));
  const drink = allItems.find(({ item }) => !isPutAway(item) && useFor(item.item) === 'drink' && sipsLeft(item) > 0);
  const book = allItems.find(({ item }) => !isPutAway(item) && item.item === 'book');
  const bath = allItems.find(({ item }) => !isPutAway(item) && (item.item === 'bathtub' || item.item === 'shower'));
  const lamp = allItems.find(({ item }) => !isPutAway(item) && (item.item === 'lamp_floor' || item.item === 'lamp_table'));
  const seat = allItems.find(({ item }) => !isPutAway(item) && useFor(item.item) === 'sit');

  if (context.timeOfDay === 'night') addIf(bed, 'sleep', 4);
  if (context.rain) {
    addIf(lamp, 'light', 2);
    const soup = allItems.find(({ item }) => !isPutAway(item) && item.item === 'soup' && isEdible(item));
    addIf(soup, 'eat', 3);
  }

  addIf(edible, 'eat', 2);
  addIf(drink, 'drink', 1);
  addIf(bed, 'sleep', 1);
  addIf(book, 'book', 1);
  addIf(bath, bath?.item.item === 'shower' ? 'shower' : 'bathe', 1);
  addIf(seat, 'sit', 1);

  const catHere = cats.find((c) => c.building === building.id && c.room === character.room);
  if (catHere) {
    candidates.push({ icon: 'catFace', targetUid: catHere.uid, roomId: catHere.room, isCat: true });
  }

  if (!candidates.length) return null;
  return candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
}

/**
 * Triggers a warm hug between two characters and returns the clean post-hug
 * side-step x so dropped dolls never stay stacked on top of each other.
 */
export function triggerHug(a, b, now, roomWidth = 1200) {
  if (!a || !b || a === b) return null;
  triggerGesture(a, 'hug', now, 1.5);
  triggerGesture(b, 'hug', now, 1.5);
  triggerEmote(a, 'hearts', now, 1.8);
  triggerEmote(b, 'hearts', now, 1.8);
  a.socialAt = now;
  b.socialAt = now;

  const dir = a.x >= b.x ? 1 : -1;
  const nextX = Math.max(80, Math.min(roomWidth - 80, b.x + dir * HUG_STEP));
  a.x = nextX;
  a.facing = -dir;
  b.facing = dir;
  return nextX;
}

/**
 * Arrival wave when a character walks into a room where someone else already is.
 * Suppressed during group gathers and respects the 25s social cooldown.
 */
export function triggerArrivalWave(arriver, roommates, now, suppressWave = false) {
  if (suppressWave || !arriver) return false;
  if (now - (arriver.socialAt ?? -999) < SOCIAL_COOLDOWN) return false;

  const greeter = (roommates ?? []).find((other) => (
    other !== arriver
    && !other.walk
    && (!other.using || ACTIONS[other.using.action]?.pose !== 'lie')
    && now - (other.socialAt ?? -999) >= SOCIAL_COOLDOWN
  ));
  if (!greeter) return false;

  triggerGesture(arriver, 'wave', now, 1.3);
  triggerGesture(greeter, 'wave', now, 1.3);
  arriver.socialAt = now;
  greeter.socialAt = now;
  return true;
}

/**
 * Celebrates when a character fulfills her active thought bubble (or eats/hugs).
 */
export function fulfillThought(character, targetUid, now) {
  const thought = activeThought(character, now);
  if (!thought) return false;
  if (targetUid && thought.targetUid && thought.targetUid !== targetUid) return false;
  delete character.thought;
  triggerGesture(character, 'cheer', now, 1.1);
  triggerEmote(character, 'hearts', now, 1.8);
  return true;
}

/**
 * Calm background tick for one building's cast.
 *
 * Cheap on idle frames: expires finished emotes/gestures, maintains at most
 * MAX_BUBBLES active thought bubbles, and fires occasional side-by-side sofa
 * chats or Cat-Lover Glow emotes on a 25s cooldown.
 */
export function stepMoods(characters, building, cats, now, context = {}, random = Math.random) {
  if (!building || !characters?.length) return false;
  let changed = false;

  // Expire finished ephemeral states.
  for (const c of characters) {
    if (c.emote && now >= c.emote.until) delete c.emote;
    if (c.gesture && now >= c.gesture.until) delete c.gesture;
    if (c.thought && now >= c.thought.until) delete c.thought;
  }

  // Side-by-side seated chat & Cat-Lover Glow (bounded by SOCIAL_COOLDOWN).
  for (let i = 0; i < characters.length; i += 1) {
    const a = characters[i];
    if (a.walk || now - (a.socialAt ?? -999) < SOCIAL_COOLDOWN) continue;

    // Cat-Lover Glow: a cat settled right beside her.
    const nearCat = (cats ?? []).find((cat) => (
      cat.building === building.id && cat.room === a.room && Math.abs(cat.x - a.x) <= 160
    ));
    if (nearCat && !a.emote && random() < 0.08) {
      triggerEmote(a, 'hearts', now, 1.8);
      a.socialAt = now;
      changed = true;
      continue;
    }

    // Side-by-side picture chat between two seated/nearby characters.
    if (a.using && ACTIONS[a.using.action]?.pose === 'sit') {
      const friend = characters.find((b, j) => (
        j > i && b.room === a.room && !b.walk
        && b.using && ACTIONS[b.using.action]?.pose === 'sit'
        && Math.abs(b.x - a.x) <= 220
        && now - (b.socialAt ?? -999) >= SOCIAL_COOLDOWN
      ));
      if (friend && random() < 0.06) {
        triggerEmote(a, 'notes', now, 1.8);
        triggerEmote(friend, 'hearts', now, 1.8);
        a.socialAt = now;
        friend.socialAt = now;
        changed = true;
      }
    }
  }

  // Thought bubbles: at most MAX_BUBBLES active across the building.
  const activeCount = characters.filter((c) => activeThought(c, now)).length;
  if (activeCount < MAX_BUBBLES) {
    for (const c of characters) {
      if (activeThought(c, now) || c.walk || isUsing(c)) continue;
      if (now < (c.nextThoughtAt ?? 0)) continue;
      c.nextThoughtAt = now + 10 + random() * 12;
      if (random() < 0.55) {
        const picked = pickThought(c, building, cats, context, random);
        if (picked) {
          c.thought = { ...picked, until: now + BUBBLE_DURATION };
          changed = true;
          break;
        }
      }
    }
  }

  return changed;
}
