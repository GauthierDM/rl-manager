// @ts-check
// Profil d'un joueur : âge, potentiel, contrat, salaire. Fonctions pures.
import { STATS, STAT_WEIGHTS, REGION_LEVEL, REACTIVITY_STAT } from "../rules/constants.js";
import { SALARY_TIERS, MINOR_REGIONS, MINOR_SALARY_FACTOR, ORG_FINANCES, DEFAULT_ORG_REVENUE, DEFAULT_TREASURY_SHARE } from "../rules/economy.js";
import { MAX_RATING, CONTRACT_SEASONS, INITIAL_POTENTIAL, REACTIVITY } from "../rules/playerRules.js";
import { randInt } from "../../shared/random.js";

/**
 * @typedef {{ teamId: string | null, salary: number, seasonsLeft: number, position?: string, role?: string, benchClause?: boolean, amateur?: boolean }} Contract
 *   position = poste tenu dans l'équipe ; role = rôle choisi dans l'effectif ; amateur = équipe sans org
 * @typedef {{
 *   id: string, name: string, region: string, teamId: string | null, teamName: string,
 *   stats: Record<string, number>, age: number, proYears: number, potential: number,
 *   contract: Contract, careerEarnings: number, lastOvr?: number,
 *   position?: string, role?: string, coachPotential?: number, nationality?: string,
 *   injury?: { eventsLeft: number, illness?: boolean, burnout?: boolean }, ranked?: boolean, pepite?: boolean, tiedTo?: string,
 *   academyJoin?: { season: number, age: number, ovr: number, potential: number, salary: number }, academyLog?: any[],
 *   loanReturn?: { note: number | null, share: number },
 *   academyFirst?: { season: number, age: number, ovr: number, potential: number, salary: number },
 *   callUp?: { teamId: string, forId: string }
 * }} Player ranked, pepite, tiedTo : joueur du vivier (regens.js, myTeam.js) ; academy*, callUp : académie (academyShared.js)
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

/** Écart typique entre la réactivité et le niveau du joueur à cet âge (interpolation linéaire). */
export function reactivityOffset(/** @type {number} */ age) {
  const pts = REACTIVITY.offsetByAge;
  if (age <= pts[0].age) return pts[0].value;
  const i = pts.findIndex((pt) => pt.age >= age);
  if (i < 0) return pts[pts.length - 1].value;
  const [a, b] = [pts[i - 1], pts[i]];
  return a.value + ((b.value - a.value) * (age - a.age)) / (b.age - a.age);
}

/** Variation de réactivité d'une intersaison, pour un joueur qui vient de jouer à cet âge. */
export const reactivityAging = (/** @type {number} */ age) => reactivityOffset(age + 1) - reactivityOffset(age);

/** @type {Record<string, number>} */
const WEIGHTS = STAT_WEIGHTS;
const REACTIVITY_WEIGHT = STAT_WEIGHTS[REACTIVITY_STAT];
const OTHER_WEIGHTED = Object.keys(STAT_WEIGHTS).filter((k) => k !== REACTIVITY_STAT);

/** Niveau du joueur hors réactivité (même échelle que l'OVR). */
const levelOf = (/** @type {{ stats: Record<string, number> }} */ p) =>
  OTHER_WEIGHTED.reduce((sum, k) => sum + p.stats[k] * WEIGHTS[k], 0) / (1 - REACTIVITY_WEIGHT);

/**
 * Fixe la réactivité selon l'âge (niveau + écart de l'âge) sans changer l'OVR : les autres stats pondérées compensent.
 * Sans réactivité (joueur de teams.json, ancienne sauvegarde), l'OVR gardé est le niveau, c'est-à-dire l'OVR d'avant la réactivité.
 * @param {Player} p
 * @param {number} [offset] 0 pour un coach : sa réactivité suit son niveau
 */
export function setReactivityForAge(p, offset = reactivityOffset(p.age)) {
  const level = levelOf(p);
  const before = p.stats[REACTIVITY_STAT] == null ? level : ovrOf(p);
  p.stats[REACTIVITY_STAT] = clampStat(level + offset);
  const fix = (before - ovrOf(p)) / (1 - REACTIVITY_WEIGHT);
  for (const k of OTHER_WEIGHTED) p.stats[k] = clampStat(p.stats[k] + fix);
}

/** Donne une réactivité aux joueurs qui n'en ont pas encore (sauvegarde d'avant le 29/11/2026). */
export function ensureReactivity(/** @type {Player[]} */ players) {
  for (const p of players) if (p?.stats && p.stats[REACTIVITY_STAT] == null) setReactivityForAge(p, p.role === "coach" ? 0 : undefined);
}

/**
 * Stats autour d'un OVR cible (pression comprise), avec un peu de variété.
 * Avec un âge, la réactivité suit cet âge (haute chez un jeune) ; sinon elle suit le niveau.
 */
export function statsForOvr(/** @type {import("../../shared/random.js").Rng} */ rng, /** @type {number} */ target, /** @type {number | undefined} */ age = undefined) {
  /** @type {Record<string, number>} */
  const stats = {};
  for (const s of STATS) stats[s] = clampStat(target + randInt(rng, -4, 4));
  stats[REACTIVITY_STAT] = clampStat(target + (age == null ? 0 : reactivityOffset(age)));
  shiftOvr(/** @type {Player} */ ({ stats }), target - ovrOf({ stats }));
  return stats;
}

/** Salaire annuel selon l'OVR et la région. */
export function salaryFor(/** @type {number} */ ovr, /** @type {string} */ region) {
  const base = SALARY_TIERS.find((t) => Math.round(ovr) >= t.minOvr)?.salary ?? 0;
  return Math.round(MINOR_REGIONS.includes(region) ? base * MINOR_SALARY_FACTOR : base);
}

/**
 * Salaire pro d'un joueur dans un club de `teamRegion` : barème de sa région. Un jeune formé en académie (p.academyJoin)
 * demande en plus le prix du marché du club s'il est plus haut (Gauthier 03/12/2026 : un jeune de SSA promu en Europe
 * ne touche plus 40 % du salaire d'un pro du même niveau, comme les recrues étrangères des IA, aiMarket.js salaryIn).
 * @param {Player} p
 * @param {string | null | undefined} teamRegion
 */
export function proSalaryFor(p, teamRegion) {
  const own = salaryFor(ovrOf(p), p.region);
  return /** @type {any} */ (p).academyJoin && teamRegion ? Math.max(own, salaryFor(ovrOf(p), teamRegion)) : own;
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
  /** @type {import("../../shared/random.js").Rng} */ rng,
  /** @type {Player} */ p,
  /** @type {string | null} */ teamId,
  paid = true,
  /** @type {string | null} */ teamRegion = null
) {
  const salary = paid ? proSalaryFor(p, teamRegion) : 0;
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
  p.age = override.age ?? 16 + (hash(p.id + "age") % 10);
  // OVR de départ inchangé : la réactivité selon l'âge est compensée par les autres stats.
  setReactivityForAge(p, p.role === "coach" ? 0 : undefined);
  const ovr = ovrOf(p);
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
export const regionLevel = (/** @type {string} */ region) => /** @type {Record<string, number>} */ (REGION_LEVEL)[region] ?? 60;
