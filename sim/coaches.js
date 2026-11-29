// @ts-check
// Recrutement des coachs (docs/design.md, section 1 « Coach »).
// En début de saison, une équipe IA sans coach en recrute un si elle en a les moyens.
// L'utilisateur, lui, choisit son coach parmi des candidats (sim/transfers.js).
// Les coachs progressent avec l'âge jusqu'à leur potentiel de coach, et des joueurs retraités
// (presque toujours les légendes) deviennent coachs : ils attendent une équipe dans world.coachPool.
import { statsForOvr, isOrg, ovrOf } from "../data/players.js";
import { COACH_HIRING } from "../data/economy.js";
import { COACH_GROWTH, RETIRED_TO_COACH, COACHING } from "../data/playerRules.js";
import { randInt } from "../core/random.js";

/** @typedef {import("../data/players.js").Player} Player */
/** @typedef {import("./offseason.js").World} World */
/** @typedef {import("./offseason.js").Team} Team */
/** @typedef {import("../core/random.js").Rng} Rng */

const COACH_NAMES = ["Kino", "Rhex", "Tavo", "Mirk", "Solen", "Brix", "Yano", "Delta", "Okto", "Viren", "Pask", "Lumo"];

/** Salaire annuel d'un coach selon sa note de coaching. */
export const coachSalary = (/** @type {number} */ coaching) =>
  COACH_HIRING.salaryByCoaching.find((t) => coaching >= t.minCoaching)?.salary ?? 0;

/** Fourchette de coaching qu'une équipe peut viser avec son budget. */
const coachingRange = (/** @type {number} */ budget) =>
  COACH_HIRING.coachingByBudget.find((t) => budget >= t.minBudget)?.coaching ?? [40, 50];

/**
 * Coach généré, libre de contrat.
 * @param {Rng} rng
 * @param {string} id
 * @param {string} region
 * @param {number} coaching
 * @returns {Player & { role: string }}
 */
export function createCoach(rng, id, region, coaching) {
  const stats = statsForOvr(rng, randInt(rng, COACH_HIRING.playerOvr[0], COACH_HIRING.playerOvr[1]));
  stats.coaching = coaching;
  const [lo, hi] = COACH_GROWTH.potentialMargin;
  return {
    id,
    name: `Coach ${COACH_NAMES[randInt(rng, 0, COACH_NAMES.length - 1)]}`,
    role: "coach",
    region,
    teamId: null,
    teamName: "",
    stats,
    age: randInt(rng, COACH_HIRING.ages[0], COACH_HIRING.ages[1]),
    proYears: 0,
    potential: Math.ceil(ovrOf({ stats })),
    coachPotential: Math.min(COACH_GROWTH.max, coaching + randInt(rng, lo, hi)),
    contract: { teamId: null, salary: coachSalary(coaching), seasonsLeft: 0 },
    careerEarnings: 0,
  };
}

const byCoaching = (/** @type {Player} */ a, /** @type {Player} */ b) => (b.stats.coaching ?? 0) - (a.stats.coaching ?? 0);

/**
 * Candidats coach à la portée d'une équipe (le meilleur en premier) :
 * les meilleurs coachs libres de sa région (anciens joueurs) et des coachs générés.
 * @param {Rng} rng
 * @param {Team} team
 * @param {number} budget
 * @param {() => string} nextId
 * @param {Player[]} [pool] coachs libres (world.coachPool)
 */
export function coachCandidates(rng, team, budget, nextId, pool = [], count = 3) {
  const [lo, hi] = coachingRange(budget);
  const free = pool.filter((c) => c.region === team.region).sort(byCoaching).slice(0, COACH_HIRING.poolCandidates);
  const generated = Array.from({ length: count }, () => createCoach(rng, nextId(), team.region, randInt(rng, lo, hi)));
  return [...free, ...generated].sort(byCoaching);
}

/** Installe un coach dans une équipe (sans salaire pour une équipe sans organisation). */
export function installCoach(/** @type {World} */ world, /** @type {Team} */ team, /** @type {Player} */ coach, terms = { salary: coach.contract.salary, seasons: 2 }) {
  const salary = isOrg(team) ? terms.salary : 0;
  if (world.coachPool) world.coachPool = world.coachPool.filter((c) => c.id !== coach.id);
  world.players[coach.id] = { ...coach, teamId: team.id, teamName: team.name, contract: { teamId: team.id, salary, seasonsLeft: terms.seasons } };
  team.coachId = coach.id;
}

/** Retire le coach d'une équipe et le place parmi les coachs libres. */
export function freeCoach(/** @type {World} */ world, /** @type {Team} */ team) {
  const coach = team.coachId ? world.players[team.coachId] : null;
  if (!coach) return;
  delete world.players[coach.id];
  team.coachId = null;
  (world.coachPool ??= []).push({ ...coach, teamId: null, teamName: "", contract: { teamId: null, salary: coachSalary(coachingOfCoach(coach)), seasonsLeft: 0 } });
}

const coachingOfCoach = (/** @type {Player} */ c) => c.stats.coaching ?? c.stats.mental;

/**
 * Une saison de plus pour un coach : sa note de coaching (et son mental) montent selon l'âge,
 * un peu plus si l'équipe a brillé aux Worlds, sans dépasser son potentiel de coach. Retourne le gain.
 * @param {Player} coach
 * @param {number | null} worldsPlace
 */
