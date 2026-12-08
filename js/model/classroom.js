/**
 * A class, rather than six children one at a time.
 *
 * Everything else in this game is done to one thing: this cake, that lamp, her.
 * A classroom is the first place where the interesting unit is everybody at
 * once — six children walked to six desks and sat down one by one is furniture
 * removals, and it is the whole reason a room full of desks felt like work.
 *
 * Pure and testable — no canvas, no DOM.
 */

import { useFor, beginUse, stopUsing, isUsing, ACTIONS } from './using.js';
import { isPutAway, isEdible } from './food.js';
import { beginWalk } from './travel.js';

/** Everything in a room that somebody could sit on. */
export function seatsIn(items) {
  return (items ?? []).filter((item) => (
    ACTIONS[useFor(item.item)]?.pose === 'sit' && !isPutAway(item)
  ));
}

/** Who in this room is sitting on something. */
export function seated(characters) {
  return (characters ?? []).filter((c) => ACTIONS[c.using?.action]?.pose === 'sit');
}

/**
 * Sits everybody down, each at a different seat.
 *
 * Nearest first, so a child at the front of the room takes the desk at the
 * front of the room: seating them in the order they happen to be stored put
 * the class in a scramble every time.
 *
 * @returns {number} how many found somewhere to sit
 */
export function seatEveryone(characters, items) {
  const free = seatsIn(items).filter((seat) => (
    !characters.some((c) => c.using?.uid === seat.uid)
  ));
  let sat = 0;

  for (const character of characters) {
    if (isUsing(character)) continue;
    if (!free.length) break;
    // The nearest free seat to where she is already standing.
    let best = 0;
    for (let i = 1; i < free.length; i += 1) {
      if (Math.abs(free[i].x - character.x) < Math.abs(free[best].x - character.x)) best = i;
    }
    const [seat] = free.splice(best, 1);
    if (beginUse(character, seat)) sat += 1;
  }
  return sat;
}

/**
 * Everybody up.
 *
 * Only the ones who are sitting: somebody in the shower stays in the shower,
 * because "sit down, class" is not "stop whatever you are doing".
 */
export function standEveryone(characters) {
  let up = 0;
  for (const character of seated(characters)) {
    stopUsing(character);
    up += 1;
  }
  return up;
}

/**
 * Whether the room is currently sat down.
 *
 * Used to decide which way the one button goes: a class that is seated wants
 * standing up, and one that is standing wants sitting down.
 */
export function isClassSeated(characters, items) {
  const sitting = seated(characters).length;
  if (!sitting) return false;
  const free = seatsIn(items).length - sitting;
  const standing = characters.filter((c) => !isUsing(c)).length;
  // Everybody who could be sitting is sitting.
  return standing === 0 || free <= 0;
}

/**
 * When someone starts writing at the whiteboard, up to `max` seated students
 * spontaneously put their hands up.
 */
export function promptHands(characters, writerUid = null, max = 2) {
  let raised = 0;
  for (const c of seated(characters)) {
    if (c.uid === writerUid || c.hand) continue;
    c.hand = true;
    raised += 1;
    if (raised >= max) break;
  }
  return raised;
}

/** Actions that Mealtime Gather respects and never interrupts. */
const PROTECTED_USES = new Set(['sleep', 'shower', 'bathe']);

/** Whether a dining table currently has any edible food resting on or right above it. */
export function tableHasFood(table, items, lookup) {
  if (!table || table.item !== 'table_dining') return false;
  const def = lookup?.(table.item);
  const halfW = ((table.w ?? def?.w ?? 300) * (table.scale ?? 1)) / 2 + 24;
  return (items ?? []).some((item) => (
    item !== table
    && !isPutAway(item)
    && isEdible(item)
    && Math.abs(item.x - table.x) <= halfW
    && item.y <= table.y + 20
  ));
}

/**
 * Calls free characters in the building to gather around a meal table.
 * Never wakes sleepers or interrupts baths/showers, and assigns distinct seats
 * or spaced offsets so arriving dolls never stack on one pixel.
 */
export function gatherForMeal(characters, table, roomId, roomItems, roomWidth) {
  const freeSeats = seatsIn(roomItems).filter((seat) => (
    !characters.some((c) => c.room === roomId && c.using?.uid === seat.uid)
  ));
  let called = 0;
  let spotIndex = 0;

  for (const c of characters) {
    if (c.walk) continue;
    if (c.using && PROTECTED_USES.has(c.using.action)) continue;
    if (c.using) stopUsing(c);

    if (freeSeats.length) {
      const seat = freeSeats.shift();
      beginWalk(c, roomId, seat.x, roomWidth, { kind: 'use', uid: seat.uid, suppressWave: true });
    } else {
      const side = spotIndex % 2 === 0 ? -1 : 1;
      const ring = Math.floor(spotIndex / 2) + 1;
      const targetX = Math.max(90, Math.min(roomWidth - 90, table.x + side * (75 + ring * 55)));
      spotIndex += 1;
      beginWalk(c, roomId, targetX, roomWidth, { kind: 'room', room: roomId, suppressWave: true });
    }
    called += 1;
  }
  return called;
}
