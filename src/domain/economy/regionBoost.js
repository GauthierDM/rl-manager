// @ts-check
// Élan d'une petite région championne du monde (Gauthier, 27/12/2026 ; réglages REGION_BOOST, rules/economy.js) :
// le titre attire l'argent chez les autres orgs de la région, qui recrutent et ouvrent des académies.
import { REGION_BOOST } from "../rules/economy.js";
import { isOrg } from "../players/players.js";
import { clubOf, clubRevenue } from "../clubs/clubs.js";

/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("./clubEvents.js").ClubEvent} ClubEvent */

/** Régions en plein élan à cette intersaison. career.regionBoosts : dernière saison de l'élan (exclue), par région. */
export const boostedRegions = (/** @type {any} */ career) =>
  Object.keys(career.regionBoosts ?? {}).filter((r) => career.season < career.regionBoosts[r]);

/**
 * Lance l'élan de la région championne si elle est petite. Le club champion n'en profite pas : il a déjà son cash prize.
 * @param {World} world
 * @param {any} career budgets, regionBoosts et clubs modifiés
 * @param {{ championId: string, region: string, places: number }} title places : places aux Worlds de la région avant ce titre
 * @returns {ClubEvent[]}
 */
export function boostRegion(world, career, { championId, region, places }) {
  if (!region || places > REGION_BOOST.maxPlaces) return [];
  const until = career.season + REGION_BOOST.seasons;
  (career.regionBoosts ??= {})[region] = until;
  const orgs = world.teams.filter((t) => t.region === region && isOrg(t) && t.id !== championId);
  for (const team of orgs) {
    career.budgets[team.id] = (career.budgets[team.id] ?? 0) + REGION_BOOST.cash;
    clubOf(team).tempRevenue = { factor: REGION_BOOST.revenueFactor, until };
  }
  // Les plus riches cherchent un renfort dès cette fenêtre ; une reconstruction déjà prévue reste prioritaire.
  const recruiters = orgs.filter((t) => t.id !== career.userTeamId).sort((a, b) => clubRevenue(b) - clubRevenue(a)).slice(0, REGION_BOOST.recruiters);
  for (const team of recruiters) clubOf(team).rebuild ??= "sponsor";
  return [{ teamId: championId, kind: "regionBoost", params: { region, n: orgs.length, cash: REGION_BOOST.cash, seasons: REGION_BOOST.seasons, user: Number(championId === career.userTeamId) } }];
}
