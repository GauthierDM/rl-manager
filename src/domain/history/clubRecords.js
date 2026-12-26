// @ts-check
// Panthéon du club de l'utilisateur (docs/design.md, section 19) : records et rivalités. Légendes : clubLegends.js.
// Records relus dans career.history (players : stats de chaque saison) ; face-à-face dans career.rivals.
import { clubsOf } from "../clubs/seasonClubs.js";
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
 * @param {any} career
 * @param {string} teamId
 * @returns {{ season: Record<string, { id: string, value: number, season: number } | null>, total: Record<string, { id: string, value: number }[]> }}
 */
export function clubRecords(career, teamId) {
  /** @type {Record<string, { id: string, value: number, season: number } | null>} */
  const season = { note: null, goals: null, saves: null };
  /** @type {Record<string, Record<string, number>>} */
  const sums = { games: {}, goals: {}, saves: {} };
  for (const h of career?.history ?? []) {
    for (const [id, s] of /** @type {[string, any][]} */ (Object.entries(h.players ?? {}))) {
      if (!s.games || !clubsOf(s).includes(teamId)) continue;
      const keep = (/** @type {string} */ key, /** @type {number} */ value) => {
        if (!season[key] || value > /** @type {any} */ (season[key]).value) season[key] = { id, value, season: h.season };
      };
      if (s.games >= LEGEND_RULES.recordGames) keep("note", s.score / s.games);
      keep("goals", s.goals ?? 0);
      keep("saves", s.saves ?? 0);
      for (const k of Object.keys(sums)) sums[k][id] = (sums[k][id] ?? 0) + (s[k] ?? 0);
    }
  }
  const total = Object.fromEntries(Object.entries(sums).map(([k, by]) => [k, Object.entries(by).map(([id, value]) => ({ id, value })).sort((a, b) => b.value - a.value).slice(0, 5)]));
  return { season, total };
}
