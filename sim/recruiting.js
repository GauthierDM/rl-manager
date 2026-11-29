// @ts-check
// Mentalités de recrutement des orgs (docs/design.md, section 6) : super team, contender, projet jeune, petit poucet,
// et déclencheurs du mercato IA : une org n'achète que si un titulaire décroche ou si elle a raté ses objectifs.
import { RECRUITING_STYLES, UNDERDOG_GOALS, RECRUIT_TRIGGERS } from "../data/economy.js";
import { RESULTS } from "../data/playerRules.js";
import { isOrg, ovrOf } from "../data/players.js";
import { teamRating, lineupIds } from "./lineup.js";
import { clubOf } from "./clubs.js";

/** @typedef {import("./clubs.js").RecruitingStyle} RecruitingStyle */
/** @typedef {import("./offseason.js").Team} Team */
/** @typedef {import("../data/players.js").Player} Player */
/** @typedef {{ games: number, score: number }} StatLine */
/** @typedef {{ kind: "major" | "worlds", field?: string[], ranking?: string[] }} PlayedEvent Major ou Worlds joué */

/** Mentalité d'une org (null pour une équipe sans org, qui ne recrute pas). */
export function styleKeyOf(/** @type {Team} */ team) {
  return isOrg(team) ? clubOf(team).style : null;
}

/** Réglages de la mentalité d'une org. */
export const styleOf = (/** @type {Team} */ team) => {
  const key = styleKeyOf(team);
  return key ? RECRUITING_STYLES[key] : null;
};

/**
 * Objectif de l'org pour la saison : celui de sa mentalité, ou pour un petit poucet,
 * selon son rang de note dans sa région (qualification en Major, milieu de tableau, ne pas finir dernier).
 * @param {Team} team
 * @param {Team[]} teams
 * @param {Record<string, Player>} players
 */
export function teamGoal(team, teams, players) {
  const style = styleOf(team);
  if (!style) return "";
  if (style.goal) return style.goal;
  const rank = teams
    .filter((t) => t.region === team.region)
    .sort((a, b) => teamRating(b, players) - teamRating(a, players))
    .findIndex((t) => t.id === team.id) + 1;
  return UNDERDOG_GOALS.find((g) => rank <= g.maxRank)?.goal ?? "";
}

/**
 * Valeur d'un joueur aux yeux d'une org : l'OVR, ou pour un projet jeune, (OVR + potentiel) / 2 pour un jeune.
 * @param {Player} p
 * @param {RecruitingStyle | null} key
 */
export function recruitValue(p, key) {
  const youth = RECRUITING_STYLES.youthProject;
  if (key === "youthProject" && p.age <= youth.maxAge) return (ovrOf(p) + p.potential) / 2;
  return ovrOf(p);
}

/**
 * Le joueur entre-t-il dans le projet de l'org ?
 * Projet jeune : un jeune à fort potentiel, ou un vétéran s'il n'y en a pas parmi les titulaires.
 * @param {Player} p
 * @param {RecruitingStyle | null} key
 * @param {Player[]} starters
 */
export function fitsProject(p, key, starters) {
  if (key !== "youthProject") return true;
  const y = RECRUITING_STYLES.youthProject;
  if (p.age <= y.maxAge) return p.potential - ovrOf(p) >= y.minPotentialGap;
  return p.age >= y.veteranAge && !starters.some((s) => s.age >= y.veteranAge);
}

/**
 * Titulaires qui décrochent (le pire d'abord) : mélange d'un OVR sous le niveau du trio et d'une mauvaise note de saison.
 * @param {Team} team
 * @param {Record<string, Player>} players
 * @param {Record<string, StatLine>} stats
 * @returns {Player[]}
 */
export function weakLinks(team, players, stats) {
  const { ovrGap, noteGap, minGames } = RECRUIT_TRIGGERS.weakLink;
  const starters = lineupIds(team, players).map((id) => players[id]);
  const avg = starters.reduce((s, p) => s + ovrOf(p), 0) / starters.length;
  const score = (/** @type {Player} */ p) => {
    const s = stats[p.id];
    const note = s && s.games >= minGames ? s.score / s.games : null;
    return (avg - ovrOf(p)) / ovrGap + (note == null ? 0 : (RESULTS.noteBaseline - note) / noteGap);
  };
  return starters.filter((p) => score(p) >= 1).sort((a, b) => score(b) - score(a));
}

/** Place (1 = vainqueur) d'une équipe dans un événement, ou null si elle n'y était pas. */
const placeIn = (/** @type {PlayedEvent} */ event, /** @type {string} */ id) => {
  const i = event.ranking?.indexOf(id) ?? -1;
  return i < 0 ? null : i + 1;
};

/**
 * Besoin de recrutement d'une org à cette fenêtre (count = 0 : elle ne bouge pas).
 * - reconstruction après un très gros sponsor : 2 joueurs ; nouveau sponsor : 1 joueur ;
 * - super team éliminée avant le bracket final (hors top 8) ou absente d'un Major ou des Worlds : 1 ou 2 joueurs ;
 * - contender qui rate un Major : 1 changement (joueur ou coach) ;
 * - sinon, autant que de titulaires qui décrochent (au plus maxBuys).
 * @param {Team} team
 * @param {{ players: Record<string, Player>, stats: Record<string, StatLine>, events: PlayedEvent[] }} ctx
 * @returns {{ count: number, reason: "rebuild" | "sponsor" | "eliminated" | "missedMajor" | "weakLink" | null }}
 */
export function recruitNeed(team, { players, stats, events }) {
  const key = styleKeyOf(team);
  if (!key) return { count: 0, reason: null };
  const style = RECRUITING_STYLES[key];
  const club = clubOf(team);
  if (club.rebuild === "mega") return { count: 2, reason: "rebuild" };
  if (club.rebuild === "sponsor") return { count: 1, reason: "sponsor" };
  const played = events.filter((e) => e.ranking?.length);
  if (key === "superTeam" && played.some((e) => (placeIn(e, team.id) ?? Infinity) > RECRUIT_TRIGGERS.superTeamCutoff)) {
    return { count: style.maxBuys, reason: "eliminated" };
  }
  if (key === "contender" && played.some((e) => e.kind === "major" && placeIn(e, team.id) == null)) return { count: 1, reason: "missedMajor" };
  const weak = weakLinks(team, players, stats).length;
  return weak ? { count: Math.min(style.maxBuys, weak), reason: "weakLink" } : { count: 0, reason: null };
}
