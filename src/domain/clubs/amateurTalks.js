// @ts-check
// Négociation avec un joueur de ranked qui rejoint l'équipe amateur de l'utilisateur (Gauthier 08/12/2026 : « le joueur pose
// des conditions pour rester dans le roster My Team »). Pas de salaire tant que l'équipe n'est pas pro : à la place, le joueur
// exige un objectif de saison (SEASON_GOALS) et l'utilisateur lui en promet un. Même logique que le contrat d'une recrue
// (market/userBids.js, offerContract) : promesse à sa hauteur, il signe ; en dessous, chance cachée, puis contre-offre ou fin
// des discussions. L'objectif promis est vérifié en fin de saison (applySeason) : raté, le joueur quitte le roster.
// Réglages : AMATEUR_TALKS (rules/economy.js).
import { AMATEUR_TALKS } from "../rules/economy.js";
import { ovrOf, regionLevel } from "../players/players.js";
import { traitOf } from "../players/personality.js";
import { asFreeProspect } from "../academy/academyShared.js";
import { goalMet } from "./objectives.js";
import { teamRating, squadOf } from "./lineup.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {"notLast" | "openTop8" | "major" | "regionTop4" | "worlds"} AmateurGoal */
/** @typedef {{ goal: AmateurGoal, season: number }} AmateurPromise objectif promis au joueur, vérifié à la fin de cette saison */

/** Objectifs qu'on peut promettre, du plus modeste au plus ambitieux. */
export const AMATEUR_GOALS = /** @type {AmateurGoal[]} */ (AMATEUR_TALKS.goals);

/** Rang d'un objectif dans l'échelle (0 = le plus modeste), -1 s'il n'en fait pas partie. */
export const goalRank = (/** @type {string | null | undefined} */ goal) => AMATEUR_GOALS.indexOf(/** @type {AmateurGoal} */ (goal));

/** Objectif valide (sinon le plus modeste). */
export const cleanGoal = (/** @type {string | null | undefined} */ goal) => (goalRank(goal) >= 0 ? /** @type {AmateurGoal} */ (goal) : AMATEUR_GOALS[0]);

/** Serait-il titulaire dans l'équipe (meilleur qu'un des 3 titulaires actuels, ou place libre) ? */
function startsIn(/** @type {{ players: Record<string, Player> }} */ world, /** @type {Team} */ team, /** @type {Player} */ p) {
  const others = { ...team, playerIds: team.playerIds.filter((id) => id !== p.id) };
  const starters = squadOf(others, world.players).starters.map((id) => world.players[id]).filter(Boolean);
  return starters.length < 3 || ovrOf(p) > Math.min(...starters.map(ovrOf));
}

/**
 * Objectif exigé par le joueur pour rejoindre l'équipe amateur (et y rester) : selon son OVR face au niveau de la région,
 * sa mentalité, son passé dans l'équipe et sa place de titulaire.
 * @param {{ players: Record<string, Player> }} world
 * @param {Player} p
 * @param {Team} team équipe amateur de l'utilisateur
 * @returns {AmateurGoal}
 */
export function amateurDemand(world, p, team) {
  const gap = ovrOf(p) - regionLevel(p.region);
  let rank = AMATEUR_TALKS.levelSteps.filter((step) => gap >= step).length;
  const trait = traitOf(p);
  if (trait === "trophies") rank++;
  if (trait === "loyal") rank--;
  if (p.tiedTo && p.tiedTo === team.id) rank--; // il revient dans son ancienne équipe
  if (!startsIn(world, team, p)) rank--; // remplaçant ou réserve : il vise moins haut
  return AMATEUR_GOALS[Math.max(0, Math.min(AMATEUR_GOALS.length - 1, rank))];
}

/**
 * Chance cachée qu'il accepte la promesse (jamais montrée à l'utilisateur) : 1 à sa hauteur ou au-dessus,
 * puis selon le nombre de crans manquants.
 * @param {string} promised
 * @param {AmateurGoal} demand
 */
export function promiseAcceptChance(promised, demand) {
  const below = goalRank(demand) - goalRank(cleanGoal(promised));
  if (below <= 0) return 1;
  return AMATEUR_TALKS.chanceBelow[below] ?? 0;
}

/**
 * Réponse du joueur à une promesse : il signe, redit son exigence (1 cran en dessous) ou met fin aux discussions.
 * @param {string} promised
 * @param {AmateurGoal} demand
 * @param {() => number} rng
 * @returns {"signed" | "countered" | "walkedAway"}
 */
export function judgePromise(promised, demand, rng) {
  if (rng() < promiseAcceptChance(promised, demand)) return "signed";
  return goalRank(demand) - goalRank(cleanGoal(promised)) <= 1 ? "countered" : "walkedAway";
}

/**
 * Saison sur laquelle porte la promesse : la saison en cours (mercato d'avant-saison ou de mi-saison, ou d'après-Worlds,
 * déjà ouvert sur la saison suivante), la suivante pendant les Worlds (la saison est presque finie).
 * @param {{ window: string, season: number }} market
 */
export const promiseSeason = (market) => (market.window === "worlds" ? market.season + 1 : market.season);

/** Objectif promis à un joueur de l'équipe amateur, ou null. */
export const promiseOf = (/** @type {Player} */ p) => /** @type {AmateurPromise | null} */ (/** @type {any} */ (p.contract)?.promise ?? null);

/**
 * Fin de saison : vérifie les objectifs promis aux joueurs de l'équipe amateur de l'utilisateur pour cette saison.
 * Atteint : la condition tombe, il reste. Raté : il quitte le roster et redevient libre.
 * @param {{ players: Record<string, Player>, prospects: Player[] }} world
 * @param {Team} team équipe de l'utilisateur
 * @param {import("./objectives.js").SeasonResultLike} result saison qui vient de se jouer
 * @param {Team[]} teams
 * @param {number} season
 * @returns {{ kept: { playerId: string, goal: AmateurGoal }[], broken: { playerId: string, name: string, goal: AmateurGoal }[] }}
 */
export function checkPromises(world, team, result, teams, season) {
  const kept = [];
  const broken = [];
  for (const id of [...team.playerIds]) {
    const p = world.players[id];
    const promise = p && promiseOf(p);
    if (!p || !promise || promise.season !== season) continue;
    if (goalMet(promise.goal, team, result, teams)) {
      delete /** @type {any} */ (p.contract).promise;
      kept.push({ playerId: id, goal: promise.goal });
      continue;
    }
    team.playerIds = team.playerIds.filter((x) => x !== id);
    delete world.players[id];
    // Parti fâché : il n'est plus lié au roster (il ne revient pas sans négocier comme un autre).
    const { tiedTo, ...free } = /** @type {any} */ (asFreeProspect(p));
    world.prospects.push(free);
    broken.push({ playerId: id, name: p.name, goal: promise.goal });
  }
  if (broken.length) team.rating = teamRating(team, world.players);
  return { kept, broken };
}
