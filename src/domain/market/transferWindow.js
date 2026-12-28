// @ts-check
// Fenêtre de transferts : valeur des joueurs, offres de l'IA pour les joueurs de l'utilisateur, agents libres.
// Partie de domain/market/transfers.js (façade qui réexporte tout le mercato).
import { ovrOf, newContract, isOrg, proSalaryFor } from "../players/players.js";
import { AI_OFFERS, TRANSFER_LIST, LOANS, DEBT } from "../rules/economy.js";
import { pickByWeight } from "../../shared/random.js";
import { lineupIds, rosterTarget, teamRating, recordSigningFee } from "../clubs/lineup.js";
import { isOnLoan } from "./loans.js";
import { coachCandidates } from "../clubs/coaches.js";
import { positionOf } from "../players/positions.js";
import { markFirstClub } from "../players/personality.js";
import { isListed, listedPriceFactor, clearMood } from "../players/morale.js";
import { state } from "../../app/state.js";
import { teamDebtLevel, fireSaleFactor, debtRefusalBlocker } from "../economy/debt.js";
import { closePlayerTalks, isTaken, refreshCandidates, teamOf, transferFee } from "./marketShared.js";
import { paySellOn, clauseAmount } from "./dealTerms.js";
import { DEALS, SURPRISE } from "../rules/dealRules.js";
import { salaryIn } from "./aiMarket.js";
import { isGolden } from "../regions/goldenAges.js";
import { acceptsRegion } from "../regions/attractiveness.js";
import { isFarewell } from "../regions/goldenRetirement.js";
import { expiredContracts } from "./renewals.js";
import { loanRequestFor } from "./squadRoles.js";

/** @typedef {import("./transfers.js").Market} Market */
/** @typedef {import("./transfers.js").Offer} Offer */
/** @typedef {import("./transfers.js").Player} Player */
/** @typedef {import("./transfers.js").Rng} Rng */
/** @typedef {import("./transfers.js").Team} Team */
/** @typedef {import("./transfers.js").WindowContext} WindowContext */
/** @typedef {import("./transfers.js").World} World */
/** OVR du plus faible titulaire d'une équipe. */
const weakestStarter = (/** @type {Team} */ team, /** @type {World} */ world) =>
  Math.min(...lineupIds(team, world.players).map((id) => ovrOf(world.players[id])));

/** Salaire restant remboursé par l'acheteur, au plus au prix du marché : gonfler un salaire n'augmente pas le prix de revente. */
const salaryRefund = (/** @type {Player} */ p, /** @type {string} */ region) =>
  Math.round(Math.min(p.contract.salary, proSalaryFor(p, region)) * Math.max(0, p.contract.seasonsLeft));

/**
 * Chance qu'un joueur reçoive une offre pendant une fenêtre (plus forte s'il est sur la liste des transferts).
 * @returns {number}
 */
export function offerChance(/** @type {Player} */ p, /** @type {import("../economy/debt.js").DebtLevel} */ debt = "none") {
  // Club en dette : les vautours se jettent sur ses joueurs (chance minimale DEBT.offerChance).
  if (debt !== "none") return Math.max(DEBT.offerChance[debt], offerChance(p));
  const c = AI_OFFERS.baseChance + Math.max(0, ovrOf(p) - 80) * AI_OFFERS.perOvrAbove80 + (p.age <= 20 ? AI_OFFERS.youthBonus : 0);
  if (isListed(p)) return Math.min(TRANSFER_LIST.maxOfferChance, c * TRANSFER_LIST.offerBoost);
  return Math.min(AI_OFFERS.maxChance, c);
}

/**
 * Offres de l'IA pour les joueurs de l'utilisateur. Toutes les orgs du monde qui ont le budget
 * et pour qui le joueur est un vrai renfort peuvent enchérir.
 * @param {World} world
 * @param {WindowContext} ctx
 * @param {Rng} rng
 * @returns {Offer[]}
 */
