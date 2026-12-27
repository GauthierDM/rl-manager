// @ts-check
// Pays et régions : force des pays, déclics récents, socle d'une région (docs/design.md, section 24). Fonctions pures.
import { REGION_NATIONALITIES } from "../players/nationalities.js";
import { BASE_DECAY, COUNTRY_STRENGTH, DEFAULT_COUNTRY, SPARKS } from "../rules/regionRules.js";

/** @typedef {keyof typeof SPARKS.points} SparkKind */
/** @typedef {{ season: number, country: string, kind: SparkKind, points: number, params?: Record<string, string | number> }} Spark season : première saison où il compte */

/** Pays d'une région, avec ceux ajoutés pendant la carrière (la Chine après un Major à Shanghai). */
export const countriesOf = (/** @type {string} */ region, /** @type {any} */ career = null) =>
  [...(REGION_NATIONALITIES[region] ?? []).map(([code]) => code), ...(career?.extraNationalities?.[region] ?? []).map((/** @type {[string, number]} */ [code]) => code)];

/** Région d'un pays, ou null. */
export const regionOfCountry = (/** @type {string} */ country, /** @type {any} */ career = null) =>
  Object.keys(REGION_NATIONALITIES).find((r) => countriesOf(r, career).includes(country)) ?? null;

/** Déclics encore actifs cette saison. */
export const activeSparks = (/** @type {any} */ career, /** @type {number} */ season) =>
  /** @type {Spark[]} */ (career.sparks ?? []).filter((s) => season >= s.season && season < s.season + SPARKS.seasons);

/** Note un déclic ; ceux qui ne comptent plus sont oubliés. */
export function addSpark(/** @type {any} */ career, /** @type {Omit<Spark, "points"> & { points?: number }} */ spark) {
  const kept = /** @type {Spark[]} */ (career.sparks ?? []).filter((s) => spark.season < s.season + SPARKS.seasons);
  career.sparks = [...kept, { ...spark, points: spark.points ?? SPARKS.points[spark.kind] }];
}

/** Force d'un pays cette saison, déclics compris. */
export const countryStrength = (/** @type {string} */ country, /** @type {Spark[]} */ sparks = []) =>
  (COUNTRY_STRENGTH[country] ?? DEFAULT_COUNTRY) + sparks.filter((s) => s.country === country).reduce((sum, s) => sum + s.points, 0);

/** Force du socle d'une région : un grand pays fait l'essentiel, les suivants comptent de moins en moins. */
export const regionBase = (/** @type {string} */ region, /** @type {any} */ career = null, /** @type {Spark[]} */ sparks = []) =>
  countriesOf(region, career).map((c) => countryStrength(c, sparks)).sort((a, b) => b - a).reduce((sum, s, i) => sum + s * BASE_DECAY ** i, 0);
