// @ts-check
// Retraite dorée (docs/design.md, section 24 ; GOLDEN_RETIREMENT, rules/regionRules.js) : une star de 25 ans ou plus signe pour une
// dernière saison dans un club riche d'une région moins attractive, avec l'aide d'un sponsor. Une au plus par saison dans le monde.
// État : career.goldenRetirement ({ season, playerId }) et p.farewell (dernière saison du joueur).
import { GOLDEN_RETIREMENT } from "../rules/regionRules.js";
import { pickByWeight } from "../../shared/random.js";
import { isOrg, ovrOf } from "../players/players.js";
import { positionOf } from "../players/positions.js";
import { clearMood } from "../players/morale.js";
import { teamNationality } from "../players/nationality.js";
import { recordSigningFee, teamRating } from "../clubs/lineup.js";
import { clubRevenue } from "../clubs/clubs.js";
import { payrollOf } from "../market/loans.js";
import { salaryIn } from "../market/aiMarket.js";
import { fillRoster } from "../market/offseason.js";
import { releaseSurplus } from "../market/transferWindow.js";
import { isInDebt } from "../economy/debt.js";
import { addSpark, regionOfCountry } from "./countries.js";
import { appealOf } from "./attractiveness.js";
import { isGolden } from "./goldenAges.js";

/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../players/players.js").Player & { farewell?: number }} FarewellPlayer farewell : saison qu'il joue avant de s'arrêter */
/** @typedef {import("../economy/clubEvents.js").ClubEvent} ClubEvent */

/** Salaire demandé, sponsor compris ($K). */
export const farewellSalary = (/** @type {FarewellPlayer} */ p, /** @type {string} */ region) => Math.round(salaryIn(p, region) * GOLDEN_RETIREMENT.salaryFactor);

/** Joue-t-il sa dernière saison ? Il ne se vend plus et ne signe plus rien. */
export const isFarewell = (/** @type {any} */ p) => p?.farewell != null;

/**
 * Enregistre une retraite dorée signée : le sponsor verse sa part, le pays du club gagne un déclic.
 * @param {World} world
 * @param {any} career
 * @param {FarewellPlayer} p déjà dans l'effectif du club
 * @param {Team} team
 * @param {string} from région qu'il quitte
 * @param {number} season saison qu'il va jouer
 * @returns {ClubEvent}
 */
export function recordFarewell(world, career, p, team, from, season) {
  p.farewell = season;
  p.contract.seasonsLeft = 1;
  career.goldenRetirement = { season, playerId: p.id };
  const sponsor = Math.round(p.contract.salary * GOLDEN_RETIREMENT.sponsorShare);
  career.budgets[team.id] = (career.budgets[team.id] ?? 0) + sponsor;
  const country = teamNationality(team, world.players);
  if (country && regionOfCountry(country, career) === team.region) addSpark(career, { season, country, kind: "star", params: { player: p.name, club: team.name } });
  career.goldenAges?.stars?.push(`${p.id}@${team.id}`); // déclic déjà compté (goldenAges.js)
  return { teamId: team.id, kind: "farewell", params: { player: p.name, from, region: team.region, sponsor, user: Number(team.id === career.userTeamId) } };
}

/**
 * Intersaison : un club IA riche d'une région moins attractive tente parfois une retraite dorée. Le club de la star la laisse partir
 * libre. Jamais un joueur ni le club de l'utilisateur : lui négocie au mercato.
 * @param {World} world
 * @param {any} career
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {ClubEvent[]}
 */
export function rollGoldenRetirement(world, career, rng = Math.random) {
  const season = career.season + 1, R = GOLDEN_RETIREMENT;
  if (career.goldenRetirement?.season === season || rng() >= R.chance) return [];
  const orgs = world.teams.filter((t) => isOrg(t) && t.id !== career.userTeamId);
  const stars = orgs.flatMap((seller) => seller.playerIds.map((id) => ({ seller, p: /** @type {FarewellPlayer} */ (world.players[id]) })))
    .filter(({ p }) => p && p.role !== "coach" && p.age >= R.minAge && ovrOf(p) >= R.minOvr && !isFarewell(p) && !isGolden(p, season) && !(/** @type {any} */ (p).loan));
  const wealth = (/** @type {Team} */ t) => (career.budgets[t.id] ?? 0) + clubRevenue(t, season);
  const deals = stars.flatMap(({ seller, p }) => [...new Set(orgs.map((t) => t.region))]
    .filter((region) => region !== p.region && appealOf(seller.region, career) > appealOf(region, career) && region !== seller.region)
    .flatMap((region) => orgs.filter((t) => t.region === region && !isInDebt(career.budgets, t.id)).sort((a, b) => wealth(b) - wealth(a)).slice(0, R.richClubs))
    .map((buyer) => ({ seller, p, buyer, salary: farewellSalary(p, buyer.region) }))
    .filter(({ buyer, salary }) => wealth(buyer) - payrollOf(world.players, buyer) - salary * (1 - R.sponsorShare) >= 0));
  if (!deals.length) return [];
  const { seller, p, buyer, salary } = pickByWeight(rng, deals, (d) => ovrOf(d.p) - R.minOvr + 1);
  seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
  buyer.playerIds.push(p.id);
  Object.assign(p, { teamId: buyer.id, teamName: buyer.name, contract: { teamId: buyer.id, salary, seasonsLeft: 1, position: positionOf(p) } });
  clearMood(p);
  recordSigningFee(p, buyer.id, 0);
  delete /** @type {any} */ (p).sellOn;
  const event = recordFarewell(world, career, p, buyer, seller.region, season);
  releaseSurplus(world, buyer);
  let seq = 0;
  fillRoster(world, seller, () => `far-${season}-${++seq}`, rng);
  buyer.rating = teamRating(buyer, world.players);
  return [event];
}
