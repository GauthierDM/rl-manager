// @ts-check
// Barrages (règlement RLCS 2026, 2.2.9 et annexe E) : équipes à égalité de points pour les dernières places d'un Major ou
// des Worlds. Élimination directe ou « reverse bracket » selon le nombre d'équipes et de places, tout en BO7.
import { Bracket, BO } from "../tournament/core.js";

/** @typedef {{ id: string, region: string, rating: number }} Team */
/** @typedef {{ region: string, spots: number, ids: string[], through: string[] }} Tiebreak */

const line = (/** @type {string} */ text, /** @type {number[]} */ ...through) => ({
  matches: /** @type {[string, string][]} */ (text.split(" ").map((m) => m.split("-"))), through,
});
/**
 * Tableaux de l'annexe E : TABLE[places][équipes] = { matches, through }. Un nombre est une tête de série,
 * « W1 » et « L1 » le vainqueur et le perdant du match 1. through : matchs dont le vainqueur est qualifié.
 * @type {Record<number, Record<number, { matches: [string, string][], through: number[] }>>}
 */
const TABLE = {
  1: { 2: line("1-2", 1), 3: line("2-3 1-W1", 2), 4: line("1-4 2-3 W1-W2", 3), 5: line("4-5 2-3 1-W1 W2-W3", 4), 6: line("4-5 3-6 1-W1 2-W2 W3-W4", 5) },
  2: { 3: line("1-2 3-L1", 1, 2), 4: line("1-4 2-3", 1, 2), 5: line("4-5 2-3 1-W1", 2, 3), 6: line("4-5 3-6 1-W1 2-W2", 3, 4) },
  3: { 4: line("1-4 2-3 L1-L2", 1, 2, 3), 5: line("4-5 2-3 1-W1 L2-L3", 2, 3, 4), 6: line("4-5 3-6 1-W1 2-W2 L3-L4", 3, 4, 5) },
  4: { 5: line("1-2 3-L1 4-L2 5-L3", 1, 2, 3, 4), 6: line("1-4 2-3 6-L1 5-L2", 1, 2, 3, 4) },
  5: { 6: line("1-4 2-3 6-L1 5-L2 L3-L4", 1, 2, 3, 4, 5) },
};
const MAX_TEAMS = 6;

/**
 * Équipes sûres de leur place et équipes à égalité pour les dernières. teams : dans l'ordre des points puis des têtes de série.
 * Plus de 6 à égalité (non prévu par le règlement) : les premières têtes de série passent, puis les dernières sont écartées.
 * @template {{ id: string }} T
 * @param {T[]} teams @param {(t: T) => number} points @param {number} n places
 * @returns {{ safe: T[], tied: T[], spots: number }}
 */
export function splitTie(teams, points, n) {
  const next = teams[n];
  if (n <= 0 || !next || points(teams[n - 1]) !== points(next)) return { safe: teams.slice(0, Math.max(0, n)), tied: [], spots: 0 };
  const safe = teams.filter((t) => points(t) > points(next));
  let tied = teams.filter((t) => points(t) === points(next));
  let spots = n - safe.length;
  while (tied.length > MAX_TEAMS && spots > 1) {
    safe.push(tied[0]);
    tied = tied.slice(1);
    spots--;
  }
  return { safe, tied: tied.slice(0, MAX_TEAMS), spots };
}

/** Joue un barrage. teams : à égalité, dans l'ordre des têtes de série. @returns {Tiebreak} */
export function playTiebreak(/** @type {string} */ region, /** @type {{ id: string }[]} */ teams, /** @type {number} */ spots, /** @type {any} */ playSeries) {
  const { matches, through } = /** @type {any} */ (TABLE)[spots][teams.length];
  const bracket = new Bracket(`tiebreak-${region}`, "elimination");
  const ref = (/** @type {string} */ r) => (/^[WL]/.test(r) ? `${r[0]}:tb${r.slice(1)}` : `S${r}`);
  matches.forEach((/** @type {[string, string]} */ [a, b], /** @type {number} */ i) => bracket.add(`tb${i + 1}`, `Tie-break ${i + 1}`, i + 1, BO.playoffs, ref(a), ref(b)));
  bracket.play(Object.fromEntries(teams.map((t, i) => [`S${i + 1}`, t.id])), playSeries);
  return { region, spots, ids: teams.map((t) => t.id), through: through.map((/** @type {number} */ k) => bracket.get(`tb${k}`).winnerId) };
}
