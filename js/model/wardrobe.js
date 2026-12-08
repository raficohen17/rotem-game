/**
 * Playable 3-hanger wardrobe.
 *
 * Outfits are stored as garment-only overlays (`OUTFIT_KEYS`) merged onto a
 * character's `spec`, so editing her hair, face, skin, eyes or size stays
 * unified across Everyday, Cozy Pajamas and Party clothes — never snapping her
 * hair back to an older look when she changes into pajamas.
 *
 * Pure and testable — no DOM, no canvas.
 */

import { clampSpec, PART_COUNTS } from './character.js';

/** Keys belonging to clothing/accessories rather than personal identity. */
export const OUTFIT_KEYS = [
  'top', 'topColor', 'layer', 'layerColor',
  'bottom', 'bottomColor', 'socks', 'socksColor',
  'shoes', 'shoesColor', 'held', 'extra', 'extraColor',
  'hairpin', 'hairpinColor',
];

export const OUTFIT_SLOTS = 3;

/** Auto-seeded Cozy Pajamas (Slot 1). */
export const PAJAMA_OUTFIT = {
  top: 5, topColor: 3, layer: 0, layerColor: 2,
  bottom: 0, bottomColor: 2, socks: 5, socksColor: 8,
  shoes: 6, shoesColor: 2, held: 5, extra: 0, extraColor: 2,
  hairpin: 0, hairpinColor: 0,
};

/** Auto-seeded Party look (Slot 2). */
export const PARTY_OUTFIT = {
  top: 0, topColor: 0, layer: 0, layerColor: 0,
  bottom: 4, bottomColor: 1, socks: 0, socksColor: 8,
  shoes: 0, shoesColor: 7, held: 4, extra: 4, extraColor: 7,
  hairpin: 3, hairpinColor: 7,
};

/** Extracts only garment/accessory keys from a character spec. */
export function extractOutfit(rawSpec) {
  const safe = clampSpec(rawSpec);
  const outfit = {};
  for (const key of OUTFIT_KEYS) outfit[key] = safe[key];
  return outfit;
}

/** Clamps one outfit overlay to valid part ranges. */
export function clampOutfit(raw, fallback) {
  const base = extractOutfit(fallback);
  if (!raw || typeof raw !== 'object') return base;
  const out = {};
  for (const key of OUTFIT_KEYS) {
    const v = raw[key];
    out[key] = Number.isInteger(v) && v >= 0 && v < PART_COUNTS[key] ? v : base[key];
  }
  return out;
}

/** Builds the 3 default hangers for a character: Everyday, Pajamas, Party. */
export function defaultOutfits(spec) {
  return [
    extractOutfit(spec),
    { ...PAJAMA_OUTFIT },
    { ...PARTY_OUTFIT },
  ];
}

/** Ensures a character has 3 valid garment-only outfit slots. */
export function clampOutfits(rawList, spec) {
  const defaults = defaultOutfits(spec);
  if (!Array.isArray(rawList)) return defaults;
  return defaults.map((fallback, i) => clampOutfit(rawList[i], { ...clampSpec(spec), ...fallback }));
}

/** Returns the full rendered spec for slot `i` without mutating the character. */
export function specForSlot(character, slot) {
  const base = clampSpec(character?.spec);
  const outfits = clampOutfits(character?.outfits, base);
  const index = Number.isInteger(slot) && slot >= 0 && slot < OUTFIT_SLOTS ? slot : 0;
  return clampSpec({ ...base, ...outfits[index] });
}

/** Swaps a character into hanger `slot`, keeping identity intact. */
export function applyOutfit(character, slot) {
  if (!character) return null;
  const index = Number.isInteger(slot) && slot >= 0 && slot < OUTFIT_SLOTS ? slot : 0;
  const base = clampSpec(character.spec);
  const outfits = clampOutfits(character.outfits, base);
  // Keep current slot's clothes synced before switching away.
  const prev = Number.isInteger(character.activeOutfit) && character.activeOutfit >= 0
    && character.activeOutfit < OUTFIT_SLOTS ? character.activeOutfit : 0;
  outfits[prev] = extractOutfit(base);
  character.outfits = outfits;
  character.activeOutfit = index;
  character.spec = clampSpec({ ...base, ...outfits[index] });
  return character.spec;
}

/**
 * Saves an edit made inside Character Creator from a Wardrobe hanger:
 * - Identity keys (face, hair, skin, size, build, eyes, nails...) write to
 *   `character.spec` so all 3 hangers stay unified.
 * - `OUTFIT_KEYS` write only to `character.outfits[slot]`.
 */
export function saveEditedOutfit(character, slot, editedSpec) {
  if (!character) return null;
  const index = Number.isInteger(slot) && slot >= 0 && slot < OUTFIT_SLOTS ? slot : 0;
  const safeEdited = clampSpec(editedSpec);
  const base = clampSpec(character.spec);
  const outfits = clampOutfits(character.outfits, base);

  // Sync identity keys onto base spec.
  const nextBase = { ...base };
  for (const [k, v] of Object.entries(safeEdited)) {
    if (!OUTFIT_KEYS.includes(k)) nextBase[k] = v;
  }
  outfits[index] = extractOutfit(safeEdited);
  character.outfits = outfits;
  character.activeOutfit = index;
  character.spec = clampSpec({ ...nextBase, ...outfits[index] });
  return character.spec;
}
