// @ts-check
// Tirages aléatoires. Le générateur reçoit toujours son rng : simulation reproductible et tests déterministes.

/** @typedef {() => number} Rng Renvoie un nombre dans [0, 1). */

/** Entier uniforme dans [min, max]. */
export const randInt = (/** @type {Rng} */ rng, /** @type {number} */ min, /** @type {number} */ max) =>
  min + Math.floor(rng() * (max - min + 1));

/**
 * Élément uniforme d'une liste non vide.
 * @template T
 * @param {Rng} rng
 * @param {readonly T[]} items
 * @returns {T}
 */
export const pick = (rng, items) => items[Math.floor(rng() * items.length)];

/** Vrai avec la probabilité p. */
export const chance = (/** @type {Rng} */ rng, /** @type {number} */ p) => rng() < p;

/**
 * Clé tirée selon les poids d'un objet { clé: poids }.
 * @template {string} K
 * @param {Rng} rng
 * @param {Readonly<Record<K, number>>} weights
 * @returns {K}
 */
export function pickWeighted(rng, weights) {
  const entries = /** @type {[K, number][]} */ (Object.entries(weights));
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let roll = rng() * total;
  for (const [key, w] of entries) {
    roll -= w;
    if (roll < 0) return key;
  }
  return entries[entries.length - 1][0];
}

/**
 * Générateur pseudo-aléatoire déterministe (mulberry32) à partir d'une graine entière ou d'un texte.
 * @param {number | string} seed
 * @returns {Rng}
 */
export function seededRng(seed) {
  let a = typeof seed === "number" ? seed >>> 0 : hashText(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash FNV-1a 32 bits d'un texte. */
export function hashText(/** @type {string} */ text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
