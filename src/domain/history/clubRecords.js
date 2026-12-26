// @ts-check
// Panthéon du club de l'utilisateur (docs/design.md, section 19) : records et rivalités. Légendes : clubLegends.js.
// Records relus dans career.history (players : stats de chaque saison) ; face-à-face dans career.rivals.
import { clubStats } from "../clubs/seasonClubs.js";
import { LEGEND_RULES } from "./clubLegends.js";

/** @typedef {{ w: number, l: number, last: number }} HeadToHead séries gagnées, perdues, dernière saison jouée */

/** Une série de l'utilisateur est terminée : face-à-face avec cet adversaire. */
export function recordSeries(/** @type {any} */ career, /** @type {string} */ opponentId, /** @type {boolean} */ won) {
  const all = /** @type {Record<string, HeadToHead>} */ (career.rivals ??= {});
  const r = (all[opponentId] ??= { w: 0, l: 0, last: 0 });
  r[won ? "w" : "l"]++;
  r.last = career.season;
  // Les mêmes, sur la saison en cours seulement : rangés avec elle dans l'historique (seasonRecap.js).
  const now = career.seasonRivals?.season === career.season ? career.seasonRivals : (career.seasonRivals = { season: career.season, by: {} });
  (now.by[opponentId] ??= { w: 0, l: 0 })[won ? "w" : "l"]++;
}

/** Plus grandes rivalités : les plus jouées, et les plus serrées d'abord. */
export const topRivals = (/** @type {any} */ career, count = 6) =>
  Object.entries(/** @type {Record<string, HeadToHead>} */ (career?.rivals ?? {}))
    .filter(([, r]) => r.w + r.l >= 3)
    .map(([teamId, r]) => ({ teamId, ...r, heat: (r.w + r.l) * (1 - Math.abs(r.w - r.l) / (r.w + r.l) / 2) }))
    .sort((a, b) => b.heat - a.heat)
    .slice(0, count);

/**
 * Records des joueurs passés au club : meilleure note de saison, buts, arrêts et manches, sur une saison et au total.
 * Les totaux comptent aussi la saison en cours, jusqu'au dernier tournoi terminé ; un record de saison attend la fin de la saison.
 * @param {any} career
 * @param {string} teamId
 * @returns {{ season: Record<string, { id: string, value: number, season: number } | null>, total: Record<string, { id: string, value: number }[]>,
 *   players: Record<string, { games: number, goals: number, saves: number }> }} total : les 5 premiers ; players : tous
 */
export function clubRecords(career, teamId) {
  /** @type {Record<string, { id: string, value: number, season: number } | null>} */
  const season = { note: null, goals: null, saves: null };
  /** @type {Record<string, Record<string, number>>} */
  const sums = { games: {}, goals: {}, saves: {} };
  const add = (/** @type {string} */ id, /** @type {Record<string, number>} */ s) => {
    for (const k of Object.keys(sums)) sums[k][id] = (sums[k][id] ?? 0) + s[k];
  };
  for (const h of career?.history ?? []) {
    for (const [id, all] of /** @type {[string, any][]} */ (Object.entries(h.players ?? {}))) {
      const s = /** @type {Record<string, number> | null} */ (clubStats(all, teamId)); // sans ses matchs dans un autre club
      if (!s?.games) continue;
      const keep = (/** @type {string} */ key, /** @type {number} */ value) => {
        if (!season[key] || value > /** @type {any} */ (season[key]).value) season[key] = { id, value, season: h.season };
      };
      if (s.games >= LEGEND_RULES.recordGames) keep("note", s.score / s.games);
      keep("goals", Math.round(s.goals));
      keep("saves", Math.round(s.saves));
      add(id, s);
    }
  }
  const now = career?.currentRun;
  for (const [id, all] of Object.entries(now?.pending?.before?.seasonStats ?? now?.seasonStats ?? {})) {
    const s = /** @type {any} */ (clubStats(all, teamId));
    if (s?.games) add(id, s);
  }
  const total = Object.fromEntries(Object.entries(sums).map(([k, by]) => [k, Object.entries(by).map(([id, value]) => ({ id, value: Math.round(value) })).sort((a, b) => b.value - a.value).slice(0, 5)]));
  const players = Object.fromEntries(Object.keys(sums.games).map((id) => [id, { games: Math.round(sums.games[id]), goals: Math.round(sums.goals[id]), saves: Math.round(sums.saves[id]) }]));
  return { season, total, players };
}
