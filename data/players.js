// @ts-check
// Profil d'un joueur : âge, potentiel, contrat, salaire. Fonctions pures.
import { STATS, STAT_WEIGHTS, REGION_LEVEL } from "./constants.js";
import { SALARY_TIERS, MINOR_REGIONS, MINOR_SALARY_FACTOR, ORG_FINANCES, DEFAULT_ORG_REVENUE, DEFAULT_TREASURY_SHARE } from "./economy.js";
import { MAX_RATING, CONTRACT_SEASONS, INITIAL_POTENTIAL } from "./playerRules.js";
import { randInt } from "../core/random.js";

/**
 * @typedef {{ teamId: string | null, salary: number, seasonsLeft: number, position?: string }} Contract position = poste tenu dans l'équipe
 * @typedef {{
 *   id: string, name: string, region: string, teamId: string | null, teamName: string,
 *   stats: Record<string, number>, age: number, proYears: number, potential: number,
 *   contract: Contract, careerEarnings: number, lastOvr?: number,
 *   position?: string, role?: string, coachPotential?: number
 * }} Player
 */

/** OVR pondéré par STAT_WEIGHTS (peut être décimal, affiché arrondi). */
export const ovrOf = (/** @type {{ stats: Record<string, number> }} */ p) =>
  Object.entries(STAT_WEIGHTS).reduce((sum, [k, w]) => sum + p.stats[k] * w, 0);

const clampStat = (/** @type {number} */ v) => Math.min(MAX_RATING, Math.max(1, v));

/**
 * Ajoute delta à chaque stat pondérée. La somme des poids vaut 1,
 * donc l'OVR bouge d'exactement delta (sauf stat bloquée à 1 ou 99).
 */
export function shiftOvr(/** @type {Player} */ p, /** @type {number} */ delta) {
  for (const k of Object.keys(STAT_WEIGHTS)) p.stats[k] = clampStat(p.stats[k] + delta);
}

/** Stats autour d'un OVR cible (pression comprise), avec un peu de variété. */
export function statsForOvr(/** @type {import("../core/random.js").Rng} */ rng, /** @type {number} */ target) {
  /** @type {Record<string, number>} */
  const stats = {};
  for (const s of STATS) stats[s] = clampStat(target + randInt(rng, -4, 4));
  shiftOvr(/** @type {Player} */ ({ stats }), target - ovrOf({ stats }));
  return stats;
}

/** Salaire annuel selon l'OVR et la région. */
export function salaryFor(/** @type {number} */ ovr, /** @type {string} */ region) {
  const base = SALARY_TIERS.find((t) => Math.round(ovr) >= t.minOvr)?.salary ?? 0;
  return Math.round(MINOR_REGIONS.includes(region) ? base * MINOR_SALARY_FACTOR : base);
}

/**
 * Vraie organisation (sponsors, salaires) ou équipe de joueurs sans org ("org": false dans teams.json) :
 * ces équipes n'ont ni budget ni salaires, elles vivent des cash prizes.
 */
export const isOrg = (/** @type {{ org?: boolean } | null | undefined} */ team) => team?.org !== false;

/** Revenus de structure d'une équipe par saison (0 pour une équipe sans organisation). */
export const structureRevenue = (/** @type {{ id: string, region: string, org?: boolean }} */ team) =>
  isOrg(team) ? ORG_FINANCES[team.id]?.revenue ?? DEFAULT_ORG_REVENUE[team.region] ?? 75 : 0;

/** Trésorerie d'une organisation au lancement de la carrière (0 pour une équipe sans organisation). */
export const startingTreasury = (/** @type {{ id: string, region: string, org?: boolean }} */ team) =>
  isOrg(team) ? ORG_FINANCES[team.id]?.treasury ?? Math.round(structureRevenue(team) * DEFAULT_TREASURY_SHARE) : 0;

/**
 * Nouveau contrat aux conditions actuelles du joueur.
 * paid = false pour une équipe sans organisation : pas de salaire, seulement les cash prizes.
 */
export function newContract(
  /** @type {import("../core/random.js").Rng} */ rng,
  /** @type {Player} */ p,
  /** @type {string | null} */ teamId,
  paid = true
) {
  const salary = paid ? salaryFor(ovrOf(p), p.region) : 0;
  return { teamId, salary, seasonsLeft: randInt(rng, CONTRACT_SEASONS[0], CONTRACT_SEASONS[1]) };
}

/**
 * Profil de départ d'un joueur réel, déterministe (même id = même profil).
 * Les surcharges de stats.json (age, potential) sont prioritaires.
 * @param {Player} p
 * @param {(s: string) => number} hash
 * @param {{ age?: number, potential?: number }} override
 */
export function initialProfile(p, hash, override = {}) {
  const ovr = ovrOf(p);
  p.age = override.age ?? 16 + (hash(p.id + "age") % 10);
  p.proYears = Math.max(0, p.age - 16);
  // Plus le joueur est jeune, plus sa marge de progression est grande (16 ans : +6 à +9).
  const { baseMargin, youthAge, perYoungYear } = INITIAL_POTENTIAL;
  const margin =
    baseMargin[0] + (hash(p.id + "pot") % (baseMargin[1] - baseMargin[0] + 1)) + Math.max(0, youthAge - p.age) * perYoungYear;
  p.potential = Math.min(MAX_RATING, Math.max(Math.ceil(ovr), override.potential ?? Math.ceil(ovr) + margin));
  p.contract = { teamId: p.teamId, salary: salaryFor(ovr, p.region), seasonsLeft: 1 + (hash(p.id + "ctr") % 3) };
  p.careerEarnings = 0;
}

/** Niveau de référence d'une région. */
export const regionLevel = (/** @type {string} */ region) => REGION_LEVEL[region] ?? 60;
