import { MAJOR_SLOTS, WORLDS_QUOTA, EXTRA_SLOT_REGION, CHAMPION_PLACE } from "./config.js";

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
 * Nouvelle répartition proportionnelle aux parts de puissance (shares, somme 1), au même total de slots.
 * Chaque région reste entre min et max et ne bouge que de maxStep slot(s) par rapport à current.
 * keep : régions qui ne peuvent rien perdre à ce bilan.
 * Pure et déterministe (égalités départagées par le nom de la région).
 */
export function reallocateSlots(current, shares, { min = 1, max = 7, maxStep = 1, keep = /** @type {string[]} */ ([]) } = {}) {
  const regions = Object.keys(current).sort();
  const total = regions.reduce((s, r) => s + current[r], 0);
  const ideal = Object.fromEntries(regions.map((r) => [r, total * (shares[r] ?? 0)]));
  const lo = (r) => (keep.includes(r) ? current[r] : Math.max(min, current[r] - maxStep));
  const hi = (r) => Math.min(max, current[r] + maxStep);
  const next = Object.fromEntries(regions.map((r) => [r, Math.min(hi(r), Math.max(lo(r), Math.round(ideal[r])))]));
  let sum = regions.reduce((s, r) => s + next[r], 0);
  // Trop de slots : on retire à la région la plus servie par rapport à sa part ; pas assez : on ajoute à la moins servie.
  while (sum > total) {
    const r = regions.filter((x) => next[x] > lo(x)).sort((a, b) => next[b] - ideal[b] - (next[a] - ideal[a]))[0];
    if (!r) break;
    next[r]--;
    sum--;
  }
  while (sum < total) {
    const r = regions.filter((x) => next[x] < hi(x)).sort((a, b) => ideal[b] - next[b] - (ideal[a] - next[a]))[0];
    if (!r) break;
    next[r]++;
    sum++;
  }
  return next;
}

/**
 * Place que la région championne prend aux Worlds (CHAMPION_PLACE), ou null : la région est déjà au plafond, ou aucune autre
 * région n'a de place à perdre. En partant de la dernière équipe du classement, la première région qui a plus d'une place perd.
 * @param {Record<string, number>} quota places aux Worlds par région
 * @param {string[]} ranking ids du champion au dernier
 * @param {Record<string, string>} regionOf
 * @returns {{ to: string, from: string, lastId: string } | null}
 */
export function championPlace(quota, ranking, regionOf) {
  const to = regionOf[ranking[0]];
  if (!to || (quota[to] ?? 0) >= CHAMPION_PLACE.cap) return null;
  const lastId = ranking.findLast((id) => regionOf[id] !== to && (quota[regionOf[id]] ?? 0) > 1);
  return lastId ? { to, from: regionOf[lastId], lastId } : null;
}
