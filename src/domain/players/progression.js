// @ts-check
// Progression d'OVR et de potentiel (docs/design.md, section 1).
import { ovrOf, shiftOvr, reactivityAging } from "./players.js";
import {
  PRO_MIN_AGE, GROWTH, MATURITY, TECHNICAL_STATS, MATURITY_STATS, RANKED_GAIN, MAX_RATING, RESULTS, teamResultScore,
} from "../rules/playerRules.js";
import { STAT_WEIGHTS, REACTIVITY_STAT } from "../rules/constants.js";

/** @typedef {import("./players.js").Player} Player */
/** @typedef {{ games: number, score: number } | undefined} SeasonLine */

/** Note moyenne de la saison, ou null si trop peu de manches. */
export const seasonNote = (/** @type {SeasonLine} */ s, minGames = RESULTS.minGames) =>
  s && s.games >= minGames ? s.score / s.games : null;

/** Monte l'OVR de delta, sans jamais dépasser le potentiel. Retourne le gain réel. */
export function raiseOvr(/** @type {Player} */ p, /** @type {number} */ delta) {
  const room = Math.max(0, p.potential - ovrOf(p));
  const gain = Math.min(delta, room);
  if (gain > 0) shiftOvr(p, gain);
  return gain;
}

/**
 * Bonus de résultats par stat technique (de −2 à +4).
 * Le résultat d'équipe compte autant qu'un gros écart de note : un bon joueur dans une équipe
 * qui échoue progresse moins qu'un joueur moyen dans une équipe qui gagne.
 * @param {number | null} note
 * @param {number | null} worldsPlace
 */
export function resultsDelta(note, worldsPlace, personalShare = 1) {
  const score = personalScore(note) * personalShare + teamResultScore(worldsPlace);
  return Math.min(RESULTS.maxBonus, Math.max(RESULTS.minBonus, Math.trunc(score))) || 0;
}

/** Part personnelle des résultats (note de la saison par rapport à la médiane). */
const personalScore = (/** @type {number | null} */ note) => (note == null ? 0 : RESULTS.personalWeight * (note - RESULTS.noteBaseline));

/** Effet des résultats pendant la saison : seulement la note du joueur, pour une part de saison. */
export const inSeasonResults = (/** @type {number | null} */ note, /** @type {number} */ share) =>
  Math.min(RESULTS.maxBonus, Math.max(RESULTS.minBonus, personalScore(note))) * share;

const clampStat = (/** @type {number} */ v) => Math.min(MAX_RATING, Math.max(1, v));

/** Valeur typique de mental / pression à cet âge (interpolation linéaire). */
export function maturityFor(/** @type {number} */ age) {
  const pts = MATURITY.byAge;
  if (age <= pts[0].age) return pts[0].value;
  const i = pts.findIndex((pt) => pt.age >= age);
  if (i < 0) return pts[pts.length - 1].value;
  const [a, b] = [pts[i - 1], pts[i]];
  return a.value + ((b.value - a.value) * (age - a.age)) / (b.age - a.age);
}

/**
 * Gain naturel d'une stat technique : part de l'écart au potentiel selon l'âge,
 * plafonnée selon l'OVR actuel. 0 à partir de 23 ans.
 * @param {Player} p
 */
export function naturalGain(p) {
  const gap = p.potential - ovrOf(p);
  const share = GROWTH.gapShareByAge.find((r) => p.age <= r.maxAge)?.share ?? 0;
  if (gap <= 0 || share === 0) return 0;
  const tier = GROWTH.maxGainByOvr.find((r) => ovrOf(p) >= r.minOvr);
  // Au niveau semi-pro et pro, une pépite (gros écart au potentiel) garde plus de marge.
  const cap = (tier?.max ?? 0) + (tier?.gapStep ? Math.floor(gap / tier.gapStep) : 0);
  return Math.min(cap, Math.max(1, Math.round(gap * share)));
}

/** Aléa -1, 0 ou +1. */
const noise = (/** @type {import("../../shared/random.js").Rng} */ rng) => {
  const r = rng();
  return r < GROWTH.noiseChance ? -1 : r > 1 - GROWTH.noiseChance ? 1 : 0;
};