export function generateOffers(world, ctx, rng) {
  if (ctx.window === "preseason" || ctx.window === "worlds") return [];
  const user = teamOf(world, ctx.userTeamId);
  /** @type {Offer[]} */
  const offers = [];
  const debt = teamDebtLevel(ctx.budgets, user.id);
  const max = debt === "none" ? AI_OFFERS.maxPerWindow : DEBT.maxOffers[debt];
  // Clause de départ : un club la paie, l'offre s'ajoute aux autres et ne se refuse pas.
  for (const playerId of user.playerIds) {
    const p = world.players[playerId];
    if (!(/** @type {any} */ (p?.contract)?.clause) || isFarewell(p) || p.contract.seasonsLeft <= 0 || rng() >= DEALS.clause.chance) continue;
    const fee = clauseAmount(p);
    const buyers = world.teams.filter((t) => t.id !== user.id && isOrg(t) && acceptsRegion(p, t.region) && (ctx.budgets[t.id] ?? 0) >= fee && ovrOf(p) - weakestStarter(t, world) >= AI_OFFERS.minUpgrade);
    if (buyers.length) offers.push({ id: `clause-${ctx.season}-${ctx.window}-${playerId}`, playerId, toTeamId: pickByWeight(rng, buyers, (t) => Math.sqrt(ctx.budgets[t.id] ?? 0)).id, fee, salaryLeft: 0, total: fee, status: "pending", clause: true });
  }
  const taken = new Set(offers.map((o) => o.playerId));
  for (const playerId of user.playerIds) {
    if (taken.has(playerId)) continue;
    if (offers.length >= max + taken.size) break;
    const offer = offerFor(world, ctx, world.players[playerId], `offer-${ctx.season}-${ctx.window}-${offers.length + 1}`, rng);
    if (offer) offers.push(offer);
  }
  return offers;
}

/**
 * Offre d'une équipe IA pour un joueur de l'utilisateur, ou null (tirage raté, contrat expiré, aucun acheteur).
 * @param {World} world
 * @param {Pick<WindowContext, "userTeamId" | "budgets">} ctx
 * @param {Player} p
 * @param {string} id
 * @param {Rng} rng
 * @returns {Offer | null}
 */
function offerFor(world, ctx, p, id, rng) {
  // Contrat expiré : le joueur n'est plus sous contrat, il n'y a rien à racheter (renouvellement d'abord).
  const user = teamOf(world, ctx.userTeamId);
  const debt = teamDebtLevel(ctx.budgets, user.id);
  if (!p || isOnLoan(p) || isFarewell(p) || p.contract.seasonsLeft <= 0 || rng() >= offerChance(p, debt)) return null;
  // Club en dette : pas de surenchère, l'acheteur paie l'indemnité soldée (au moins moitié prix).
  const [lo, hi] = debt === "none" ? AI_OFFERS.feeMarkup : [0, 0];
  const fee = Math.round(transferFee(p) * (1 + lo + rng() * (hi - lo)) * listedPriceFactor(p) * fireSaleFactor(debt));
  const left = salaryRefund(p, user.region);
  const total = fee + left;
  const canBuy = (/** @type {Team} */ t, /** @type {number} */ minUpgrade) =>
    t.id !== user.id && isOrg(t) && acceptsRegion(p, t.region) && (ctx.budgets[t.id] ?? 0) >= total && ovrOf(p) - weakestStarter(t, world) >= minUpgrade;
  let bidders = world.teams.filter((t) => canBuy(t, AI_OFFERS.minUpgrade));
  // En dette, une bonne affaire intéresse plus de monde : renfort à peine égal accepté.
  if (debt !== "none" && !bidders.length) bidders = world.teams.filter((t) => canBuy(t, DEBT.minUpgrade));
  if (!bidders.length) return null;
  // Les équipes les plus riches ont plus de chances de se positionner, celles de la région aussi.
  const bidder = pickByWeight(rng, bidders, (t) => Math.sqrt(ctx.budgets[t.id] ?? 0) * (t.region === user.region ? AI_OFFERS.homeRegionWeight : 1));
  return { id, playerId: p.id, toTeamId: bidder.id, fee, salaryLeft: left, total, status: "pending" };
}

/**
 * Joueur mis sur la liste des transferts pendant la fenêtre (onglet Roster) : les IA le regardent aussitôt,
 * une seule fois par fenêtre et par joueur (retirer puis remettre ne relance pas le tirage).
 * Mêmes règles que generateOffers : pas d'offre en pré-saison ni pendant les Worlds.
 * @param {World} world
 * @param {Market} market
 * @param {string} playerId
 * @param {Record<string, number>} budgets
 * @param {Rng} [rng]
 * @returns {Offer | null} l'offre reçue, ou null
 */
export function scoutListedPlayer(world, market, playerId, budgets, rng = Math.random) {
  if (market.window === "preseason" || market.window === "worlds") return null;
  const scouted = (market.scouted ??= []);
  if (scouted.includes(playerId) || market.offers.some((o) => o.playerId === playerId && o.status === "pending")) return null;
  scouted.push(playerId);
  const offer = offerFor(world, { userTeamId: market.userTeamId, budgets }, world.players[playerId], `offer-${market.season}-${market.window}-l${++market.seq}`, rng);
  if (offer) market.offers.push(offer);
  return offer;
}

