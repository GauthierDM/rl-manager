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
