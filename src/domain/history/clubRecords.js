// @ts-check
// Panthéon du club de l'utilisateur (docs/design.md, section 19) : maillots retirés, records et rivalités.
// Records relus dans career.history (players : stats de chaque saison) ; face-à-face dans career.rivals.
import { clubsOf } from "../clubs/seasonClubs.js";

/** @typedef {{ w: number, l: number, last: number }} HeadToHead séries gagnées, perdues, dernière saison jouée */

/** Une série de l'utilisateur est terminée : face-à-face avec cet adversaire. */
export function recordSeries(/** @type {any} */ career, /** @type {string} */ opponentId, /** @type {boolean} */ won) {
  const all = /** @type {Record<string, HeadToHead>} */ (career.rivals ??= {});
  const r = (all[opponentId] ??= { w: 0, l: 0, last: 0 });
  r[won ? "w" : "l"]++;
  r.last = career.season;
}

/** Plus grandes rivalités : les plus jouées, et les plus serrées d'abord. */
export const topRivals = (/** @type {any} */ career, count = 6) =>
  Object.entries(/** @type {Record<string, HeadToHead>} */ (career?.rivals ?? {}))
    .filter(([, r]) => r.w + r.l >= 3)
    .map(([teamId, r]) => ({ teamId, ...r, heat: (r.w + r.l) * (1 - Math.abs(r.w - r.l) / (r.w + r.l) / 2) }))
    .sort((a, b) => b.heat - a.heat)
    .slice(0, count);

/** Le joueur arrête sa carrière comme légende du club : son maillot est retiré. */
export function retireShirts(/** @type {any} */ career, /** @type {string[]} */ retiredIds) {
  const legends = career.history.flatMap((/** @type {any} */ h) => h.legends ?? []);
  for (const id of retiredIds) {
    const l = legends.filter((/** @type {any} */ x) => x.id === id).at(-1);
    if (l && !(career.shirts ?? []).some((/** @type {any} */ s) => s.id === id)) (career.shirts ??= []).push({ id, name: l.name, titles: l.titles, teamId: l.teamId, season: career.season });
  }
}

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
      if (s.games >= 20) keep("note", s.score / s.games);
      keep("goals", s.goals ?? 0);
      keep("saves", s.saves ?? 0);
      for (const k of Object.keys(sums)) sums[k][id] = (sums[k][id] ?? 0) + (s[k] ?? 0);
    }
  }
  const total = Object.fromEntries(Object.entries(sums).map(([k, by]) => [k, Object.entries(by).map(([id, value]) => ({ id, value })).sort((a, b) => b.value - a.value).slice(0, 5)]));
  return { season, total };
}