/**
 * Offre surprise au moment de terminer son mercato : une chance par fenêtre, à la mi-saison et après les Worlds.
 * Ni pour un club en dette (il ne pourrait pas refuser), ni pour un joueur déjà visé pendant cette fenêtre.
 * @param {World} world
 * @param {Market} market
 * @param {Record<string, number>} budgets
 * @param {Rng} [rng]
 * @returns {Offer | null} l'offre ajoutée à la fenêtre, ou null
 */
export function surpriseOffer(world, market, budgets, rng = Math.random) {
  const user = teamOf(world, market.userTeamId);
  if (market.surprised || market.phase === 3 || market.window === "preseason" || market.window === "worlds" || !isOrg(user) || teamDebtLevel(budgets, user.id) !== "none") return null;
  market.surprised = true;
  if (rng() >= SURPRISE.chance) return null;
  const targets = user.playerIds.map((id) => world.players[id]).filter((p) => p && !isOnLoan(p) && !isFarewell(p) && p.contract.seasonsLeft > 0 && !(/** @type {any} */ (p).preContract) && !market.offers.some((o) => o.playerId === p.id));
  const p = targets[Math.floor(rng() * targets.length)];
  if (!p) return null;
  const [lo, hi] = SURPRISE.feeMarkup;
  const fee = Math.round(transferFee(p) * (1 + lo + rng() * (hi - lo)));
  const left = salaryRefund(p, user.region);
  const buyers = world.teams.filter((t) => t.id !== user.id && isOrg(t) && acceptsRegion(p, t.region) && (budgets[t.id] ?? 0) >= fee + left && ovrOf(p) - weakestStarter(t, world) >= AI_OFFERS.minUpgrade);
  if (!buyers.length) return null;
  /** @type {Offer} */
  const offer = { id: `surprise-${market.season}-${market.window}`, playerId: p.id, toTeamId: pickByWeight(rng, buyers, (t) => Math.sqrt(budgets[t.id] ?? 0)).id, fee, salaryLeft: left, total: fee + left, status: "pending" };
  market.offers.push(offer);
  return offer;
}

/**
 * Ouvre une fenêtre de transferts : offres reçues et, si besoin, recrues proposées.
 * @param {World} world
 * @param {WindowContext} ctx
 * @param {Rng} [rng]
 * @returns {Market}
 */
export function openTransferWindow(world, ctx, rng = Math.random) {
  /** @type {Market} */
  const market = {
    window: ctx.window, season: ctx.season, userTeamId: ctx.userTeamId,
    offers: generateOffers(world, ctx, rng), candidates: [], seq: 0, bids: [], coachCandidates: [], released: [],
    renewals: expiredContracts(world, ctx.userTeamId).map((playerId) => ({ playerId, status: "pending" })),
    worldsField: ctx.worldsField ?? [],
  };
  refreshCandidates(world, market, rng);
  const user = teamOf(world, ctx.userTeamId);
  market.loanOffers = user.playerIds.flatMap((id) => loanRequestFor(world, market, id, ctx.budgets) ?? []);
  if (!user.coachId) market.coachCandidates = coachCandidates(rng, user, ctx.budgets[user.id] ?? 0, () => `staff-${ctx.season}-${ctx.window}-${++market.seq}`, world);
  return market;
}

/**
 * Org IA qui dépasse son effectif : elle garde jusqu'à LOANS.aiReserveMax joueurs en réserve (qu'elle peut prêter),
 * puis libère le plus faible hors titulaires. Un joueur prêté chez elle ne compte pas et n'est jamais libéré.
 */