/** Stats qui suivent le gain naturel : les techniques et la réactivité (qui garde son écart lié à l'âge). */
const GROWING_STATS = [...TECHNICAL_STATS, REACTIVITY_STAT];

/** Ramène l'OVR sous le potentiel en retirant des points techniques et de réactivité. */
function capAtPotential(/** @type {Player} */ p) {
  const excess = ovrOf(p) - p.potential;
  if (excess <= 0) return;
  const weight = GROWING_STATS.reduce((s, k) => s + (/** @type {Record<string, number>} */ (STAT_WEIGHTS)[k] ?? 0), 0);
  for (const k of GROWING_STATS) p.stats[k] = clampStat(p.stats[k] - excess / weight);
}

/**
 * Mental et pression : rattrapent la valeur typique de l'âge, +1 possible grâce au coach.
 * @param {Player} p
 * @param {number | null} coaching note de coaching du coach de l'équipe (null = pas de coach)
 * @param {import("../../shared/random.js").Rng} rng
 */
export function matureStats(p, coaching, rng, share = 1) {
  const target = maturityFor(p.age);
  const coachChance = coaching == null ? 0 : Math.min(MATURITY.coachMax, Math.max(0, (coaching - MATURITY.coachFrom) / MATURITY.coachSpan));
  for (const k of MATURITY_STATS) {
    const gap = Math.max(0, (target - p.stats[k]) * MATURITY.share);
    // Saison complète : valeurs entières ; pendant la saison, de petites parts décimales.
    const catchUp = share === 1 ? Math.round(gap) : gap * share;
    p.stats[k] = clampStat(p.stats[k] + catchUp + (rng() < coachChance ? share : 0));
  }
}

/**
 * @typedef {{
 *   note: number | null, worldsPlace: number | null, coaching?: number | null,
 *   share?: number, inSeason?: boolean
 * }} GrowthContext
 * share : part de la saison appliquée (1 = saison complète). inSeason : étape de saison (Open, Major),
 * seule la note du joueur compte ; sinon intersaison, avec le résultat de l'équipe aux Worlds.
 */

/**
 * Progression d'une saison (ou d'une part de saison), stat par stat. Retourne la variation d'OVR.
 * - avant 13 ans : ranked, gain passif faible ;
 * - stats techniques : gain naturel (fort tant que l'OVR est bas, +1 au niveau pro)
 *   + résultats (±1) + aléa (±1), à tout âge ;
 * - réactivité : suit le gain naturel (pas les résultats ni l'aléa), puis baisse avec l'âge à l'intersaison
 *   (dès 23 ans, de plus en plus vite : data/playerRules.js, REACTIVITY) ;
 * - mental et pression : viennent avec l'âge et le coach, ne baissent jamais ;
 * - l'OVR ne dépasse jamais le potentiel.
 * @param {Player} p
 * @param {GrowthContext} ctx
 * @param {import("../../shared/random.js").Rng} rng
 */
export function progressPlayer(p, ctx, rng) {
  const share = ctx.share ?? 1;
  if (p.age < PRO_MIN_AGE) return raiseOvr(p, RANKED_GAIN * share);
  const before = ovrOf(p);
  const results = ctx.inSeason ? inSeasonResults(ctx.note, share) : resultsDelta(ctx.note, ctx.worldsPlace, share);
  const natural = naturalGain(p) * share;
  const base = natural + results;
  // L'aléa ne joue qu'à l'intersaison : pendant la saison, la progression est régulière.
  for (const k of TECHNICAL_STATS) p.stats[k] = clampStat(p.stats[k] + base + (ctx.inSeason ? 0 : noise(rng)));
  // Le vieillissement de la réactivité n'a lieu qu'une fois par an, à l'intersaison (âge de la saison jouée).
  const aging = ctx.inSeason ? 0 : reactivityAging(p.age);
  p.stats[REACTIVITY_STAT] = clampStat((p.stats[REACTIVITY_STAT] ?? ovrOf(p)) + natural + aging);
  matureStats(p, ctx.coaching ?? null, rng, share);
  capAtPotential(p);
  return ovrOf(p) - before;
}

/** +1 de potentiel, plafonné à 99. */
export function raisePotential(/** @type {Player} */ p) {
  if (p.potential >= MAX_RATING) return false;
  p.potential++;
  return true;
}
