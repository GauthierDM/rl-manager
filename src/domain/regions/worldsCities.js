// @ts-check
// Ville et salle des Worlds (docs/design.md, section 24 ; ARENAS et WORLDS_HOSTS, rules/regionRules.js), pour le réalisme : aucun effet sur le jeu.
// Tirées une saison à l'avance, après les villes des Majors. État : career.worldsVenues ({ [saison]: lieu }).
import { ARENAS, WORLDS_HOSTS } from "../rules/regionRules.js";
import { mixSeed, pickByWeight, seededRng } from "../../shared/random.js";
import { REAL_WORLD_CHAMPIONS } from "../history/worldChampions.js";
import { seasonYear } from "../history/honours.js";

/** @typedef {{ city: string, arena: string, country: string }} Venue */
/** @typedef {import("../economy/clubEvents.js").ClubEvent} ClubEvent */

/** Lieu des Worlds d'une saison de carrière, ou null. Ceux d'avant la carrière sont dans history/worldChampions.js. */
export const worldsVenue = (/** @type {any} */ career, /** @type {number} */ season) =>
  /** @type {Venue | null} */ (career?.worldsVenues?.[season] ?? null);

/**
 * Tire un lieu d'après les précédents. Hasard à part, tiré des villes déjà prises : changer cette règle ne change aucun match.
 * @param {number} season
 * @param {{ season: number, city: string, country: string }[]} editions les autres éditions, avant et pendant la carrière
 * @param {string[]} taken villes déjà prises la même saison
 * @param {{ rest: number, countryWeight: Record<string, number>, otherWeight: number }} hosts
 * @returns {Venue}
 */
export function pickVenue(season, editions, taken, hosts) {
  const past = editions.filter((p) => p.season < season);
  const closed = [...taken, ...past.filter((p) => season - p.season < hosts.rest).map((p) => p.city)];
  const free = ARENAS.filter((v) => !closed.includes(v.city));
  const lastCountry = past.reduce((a, b) => (b.season >= a.season ? b : a)).country;
  const countries = [...new Set(free.map((v) => v.country))].filter((c) => c !== lastCountry);
  const rng = seededRng(mixSeed(season, ...taken.join("").split("").map((c) => c.charCodeAt(0))));
  const host = pickByWeight(rng, countries, (c) => hosts.countryWeight[c] ?? hosts.otherWeight);
  const { city, arena, country } = pickByWeight(rng, free.filter((v) => v.country === host), () => 1);
  return { city, arena, country };
}

/** Lieu des Worlds d'une saison. @returns {Venue} */
function drawVenue(/** @type {any} */ career, /** @type {number} */ season) {
  const plans = /** @type {Record<number, Venue>} */ (career.worldsVenues);
  const editions = [
    ...REAL_WORLD_CHAMPIONS.map((c) => ({ season: c.year - seasonYear(0), city: c.location, country: c.country })),
    ...Object.keys(plans).map((s) => ({ season: Number(s), city: plans[Number(s)].city, country: plans[Number(s)].country })),
  ];
  return pickVenue(season, editions, (career.majorCities?.[season] ?? []).map((/** @type {{ city: string }} */ c) => c.city), WORLDS_HOSTS);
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
