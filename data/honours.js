// @ts-check
// Palmarès affiché : titres réels (data/worldChampions.js et data/majorChampions.js, lecture seule) + titres gagnés dans la carrière.
// Rien ici n'écrit dans les données de référence : les titres de carrière sont lus dans la sauvegarde.
import { REAL_WORLD_CHAMPIONS } from "./worldChampions.js";
import { REAL_MAJOR_CHAMPIONS } from "./majorChampions.js";

/** @typedef {import("./worldChampions.js").WorldChampionship} WorldChampionship */

/**
 * Une ligne de l'historique des champions du monde.
 * @typedef {object} ChampionEntry
 * @property {string} label      Saison réelle ("2024") ou saison de carrière.
 * @property {number|null} careerSeason Numéro de saison de carrière, null pour un titre réel.
 * @property {string} team
 * @property {string} runnerUp
 * @property {string[]} players   Titulaires.
 * @property {string[]} [subbedIn] Remplaçants entrés en jeu pendant les Worlds (carrière seulement).
 * @property {string[]} [bench]    Remplaçants restés sur le banc (carrière seulement).
 * @property {string} [coach]
 */

/**
 * Org et nombre de titres de champion du monde.
 * @typedef {object} OrgTally
 * @property {string} org
 * @property {number} real    Titres réels (avant la carrière).
 * @property {number} career  Titres gagnés dans la carrière.
 * @property {number} majors  Majors gagnés dans la carrière.
 * @property {number} realMajors Majors réels (avant la carrière, data/majorChampions.js).
 * @property {number} total
 * @property {string} last    Dernier titre (libellé de saison).
 */

const nameKey = (/** @type {string} */ name) => name.trim().toLowerCase();

/** Année de la première saison de carrière : la saison 1 se joue en 2026, la 2 en 2027, etc. */
export const CAREER_FIRST_YEAR = 2026;

/** Année d'une saison de carrière (1 -> 2026). */
export const seasonYear = (/** @type {number} */ season) => CAREER_FIRST_YEAR + season - 1;

// Titres réels par joueur ou coach (clé = pseudo en minuscules), calculés une fois.
const REAL_TITLES_BY_NAME = (() => {
  /** @type {Map<string, number>} */
  const map = new Map();
  for (const c of REAL_WORLD_CHAMPIONS) {
    for (const name of [...c.players, ...(c.coach ? [c.coach] : [])]) {
      map.set(nameKey(name), (map.get(nameKey(name)) ?? 0) + 1);
    }
  }
  return map;
})();

/** Titres de champion du monde réels d'un joueur ou coach, par pseudo. */
export const realWorldTitles = (/** @type {string} */ name) => REAL_TITLES_BY_NAME.get(nameKey(name ?? "")) ?? 0;

// Majors réels par joueur ou coach (clé = pseudo en minuscules), calculés une fois.
const REAL_MAJORS_BY_NAME = (() => {
  /** @type {Map<string, number>} */
  const map = new Map();
  for (const c of REAL_MAJOR_CHAMPIONS) {
    for (const name of [...c.players, ...(c.coach ? [c.coach] : [])]) {
      map.set(nameKey(name), (map.get(nameKey(name)) ?? 0) + 1);
    }
  }
  return map;
})();

/** Majors réels gagnés par un joueur ou coach, par pseudo. */
export const realMajorTitles = (/** @type {string} */ name) => REAL_MAJORS_BY_NAME.get(nameKey(name ?? "")) ?? 0;

/**
 * Historique complet, du plus récent au plus ancien : saisons de carrière puis titres réels.
 * @param {any[]} history       career.history (saisons jouées).
 * @param {(teamId: string) => string} teamName
 * @param {(playerId: string) => string} playerName
 * @param {(season: number) => string} careerLabel
 * @returns {ChampionEntry[]}
 */
