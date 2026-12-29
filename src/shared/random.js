// @ts-check
// Tirages aléatoires. rng est injectable pour les tests (Math.random par défaut).

/** @typedef {() => number} Rng */

/** Entier uniforme dans [min, max]. */
export const randInt = (/** @type {Rng} */ rng, /** @type {number} */ min, /** @type {number} */ max) =>
  min + Math.floor(rng() * (max - min + 1));

/**
 * Tire un élément selon son poids.
 * @template T
 * @param {Rng} rng
 * @param {T[]} items
 * @param {(item: T) => number} weight
 * @returns {T}
 */
export function pickByWeight(rng, items, weight) {
  const total = items.reduce((s, x) => s + weight(x), 0);
  let r = rng() * total;
  for (const x of items) {
    r -= weight(x);
    if (r <= 0) return x;
  }
  return items[items.length - 1];
}

/** Générateur mulberry32 : la même graine rejoue la même suite. */
export function seededRng(/** @type {number} */ seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mélange plusieurs entiers en une graine. */
export const mixSeed = (/** @type {number[]} */ ...parts) =>
  parts.reduce((h, n) => Math.imul(h ^ (n >>> 0), 2654435761) ^ (h >>> 13), 0x9e3779b9) >>> 0;

/**
 * Exécute fn avec Math.random remplacé par rng, puis le remet : tout ce que fn tire devient rejouable.
 * @template T
 * @param {Rng} rng
 * @param {() => T} fn
 * @returns {T}
 */
export function withRandom(rng, fn) {
  const previous = Math.random;
  Math.random = rng;
  try {
    return fn();
  } finally {
    Math.random = previous;
  }
}

/** Tirage normal centré réduit (Box-Muller). */
export const normalDraw = (/** @type {Rng} */ rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
