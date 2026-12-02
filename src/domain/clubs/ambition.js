// @ts-check
// Ambition qui suit le niveau réel des équipes (docs/design.md, section 6 ; réglages AMBITION dans data/economy.js).
// Revue à chaque fenêtre de transferts : rang de note dans la région, note des titulaires, titres récents (Majors, Worlds)
// et Worlds joués. Une org au sommet devient super team, une org du top de sa région au moins contender ;
// une mentalité gagnée par les résultats retombe sur la mentalité d'origine quand le niveau ne suit plus.
import { AMBITION } from "../rules/economy.js";
import { isOrg } from "../players/players.js";
import { teamRating } from "./lineup.js";
import { clubOf } from "./clubs.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./clubs.js").RecruitingStyle} RecruitingStyle */
/** @typedef {"elite" | "strong" | "normal"} Tier */
/**
 * @typedef {{ champion?: string, splits?: { major?: { ranking?: string[] } | null }[], worlds?: { field?: string[], ranking?: string[] } | null }} HistoryLike
 * @typedef {{ rank: number, rating: number, recentTitles: number, playedWorlds: boolean, tier: Tier }} Standing
 */

/** Mentalités de la plus modeste à la plus ambitieuse. */
const STYLE_ORDER = /** @type {RecruitingStyle[]} */ (["underdog", "youthProject", "contender", "superTeam"]);
/** Mentalité minimale que mérite chaque niveau. */
const TIER_STYLE = /** @type {Record<Tier, RecruitingStyle | null>} */ ({ elite: "superTeam", strong: "contender", normal: null });

const styleRank = (/** @type {RecruitingStyle} */ s) => STYLE_ORDER.indexOf(s);

/** Rang de note (1 = meilleure) d'une équipe dans sa région, et sa note. */
function ratingStanding(/** @type {Team} */ team, /** @type {Team[]} */ teams, /** @type {Record<string, Player>} */ players) {
  const region = teams
    .filter((t) => t.region === team.region)
    .map((t) => ({ id: t.id, r: teamRating(t, players) }))
    .sort((a, b) => b.r - a.r);
  const i = region.findIndex((t) => t.id === team.id);
  return { rank: i + 1, rating: region[i]?.r ?? 0 };
}

/** Majors et Worlds gagnés par l'équipe sur les dernières saisons jouées. */
function recentTitlesOf(/** @type {string} */ id, /** @type {HistoryLike[]} */ history) {
  return history
    .filter((h) => h.splits)
    .slice(-AMBITION.titleSeasons)
    .reduce((n, h) => n + Number(h.champion === id) + (h.splits ?? []).filter((s) => s.major?.ranking?.[0] === id).length, 0);
}

/**
 * Niveau réel d'une équipe :
 * - elite : rang ≤ eliteRank et (note ≥ eliteRating ou titre récent), ou titre récent et rang ≤ strongRank ;
 * - strong : rang ≤ strongRank, ou Worlds joués la saison passée ;
 * - normal sinon.
 * @param {Team} team
 * @param {Team[]} teams
 * @param {Record<string, Player>} players
 * @param {HistoryLike[]} [history]
 * @returns {Standing}
 */
export function standingOf(team, teams, players, history = []) {
  const A = AMBITION;
  const { rank, rating } = ratingStanding(team, teams, players);
  const recentTitles = recentTitlesOf(team.id, history);
  const last = history.filter((h) => h.splits).at(-1);
  const playedWorlds = Boolean(last?.worlds?.field?.includes(team.id) || last?.worlds?.ranking?.includes(team.id));
  const elite = (rank <= A.eliteRank && (rating >= A.eliteRating || recentTitles > 0)) || (recentTitles > 0 && rank <= A.strongRank);
  const tier = elite ? "elite" : rank <= A.strongRank || playedWorlds ? "strong" : "normal";
  return { rank, rating, recentTitles, playedWorlds, tier };
}

/**
 * Revoit la mentalité de chaque org selon son niveau réel. Ne touche pas une org dont la mentalité est
 * temporairement abaissée par un événement financier (styleRestore). Une mentalité changée depuis par un événement
 * (banqueroute, sponsor...) devient la nouvelle mentalité d'origine.
 * @param {{ season: number, history?: HistoryLike[], ambitionSeason?: number }} career
 * @param {Team[]} teams
 * @param {Record<string, Player>} players
 * @returns {Record<string, { from: RecruitingStyle, to: RecruitingStyle }>} mentalités qui ont changé
 */
export function reviewAmbitions(career, teams, players) {
  /** @type {Record<string, { from: RecruitingStyle, to: RecruitingStyle }>} */
  const changes = {};
  const history = career.history ?? [];
  for (const team of teams.filter(isOrg)) {
    const club = clubOf(team);
    if (club.styleRestore) continue;
    if (club.earned && club.earned.style !== club.style) club.earned = null;
    const base = club.earned?.base ?? club.style;
    const target = TIER_STYLE[standingOf(team, teams, players, history).tier];
    const next = target && styleRank(target) > styleRank(base) ? target : base;
    if (next === club.style) continue;
    changes[team.id] = { from: club.style, to: next };
    club.style = next;
    club.earned = next === base ? null : { base, style: next };
  }
  career.ambitionSeason = career.season;
  return changes;
}
