// @ts-check
// Légendes du club (docs/design.md, section 8) : le jeu les désigne sur l'ensemble de leur passage au club, pas sur un seul
// critère. Relu saison par saison dans career.history : la règle vaut donc aussi pour les carrières déjà commencées,
// et une légende le reste, même si son record tombe plus tard.
import { clubsOf } from "../clubs/seasonClubs.js";

/** Points de chaque raison ; il en faut `threshold` pour être une légende. */
export const LEGEND_RULES = {
  threshold: 70,
  /** Manches jouées pour le club : 1 point toutes les 40, au plus 45 (1 800 manches). */
  gamesPerPoint: 40, gamesMax: 45,
  worlds: 25, major: 8, open: 1, opensMax: 8,
  mvp: 14, award: 5,
  /** Meilleure note de saison de l'histoire du club : suffit seule, une fois que le record a un sens (saisons jouées, manches, vraie bonne note). */
  bestSeason: 70, recordAfter: 5, recordGames: 40, recordNote: 6.5,
  /** Record de manches, de buts ou d'arrêts du club, au total. */
  totalRecord: 8,
  /** Fidélité : par saison au-delà de la troisième, et jamais un autre club. */
  season: 3, loyalAfter: 3, oneClub: 6,
};

/** @typedef {"games" | "worlds" | "majors" | "bestSeason" | "totalGoals" | "totalSaves" | "awards" | "seasons"} ReasonKey */
/** @typedef {{ key: ReasonKey, value: number, season?: number, points: number, beaten?: boolean }} Reason value : nombre, ou note pour bestSeason ; beaten : record battu depuis */
/** @typedef {{ id: string, since: number, games: number, worlds: number, score: number, reasons: Reason[] }} ClubLegend since : saison où il l'est devenu ; reasons : les plus fortes d'abord */
/** @typedef {{ games: number, goals: number, saves: number, seasons: number, worlds: number, majors: number, opens: number, mvps: number, awards: number, elsewhere: boolean }} Tally */

const squadOf = (/** @type {any} */ h) => {
  const s = h.championSquad;
  return new Set(s ? [...s.starters, ...s.subbedIn, ...s.bench] : h.championRoster ?? []);
};

/**
 * Panthéon affiché : les légendes, plus les maillots déjà retirés avec l'ancienne règle (deux titres mondiaux, `career.shirts`).
 * @param {any} career
 * @param {string} teamId
 */
export function hallOfFame(career, teamId) {
  const legends = clubLegends(career, teamId);
  const old = (career?.shirts ?? []).filter((/** @type {any} */ s) => s.teamId === teamId && !legends.some((l) => l.id === s.id));
  return [...legends, ...old.map((/** @type {any} */ s) => /** @type {ClubLegend} */ ({ id: s.id, since: s.season, games: 0, worlds: s.titles, score: 0, reasons: [{ key: "worlds", value: s.titles, points: 0 }] }))];
}

/**
 * Légendes d'un club, la plus grande d'abord.
 * @param {any} career
 * @param {string} teamId
 * @returns {ClubLegend[]}
 */
