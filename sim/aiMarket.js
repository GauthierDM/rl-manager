// @ts-check
// Mercato entre équipes IA (docs/design.md, section 6).
// Une org n'achète que si un déclencheur le demande (titulaire qui décroche, élimination, Major raté, sponsor) :
// elle achète alors le meilleur joueur abordable d'une équipe plus pauvre, de sa région ou de l'étranger
// (transferts internationaux directs, sans visa ni permis de travail) ; le vendeur encaisse
// et complète son roster avec un prospect. L'équipe de l'utilisateur n'est ni acheteuse ni vendeuse ici :
// les offres pour ses joueurs passent par sim/transfers.js (generateOffers).
import { ovrOf, newContract, isOrg, salaryFor } from "../data/players.js";
import { AI_MARKET, RECRUIT_TRIGGERS } from "../data/economy.js";
import { lineupIds, teamRating } from "./lineup.js";
import { askingPrice, releaseSurplus } from "./transfers.js";
import { fillRoster } from "./offseason.js";
import { styleOf, styleKeyOf, recruitValue, fitsProject, recruitNeed, weakLinks } from "./recruiting.js";
import { clubOf, clubRevenue } from "./clubs.js";
import { freeCoach, hireMissingCoaches } from "./coaches.js";
import { positionOf } from "./positions.js";

/** @typedef {import("./offseason.js").World} World */
/** @typedef {import("./offseason.js").Team} Team */
/** @typedef {import("../data/players.js").Player} Player */
/** @typedef {import("./recruiting.js").PlayedEvent} PlayedEvent */
/**
 * @typedef {{
 *   kind?: "player" | "coach", playerId: string, fromTeamId: string, toTeamId: string, fee: number, total: number,
 *   reason?: string | null, international?: boolean
 * }} AiTransfer kind "coach" : changement de coach (playerId = nouveau coach, fromTeamId = toTeamId)
 */

// Salaires annuels d'une équipe, coach compris.
const payroll = (/** @type {World} */ world, /** @type {Team} */ team) =>
  [...team.playerIds, team.coachId].filter(Boolean).reduce((sum, id) => sum + (world.players[id ?? ""]?.contract.salary ?? 0), 0);

/**
 * Salaire d'un joueur qui signe dans une région : jamais moins que chez lui (un joueur d'EU ne baisse pas son salaire
 * pour jouer en APAC), et au moins le barème de sa nouvelle région.
 */
export const salaryIn = (/** @type {Player} */ p, /** @type {string} */ region) =>
  Math.max(salaryFor(ovrOf(p), p.region), salaryFor(ovrOf(p), region));

/**
 * Meilleure cible abordable pour un acheteur, selon sa mentalité : un joueur sous contrat d'une équipe plus pauvre,
 * de la région ou d'ailleurs (une recrue étrangère doit valoir AI_MARKET.foreignExtraGap points de plus), qui vaut au moins floor + upgradeGap et accepte de venir (pas d'équipe nettement plus faible que la sienne).
 * @param {World} world
 * @param {Team} buyer
 * @param {Record<string, number>} budgets
 * @param {Set<string>} closed équipes qui ne vendent plus pendant cette fenêtre (déjà acheteuses ou vendeuses, ou à ne pas toucher)
 * @param {number} floor valeur du titulaire à remplacer
 */
function bestTarget(world, buyer, budgets, closed, floor) {
  const key = styleKeyOf(buyer);
  const style = styleOf(buyer);
  if (!style) return null;
  const starters = lineupIds(buyer, world.players).map((id) => world.players[id]);
  const buyerRating = teamRating(buyer, world.players);
  const budget = budgets[buyer.id] ?? 0;
  // Un petit poucet ne met qu'une partie de son budget dans un transfert.
  const maxSpend = "maxBudgetShare" in style ? budget * style.maxBudgetShare : budget;
  const options = [];
  for (const seller of world.teams) {
    if (seller.id === buyer.id || closed.has(seller.id)) continue;
    const abroad = seller.region !== buyer.region;
    // Les orgs riches achètent aux plus pauvres ; une équipe sans org n'a rien pour retenir ses joueurs.
    if (isOrg(seller) && (budgets[seller.id] ?? 0) >= budget) continue;
    // Un joueur refuse une équipe nettement plus faible, sauf si c'est une plus grosse org (projet, salaire, visibilité).
    const joinsWeaker = isOrg(seller) && teamRating(seller, world.players) - buyerRating >= AI_MARKET.weakerTeamGap;
    if (joinsWeaker && clubRevenue(buyer) <= clubRevenue(seller)) continue;
    for (const id of seller.playerIds) {
      const p = world.players[id];
      if (p.role === "coach" || p.contract.seasonsLeft <= 0) continue;
      const value = recruitValue(p, key);
      if (value < floor + style.upgradeGap + (abroad ? AI_MARKET.foreignExtraGap : 0) || !fitsProject(p, key, starters)) continue;
      const price = askingPrice(world, p);
      const salary = salaryIn(p, buyer.region);
      // L'acheteur paie l'indemnité et le salaire restant, puis doit pouvoir tenir la saison suivante.
      const after = budget - price.total + clubRevenue(buyer) - payroll(world, buyer) - salary;
      if (price.total <= maxSpend && after >= 0) options.push({ p, seller, price, value, abroad });
    }
  }
  // Petit poucet : meilleur rapport gain / prix ; les autres : la meilleure valeur, puis le moins cher.
  // Une recrue étrangère est comptée foreignExtraGap points sous sa valeur : l'org ne va chercher à l'étranger
  // que ce qu'elle ne trouve pas chez elle. À score égal, un joueur de la région passe avant.
  const score = (/** @type {{ value: number, abroad: boolean, price: { total: number } }} */ o) => {
    const value = o.value - (o.abroad ? AI_MARKET.foreignExtraGap : 0);
    return key === "underdog" ? (value - floor) / (o.price.total + 50) : value;
  };
  return options.sort((a, b) => score(b) - score(a) || Number(a.abroad) - Number(b.abroad) || a.price.total - b.price.total)[0] ?? null;
}

