// @ts-check
// Têtes de série des Majors et des Worlds (règlement RLCS 2026, 2.3.5, 2.3.6 et 2.3.8). Elles vont à des slots de région
// (« EU2 » = la 2e équipe EU aux points), pas aux équipes. Score d'un slot : moyenne de sa place au dernier Major ou aux
// derniers Worlds et de son score d'avant ; le plus bas passe devant.
import { FIRST_SLOT_SEEDS } from "./config.js";

/** @typedef {{ score: number, place: number, seed: number }} Slot */
/** @typedef {Record<string, Slot>} Slots */

/** Slot jamais joué (région qui gagne une place) : derrière tous les autres. */
const UNKNOWN = 21;

const byScore = (/** @type {Slot} */ a, /** @type {Slot} */ b) => a.score - b.score || a.place - b.place || a.seed - b.seed;

/** Scores avant le premier Major : l'ordre fixé par le règlement, selon la région qui gagne le Kick-Off. @returns {Slots} */
export const firstSlots = (extra = "EU") => Object.fromEntries((FIRST_SLOT_SEEDS[extra] ?? FIRST_SLOT_SEEDS.EU).map((slot, i) => [slot, { score: i + 1, place: i + 1, seed: i + 1 }]));

/** Scores après un tournoi. ranking : ids du premier au dernier. @returns {Slots} */
export function slotsAfter(/** @type {Slots | null | undefined} */ slots, /** @type {string[]} */ ranking, /** @type {Record<string, string>} */ regionOf) {
  const before = slots ?? firstSlots();
  const order = Object.keys(before).sort((a, b) => byScore(before[a], before[b]));
  /** @type {Record<string, number>} */
  const seen = {};
  /** @type {Slots} */
  const after = { ...before };
  ranking.forEach((id, i) => {
    const region = regionOf[id];
    if (!region) return;
    seen[region] = (seen[region] ?? 0) + 1;
    const slot = `${region}${seen[region]}`;
    const old = before[slot];
    after[slot] = { score: (i + 1 + (old?.score ?? UNKNOWN)) / 2, place: i + 1, seed: old ? order.indexOf(slot) + 1 : UNKNOWN };
  });
  return after;
}

/**
 * Équipes qualifiées dans l'ordre des têtes de série. teams : dans l'ordre des points (le rang dans la région donne le slot).
 * @template {{ id: string, region: string }} T
 * @param {T[]} teams @param {Slots | null | undefined} slots
 */
export function seedBySlot(teams, slots) {
  const known = slots ?? firstSlots();
  /** @type {Record<string, number>} */
  const seen = {};
  return teams
    .map((team, i) => {
      seen[team.region] = (seen[team.region] ?? 0) + 1;
      return { team, i, slot: known[`${team.region}${seen[team.region]}`] ?? { score: UNKNOWN, place: UNKNOWN, seed: UNKNOWN } };
    })
    .sort((a, b) => byScore(a.slot, b.slot) || a.i - b.i)
    .map((x) => x.team);
}
