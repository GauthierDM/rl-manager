// @ts-check
// Ville de l'Esports World Cup (Gauthier, 29/12/2026 ; docs/design.md, section 12 ; EWC_HOSTS, rules/regionRules.js) : elle change à chaque
// édition, sans effet sur le jeu. Tirée une saison à l'avance, après les Worlds de la même saison. État : career.ewcVenues ({ [saison]: lieu }).
import { EWC_HOSTS } from "../rules/regionRules.js";
import { seasonYear } from "../history/honours.js";
import { ensureWorldsVenues, pickVenue } from "./worldsCities.js";

/** @typedef {import("./worldsCities.js").Venue} Venue */
/** @typedef {import("../economy/clubEvents.js").ClubEvent} ClubEvent */

/** Vraies éditions, avant la carrière. */
const REAL_EDITIONS = [{ year: 2024, city: "Riyadh", country: "sa" }, { year: 2025, city: "Riyadh", country: "sa" }, { year: 2026, city: "Paris", country: "fr" }];

/** Lieu d'une saison de carrière, ou null. */
export const ewcVenue = (/** @type {any} */ career, /** @type {number} */ season) => /** @type {Venue | null} */ (career?.ewcVenues?.[season] ?? null);

/** Lieux jusqu'à la saison `last` : début de carrière, fin de saison, ou sauvegarde d'avant l'Esports World Cup. */
export function ensureEwcVenues(/** @type {any} */ career, /** @type {number} */ last = career.season + 1) {
  ensureWorldsVenues(career, last);
  const plans = /** @type {Record<number, Venue>} */ (career.ewcVenues ??= {});
  const real = REAL_EDITIONS.map(({ year, ...place }) => ({ season: year - seasonYear(0), ...place }));
  for (let season = 1; season <= last; season++) {
    const taken = [...(career.majorCities?.[season] ?? []), career.worldsVenues[season]].map((/** @type {{ city: string }} */ c) => c.city);
    plans[season] ??= pickVenue(season, [...real, ...Object.keys(plans).map((s) => ({ season: Number(s), ...plans[Number(s)] }))], taken, EWC_HOSTS);
  }
}

/** Fin de saison, après worldsVenueOffseason : annonce la ville de la saison d'après la prochaine. @returns {ClubEvent[]} */
export function ewcVenueOffseason(/** @type {any} */ career) {
  const announced = career.season + 2;
  ensureEwcVenues(career, announced);
  const { city, arena } = career.ewcVenues[announced];
  return [{ teamId: "", kind: "ewcCity", params: { season: announced, year: seasonYear(announced), city, arena } }];
}