export function progressCoach(coach, worldsPlace) {
  const coaching = coachingOfCoach(coach);
  coach.coachPotential ??= Math.min(COACH_GROWTH.max, coaching + COACH_GROWTH.potentialMargin[0]);
  const base = COACH_GROWTH.perSeason.find((r) => coach.age <= r.maxAge)?.gain ?? 0;
  const bonus = worldsPlace != null && worldsPlace <= 4 ? COACH_GROWTH.goodResultsBonus : 0;
  const gain = Math.max(0, Math.min(coach.coachPotential, coaching + base + bonus) - coaching);
  coach.stats.coaching = coaching + gain;
  coach.stats.mental = Math.min(99, coach.stats.mental + gain);
  return gain;
}

/** Chance qu'un joueur qui prend sa retraite devienne coach (forte pour une légende). */
export const coachingCareerChance = (/** @type {Player} */ p) =>
  RETIRED_TO_COACH.chance.find((r) => ovrOf(p) >= r.minOvr)?.chance ?? 0;

/**
 * Le joueur retraité devient un coach libre (même id : c'est la même personne).
 * @param {Rng} rng
 * @param {Player} p
 */
export function coachFromRetired(rng, p) {
  const { base, ovrRef, perOvr, min, max, legendOvr, legendPotential, otherPotential } = RETIRED_TO_COACH;
  const coaching = Math.round(Math.min(max, Math.max(min, base + (ovrOf(p) - ovrRef) * perOvr)));
  const [lo, hi] = ovrOf(p) >= legendOvr ? legendPotential : otherPotential;
  return {
    ...p,
    role: "coach",
    teamId: null,
    teamName: "",
    stats: { ...p.stats, coaching },
    coachPotential: Math.min(COACH_GROWTH.max, coaching + randInt(rng, lo, hi)),
    contract: { teamId: null, salary: coachSalary(coaching), seasonsLeft: 0 },
  };
}

/**
 * Intersaison des coachs libres : ils vieillissent, progressent, les plus âgés arrêtent,
 * et seuls les meilleurs restent en mémoire.
 * @param {World} world
 * @param {Rng} rng
 */
export function ageCoachPool(world, rng) {
  const pool = (world.coachPool ??= []);
  for (const c of pool) {
    progressCoach(c, null);
    c.age++;
  }
  world.coachPool = pool
    .filter((c) => c.age < COACH_GROWTH.retireFromAge || rng() >= COACH_GROWTH.retireChance)
    .sort(byCoaching)
    .slice(0, RETIRED_TO_COACH.poolMax);
}

/** Note de coaching minimale qu'une org accepte : à la hauteur de son budget, et meilleure qu'aucun coach. */
export const minCoachingFor = (/** @type {number} */ budget) => Math.max(COACHING.noCoach + 1, coachingRange(budget)[0]);

/**
 * Début de saison : une org IA sans coach décide d'en chercher un (chance selon son budget). Elle regarde
 * les coachs libres de sa région et le marché (coachs générés, pas toujours au niveau), et ne prend que
 * le meilleur coach à la hauteur de son standing qu'elle peut payer. Sinon elle reste sans coach.
 * Retourne les ids des équipes qui ont recruté.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ season: number, skipTeamIds?: string[], onlyTeamIds?: string[] | null, force?: boolean }} ctx onlyTeamIds : limiter à ces équipes ;
 *   force : l'org veut un coach (changement de coach, reconstruction), sans tirage selon le budget
 * @param {Rng} [rng]
 */
export function hireMissingCoaches(world, budgets, { season, skipTeamIds = [], onlyTeamIds = null, force = false }, rng = Math.random) {
  /** @type {string[]} */
  const hired = [];
  let seq = 0;
  for (const team of world.teams) {
    if (team.coachId || skipTeamIds.includes(team.id) || !isOrg(team) || (onlyTeamIds && !onlyTeamIds.includes(team.id))) continue;
    const budget = budgets[team.id] ?? 0;
    const wantsCoach = force || rng() < (COACH_HIRING.hireChanceByBudget.find((t) => budget >= t.minBudget)?.chance ?? 0);
    if (!wantsCoach) continue;
    const [lo, hi] = coachingRange(budget);
    const market = Array.from({ length: 3 }, () =>
      createCoach(rng, `coach-${season}-${team.id}-${++seq}`, team.region, randInt(rng, lo - COACH_HIRING.marketSpread, hi))
    );
    const free = (world.coachPool ?? []).filter((c) => c.region === team.region);
    const pick = [...free, ...market]
      .filter((c) => coachingOfCoach(c) >= minCoachingFor(budget) && budget - c.contract.salary >= COACH_HIRING.reserve)
      .sort(byCoaching)[0];
    if (!pick) continue;
    installCoach(world, team, pick);
    hired.push(team.id);
  }
  return hired;
}

/**
 * Intersaison : une organisation IA remplace son coach par un coach libre nettement meilleur
 * (souvent une légende reconvertie) si elle peut payer son salaire. L'ancien coach rejoint les coachs libres.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ skipTeamIds?: string[] }} ctx
 * @param {Rng} [rng]
 * @returns {string[]} ids des équipes qui ont changé de coach
 */
export function upgradeCoaches(world, budgets, { skipTeamIds = [] }, rng = Math.random) {
  /** @type {string[]} */
  const changed = [];
  for (const team of world.teams) {
    const current = team.coachId ? world.players[team.coachId] : null;
    if (!current || skipTeamIds.includes(team.id) || !isOrg(team) || rng() >= COACH_HIRING.upgradeChance) continue;
    const budget = budgets[team.id] ?? 0;
    const better = (world.coachPool ?? [])
      .filter((c) => c.region === team.region && coachingOfCoach(c) >= coachingOfCoach(current) + COACH_HIRING.upgradeGap)
      .filter((c) => budget - c.contract.salary >= COACH_HIRING.reserve)
      .sort(byCoaching)[0];
    if (!better) continue;
    freeCoach(world, team);
    installCoach(world, team, better);
    changed.push(team.id);
  }
  return changed;
}