/** Libère tous les joueurs d'une équipe sauf keepId : ils deviennent agents libres. */
function releaseAllBut(/** @type {World} */ world, /** @type {Team} */ team, /** @type {string} */ keepId) {
  for (const id of team.playerIds.filter((x) => x !== keepId)) {
    const p = world.players[id];
    delete world.players[id];
    world.prospects.push({ ...p, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
  }
  team.playerIds = [keepId];
}

/**
 * Une fenêtre de mercato entre équipes IA. Les orgs passent de la plus riche à la plus pauvre et n'agissent
 * que sur déclencheur (recruitNeed) ; une équipe vend au plus un joueur par fenêtre.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{
 *   window: import("./transfers.js").TransferWindow, season: number, skipTeamIds?: string[],
 *   stats?: Record<string, { games: number, score: number }>, events?: PlayedEvent[]
 * }} ctx stats : notes de la saison ; events : Majors et Worlds joués depuis la fenêtre précédente
 * @param {import("../core/random.js").Rng} [rng]
 * @returns {AiTransfer[]}
 */
export function runAiMarket(world, budgets, { window, season, skipTeamIds = [], stats = {}, events = [] }, rng = Math.random) {
  const limit = AI_MARKET.maxPerWindow[window] ?? 0;
  /** @type {AiTransfer[]} */
  const done = [];
  if (!limit) return done;
  const closed = new Set(skipTeamIds); // ni achat ni vente
  const buyersOfWindow = new Set(); // acheteurs de la fenêtre : ils ne revendent pas
  const perRegion = /** @type {Record<string, number>} */ ({});
  let seq = 0;
  const nextId = () => `ai-${season}-${window}-${++seq}`;
  const buyers = world.teams.filter((t) => isOrg(t) && !closed.has(t.id)).sort((a, b) => (budgets[b.id] ?? 0) - (budgets[a.id] ?? 0));

  for (const buyer of buyers) {
    const need = recruitNeed(buyer, { players: world.players, stats, events });
    const style = styleOf(buyer);
    const club = clubOf(buyer);
    const rebuild = need.reason === "rebuild";
    if (!need.count || !style || closed.has(buyer.id)) continue;
    if (!rebuild && ((perRegion[buyer.region] ?? 0) >= limit || rng() >= style.buyChance)) continue;
    club.rebuild = null;

    // Contender qui rate un Major : parfois, c'est le coach qui saute.
    if (need.reason === "missedMajor" && buyer.coachId && rng() < RECRUIT_TRIGGERS.contenderCoachChance) {
      freeCoach(world, buyer);
      hireMissingCoaches(world, budgets, { season, onlyTeamIds: [buyer.id], force: true }, rng);
      fillRoster(world, buyer, nextId, rng);
      if (buyer.coachId) done.push({ kind: "coach", playerId: buyer.coachId, fromTeamId: buyer.id, toTeamId: buyer.id, fee: 0, total: 0, reason: need.reason });
      continue;
    }

    // Très gros sponsor : l'org garde son meilleur joueur, prend un coach, puis deux joueurs bien plus forts.
    if (rebuild) {
      const best = [...buyer.playerIds].sort((a, b) => ovrOf(world.players[b]) - ovrOf(world.players[a]))[0];
      releaseAllBut(world, buyer, best);
      freeCoach(world, buyer);
      hireMissingCoaches(world, budgets, { season, onlyTeamIds: [buyer.id], force: true }, rng);
    }

    for (let i = 0; i < need.count; i++) {
      // Le titulaire visé : celui qui décroche, sinon le plus faible (n'importe qui plus fort en reconstruction).
      const starters = lineupIds(buyer, world.players).map((id) => world.players[id]);
      const key = styleKeyOf(buyer);
      const target = need.reason === "weakLink" ? weakLinks(buyer, world.players, stats)[0] : null;
      const floor = rebuild ? 0 : recruitValue(target ?? starters.reduce((a, b) => (recruitValue(a, key) <= recruitValue(b, key) ? a : b)), key);
      const pick = bestTarget(world, buyer, budgets, new Set([...closed, ...buyersOfWindow]), floor);
      if (!pick) break;
      const { p, seller, price } = pick;
      budgets[buyer.id] -= price.total;
      if (isOrg(seller)) budgets[seller.id] = (budgets[seller.id] ?? 0) + price.total;
      seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
      buyer.playerIds.push(p.id);
      p.teamId = buyer.id;
      p.teamName = buyer.name;
      p.contract = { ...newContract(rng, p, buyer.id, true), salary: salaryIn(p, buyer.region), position: positionOf(p) };
      // Le vendeur complète son roster (prospect ou joueur libéré) ; il ne vend ni n'achète plus pendant la fenêtre.
      fillRoster(world, seller, nextId, rng);
      closed.add(seller.id);
      buyersOfWindow.add(buyer.id);
      perRegion[buyer.region] = (perRegion[buyer.region] ?? 0) + 1;
      done.push({
        kind: "player", playerId: p.id, fromTeamId: seller.id, toTeamId: buyer.id, fee: price.fee, total: price.total, reason: need.reason,
        ...(pick.abroad ? { international: true } : {}),
      });
    }
    // L'acheteur libère son joueur en trop, ou complète son roster après une reconstruction.
    releaseSurplus(world, buyer);
    fillRoster(world, buyer, nextId, rng);
    buyer.rating = teamRating(buyer, world.players);
  }
  return done;
}
