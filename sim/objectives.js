// @ts-check
// Objectifs de saison de toutes les équipes, orgs comme équipes sans org (docs/design.md, section 6 ;
// réglages SEASON_GOALS, STYLE_GOALS et GOAL_LADDER dans data/economy.js). Fixés au début de la saison selon la mentalité
// et le rang de note dans la région (career.goals), mesurés à la fin (history[].objectives). Raté : l'équipe bouge
// au mercato d'après-Worlds (sim/aiMarket.js) ; atteint : ses joueurs restent plus volontiers.
import { state } from "../core/state.js";
import { SEASON_GOALS, STYLE_GOALS, GOAL_LADDER, DYNAMIC_GOALS } from "../data/economy.js";
import { isOrg } from "../data/players.js";
import { teamRating } from "./lineup.js";
import { styleKeyOf } from "./recruiting.js";

/** @typedef {import("./offseason.js").Team} Team */
/** @typedef {import("../data/players.js").Player} Player */
/** @typedef {keyof typeof SEASON_GOALS} Goal */
/**
 * @typedef {{
 *   splits: { opens: { ranking?: string[] }[], major: { field?: string[], ranking?: string[] } | null }[],
 *   totals: Record<string, number>, worlds?: { field?: string[], ranking?: string[] } | null
 * }} SeasonResultLike
 * @typedef {{ goals: Record<string, Goal>, met: Record<string, boolean>, summary: { met: number, failed: number } }} GoalReport
 */

/** Rang de note (1 = meilleure) d'une équipe dans sa région. */
const ratingRank = (/** @type {Team} */ team, /** @type {Team[]} */ teams, /** @type {Record<string, Player>} */ players) =>
  teams
    .filter((t) => t.region === team.region)
    .map((t) => ({ id: t.id, r: teamRating(t, players) }))
    .sort((a, b) => b.r - a.r)
    .findIndex((t) => t.id === team.id) + 1;

/**
 * Objectif d'une équipe au vu des rosters actuels : celui de sa mentalité (super team, contender),
 * sinon selon son rang de note dans la région ; un projet jeune ne vise pas plus haut qu'un Major.
 * @param {Team} team
 * @param {Team[]} teams
 * @param {Record<string, Player>} players
 * @returns {Goal}
 */
export function goalFor(team, teams, players) {
  const key = styleKeyOf(team);
  const fixed = key ? /** @type {Record<string, Goal>} */ (STYLE_GOALS)[key] : null;
  if (fixed) return fixed;
  const rank = ratingRank(team, teams, players);
  const ladder = key === "youthProject" ? GOAL_LADDER.filter((g) => g.goal !== "worlds") : GOAL_LADDER;
  return /** @type {Goal} */ (ladder.find((g) => rank <= g.maxRank)?.goal ?? "notLast");
}

/**
 * Objectifs de la saison en cours, fixés au premier appel de la saison et gardés dans career.goals.
 * @param {{ season: number, goals?: { season: number, byTeam: Record<string, Goal> } }} career
 * @param {Team[]} teams
 * @param {Record<string, Player>} players
 * @returns {Record<string, Goal>}
 */
export function seasonGoals(career, teams, players) {
  if (career.goals?.season !== career.season) {
    career.goals = { season: career.season, byTeam: Object.fromEntries(teams.map((t) => [t.id, goalFor(t, teams, players)])) };
  }
  const byTeam = career.goals.byTeam;
  // Équipe arrivée en cours de route (nouvelle structure) : objectif calculé à la volée.
  for (const t of teams) byTeam[t.id] ??= goalFor(t, teams, players);
  return byTeam;
}

/**
 * Objectifs dynamiques (DYNAMIC_GOALS) : à la fin de chaque fenêtre de transferts, l'objectif de chaque équipe est
 * recalculé sur le roster du moment (achats, ventes, OVR), puis décalé d'un cran selon la santé financière de l'org :
 * dans le rouge, un cran plus bas ; budget au-dessus de richAbove saisons de revenus, un cran plus haut.
 * Les objectifs de la saison à venir (fenêtre d'après-Worlds) sont fixés ici, sinon ceux de la saison en cours.
 * @param {{ season: number, goals?: { season: number, byTeam: Record<string, Goal> } }} career
 * @param {Team[]} teams
 * @param {Record<string, Player>} players
 * @param {{ budgets: Record<string, number>, revenueOf: (team: Team) => number }} money
 * @returns {Record<string, { from: Goal | null, to: Goal }>} objectifs qui ont changé
 */