export function clubLegends(career, teamId) {
  const R = LEGEND_RULES;
  /** @type {Record<string, Tally>} */
  const by = {};
  /** @type {Record<string, number>} */
  const since = {};
  /** @type {Record<string, { value: number, season: number }>} records de note, gardés une fois reconnus */
  const recordOf = {};
  /** @type {{ id: string, value: number, season: number } | null} */
  let best = null;
  let played = 0;
  let ids = /** @type {string[]} */ ([]);
  const leader = (/** @type {"games" | "goals" | "saves"} */ k) => ids.reduce((/** @type {string | null} */ top, id) => (top === null || by[id][k] > by[top][k] ? id : top), null);
  let leaders = /** @type {Record<string, string | null>} */ ({});

  const reasonsOf = (/** @type {string} */ id) => {
    const x = by[id];
    const record = recordOf[id];
    /** @type {Reason[]} */
    const list = [
      { key: "games", value: x.games, points: Math.min(R.gamesMax, x.games / R.gamesPerPoint) + (leaders.games === id ? R.totalRecord : 0) },
      { key: "worlds", value: x.worlds, points: x.worlds * R.worlds },
      { key: "majors", value: x.majors, points: x.majors * R.major + Math.min(R.opensMax, x.opens * R.open) },
      { key: "bestSeason", value: record?.value ?? 0, season: record?.season, points: record ? R.bestSeason : 0, ...(record && best && best.id !== id ? { beaten: true } : {}) },
      { key: "totalGoals", value: x.goals, points: leaders.goals === id ? R.totalRecord : 0 },
      { key: "totalSaves", value: x.saves, points: leaders.saves === id ? R.totalRecord : 0 },
      { key: "awards", value: x.mvps + x.awards, points: x.mvps * R.mvp + x.awards * R.award },
      { key: "seasons", value: x.seasons, points: Math.max(0, x.seasons - R.loyalAfter) * R.season + (x.elsewhere || x.seasons <= R.loyalAfter ? 0 : R.oneClub) },
    ];
    return list.filter((r) => r.points > 0).sort((a, b) => b.points - a.points);
  };
  const total = (/** @type {Reason[]} */ list) => list.reduce((s, r) => s + r.points, 0);

  for (const h of career?.history ?? []) {
    const champion = h.champion === teamId ? squadOf(h) : null;
    let active = false;
    for (const [id, s] of /** @type {[string, any][]} */ (Object.entries(h.players ?? {}))) {
      const clubs = clubsOf(s);
      if (!s.games || !clubs.length) continue;
      const here = clubs.includes(teamId);
      if (!here && !by[id]) continue;
      if (!here || clubs.length > 1) by[id] && (by[id].elsewhere = true);
      if (!here) continue;
      active = true;
      const x = (by[id] ??= { games: 0, goals: 0, saves: 0, seasons: 0, worlds: 0, majors: 0, opens: 0, mvps: 0, awards: 0, elsewhere: clubs.length > 1 });
      // Saison partagée entre plusieurs clubs : seul le total est connu, il est réparti à parts égales.
      const share = 1 / clubs.length;
      x.games += s.games * share;
      x.goals += (s.goals ?? 0) * share;
      x.saves += (s.saves ?? 0) * share;
      x.seasons++;
      if (champion?.has(id)) x.worlds++;
      (h.splits ?? []).forEach((/** @type {any} */ split, /** @type {number} */ i) => {
        if ((i === 0 ? clubs[0] : clubs.at(-1)) !== teamId) return;
        if (split.major?.ranking?.[0] === teamId) x.majors++;
        x.opens += (split.opens ?? []).filter((/** @type {any} */ o) => o.ranking?.[0] === teamId).length;
      });
      const note = s.score / s.games;
      if (s.games >= R.recordGames && (!best || note > best.value)) best = { id, value: note, season: h.season };
    }
    for (const a of h.awards ?? []) {
      if (a.teamId !== teamId || !by[a.playerId]) continue;
      if (a.kind === "seasonMvp" || a.kind === "worldsMvp") by[a.playerId].mvps++;
      else by[a.playerId].awards++;
    }
    if (active) played++;
    if (best && best.value >= R.recordNote && played >= R.recordAfter) recordOf[best.id] = { value: best.value, season: best.season };
    ids = Object.keys(by);
    leaders = played >= R.recordAfter ? { games: leader("games"), goals: leader("goals"), saves: leader("saves") } : {};
    for (const id of ids) if (since[id] == null && total(reasonsOf(id)) >= R.threshold) since[id] = h.season;
  }
  return Object.keys(since).map((id) => {
    const reasons = reasonsOf(id);
    return { id, since: since[id], games: Math.round(by[id].games), worlds: by[id].worlds, score: total(reasons), reasons };
  }).sort((a, b) => b.score - a.score);
}
