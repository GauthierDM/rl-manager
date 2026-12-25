// @ts-check
// Négociation avec un joueur de ranked qui rejoint l'équipe amateur de l'utilisateur (Gauthier 08/12/2026 : « le joueur pose
// des conditions pour rester dans le roster My Team »). Pas de salaire tant que l'équipe n'est pas pro : à la place, le joueur
// exige un objectif d'Open réaliste pour le niveau de l'équipe à son arrivée (phase de groupes, playoffs, demies, finale,
// victoire) et l'utilisateur lui en promet un. Il peut aussi lui proposer le banc (il vise moins haut,
// refusé s'il serait titulaire) et une prime par titre (contracts.js) qui fait bouger le curseur. Même logique que le contrat
// d'une recrue (market/userBids.js, offerContract) : promesse à sa hauteur, il signe ; en dessous, chance cachée, puis
// contre-offre ou fin des discussions. L'objectif promis est vérifié en fin de saison (applySeason) : raté, le joueur part.
// Réglages : AMATEUR_TALKS (rules/economy.js).
import { AMATEUR_TALKS } from "../rules/economy.js";
import { ovrOf, regionLevel } from "../players/players.js";
import { traitOf } from "../players/personality.js";
import { asFreeProspect } from "../academy/academyShared.js";
import { goalMet } from "./objectives.js";
import { teamRating } from "./lineup.js";
import { lowSalary } from "./myTeam.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {"openGroups" | "openTop8" | "openTop4" | "openTop2" | "openWin"} AmateurGoal */
/** @typedef {{ goal: AmateurGoal, season: number }} AmateurPromise objectif promis au joueur, vérifié à la fin de cette saison */
/** @typedef {{ bench?: boolean, titleBonus?: number }} AmateurTerms banc, prime par titre ($K) */

/** Objectifs qu'on peut promettre, du plus modeste au plus ambitieux. */
export const AMATEUR_GOALS = /** @type {AmateurGoal[]} */ (AMATEUR_TALKS.goals);

/** Texte (anglais, à traduire) d'un objectif. */
export const amateurGoalText = (/** @type {string} */ goal) => /** @type {Record<string, string>} */ (AMATEUR_TALKS.goalText)[goal] ?? goal;

/** Rang d'un objectif dans l'échelle (0 = le plus modeste), -1 s'il n'en fait pas partie. */
export const goalRank = (/** @type {string | null | undefined} */ goal) => AMATEUR_GOALS.indexOf(/** @type {AmateurGoal} */ (goal));

/** Objectif valide (sinon le plus modeste). */
export const cleanGoal = (/** @type {string | null | undefined} */ goal) => (goalRank(goal) >= 0 ? /** @type {AmateurGoal} */ (goal) : AMATEUR_GOALS[0]);

/** Valeur d'un cran de prime ($K par titre) : part d'un petit salaire de la région. */
export const bonusStepValue = (/** @type {string} */ region) => Math.max(1, Math.round(lowSalary(region) * AMATEUR_TALKS.bonusStepShare));

/** Crans que la prime par titre fait gagner (au plus maxBonusSteps). */
export const bonusSteps = (/** @type {number} */ bonus, /** @type {string} */ region) =>
  Math.min(AMATEUR_TALKS.maxBonusSteps, Math.floor(Math.max(0, bonus || 0) / bonusStepValue(region)));

/**
 * Objectif exigé par le joueur pour rejoindre l'équipe amateur (et y rester), sans prime : réaliste pour le niveau de l'équipe
 * à son arrivée (sa note face au niveau de la région), +1 cran s'il est bien meilleur que l'équipe ou chasse les trophées,
 * −1 s'il est fidèle, s'il revient dans son ancienne équipe ou s'il accepte le banc.
 * @param {{ players: Record<string, Player> }} world
 * @param {Player} p
 * @param {Team} team équipe amateur de l'utilisateur
 * @param {AmateurTerms} [terms]
 * @returns {AmateurGoal}
 */
