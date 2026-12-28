import { MAJOR_SLOTS, WORLDS_QUOTA, EXTRA_SLOT_REGION, REGION_REVIEW } from "./config.js";

// Répartit les 16 slots de Major. Les slots d'une région absente et le 16e slot vont à EXTRA_SLOT_REGION.
// base : répartition issue d'un bilan des régions (16 slots déjà répartis), à la place de MAJOR_SLOTS.
export function resolveSlots(activeRegions, base = null) {
  const slots = {};
  let spare = base ? 0 : 1; // le 16e slot
  for (const [region, n] of Object.entries(base ?? MAJOR_SLOTS)) {
    if (activeRegions.includes(region)) slots[region] = n;
    else spare += n;
  }
  slots[EXTRA_SLOT_REGION] = (slots[EXTRA_SLOT_REGION] ?? 0) + spare;
  return slots;
}

/** Slots avant le Kick-Off : le slot en jeu est retiré à la région qui l'avait (ou à la plus servie). */
export function withoutKickoffSlot(slots) {
  const from = slots[EXTRA_SLOT_REGION] > 1 ? EXTRA_SLOT_REGION : Object.keys(slots).sort((a, b) => slots[b] - slots[a])[0];
  return { ...slots, [from]: slots[from] - 1 };
}

// Même principe pour les quotas Worlds. Le slot bonus est ajouté plus tard.
export function resolveWorldsQuota(activeRegions, base = null) {
  const quota = {};
  let spare = 0;
  for (const [region, n] of Object.entries(base ?? WORLDS_QUOTA)) {
    if (activeRegions.includes(region)) quota[region] = n;
    else spare += n;
  }
  quota[EXTRA_SLOT_REGION] = (quota[EXTRA_SLOT_REGION] ?? 0) + spare;
  return quota;
}

/**
 * Partage `total` places entre les régions, sans tenir compte des places d'avant : le minimum pour chacune, puis le reste
 * en proportion des poids, arrondi aux plus forts restes. Une région au-dessus de `max` est fixée à cette
 * borne et les autres se partagent ce qui reste. Déterministe (égalités départagées par le nom de la région).
 * @param {number} total
 * @param {Record<string, number>} weights
 * @param {{ min?: number, max?: number }} [limits]
 * @returns {Record<string, number>}
 */
export function shareSlots(total, weights, { min = REGION_REVIEW.minSlots, max = REGION_REVIEW.maxSlots } = {}) {
  const regions = Object.keys(weights).sort();
  /** @type {Record<string, number>} */
  const fixed = {};
  for (;;) {
    const free = regions.filter((r) => !(r in fixed));
    const spare = total - Object.values(fixed).reduce((s, n) => s + n, 0) - free.length * min;
    const sum = free.reduce((s, r) => s + weights[r], 0);
    const ideal = Object.fromEntries(free.map((r) => [r, sum > 0 ? (spare * weights[r]) / sum : spare / free.length]));
    const next = Object.fromEntries(free.map((r) => [r, min + Math.floor(ideal[r])]));
    const byRest = [...free].sort((a, b) => (ideal[b] % 1) - (ideal[a] % 1) || a.localeCompare(b));
    for (let left = spare - free.reduce((s, r) => s + Math.floor(ideal[r]), 0), i = 0; left > 0 && byRest.length; left--, i++) next[byRest[i % byRest.length]]++;
    const over = free.filter((r) => next[r] > max);
    if (!over.length || over.length === free.length) return { ...fixed, ...next };
    for (const r of over) fixed[r] = max;
  }
}
