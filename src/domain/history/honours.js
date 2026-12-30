// @ts-check
// Palmarès affiché : titres réels (data/worldChampions.js, data/majorChampions.js, data/ewcChampions.js et data/regionalChampions.js, lecture seule) + titres gagnés dans la carrière.
// Rien ici n'écrit dans les données de référence : les titres de carrière sont lus dans la sauvegarde.
import { REAL_WORLD_CHAMPIONS } from "./worldChampions.js";
import { openNumber } from "./titles.js";
import { REAL_MAJOR_CHAMPIONS } from "./majorChampions.js";
import { REAL_REGIONAL_CHAMPIONS } from "./regionalChampions.js";
import { REAL_EWC_CHAMPIONS } from "./ewcChampions.js";

/** @typedef {import("./worldChampions.js").WorldChampionship} WorldChampionship */

/**
 * Une ligne de l'historique des champions du monde.
 * @typedef {object} ChampionEntry
 * @property {string} label      Saison réelle ("2024") ou saison de carrière.
 * @property {number|null} careerSeason Numéro de saison de carrière, null pour un titre réel.
 * @property {string} team
 * @property {string} runnerUp
 * @property {PersonRef[]} players   Titulaires.
 * @property {PersonRef[]} [subbedIn] Remplaçants entrés en jeu pendant les Worlds (carrière seulement).
 * @property {PersonRef[]} [bench]    Remplaçants restés sur le banc (carrière seulement).
 * @property {PersonRef} [coach]
 */

/**
 * Joueur ou coach d'une ligne du palmarès. id : connu pour un titre de carrière ; null pour un titre réel
 * (seul le pseudo est connu, l'interface retrouve la personne par son nom si elle est dans le jeu).
 * @typedef {{ id: string | null, name: string }} PersonRef
 */

/**
 * Palmarès d'une org : Worlds, Majors et Régionales, chacun en réels (avant la carrière) et en carrière.
 * @typedef {object} OrgTally
 * @property {string} org
 * @property {number} real    Worlds réels (data/worldChampions.js).
 * @property {number} career  Worlds gagnés dans la carrière.
 * @property {number} realMajors Majors réels (data/majorChampions.js).
 * @property {number} majors  Majors gagnés dans la carrière.
 * @property {number} realRegionals Régionales réelles (data/regionalChampions.js : anciens championnats régionaux, événements régionaux, Opens).
 * @property {number} regionals Opens gagnés dans la carrière.
 * @property {number} ewc Esports World Cups (data/ewcChampions.js + carrière).
 * @property {number} challengers Coupes Challengers gagnées dans la carrière.
 * @property {number} worlds  Worlds, réels + carrière.
 * @property {number} total   Tous les titres : Worlds + Majors + Esports World Cups + Régionales + Coupes Challengers.
 * @property {string} last    Dernier titre (année).
 * @property {import("./titles.js").Win[]} wins Chaque titre, pour sa bulle (saison 0 ou moins : avant la carrière).
 */

const nameKey = (/** @type {string} */ name) => name.trim().toLowerCase();

/** Année de la première saison de carrière : la saison 1 se joue en 2027 (2026 est la dernière saison réelle). */
export const CAREER_FIRST_YEAR = 2027;

/** Année d'une saison de carrière (1 -> 2027). */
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

/** Joueur d'un titre réel : pseudo seul. */
const realRef = (/** @type {string} */ name) => ({ id: null, name });

/**
 * Historique complet, du plus récent au plus ancien : saisons de carrière puis titres réels.
 * @param {any[]} history       career.history (saisons jouées).
 * @param {(teamId: string) => string} teamName
 * @param {(playerId: string) => string} playerName
 * @param {(season: number) => string} careerLabel
 * @returns {ChampionEntry[]}
 */
export function championHistory(history, teamName, playerName, careerLabel, withReal = true) {
  const career = (history ?? [])
    .filter((h) => h.champion)
    .map((h) => {
      // championSquad : sauvegardes récentes (titulaires, entrés, banc, coach) ; championRoster : anciennes.
      const squad = h.championSquad;
      const ref = (/** @type {string} */ id) => ({ id, name: playerName(id) });
      const names = (/** @type {string[]|undefined} */ ids) => (ids ?? []).map(ref);
      return {
        label: careerLabel(h.season),
        careerSeason: h.season,
        team: squad?.name ?? teamName(h.champion),
        runnerUp: h.worlds?.ranking?.[1] ? teamName(h.worlds.ranking[1]) : "",
        players: names(squad ? squad.starters : h.championRoster),
        subbedIn: names(squad?.subbedIn),
        bench: names(squad?.bench),
        coach: squad?.coach ? ref(squad.coach) : undefined,
      };
    })
    .reverse();
  const real = (withReal ? [...REAL_WORLD_CHAMPIONS] : []).reverse().map((c) => ({
    label: c.season === String(c.year) ? c.season : `${c.season} (${c.year})`,
    careerSeason: null,
    team: c.team,
    runnerUp: c.runnerUp,
    players: c.players.map(realRef),
    coach: c.coach ? realRef(c.coach) : undefined,
  }));
  return [...career, ...real];
}

/** Points d'un titre pour classer les orgs (Gauthier, 30/12/2026). Opens : anciennes Régionales comprises. */
export const TITLE_POINTS = { worlds: 30, ewc: 12, majors: 10, challengers: 2, opens: 1 };

