// @ts-check
// Prix des académies selon la force de leur région (02/12/2026) : fondation et entretien moins chers dans les régions
// les plus faibles, plus chers à mesure qu'elles se rapprochent du haut, entretien majoré en Europe.
// Fonctions pures : équipes, historique et réglages passés en paramètre. Réglages : ACADEMY.regionPricing (rules/economy.js).
import { ACADEMY } from "../rules/economy.js";
import { regionResults, regionLevels, toShares } from "../competition/season/regionReview.js";

/** @typedef {{ founding: number, upkeep: number }} PriceFactor */
/** @typedef {Record<string, PriceFactor>} AcademyPrices facteurs par région (1 = prix de base) */

/**
 * Force de chaque région (somme 1) : résultats internationaux récents et niveau des rosters, pondérés par cfg.weights.
 * @param {{
 *   teams: { id: string, region: string, rating: number }[],
 *   history: { majorPoints?: Record<string, number>, worlds?: { ranking?: string[] } }[],
 *   regions: string[],
 * }} input history : saisons déjà réduites aux cfg.seasons dernières
 * @param {typeof ACADEMY.regionPricing} [cfg]
 * @returns {Record<string, number>}
 */
export function regionStrength({ teams, history, regions }, cfg = ACADEMY.regionPricing) {
  const regionOf = Object.fromEntries(teams.map((t) => [t.id, t.region]));
  const results = regionResults(history, regionOf, regions);
  const played = regions.some((r) => results[r] > 0);
  const level = toShares(regionLevels(teams, regions).level);
  const res = toShares(results);
  const w = played ? cfg.weights : { results: 0, level: 1 };
  const total = w.results + w.level;
  return Object.fromEntries(regions.map((r) => [r, (w.results * res[r] + w.level * level[r]) / total]));
}

/**
 * Facteurs de prix par région. Les cfg.weakRegions plus faibles ont une remise qui fond à mesure que leur force
 * approche celle de la 1re région au plein tarif ; l'entretien est ensuite multiplié par cfg.upkeepPremium.
 * @param {Record<string, number>} strength
 * @param {typeof ACADEMY.regionPricing} [cfg]
 * @returns {AcademyPrices}
 */
export function academyPriceFactors(strength, cfg = ACADEMY.regionPricing) {
  const regions = Object.keys(strength);
  // Tri stable : à égalité, l'ordre de REGIONS départage.
  const weakestFirst = [...regions].sort((a, b) => strength[a] - strength[b]);
  const weak = new Set(weakestFirst.slice(0, cfg.weakRegions));
  const reference = strength[weakestFirst[cfg.weakRegions]] ?? Math.max(...regions.map((r) => strength[r]));
  return Object.fromEntries(regions.map((r) => {
    const closeness = !weak.has(r) ? 1 : reference > 0 ? Math.min(1, strength[r] / reference) : 1;
    const founding = cfg.minFactor + (1 - cfg.minFactor) * closeness;
    return [r, { founding, upkeep: founding * (/** @type {Record<string, number>} */ (cfg.upkeepPremium)[r] ?? 1) }];
  }));
}

/** Prix de fondation d'une académie dans `region` ($K). Région inconnue ou prix absents : prix de base. */
export const foundingCostIn = (/** @type {string | null | undefined} */ region, /** @type {AcademyPrices | undefined} */ prices) =>
  Math.round(ACADEMY.foundingCost * (prices?.[region ?? ""]?.founding ?? 1));

/** Entretien par saison d'une académie dans `region` ($K), hors salaires. */
export const upkeepIn = (/** @type {string | null | undefined} */ region, /** @type {AcademyPrices | undefined} */ prices) =>
  Math.round(ACADEMY.upkeep * (prices?.[region ?? ""]?.upkeep ?? 1));