export function championHistory(history, teamName, playerName, careerLabel) {
  const career = (history ?? [])
    .filter((h) => h.champion)
    .map((h) => {
      // championSquad : sauvegardes récentes (titulaires, entrés, banc, coach) ; championRoster : anciennes.
      const squad = h.championSquad;
      const names = (/** @type {string[]|undefined} */ ids) => (ids ?? []).map(playerName);
      return {
        label: careerLabel(h.season),
        careerSeason: h.season,
        team: squad?.name ?? teamName(h.champion),
        runnerUp: h.worlds?.ranking?.[1] ? teamName(h.worlds.ranking[1]) : "",
        players: names(squad ? squad.starters : h.championRoster),
        subbedIn: names(squad?.subbedIn),
        bench: names(squad?.bench),
        coach: squad?.coach ? playerName(squad.coach) : undefined,
      };
    })
    .reverse();
  const real = [...REAL_WORLD_CHAMPIONS].reverse().map((c) => ({
    label: c.season === String(c.year) ? c.season : `${c.season} (${c.year})`,
    careerSeason: null,
    team: c.team,
    runnerUp: c.runnerUp,
    players: c.players,
    coach: c.coach,
  }));
  return [...career, ...real];
}

/**
 * Orgs les plus titrées : titres de champion du monde réels + de carrière, et Majors réels + de carrière,
 * regroupés par nom d'org (sans casse). Mis à jour à chaque titre : les Majors de la saison en cours
 * comptent dès qu'ils sont joués, les Worlds dès que la saison est archivée.
 * Classement : titres mondiaux, puis Majors (réels + carrière), puis titres mondiaux de carrière.
 * @param {any[]} history     career.history (saisons archivées).
 * @param {(teamId: string) => string} teamName
 * @param {(season: number) => string} careerLabel
 * @param {any} [currentRun]  career.currentRun?.run : saison en cours (Majors déjà joués), facultatif.
 * @returns {OrgTally[]}
 */
export function championOrgs(history, teamName, careerLabel, currentRun = null) {
  /** @type {Map<string, OrgTally>} */
  const tally = new Map();
  const rowOf = (/** @type {string} */ org) => {
    const row = tally.get(nameKey(org)) ?? { org, real: 0, career: 0, majors: 0, realMajors: 0, total: 0, last: "" };
    tally.set(nameKey(org), row);
    return row;
  };
  const add = (/** @type {string} */ org, /** @type {"real"|"career"} */ kind, /** @type {string} */ label) => {
    const row = rowOf(org);
    row[kind]++;
    row.total++;
    row.last = label;
  };
  const addMajors = (/** @type {any} */ run) => {
    for (const major of (run?.splits ?? []).map((/** @type {any} */ s) => s.major)) {
      const winner = major?.ranking?.[0];
      if (!winner) continue;
      const row = rowOf(major.winnerName ?? teamName(winner));
      row.majors++;
      row.last = careerLabel(run.season);
    }
  };
  // Titres réels (Worlds et Majors) dans l'ordre chronologique, pour que « dernier titre » soit juste.
  const realEvents = [
    ...REAL_MAJOR_CHAMPIONS.map((c) => ({ org: c.org, year: c.year, major: true })),
    ...REAL_WORLD_CHAMPIONS.map((c) => ({ org: c.org, year: c.year, major: false })),
  ].sort((a, b) => a.year - b.year);
  for (const e of realEvents) {
    if (!e.major) add(e.org, "real", String(e.year));
    else {
      const row = rowOf(e.org);
      row.realMajors++;
      row.last = String(e.year);
    }
  }
  for (const h of history ?? []) {
    addMajors(h);
    if (h.champion) add(h.championSquad?.name ?? teamName(h.champion), "career", careerLabel(h.season));
  }
  addMajors(currentRun);
  const majorsOf = (/** @type {OrgTally} */ o) => o.majors + o.realMajors;
  return [...tally.values()].sort((a, b) => b.total - a.total || majorsOf(b) - majorsOf(a) || b.career - a.career);
}
