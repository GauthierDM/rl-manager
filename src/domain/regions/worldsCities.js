// @ts-check
// Ville et salle des Worlds (docs/design.md, section 24 ; WORLDS_VENUES, rules/regionRules.js), pour le réalisme : aucun effet sur le jeu.
// Tirées une saison à l'avance, après les villes des Majors. État : career.worldsVenues ({ [saison]: lieu }).
import { WORLDS_VENUES } from "../rules/regionRules.js";
import { mixSeed, pickByWeight, seededRng } from "../../shared/random.js";
import { REAL_WORLD_CHAMPIONS } from "../history/worldChampions.js";
import { seasonYear } from "../history/honours.js";

/** @typedef {{ city: string, arena: string, country: string }} Venue */
/** @typedef {import("../economy/clubEvents.js").ClubEvent} ClubEvent */

/** Lieu des Worlds d'une saison de carrière, ou null. Ceux d'avant la carrière sont dans history/worldChampions.js. */
export const worldsVenue = (/** @type {any} */ career, /** @type {number} */ season) =>
  /** @type {Venue | null} */ (career?.worldsVenues?.[season] ?? null);

const regionOf = (/** @type {string} */ city) => WORLDS_VENUES.venues.find((v) => v.city === city)?.region;

/**
 * Tire le lieu d'une saison. Hasard à part, tiré des villes des Majors : changer cette règle ne change aucun match.
 * @param {any} career
 * @param {number} season
 * @returns {Venue}
 */
function drawVenue(career, season) {
  const plans = /** @type {Record<number, Venue>} */ (career.worldsVenues);
  /** @type {{ season: number, city: string }[]} */
  const past = [
    ...REAL_WORLD_CHAMPIONS.map((c) => ({ season: c.year - seasonYear(0), city: c.location })),
    ...Object.keys(plans).map((s) => ({ season: Number(s), city: plans[Number(s)].city })),
  ].filter((p) => p.season < season);
  const majors = /** @type {{ city: string }[]} */ (career.majorCities?.[season] ?? []).map((c) => c.city);
  const taken = [...majors, ...past.filter((p) => season - p.season < WORLDS_VENUES.rest).map((p) => p.city)];
  const free = WORLDS_VENUES.venues.filter((v) => !taken.includes(v.city));
  const lastRegion = regionOf(past.reduce((a, b) => (b.season >= a.season ? b : a)).city);
  const regions = [...new Set(free.map((v) => v.region))].filter((r) => r !== lastRegion);
  const rng = seededRng(mixSeed(season, ...majors.join("").split("").map((c) => c.charCodeAt(0))));
  const region = pickByWeight(rng, regions, (r) => WORLDS_VENUES.regionWeight[r]);
  const { city, arena, country } = pickByWeight(rng, free.filter((v) => v.region === region), () => 1);
  return { city, arena, country };
}

/** Lieux jusqu'à la saison `last` : début de carrière, fin de saison, ou sauvegarde d'avant cette règle (saisons jouées comprises). */
export function ensureWorldsVenues(/** @type {any} */ career, /** @type {number} */ last = career.season + 1) {
  const plans = (career.worldsVenues ??= {});
  for (let season = 1; season <= last; season++) plans[season] ??= drawVenue(career, season);
}

/** Fin de saison, après majorCitiesOffseason : annonce le lieu de la saison d'après la prochaine. @returns {ClubEvent[]} */
export function worldsVenueOffseason(/** @type {any} */ career) {
  const announced = career.season + 2;
  ensureWorldsVenues(career, announced);
  const { city, arena } = career.worldsVenues[announced];
  return [{ teamId: "", kind: "worldsCity", params: { season: announced, year: seasonYear(announced), city, arena } }];
}