export function refreshGoals(career, teams, players, { budgets, revenueOf }) {
  const D = DYNAMIC_GOALS;
  // Comparé aux objectifs en place (ceux de la saison passée pour la fenêtre d'après-Worlds).
  const previous = { ...(career.goals?.byTeam ?? {}) };
  /** @type {Record<string, Goal>} */
  const byTeam = {};
  /** @type {Record<string, { from: Goal | null, to: Goal }>} */
  const changes = {};
  for (const team of teams) {
    let goal = goalFor(team, teams, players);
    if (isOrg(team)) {
      const budget = budgets[team.id] ?? 0;
      const shift = budget < D.poorBelow ? -1 : budget > D.richAbove * revenueOf(team) ? 1 : 0;
      const i = Math.max(0, Math.min(D.order.length - 1, D.order.indexOf(goal) + shift));
      goal = /** @type {Goal} */ (D.order[i]);
    }
    byTeam[team.id] = goal;
    if (previous[team.id] && previous[team.id] !== goal) changes[team.id] = { from: previous[team.id], to: goal };
  }
  career.goals = { season: career.season, byTeam };
  return changes;
}

/** Objectif affiché d'une équipe (texte à traduire). Hors carrière : calculé sur les rosters de départ. */
export function teamGoal(/** @type {Team} */ team, /** @type {Team[]} */ teams, /** @type {Record<string, Player>} */ players) {
  const goal = state.career ? seasonGoals(state.career, teams, players)[team.id] : goalFor(team, teams, players);
  return SEASON_GOALS[goal] ?? "";
}

const placeIn = (/** @type {string[] | undefined} */ ranking, /** @type {string} */ id) => {
  const i = ranking?.indexOf(id) ?? -1;
  return i < 0 ? Infinity : i + 1;
};

/**
 * L'équipe a-t-elle atteint son objectif sur cette saison ?
 * @param {Goal} goal
 * @param {Team} team
 * @param {SeasonResultLike} result
 * @param {Team[]} teams équipes de la saison (pour le classement de la région)
 */
export function goalMet(goal, team, result, teams) {
  const id = team.id;
  const majors = result.splits.map((s) => s.major).filter((m) => m != null);
  const region = teams.filter((t) => t.region === team.region).sort((a, b) => (result.totals[b.id] ?? 0) - (result.totals[a.id] ?? 0));
  const regionRank = region.findIndex((t) => t.id === id) + 1;
  switch (goal) {
    case "title":
      return majors.some((m) => m.ranking?.[0] === id) || placeIn(result.worlds?.ranking, id) <= 4;
    case "worlds":
      return Boolean(result.worlds?.field?.includes(id));
    case "regionTop4":
      return regionRank > 0 && regionRank <= 4;
    case "major":
      return majors.some((m) => m.field?.includes(id));
    case "openTop8":
      return result.splits.some((s) => s.opens.some((o) => placeIn(o.ranking, id) <= 8));
    case "notLast":
      return regionRank > 0 && regionRank < region.length;
    default:
      return true;
  }
}

/**
 * Bilan des objectifs de la saison (rangé dans l'historique).
 * @param {Record<string, Goal>} goals
 * @param {SeasonResultLike} result
 * @param {Team[]} teams
 * @returns {GoalReport}
 */
export function evaluateGoals(goals, result, teams) {
  /** @type {Record<string, boolean>} */
  const met = {};
  for (const team of teams) if (goals[team.id]) met[team.id] = goalMet(goals[team.id], team, result, teams);
  const values = Object.values(met);
  return { goals, met, summary: { met: values.filter(Boolean).length, failed: values.filter((v) => !v).length } };
}

/** Objectifs atteints (true) ou ratés (false) de la dernière saison jouée, par équipe. */
export const lastGoalResults = (/** @type {{ history?: { objectives?: GoalReport }[] } | null | undefined} */ career) =>
  career?.history?.at(-1)?.objectives?.met ?? {};