/** Points d'une ligne à un titre par colonne. */
export const titlePoints = (/** @type {Record<keyof typeof TITLE_POINTS, number>} */ row) =>
  /** @type {(keyof typeof TITLE_POINTS)[]} */ (Object.keys(TITLE_POINTS)).reduce((sum, k) => sum + row[k] * TITLE_POINTS[k], 0);

/** Worlds, Majors et Régionales d'une org, réels + carrière. */
export const worldsOf = (/** @type {OrgTally} */ o) => o.real + o.career;
export const majorsOf = (/** @type {OrgTally} */ o) => o.realMajors + o.majors;
export const regionalsOf = (/** @type {OrgTally} */ o) => o.realRegionals + o.regionals;

/**
 * Orgs les plus titrées : Worlds, Majors et Régionales (anciennes Régionales + Opens), réels + de carrière,
 * regroupés par nom d'org (sans casse). Mis à jour à chaque titre : les Opens et Majors de la saison en cours
 * comptent dès qu'ils sont joués, les Worlds dès que la saison est archivée.
 * Classement façon tableau des médailles : Worlds, puis Majors, puis Esports World Cups, puis Régionales, puis Coupes Challengers, puis titres de carrière.
 * @param {any[]} history     career.history (saisons archivées).
 * @param {(teamId: string) => string} teamName
 * @param {(season: number) => string} careerLabel
 * @param {any} [currentRun]  career.currentRun?.run : saison en cours (Opens et Majors déjà joués), facultatif.
 * @returns {OrgTally[]}
 */
export function championOrgs(history, teamName, careerLabel, currentRun = null, withReal = true) {
  /** @type {Map<string, OrgTally>} */
  const tally = new Map();
  /** @typedef {"real"|"career"|"realMajors"|"majors"|"realRegionals"|"regionals"|"ewc"|"challengers"} TitleKind */
  /** @type {Record<TitleKind, import("./titles.js").TitleKind>} */
  const COLUMN = { real: "worlds", career: "worlds", realMajors: "majors", majors: "majors", realRegionals: "opens", regionals: "opens", ewc: "ewc", challengers: "challengers" };
  const add = (/** @type {string} */ org, /** @type {TitleKind} */ kind, /** @type {string} */ label, /** @type {{ season: number, team?: string, split?: number, open?: number, city?: string, arena?: string }} */ win) => {
    const row = tally.get(nameKey(org)) ?? { org, real: 0, career: 0, realMajors: 0, majors: 0, realRegionals: 0, regionals: 0, ewc: 0, challengers: 0, worlds: 0, total: 0, last: "", wins: [] };
    tally.set(nameKey(org), row);
    row[kind]++;
    row.total++;
    if (kind === "real" || kind === "career") row.worlds++;
    row.last = label;
    row.wins.push({ kind: COLUMN[kind], team: org, ...win });
  };
  // Opens et Majors d'une saison de carrière (archivée ou en cours), dans l'ordre joué.
  const addRun = (/** @type {any} */ run) => {
    const label = careerLabel(run?.season);
    const season = run?.season;
    const won = (/** @type {any} */ event, /** @type {TitleKind} */ kind, /** @type {{ split?: number, open?: number }} */ detail = {}) => {
      if (event?.ranking?.[0]) add(event.winnerName ?? teamName(event.ranking[0]), kind, label, { season, team: event.winnerName ?? event.ranking[0], ...detail });
    };
    for (const [i, split] of (run?.splits ?? []).entries()) {
      for (const open of split.opens ?? []) won(open, "regionals", { open: openNumber(open) });
      won(split.major, "majors", { split: i + 1 });
    }
    won(run?.ewc, "ewc");
    won(run?.challengers, "challengers");
  };
  // Titres réels dans l'ordre chronologique (Régionales, puis Majors, EWC et Worlds dans une même année),
  // pour que « dernier titre » soit juste.
  const realEvents = [
    ...(!withReal ? [] : [
      ...REAL_REGIONAL_CHAMPIONS.map((c) => ({ org: c.org, year: c.year, kind: /** @type {TitleKind} */ ("realRegionals"), order: 0 })),
      ...REAL_MAJOR_CHAMPIONS.map((c) => ({ org: c.org, year: c.year, kind: /** @type {TitleKind} */ ("realMajors"), order: 1, city: c.location, arena: undefined })),
      ...REAL_WORLD_CHAMPIONS.map((c) => ({ org: c.org, year: c.year, kind: /** @type {TitleKind} */ ("real"), order: 3, city: c.location, arena: c.arena })),
      ...REAL_EWC_CHAMPIONS.map((c) => ({ org: c.org, year: c.year, kind: /** @type {TitleKind} */ ("ewc"), order: 2, city: c.location, arena: undefined })),
    ]),
  ].sort((a, b) => a.year - b.year || a.order - b.order);
  for (const e of realEvents) add(e.org, e.kind, String(e.year), { season: e.year - seasonYear(0), .../** @type {{ city?: string, arena?: string }} */ ({ city: "city" in e ? /** @type {string} */ (e.city) : undefined, arena: "arena" in e ? e.arena : undefined }) });
  for (const h of history ?? []) {
    addRun(h);
    if (h.champion) add(h.championSquad?.name ?? teamName(h.champion), "career", careerLabel(h.season), { season: h.season, team: h.champion });
  }
  if (currentRun) addRun(currentRun);
  return [...tally.values()].sort(
    (a, b) => b.worlds - a.worlds || majorsOf(b) - majorsOf(a) || b.ewc - a.ewc || regionalsOf(b) - regionalsOf(a) || b.challengers - a.challengers || b.total - a.total || (b.career + b.majors + b.regionals) - (a.career + a.majors + a.regionals),
  );
}
