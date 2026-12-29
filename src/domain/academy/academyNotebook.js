// @ts-check
// Carnet d'un jeune d'académie (Gauthier, 28/12/2026) : p.academyLog garde une ligne par saison et par académie, toute sa vie,
// même s'il change d'académie, passe pro ou part en prêt. Fonctions pures. Écrit par le circuit (academyCircuit.js) et le retour
// de prêt (academyLoans.js), lu par l'onglet Académie. Les matchs en détail ne sont gardés que pour la saison en cours (circuit).

/**
 * @typedef {{
 *   season: number, teamId: string | null, age: number, ovr: number, potential: number, boosts: number, of: number,
 *   opens: number[], majors: number[], worlds: number | null, loan?: LoanYear, stats?: YearStats, mvps?: string[]
 * }} NotebookYear
 *   age, ovr, potential : à son dernier événement de la saison ; boosts : potentiel gagné au circuit ;
 *   opens, majors, worlds : ses places (vide s'il est resté sur le banc) ; of : nombre d'académies au dernier événement joué.
 *   stats : ses matchs au circuit ; mvps : événements dont il a été le meilleur joueur (« open », « major », « worlds »). Depuis le 28/12/2026.
 * @typedef {{ series: number, won: number, games: number, goals: number, saves: number, score: number }} YearStats score : somme des notes de manche
 * @typedef {{ teamId: string, games: number, goals: number, saves: number, mvps: number, note: number | null }} LoanYear prêt chez les pros
 * @typedef {{ id: string, age: number, potential: number, academyLog?: any[] }} Kid
 */

/**
 * Ligne de la saison pour cette académie, créée au besoin.
 * @param {Kid} kid
 * @param {number} season
 * @param {string | null} teamId
 * @param {number} ovr
 * @returns {NotebookYear}
 */
export function notebookYear(kid, season, teamId, ovr) {
  const log = /** @type {NotebookYear[]} */ (kid.academyLog ??= []);
  let year = log.find((y) => y.season === season && y.teamId === teamId);
  if (!year) log.push((year = { season, teamId, age: kid.age, ovr, potential: kid.potential, boosts: 0, of: 0, opens: [], majors: [], worlds: null }));
  return Object.assign(year, { age: kid.age, ovr: Math.round(ovr), potential: kid.potential });
}

/** Note la place d'un jeune aligné à un événement du circuit. */
export function noteResult(/** @type {NotebookYear} */ year, /** @type {string} */ kind, /** @type {number} */ place, /** @type {number} */ of, boost = false) {
  if (kind === "open") year.opens.push(place);
  else if (kind === "major") year.majors.push(place);
  else if (kind === "worlds") year.worlds = place;
  year.of = of;
  if (boost) year.boosts++;
}

/** Ajoute les matchs d'un événement à la ligne de la saison. @param {NotebookYear} year @param {YearStats} line @param {{ kind: string } | null} mvpOf événement dont il est le meilleur joueur */
export function noteMatches(year, line, mvpOf) {
  const stats = (year.stats ??= { series: 0, won: 0, games: 0, goals: 0, saves: 0, score: 0 });
  for (const key of /** @type {(keyof YearStats)[]} */ (Object.keys(stats))) stats[key] += line[key];
  stats.score = Math.round(stats.score * 100) / 100;
  if (mvpOf) (year.mvps ??= []).push(mvpOf.kind);
}

/** Bilan de tout le carnet : événements joués, victoires, meilleure place, potentiel gagné. */
export function notebookRecord(/** @type {NotebookYear[]} */ log = []) {
  const places = log.flatMap((y) => [...y.opens, ...y.majors, ...(y.worlds ? [y.worlds] : [])]);
  return {
    events: places.length,
    wins: places.filter((p) => p === 1).length,
    best: places.length ? Math.min(...places) : null,
    potential: log.reduce((sum, y) => sum + y.boosts, 0),
  };
}

/** Type d'un événement d'une ancienne sauvegarde, d'après son étape (« open3 », « major1 », « worlds »). */
const kindOf = (/** @type {string} */ event) => (/^(open|major|worlds)/.exec(event) ?? [])[1] ?? "open";

/**
 * Sauvegarde d'avant le 28/12/2026 : une ligne par événement, regroupée ici par saison. L'âge et le niveau de l'époque
 * sont inconnus : ceux d'aujourd'hui pour l'âge (corrigé des saisons passées), rien d'inventé pour le niveau (0 = inconnu).
 * @param {Kid} kid
 * @param {string | null} teamId académie où il était, si on la connaît
 * @param {number} season saison en cours
 */
export function convertNotebook(kid, teamId, season) {
  if (!kid?.academyLog?.some((e) => e.event)) return;
  const old = kid.academyLog;
  kid.academyLog = old.filter((e) => !e.event);
  for (const e of old.filter((x) => x.event)) {
    const year = notebookYear(kid, e.season, teamId, 0);
    Object.assign(year, { age: kid.age - Math.max(0, season - e.season), potential: 0 });
    noteResult(year, kindOf(e.event), e.place, e.of, Boolean(e.potential));
  }
}