export function releaseSurplus(/** @type {World} */ world, /** @type {Team} */ team) {
  const own = () => team.playerIds.filter((id) => !isOnLoan(world.players[id]));
  const keep = rosterTarget(team) + (isOrg(team) ? LOANS.aiReserveMax : 0);
  const season = state.career?.season ?? 0;
  while (own().length > keep) {
    const starters = new Set(lineupIds(team, world.players));
    const out = own().filter((id) => !starters.has(id))
      .sort((a, b) => Number(isGolden(world.players[a], season)) - Number(isGolden(world.players[b], season)) || ovrOf(world.players[a]) - ovrOf(world.players[b]))[0];
    if (!out) break;
    const p = world.players[out];
    team.playerIds = team.playerIds.filter((id) => id !== out);
    delete world.players[out];
    world.prospects.push({ ...p, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
  }
}

/**
 * Accepte une offre : le joueur part, l'acheteur paie indemnité + salaire restant.
 * Offre devenue impossible (joueur déjà parti, acheteur qui a dépensé son budget ailleurs) : elle tombe, rien ne bouge.
 * @param {World} world
 * @param {Market} market
 * @param {string} offerId
 * @param {Record<string, number>} budgets
 * @param {Rng} [rng]
 * @returns {{ error: string } | null}
 */
export function acceptOffer(world, market, offerId, budgets, rng = Math.random) {
  const offer = market.offers.find((o) => o.id === offerId && o.status === "pending");
  if (!offer) return null;
  const seller = teamOf(world, market.userTeamId);
  const buyer = teamOf(world, offer.toTeamId);
  const p = world.players[offer.playerId];
  if (!p || !seller.playerIds.includes(p.id)) {
    offer.status = "refused";
    return { error: "This player has already left your team: the offer is void." };
  }
  if ((budgets[buyer.id] ?? 0) < offer.total) {
    offer.status = "refused";
    return { error: "This club no longer has the budget: it withdraws its offer." };
  }

  budgets[buyer.id] -= offer.total;
  budgets[seller.id] += offer.total;
  paySellOn(p, offer.fee, seller.id, budgets);
  seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
  buyer.playerIds.push(p.id);
  p.teamId = buyer.id;
  p.teamName = buyer.name;
  p.contract = { ...newContract(rng, p, buyer.id, isOrg(buyer)), position: positionOf(p) };
  if (buyer.region !== seller.region) p.contract.salary = salaryIn(p, buyer.region); // à l'étranger : au moins le barème du club
  recordSigningFee(p, buyer.id, offer.fee);
  clearMood(p);
  releaseSurplus(world, buyer);
  offer.status = "accepted";
  closePlayerTalks(market, p.id);

  seller.rating = teamRating(seller, world.players);
  buyer.rating = teamRating(buyer, world.players);
  refreshCandidates(world, market, rng);
  return null;
}

/**
 * Refuse une offre : rien ne bouge. Club en dette : le conseil interdit de refuser (DEBT.canRefuse).
 * @param {Market} market
 * @param {string} offerId
 * @param {Record<string, number>} [budgets]
 * @returns {{ error: string } | null}
 */
export function refuseOffer(market, offerId, budgets = state.career?.budgets ?? {}) {
  const offer = market.offers.find((o) => o.id === offerId && o.status === "pending");
  if (!offer) return null;
  if (offer.clause) return { error: "His release clause has been paid: you cannot refuse." };
  const blocker = debtRefusalBlocker(teamDebtLevel(budgets, market.userTeamId));
  if (blocker) return { error: blocker };
  offer.status = "refused";
  return null;
}

/** Vrai si l'utilisateur ne peut pas refuser les offres reçues (club en dette). */
export const mustAcceptOffers = (/** @type {Market} */ market, /** @type {Record<string, number>} */ budgets = state.career?.budgets ?? {}) =>
  debtRefusalBlocker(teamDebtLevel(budgets, market.userTeamId)) !== null;

/**
 * Signe une des recrues proposées dans l'équipe de l'utilisateur.
 * @param {World} world
 * @param {Market} market
 * @param {string} candidateId
 * @param {Rng} [rng]
 */
export function signCandidate(world, market, candidateId, rng = Math.random) {
  const team = teamOf(world, market.userTeamId);
  const pick = market.candidates.find((c) => c.id === candidateId);
  if (!pick || team.playerIds.length >= rosterTarget(team)) return;
  if (isTaken(world, market, pick.id)) return refreshCandidates(world, market, rng);
  world.prospects = world.prospects.filter((p) => p.id !== pick.id);
  world.players[pick.id] = { ...pick, teamId: team.id, teamName: team.name };
  markFirstClub(world.players[pick.id], team.id, rng); // premier contrat pro d'un jeune : club formateur
  team.playerIds.push(pick.id);
  team.rating = teamRating(team, world.players);
  market.candidates = [];
  refreshCandidates(world, market, rng);
}

/** Offres encore sans réponse. */
export const pendingOffers = (/** @type {Market | null | undefined} */ market) => market?.offers.filter((o) => o.status === "pending") ?? [];

/** Contrats à renouveler encore sans réponse. */
export const pendingRenewals = (/** @type {Market | null | undefined} */ market) => market?.renewals?.filter((r) => r.status === "pending") ?? [];

/**
 * Vrai tant que l'utilisateur doit répondre à une offre, renouveler ou laisser partir un joueur, ou compléter son roster.
 * La fenêtre des Worlds ne bloque jamais : la fenêtre d'après-Worlds suit aussitôt.
 */
export const marketIsBlocking = (/** @type {{ market?: Market | null } | null | undefined} */ career) => {
  const market = career?.market;
  if (!market || market.window === "worlds") return false;
  return pendingOffers(market).length > 0 || pendingRenewals(market).length > 0 || market.candidates.length > 0;
};