export function amateurDemand(world, p, team, terms = {}) {
  const T = AMATEUR_TALKS;
  const others = { ...team, playerIds: team.playerIds.filter((id) => id !== p.id) };
  const rating = others.playerIds.length ? teamRating(others, world.players) : ovrOf(p);
  let rank = T.levelSteps.filter((step) => rating - regionLevel(team.region) >= step).length;
  if (ovrOf(p) - rating >= T.starGap) rank++; // bien meilleur que l'équipe : il en attend plus
  const trait = traitOf(p);
  if (trait === "trophies") rank++;
  if (trait === "loyal") rank--;
  if (p.tiedTo && p.tiedTo === team.id) rank--; // il revient dans son ancienne équipe
  if (terms.bench) rank--; // remplaçant : il vise moins haut
  return AMATEUR_GOALS[Math.max(0, Math.min(AMATEUR_GOALS.length - 1, rank))];
}

/** Crans manquants entre la promesse (prime comprise) et son exigence (0 si la promesse suffit). */
export function stepsBelow(/** @type {string} */ promised, /** @type {AmateurGoal} */ demand, /** @type {number} */ steps = 0) {
  return Math.max(0, goalRank(demand) - goalRank(cleanGoal(promised)) - steps);
}

/**
 * Chance cachée qu'il accepte la promesse (jamais montrée à l'utilisateur) : 1 à sa hauteur ou au-dessus,
 * puis selon le nombre de crans manquants. steps : crans gagnés par la prime par titre.
 * @param {string} promised
 * @param {AmateurGoal} demand
 * @param {number} [steps]
 */
export function promiseAcceptChance(promised, demand, steps = 0) {
  const below = stepsBelow(promised, demand, steps);
  return below === 0 ? 1 : AMATEUR_TALKS.chanceBelow[below] ?? 0;
}

/**
 * Réponse du joueur à une promesse : il signe, redit son exigence (1 cran en dessous) ou met fin aux discussions.
 * @param {string} promised
 * @param {AmateurGoal} demand
 * @param {() => number} rng
 * @param {number} [steps] crans gagnés par la prime par titre
 * @returns {"signed" | "countered" | "walkedAway"}
 */
export function judgePromise(promised, demand, rng, steps = 0) {
  if (rng() < promiseAcceptChance(promised, demand, steps)) return "signed";
  return stepsBelow(promised, demand, steps) <= 1 ? "countered" : "walkedAway";
}

/**
 * Saison sur laquelle porte la promesse : la saison en cours (mercato d'avant-saison ou de mi-saison, ou d'après-Worlds,
 * déjà ouvert sur la saison suivante), la suivante pendant les Worlds (la saison est presque finie).
 * @param {{ window: string, season: number }} market
 */
export const promiseSeason = (market) => (market.window === "worlds" ? market.season + 1 : market.season);

/** Objectif promis à un joueur de l'équipe amateur, ou null. */
export const promiseOf = (/** @type {Player} */ p) => /** @type {AmateurPromise | null} */ (/** @type {any} */ (p.contract)?.promise ?? null);

const placeIn = (/** @type {string[] | undefined} */ ranking, /** @type {string} */ id) => {
  const i = ranking?.indexOf(id) ?? -1;
  return i < 0 ? Infinity : i + 1;
};

/** Meilleure place de l'équipe sur un Open de la saison (l'Open a 16 équipes après les qualifs). */
const bestOpenPlace = (/** @type {any} */ result, /** @type {string} */ id) =>
  Math.min(Infinity, ...(result.splits ?? []).flatMap((/** @type {any} */ s) => (s.opens ?? []).map((/** @type {any} */ o) => placeIn(o.ranking, id))));

/**
 * L'équipe a-t-elle atteint l'objectif promis sur cette saison ?
 * @param {AmateurGoal} goal
 * @param {Team} team
 * @param {import("./objectives.js").SeasonResultLike} result
 * @param {Team[]} teams
 */
export function amateurGoalMet(goal, team, result, teams) {
  const best = bestOpenPlace(result, team.id);
  switch (goal) {
    case "openGroups": return best <= 16;
    case "openTop8": return best <= 8;
    case "openTop4": return best <= 4;
    case "openTop2": return best <= 2;
    case "openWin": return best <= 1;
    default: return goalMet(/** @type {any} */ (goal), team, result, teams); // promesse d'une ancienne version (Major, Worlds)
  }
}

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
    if (amateurGoalMet(promise.goal, team, result, teams)) {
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
