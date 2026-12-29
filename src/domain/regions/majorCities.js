// @ts-check
// Villes des Majors (docs/design.md, section 24 ; MAJOR_CITIES et HOST, rules/regionRules.js). Tirées une saison à l'avance.
// État : career.majorCities ({ [saison]: [ville du Major 1, ville du Major 2] }).
import { HOST, MAJOR_CITIES, NEW_COUNTRIES, SPARKS } from "../rules/regionRules.js";
import { pickByWeight } from "../../shared/random.js";
import { addSpark } from "./countries.js";

/** Une sauvegarde d'avant le 29/12/2026 n'a pas la salle. @typedef {{ city: string, arena?: string, country: string, region: string }} City */
/** @typedef {import("../../shared/random.js").Rng} Rng */
/** @typedef {import("../economy/clubEvents.js").ClubEvent} ClubEvent */

/** Ville du Major `split` (1 ou 2) d'une saison, ou null (saison d'avant cette règle). */
export const majorCity = (/** @type {any} */ career, /** @type {number} */ season, /** @type {number} */ split) =>
  /** @type {City | null} */ (career?.majorCities?.[season]?.[split - 1] ?? null);

/** Tire les villes d'une saison, si ce n'est pas déjà fait. Jamais un pays de la saison d'avant ; la région qui attend depuis le plus longtemps a plus de chances. */
function planSeason(/** @type {any} */ career, /** @type {number} */ season, /** @type {Rng} */ rng) {
  const plans = /** @type {Record<number, City[]>} */ (career.majorCities ??= {});
  if (plans[season]) return;
  const lastCountries = (plans[season - 1] ?? []).map((c) => c.country);
  const fresh = (/** @type {City[]} */ list) => list.filter((c) => !lastCountries.includes(c.country));
  const lastVisit = (/** @type {string} */ region) => Math.max(0, ...Object.keys(plans).map(Number).filter((s) => plans[s].some((c) => c.region === region)));
  // Une région, puis une ville : une région n'est pas avantagée parce qu'elle a plus de villes dans la liste.
  const draw = (/** @type {City[]} */ list) => {
    const regions = [...new Set(list.map((c) => c.region))];
    const waited = (/** @type {string} */ r) => (season - lastVisit(r)) ** 2;
    const region = pickByWeight(rng, regions, waited);
    return pickByWeight(rng, list.filter((c) => c.region === region), () => 1);
  };
  const pair = [draw(fresh(MAJOR_CITIES.home)), draw(fresh(MAJOR_CITIES.tour))];
  plans[season] = rng() < 0.5 ? pair : pair.reverse();
}

/** Villes de la saison en cours et de la suivante : début de carrière, ou sauvegarde d'avant cette règle. */
export function ensureMajorCities(/** @type {any} */ career, /** @type {Rng} */ rng = Math.random) {
  planSeason(career, career.season, rng);
  planSeason(career, career.season + 1, rng);
}

/**
 * Fin de saison : les pays hôtes gagnent un déclic (doublé si une de leurs équipes a atteint les demi-finales), la Chine entre
 * dans l'APAC après Shanghai, et les villes de la saison d'après la prochaine sont annoncées.
 * @param {any} career
 * @param {{ major?: { ranking?: string[] } | null }[]} splits Majors joués
 * @param {(teamId: string) => string | null} countryOf pays d'une équipe
 * @param {Rng} [rng]
 * @returns {ClubEvent[]}
 */
export function majorCitiesOffseason(career, splits, countryOf, rng = Math.random) {
  ensureMajorCities(career, rng);
  splits.forEach((split, i) => {
    const host = majorCity(career, career.season, i + 1);
    if (!host || !split.major?.ranking) return;
    const semis = split.major.ranking.slice(0, HOST.semiPlace).some((id) => countryOf(id) === host.country);
    if (host.country in NEW_COUNTRIES) {
      const extra = ((career.extraNationalities ??= {})[host.region] ??= []);
      if (!extra.some((/** @type {[string, number]} */ [code]) => code === host.country)) extra.push([host.country, NEW_COUNTRIES[host.country]]);
    }
    addSpark(career, { season: career.season + 1, country: host.country, kind: "major", points: SPARKS.points.major * (semis ? HOST.semiFactor : 1), params: { city: host.city } });
  });
  const announced = career.season + 2;
  planSeason(career, announced, rng);
  // Anciennes saisons : les villes restent, l'historique les affiche.
  const [one, two] = career.majorCities[announced];
  const tour = MAJOR_CITIES.tour.some((c) => c.city === one.city) ? one : two;
  return [{ teamId: "", kind: "majorCities", params: { season: announced, city1: one.city, city2: two.city, country: tour.country } }];
}
