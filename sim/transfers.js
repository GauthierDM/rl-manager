// @ts-check
// Fenêtres de transferts (docs/design.md, sections 3 et 7).
// L'équipe de l'utilisateur n'est jamais modifiée automatiquement : les offres de l'IA
// pour ses joueurs lui sont présentées, et c'est lui qui complète son roster.
// Pendant une fenêtre, l'utilisateur peut aussi faire des offres aux autres équipes,
// signer des agents libres, libérer un joueur et recruter un coach.
import { ovrOf, newContract, regionLevel, isOrg, salaryFor } from "../data/players.js";
import { PRO_MIN_AGE, PROSPECT_READY_GAP, ROSTER, CONTRACT_TALKS, RELEASE, POSITIONS, TRIO_PITCH, SQUAD_ROLES } from "../data/playerRules.js";
import { TRANSFER_FEE_TIERS, TRANSFER_FEE_CAP, TRANSFER_YOUTH_AGE, AI_OFFERS, SIGNING_CHOICES, USER_BIDS, COACH_HIRING, TRANSFER_LIST, LOANS, DEBT } from "../data/economy.js";
import { randInt } from "../core/random.js";
import { lineupIds, rosterTarget, teamRating, squadOf, recordSigningFee } from "./lineup.js";
import { isOnLoan, loanRefusal, startLoan } from "./loans.js";
import { createReplacement } from "./regens.js";
import { fillRoster } from "./offseason.js";
import { coachCandidates, installCoach, freeCoach, coachSalary, teamOfCoach } from "./coaches.js";
import { coachingOf } from "./coach.js";
import { positionOf, assignedPosition } from "./positions.js";
import { talksFactor, renewalFactor, pitchModifier, markFirstClub } from "./personality.js";
import { lastGoalResults } from "./objectives.js";
import { isListed, listedPriceFactor, clearMood } from "./morale.js";
import { state } from "../core/state.js";
import { teamDebtLevel, fireSaleFactor, debtRenewalBlocker, debtRefusalBlocker } from "./debt.js";

/** @typedef {import("../data/players.js").Player} Player */
/** @typedef {import("./offseason.js").World} World */
/** @typedef {import("./offseason.js").Team} Team */
/** @typedef {import("../core/random.js").Rng} Rng */
/**
 * @typedef {"preseason" | "midSeason" | "worlds" | "postWorlds"} TransferWindow
 * worlds : ouverte pendant les Worlds pour une équipe non qualifiée (sans offre de l'IA ; les équipes
 * qui jouent les Worlds ne vendent pas, et un joueur en fin de contrat d'une équipe non qualifiée part gratuitement).
 */
/**
 * @typedef {{
 *   id: string, playerId: string, toTeamId: string,
 *   fee: number, salaryLeft: number, total: number,
 *   status: "pending" | "accepted" | "refused"
 * }} Offer
 * @typedef {{ seasons: number, salary: number, position?: string, bench?: boolean }} Terms contrat proposé au joueur ou au coach ;
 *   bench : clause Remplaçant (il ne joue que si un titulaire est blessé, salaire réduit)
 * @typedef {{
 *   id: string, kind: "player" | "coach", playerId: string, fromTeamId: string | null, fee: number, asking: number,
 *   status: "pitch" | "agreed" | "refused" | "countered" | "signed" | "walkedAway" | "stays", demand?: number
 * }} Bid offre de l'utilisateur pour un joueur ou un coach d'une autre équipe (ou libre).
 *   pitch : joueur d'un trio sans org, à convaincre de quitter son projet avant le contrat ; stays : il reste avec son trio.
 *   countered : le club veut le prix demandé ; agreed : le club est d'accord, reste le contrat avec le joueur
 *   (demand = sa contre-proposition de salaire) ; signed : transfert fait ; walkedAway : le joueur a refusé.
 * @typedef {{ id: string, playerId: string, hostId: string, status: "pending" | "accepted" | "refused" }} LoanOffer
 *   demande de prêt d'un club pour un joueur que l'utilisateur a mis sur la liste des prêts (p.loanListed)
 * @typedef {{ playerId: string, status: "pending" | "renewed" | "left", demand?: number }} Renewal
 *   contrat expiré d'un joueur (ou du coach) de l'utilisateur : à renouveler ou à laisser partir
 * @typedef {{
 *   window: TransferWindow, season: number, userTeamId: string,
 *   offers: Offer[], candidates: Player[], seq: number,
 *   bids?: Bid[], coachCandidates?: Player[], released?: string[],
 *   renewals?: Renewal[], worldsField?: string[], aiTransfers?: import("./aiMarket.js").AiTransfer[],
 *   phase?: 2 | 3, losses?: string[], loanOffers?: LoanOffer[], scouted?: string[]
 * }} Market phase : 2 pendant le mercato de l'utilisateur, 3 une fois que les IA ont réagi (fenêtre close) ;
 *   losses : équipes IA qui ont perdu un joueur pendant la fenêtre (elles réagissent en phase 3) ;
 *   scouted : joueurs listés pendant la fenêtre déjà regardés par les IA (scoutListedPlayer)
 * @typedef {{
 *   window: TransferWindow, season: number, userTeamId: string, budgets: Record<string, number>, worldsField?: string[]
 * }} WindowContext
 */

/** Valeur marchande d'un joueur. */
export const playerValue = (/** @type {Player} */ p) =>
  p.age <= TRANSFER_YOUTH_AGE ? (ovrOf(p) + p.potential) / 2 : ovrOf(p);

/** Indemnité de base selon la valeur. */
export const transferFee = (/** @type {Player} */ p) =>
  Math.min(TRANSFER_FEE_CAP, TRANSFER_FEE_TIERS.find((t) => playerValue(p) >= t.minValue)?.fee ?? 0);

/** Salaire restant du contrat, payé par l'acheteur. */
export const salaryLeft = (/** @type {Player} */ p) => p.contract.salary * Math.max(0, p.contract.seasonsLeft);

const teamOf = (/** @type {World} */ world, /** @type {string} */ id) => {
  const team = world.teams.find((t) => t.id === id);
  if (!team) throw new Error(`Unknown team ${id}`);
  return team;
};

/** OVR du plus faible titulaire d'une équipe. */
const weakestStarter = (/** @type {Team} */ team, /** @type {World} */ world) =>
  Math.min(...lineupIds(team, world.players).map((id) => ovrOf(world.players[id])));

/** Chance qu'un joueur reçoive une offre pendant une fenêtre (plus forte s'il est sur la liste des transferts). */
export function offerChance(/** @type {Player} */ p, /** @type {import("./debt.js").DebtLevel} */ debt = "none") {
  // Club en dette : les vautours se jettent sur ses joueurs (chance minimale DEBT.offerChance).
  if (debt !== "none") return Math.max(DEBT.offerChance[debt], offerChance(p));
  const c = AI_OFFERS.baseChance + Math.max(0, ovrOf(p) - 80) * AI_OFFERS.perOvrAbove80 + (p.age <= 20 ? AI_OFFERS.youthBonus : 0);
  if (isListed(p)) return Math.min(TRANSFER_LIST.maxOfferChance, c * TRANSFER_LIST.offerBoost);
  return Math.min(AI_OFFERS.maxChance, c);
}

/**
 * Offres de l'IA pour les joueurs de l'utilisateur. Seules les équipes de la même région
 * qui ont le budget et pour qui le joueur est un vrai renfort enchérissent.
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
  for (const playerId of user.playerIds) {
    if (offers.length >= max) break;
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
  if (!p || isOnLoan(p) || p.contract.seasonsLeft <= 0 || rng() >= offerChance(p, debt)) return null;
  // Club en dette : pas de surenchère, l'acheteur paie l'indemnité soldée (au moins moitié prix).
  const [lo, hi] = debt === "none" ? AI_OFFERS.feeMarkup : [0, 0];
  const fee = Math.round(transferFee(p) * (1 + lo + rng() * (hi - lo)) * listedPriceFactor(p) * fireSaleFactor(debt));
  const total = fee + salaryLeft(p);
  const canBuy = (/** @type {Team} */ t, /** @type {number} */ minUpgrade) =>
    t.id !== user.id && isOrg(t) && (ctx.budgets[t.id] ?? 0) >= total && ovrOf(p) - weakestStarter(t, world) >= minUpgrade;
  let bidders = world.teams.filter((t) => t.region === user.region && canBuy(t, AI_OFFERS.minUpgrade));
  // En dette, une bonne affaire intéresse tout le monde : renfort à peine égal accepté, puis acheteurs de toute région.
  if (debt !== "none" && !bidders.length) bidders = world.teams.filter((t) => t.region === user.region && canBuy(t, DEBT.minUpgrade));
  if (debt !== "none" && !bidders.length) bidders = world.teams.filter((t) => canBuy(t, DEBT.minUpgrade));
  if (!bidders.length) return null;
  // Les équipes les plus riches ont plus de chances de se positionner.
  const bidder = bidders.sort((a, b) => (ctx.budgets[b.id] ?? 0) - (ctx.budgets[a.id] ?? 0))[randInt(rng, 0, Math.min(2, bidders.length - 1))];
  return { id, playerId: p.id, toTeamId: bidder.id, fee, salaryLeft: salaryLeft(p), total, status: "pending" };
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
 * Recrues proposées à l'utilisateur pour compléter son roster :
 * les meilleurs prospects prêts de sa région, complétés par des joueurs semi-pros générés.
 * @param {World} world
 * @param {Market} market
 * @param {Rng} rng
 */
function refreshCandidates(world, market, rng) {
  const team = teamOf(world, market.userTeamId);
  if (team.playerIds.length >= rosterTarget(team)) {
    market.candidates = [];
    return;
  }
  if (market.candidates.length) return;
  const ready = world.prospects
    .filter((p) => p.region === team.region && p.age >= PRO_MIN_AGE && ovrOf(p) >= regionLevel(team.region) - PROSPECT_READY_GAP)
    .sort((a, b) => ovrOf(b) - ovrOf(a))
    .slice(0, SIGNING_CHOICES);
  const generated = Array.from({ length: SIGNING_CHOICES - ready.length }, () =>
    createReplacement(rng, `rec-${market.season}-${market.window}-${++market.seq}`, team.region)
  );
  market.candidates = [...ready, ...generated].map((p) => ({ ...p, stats: { ...p.stats }, contract: newContract(rng, p, team.id, isOrg(team)) }));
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
  while (own().length > keep) {
    const starters = new Set(lineupIds(team, world.players));
    const out = own().filter((id) => !starters.has(id)).sort((a, b) => ovrOf(world.players[a]) - ovrOf(world.players[b]))[0];
    if (!out) break;
    const p = world.players[out];
    team.playerIds = team.playerIds.filter((id) => id !== out);
    delete world.players[out];
    world.prospects.push({ ...p, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
  }
}

/**
 * Accepte une offre : le joueur part, l'acheteur paie indemnité + salaire restant.
 * @param {World} world
 * @param {Market} market
 * @param {string} offerId
 * @param {Record<string, number>} budgets
 * @param {Rng} [rng]
 */
export function acceptOffer(world, market, offerId, budgets, rng = Math.random) {
  const offer = market.offers.find((o) => o.id === offerId && o.status === "pending");
  if (!offer) return;
  const seller = teamOf(world, market.userTeamId);
  const buyer = teamOf(world, offer.toTeamId);
  const p = world.players[offer.playerId];

  budgets[buyer.id] -= offer.total;
  budgets[seller.id] += offer.total;
  seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
  buyer.playerIds.push(p.id);
  p.teamId = buyer.id;
  p.teamName = buyer.name;
  p.contract = { ...newContract(rng, p, buyer.id, isOrg(buyer)), position: positionOf(p) };
  recordSigningFee(p, buyer.id, offer.fee);
  clearMood(p);
  releaseSurplus(world, buyer);
  offer.status = "accepted";
  dropLoanRequests(market, p.id);

  seller.rating = teamRating(seller, world.players);
  buyer.rating = teamRating(buyer, world.players);
  refreshCandidates(world, market, rng);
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

// ---------- Offres de l'utilisateur (étape 4 du mercato) ----------

const teamOfPlayer = (/** @type {World} */ world, /** @type {Player} */ p) =>
  world.teams.find((t) => t.playerIds.includes(p.id) || t.coachId === p.id) ?? null;

const isCoach = (/** @type {Player} */ p) => p.role === "coach";

/** Trio sans org dont le joueur fait partie (il a monté le projet avec ses coéquipiers), ou null. */
const trioOf = (/** @type {World} */ world, /** @type {Player} */ p) => {
  const team = teamOfPlayer(world, p);
  return team && !isOrg(team) && !isCoach(p) ? team : null;
};

/** Meilleur joueur du trio : celui qui porte le projet. */
const leadsTrio = (/** @type {World} */ world, /** @type {Team} */ trio, /** @type {Player} */ p) => lineupIds(trio, world.players)[0] === p.id;

/**
 * Chance de convaincre un joueur d'un trio sans org de quitter son projet pour rejoindre l'équipe de l'utilisateur.
 * @param {World} world
 * @param {Player} p
 * @param {Team} team équipe qui recrute
 */
export function pitchChance(world, p, team) {
  const trio = trioOf(world, p);
  if (!trio) return 1;
  const P = TRIO_PITCH;
  const gap = teamRating(team, world.players) - teamRating(trio, world.players);
  // Personnalité : un fidèle est plus dur à convaincre, un chasseur de trophées suit l'équipe la plus forte.
  const chance = P.base + P.perRatingPoint * gap - (leadsTrio(world, trio, p) ? P.leaderMalus : 0) + pitchModifier(p, gap);
  return Math.min(P.max, Math.max(P.min, chance));
}

/**
 * Prix demandé par le club vendeur (le buyout) : indemnité de base, majorée pour un titulaire et pour la star
 * de l'équipe (pour un coach : selon sa note de coaching), plus le salaire restant. Un agent libre, un coach libre
 * ou un joueur d'une équipe sans organisation ne coûte rien : il n'y a pas de contrat à racheter.
 * @param {World} world
 * @param {Player} p
 * Un club vendeur en dette brade ses joueurs (indemnité × DEBT.fireSale, au moins moitié prix).
 * @param {Market | null} [market] fenêtre en cours (règle de fin de contrat pendant les Worlds)
 * @param {Record<string, number>} [budgets] budgets des équipes (dette du vendeur)
 * @returns {{ fee: number, salaryLeft: number, total: number }}
 */
export function askingPrice(world, p, market = null, budgets = state.career?.budgets ?? {}) {
  const seller = teamOfPlayer(world, p);
  if (!seller || !isOrg(seller)) return { fee: 0, salaryLeft: 0, total: 0 };
  // Pendant les Worlds, un joueur en fin de contrat d'une équipe non qualifiée part gratuitement.
  if (market?.window === "worlds" && p.contract.seasonsLeft <= 1 && !market.worldsField?.includes(seller.id)) return { fee: 0, salaryLeft: 0, total: 0 };
  const left = salaryLeft(p);
  const sale = fireSaleFactor(teamDebtLevel(budgets, seller.id));
  if (isCoach(p)) {
    const fee = Math.round((COACH_HIRING.buyoutByCoaching.find((t) => coachingOf(p) >= t.minCoaching)?.fee ?? 0) * sale);
    return { fee, salaryLeft: left, total: fee + left };
  }
  const starters = lineupIds(seller, world.players);
  const isStarter = starters.includes(p.id);
  const isBest = starters[0] === p.id;
  // Joueur sur la liste des transferts : son club le cède moins cher.
  const fee = Math.round(transferFee(p) * (1 + (isStarter ? USER_BIDS.starterMarkup : 0) + (isBest ? USER_BIDS.bestPlayerMarkup : 0)) * listedPriceFactor(p) * sale);
  return { fee, salaryLeft: left, total: fee + left };
}

/**
 * Cibles de l'utilisateur : joueurs des autres équipes et agents libres prêts, ou coachs (en poste ailleurs ou libres).
 * @param {World} world
 * @param {Market} market
 * @param {{ region?: string, query?: string, kind?: "player" | "coach", position?: string, listed?: boolean }} filter position : poste préféré (vide = tous) ;
 *   listed : seulement les joueurs sur la liste des transferts
 * @param {Record<string, number>} [budgets] budgets des équipes (vendeur en dette : prix soldé)
 * @returns {{ player: Player, team: Team | null, price: ReturnType<typeof askingPrice> }[]}
 */
export function searchTargets(world, market, { region = "", query = "", kind = "player", position = "", listed = false } = {}, budgets = state.career?.budgets ?? {}) {
  const q = query.trim().toLowerCase();
  // Pendant les Worlds, les équipes qualifiées jouent : elles ne vendent pas.
  const others = world.teams.filter((t) => t.id !== market.userTeamId && !(market.window === "worlds" && market.worldsField?.includes(t.id)));
  const pool =
    kind === "coach"
      ? [...others.filter((t) => t.coachId && world.players[t.coachId]).map((t) => world.players[/** @type {string} */ (t.coachId)]), ...(world.coachPool ?? [])]
      : [
          // Un joueur prêté appartient à un autre club : on ne l'achète pas à son hôte.
          ...others.flatMap((t) => t.playerIds.map((id) => world.players[id])).filter((p) => !isOnLoan(p)),
          ...world.prospects.filter((p) => p.age >= PRO_MIN_AGE && ovrOf(p) >= regionLevel(p.region) - USER_BIDS.freeAgentMinOvrGap),
        ];
  const score = (/** @type {Player} */ p) => (kind === "coach" ? coachingOf(p) : ovrOf(p));
  return pool
    .filter((p) => (!region || p.region === region) && (!q || p.name.toLowerCase().includes(q) || (p.teamName ?? "").toLowerCase().includes(q)))
    // Poste préféré (joueurs seulement) : filtré avant la limite de résultats.
    .filter((p) => kind === "coach" || !position || positionOf(p) === position)
    .filter((p) => kind === "coach" || !listed || isListed(p))
    .sort((a, b) => score(b) - score(a))
    .slice(0, USER_BIDS.maxSearchResults)
    .map((player) => ({ player, team: teamOfPlayer(world, player), price: askingPrice(world, player, market, budgets) }));
}

/** Raison pour laquelle l'utilisateur ne peut pas recruter, ou null. */
export function bidBlocker(/** @type {World} */ world, /** @type {Market} */ market, /** @type {number} */ total, /** @type {Record<string, number>} */ budgets, kind = "player") {
  const user = teamOf(world, market.userTeamId);
  // Effectif illimité : les joueurs en plus des 3 titulaires et du remplaçant vont en réserve.
  if (kind === "coach" && user.coachId) return "You already have a coach: release your coach first.";
  if ((budgets[user.id] ?? 0) < total) return "Not enough budget.";
  return null;
}

// Verrou d'âge (Gauthier, 30/11/2026) : un prospect de moins de 13 ans ne peut pas signer en pro, même par son id ;
// seule une académie peut le recruter (contrat d'attente, sim/academy.js).
const findTarget = (/** @type {World} */ world, /** @type {string} */ id) =>
  world.players[id] ?? world.prospects.find((p) => p.id === id && p.age >= PRO_MIN_AGE) ?? world.coachPool?.find((c) => c.id === id) ?? null;

/**
 * Salaire annuel demandé par le joueur (ou le coach) pour ces conditions.
 * Base = salaire de son niveau ; il veut plus pour jouer hors de son poste, pour rejoindre une équipe
 * nettement plus faible que la sienne, pour 1 seule saison passé 24 ans, pour 3 saisons s'il est un jeune à fort potentiel,
 * ou pour quitter le trio sans org qu'il a monté.
 * @param {World} world
 * @param {Player} p
 * @param {Team} team équipe qui recrute
 * @param {Terms} terms
 */
export function contractDemand(world, p, team, terms) {
  if (!isOrg(team)) return 0; // équipe sans org : pas de salaire, le joueur vient pour les cash prizes
  const T = CONTRACT_TALKS;
  const current = teamOfPlayer(world, p);
  const weaker = current && teamRating(current, world.players) - teamRating(team, world.players) >= T.weakerTeamGap;
  if (isCoach(p)) return Math.round(coachSalary(coachingOf(p)) * (weaker ? T.weakerTeamFactor : 1));
  let demand = salaryFor(ovrOf(p), p.region);
  if (terms.position && terms.position !== positionOf(p)) demand *= T.wrongPositionFactor;
  if (terms.bench) demand *= T.benchFactor;
  if (weaker) demand *= T.weakerTeamFactor;
  // Personnalité (sim/personality.js) : l'argent, la fidélité à son club, l'envie de gagner.
  const ratingGap = current ? teamRating(team, world.players) - teamRating(current, world.players) : 0;
  demand *= talksFactor(p, { fromTeamId: current?.id ?? null, weaker: Boolean(weaker), ratingGap });
  if (p.age >= T.veteranAge && terms.seasons === 1) demand *= T.shortDealFactor;
  if (p.age <= T.prospectAge && p.potential - ovrOf(p) >= T.prospectGap && terms.seasons === 3) demand *= T.longDealFactor;
  // Joueur d'un trio sans org : il lâche son projet et ses coéquipiers, il veut plus (encore plus s'il le porte).
  const trio = trioOf(world, p);
  if (trio) demand *= T.leaveTrioFactor * (leadsTrio(world, trio, p) ? T.trioLeaderFactor : 1);
  return Math.round(demand);
}

/**
 * Offre de l'utilisateur au club vendeur (le buyout). Le club accepte au prix demandé ou plus,
 * fait une contre-proposition au prix demandé entre 75 % et 100 %, et refuse en dessous
 * (il ne rediscute plus de ce joueur pendant la fenêtre). Club d'accord : place au contrat avec le joueur (offerContract).
 * @param {World} world
 * @param {Market} market
 * @param {string} playerId joueur ou coach
 * @param {number} fee indemnité proposée ($K), hors salaire restant
 * @param {Record<string, number>} budgets
 * @returns {Bid | { error: string }}
 */
export function placeBid(world, market, playerId, fee, budgets) {
  const p = findTarget(world, playerId);
  if (!p || p.teamId === market.userTeamId) return { error: "Unknown player." };
  market.bids ??= [];
  const previous = market.bids.find((b) => b.playerId === playerId && b.status !== "countered");
  if (previous?.status === "refused") return { error: "This club no longer answers your offers for this player." };
  if (previous?.status === "walkedAway") return { error: `${p.name} does not want to talk to you again during this window.` };
  if (previous?.status === "agreed") return { error: "The club already accepted: agree a contract with the player." };
  if (previous?.status === "stays") return { error: `${p.name} stays with his teammates for this window.` };
  if (previous?.status === "pitch") return { error: `Convince ${p.name} to leave his teammates first.` };
  const kind = isCoach(p) ? "coach" : "player";
  if (market.window === "worlds" && p.teamId && market.worldsField?.includes(p.teamId)) return { error: "This team is playing the Worlds: wait for the next window." };
  const price = askingPrice(world, p, market, budgets);
  const offered = Math.max(0, Math.round(fee));
  const blocker = bidBlocker(world, market, offered + price.salaryLeft, budgets, kind);
  if (blocker) return { error: blocker };
  /** @type {Bid} */
  const bid = { id: `bid-${market.season}-${market.window}-${++market.seq}`, kind, playerId, fromTeamId: p.teamId, fee: offered, asking: price.fee, status: "refused" };
  if (offered >= price.fee) bid.status = trioOf(world, p) ? "pitch" : "agreed";
  else if (offered >= price.fee * USER_BIDS.counterFrom) bid.status = "countered";
  market.bids = market.bids.filter((b) => b.playerId !== playerId || b.status === "signed");
  market.bids.push(bid);
  return bid;
}

/**
 * Présente le projet à un joueur d'un trio sans org (une seule tentative par fenêtre) :
 * convaincu, on passe au contrat ; sinon il reste avec ses coéquipiers jusqu'à la prochaine fenêtre.
 * @param {World} world
 * @param {Market} market
 * @param {string} bidId
 * @param {Rng} [rng]
 * @returns {{ status: "agreed" | "stays", chance: number } | { error: string }}
 */
export function pitchProject(world, market, bidId, rng = Math.random) {
  const bid = market.bids?.find((b) => b.id === bidId && b.status === "pitch");
  const p = bid && findTarget(world, bid.playerId);
  if (!bid || !p) return { error: "Nobody to convince." };
  const chance = pitchChance(world, p, teamOf(world, market.userTeamId));
  bid.status = rng() < chance ? "agreed" : "stays";
  return { status: bid.status, chance };
}

/** Accepte la contre-proposition du club (prix demandé). */
export function acceptCounter(/** @type {World} */ world, /** @type {Market} */ market, /** @type {string} */ bidId, /** @type {Record<string, number>} */ budgets) {
  const bid = market.bids?.find((b) => b.id === bidId && b.status === "countered");
  if (!bid) return { error: "No counter-offer to accept." };
  return placeBid(world, market, bid.playerId, bid.asking, budgets);
}

/**
 * Contrat proposé au joueur (ou au coach) une fois le club d'accord : durée, salaire annuel, poste.
 * Il signe si le salaire couvre sa demande, fait une contre-proposition à partir de 85 % de sa demande,
 * répond « trop bas » entre 70 et 85 %, et met fin aux discussions en dessous. La signature paie le buyout au club et fait le transfert.
 * @param {World} world
 * @param {Market} market
 * @param {string} bidId
 * @param {Terms} terms
 * @param {Record<string, number>} budgets
 * @param {Rng} [rng]
 * @returns {{ status: "signed" | "countered" | "tooLow" | "walkedAway" | "refusesBench", demand: number } | { error: string }}
 *   refusesBench : il serait titulaire chez toi, il refuse la clause Remplaçant (rien n'est rompu, propose sans la clause)
 */
export function offerContract(world, market, bidId, terms, budgets, rng = Math.random) {
  const bid = market.bids?.find((b) => b.id === bidId && b.status === "agreed");
  const p = bid && findTarget(world, bid.playerId);
  if (!bid || !p) return { error: "No contract to discuss." };
  const user = teamOf(world, market.userTeamId);
  const seasons = CONTRACT_TALKS.seasons.includes(terms.seasons) ? terms.seasons : CONTRACT_TALKS.seasons[0];
  const position = bid.kind === "player" && POSITIONS.list.includes(terms.position ?? "") ? terms.position : positionOf(p);
  const bench = bid.kind === "player" && Boolean(terms.bench);
  const clean = { seasons, salary: isOrg(user) ? Math.max(0, Math.round(terms.salary)) : 0, position, bench };
  if (bench && wouldStart(world, user, p)) return { status: "refusesBench", demand: 0 };
  const total = bid.fee + askingPrice(world, p, market, budgets).salaryLeft;
  const blocker = bidBlocker(world, market, total, budgets, bid.kind);
  if (blocker) return { error: blocker };
  // Marge salariale : après le buyout, le budget doit encore couvrir une saison du salaire proposé.
  if ((budgets[user.id] ?? 0) - total < clean.salary) return { error: "Not enough salary room." };
  const demand = contractDemand(world, p, user, clean);
  if (clean.salary >= demand) {
    bid.status = "signed";
    if (bid.kind === "coach") completeCoachTransfer(world, market, p, total, clean, budgets, rng);
    else completeTransfer(world, market, p, total, clean, budgets, rng);
    return { status: "signed", demand };
  }
  if (clean.salary >= demand * CONTRACT_TALKS.counterFrom) {
    bid.demand = demand;
    return { status: "countered", demand };
  }
  if (clean.salary >= demand * CONTRACT_TALKS.walkAwayBelow) return { status: "tooLow", demand };
  bid.status = "walkedAway";
  return { status: "walkedAway", demand };
}

/** Fait venir le joueur chez l'utilisateur avec le contrat signé ; le vendeur IA complète son roster. */
function completeTransfer(
  /** @type {World} */ world, /** @type {Market} */ market, /** @type {Player} */ p, /** @type {number} */ total,
  /** @type {Terms} */ terms, /** @type {Record<string, number>} */ budgets, /** @type {Rng} */ rng
) {
  const user = teamOf(world, market.userTeamId);
  const seller = teamOfPlayer(world, p);
  const fee = seller ? Math.max(0, total - askingPrice(world, p, market, budgets).salaryLeft) : 0; // indemnité, hors salaire restant
  budgets[user.id] -= total;
  if (seller) {
    budgets[seller.id] = (budgets[seller.id] ?? 0) + total;
    seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
    fillRoster(world, seller, () => `rec-${market.season}-${market.window}-${++market.seq}`, rng);
    (market.losses ??= []).push(seller.id); // phase 3 : le vendeur cherchera un vrai remplaçant
  } else {
    world.prospects = world.prospects.filter((x) => x.id !== p.id);
  }
  world.players[p.id] = {
    ...p, teamId: user.id, teamName: user.name,
    contract: { teamId: user.id, salary: terms.salary, seasonsLeft: terms.seasons, position: terms.position, ...(terms.bench ? { role: "bench", benchClause: true } : {}) },
  };
  clearMood(world.players[p.id]); // nouveau club : plus de liste ni de demande de départ
  recordSigningFee(world.players[p.id], user.id, fee);
  if (!seller) markFirstClub(world.players[p.id], user.id, rng); // jeune agent libre : ton équipe devient son club formateur
  user.playerIds.push(p.id);
  user.rating = teamRating(user, world.players);
  refreshCandidates(world, market, rng);
}

/** Fait venir le coach chez l'utilisateur. */
function completeCoachTransfer(
  /** @type {World} */ world, /** @type {Market} */ market, /** @type {Player} */ coach, /** @type {number} */ total,
  /** @type {Terms} */ terms, /** @type {Record<string, number>} */ budgets, /** @type {Rng} */ rng
) {
  const user = teamOf(world, market.userTeamId);
  const seller = teamOfPlayer(world, coach);
  budgets[user.id] -= total;
  if (seller) {
    // L'org qui perd son coach ne le remplace pas tout de suite : elle décidera en début de saison
    // (hireMissingCoaches), selon son budget et les coachs disponibles, et peut rester sans coach.
    budgets[seller.id] = (budgets[seller.id] ?? 0) + total;
    seller.coachId = null;
    delete world.players[coach.id];
    fillRoster(world, seller, () => `rec-${market.season}-${market.window}-${++market.seq}`, rng);
  }
  installCoach(world, user, coach, terms);
  market.coachCandidates = [];
  user.rating = teamRating(user, world.players);
  refreshCandidates(world, market, rng);
}

/**
 * Coût d'une libération : salaire restant de la saison en cours + indemnité (part du salaire des saisons suivantes).
 * Gratuit hors salaire si le contrat finit à la fin de la saison et que la saison est entamée (fenêtre de mi-saison).
 * @param {Player} p
 * @param {TransferWindow} window
 */
export function releaseCost(p, window) {
  const salary = p.contract.salary;
  const seasonLeft = RELEASE.seasonLeft[window] ?? 0;
  // À la mi-saison, la saison en cours est entamée : il ne reste que les saisons suivantes à indemniser.
  const futureSeasons = Math.max(0, p.contract.seasonsLeft - (seasonLeft > 0 ? 1 : 0));
  const salaryDue = Math.round(salary * seasonLeft);
  const severance = Math.round(salary * futureSeasons * RELEASE.severanceShare);
  return { salaryDue, severance, total: salaryDue + severance };
}

/** Libère un joueur de l'utilisateur contre le coût de libération : il rejoint les agents libres. */
export function releasePlayer(/** @type {World} */ world, /** @type {Market} */ market, /** @type {string} */ playerId, /** @type {Record<string, number>} */ budgets, rng = Math.random) {
  const user = teamOf(world, market.userTeamId);
  if (!user.playerIds.includes(playerId)) return { error: "This player is not in your team." };
  const p = world.players[playerId];
  const cost = releaseCost(p, market.window);
  if ((budgets[user.id] ?? 0) < cost.total) return { error: `Releasing ${p.name} costs ${cost.total}K: not enough budget.` };
  budgets[user.id] -= cost.total;
  user.playerIds = user.playerIds.filter((id) => id !== playerId);
  delete world.players[playerId];
  world.prospects.push({ ...p, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
  (market.released ??= []).push(playerId);
  user.rating = teamRating(user, world.players);
  refreshCandidates(world, market, rng);
  return null;
}

/** Libère le coach de l'utilisateur (même coût qu'un joueur) ; il rejoint les coachs libres. */
export function releaseCoach(/** @type {World} */ world, /** @type {Market} */ market, /** @type {Record<string, number>} */ budgets, rng = Math.random) {
  const user = teamOf(world, market.userTeamId);
  const coach = user.coachId ? world.players[user.coachId] : null;
  if (!coach) return { error: "You have no coach." };
  const cost = releaseCost(coach, market.window);
  if ((budgets[user.id] ?? 0) < cost.total) return { error: `Releasing ${coach.name} costs ${cost.total}K: not enough budget.` };
  budgets[user.id] -= cost.total;
  freeCoach(world, user);
  market.coachCandidates = coachCandidates(rng, user, budgets[user.id] ?? 0, () => `staff-${market.season}-${market.window}-${++market.seq}`, world);
  user.rating = teamRating(user, world.players);
  refreshCandidates(world, market, rng);
  return null;
}

/** Change le poste tenu par un joueur de l'utilisateur dans l'équipe. */
export function setPosition(/** @type {World} */ world, /** @type {Market} */ market, /** @type {string} */ playerId, /** @type {string} */ position) {
  const user = teamOf(world, market.userTeamId);
  if (!user.playerIds.includes(playerId) || !POSITIONS.list.includes(position)) return { error: "Unknown position." };
  world.players[playerId].contract.position = position;
  user.rating = teamRating(user, world.players);
  return null;
}

/**
 * Poste tenu par un joueur de l'utilisateur, à tout moment (onglet Roster). Si un autre titulaire tenait ce poste,
 * il prend l'ancien poste du joueur : les 3 titulaires restent répartis sur les 3 postes.
 * @param {World} world
 * @param {string} userTeamId
 * @param {string} playerId
 * @param {string} position
 * @returns {{ error: string } | null}
 */
export function setLinePosition(world, userTeamId, playerId, position) {
  const team = teamOf(world, userTeamId);
  const p = world.players[playerId];
  if (!p || !team.playerIds.includes(playerId) || isCoach(p) || !POSITIONS.list.includes(position)) return { error: "Unknown position." };
  const previous = assignedPosition(p);
  if (previous === position) return null;
  const starters = lineupIds(team, world.players);
  const holder = starters.map((id) => world.players[id]).find((x) => x && x.id !== playerId && !isCoach(x) && assignedPosition(x) === position);
  if (holder && starters.includes(playerId)) holder.contract.position = previous;
  p.contract.position = position;
  team.rating = teamRating(team, world.players);
  return null;
}

/** Recrute un des coachs proposés (si le budget couvre une saison de salaire). */
export function hireCoach(/** @type {World} */ world, /** @type {Market} */ market, /** @type {string} */ coachId, /** @type {Record<string, number>} */ budgets) {
  const user = teamOf(world, market.userTeamId);
  const coach = market.coachCandidates?.find((c) => c.id === coachId);
  if (!coach || user.coachId) return { error: "No coach to hire." };
  // Candidat libre au moment de la proposition, mais engagé depuis par une autre équipe : on ne le duplique pas.
  if (teamOfCoach(world, coach.id)) {
    market.coachCandidates = market.coachCandidates.filter((c) => c.id !== coachId);
    return { error: `${coach.name} has signed with another team.` };
  }
  const salary = isOrg(user) ? coach.contract.salary : 0;
  if ((budgets[user.id] ?? 0) < salary) return { error: "Not enough budget." };
  installCoach(world, user, coach);
  market.coachCandidates = [];
  // Avec un coach, le roster visé passe à 3 : les recrues encore proposées peuvent ne plus être nécessaires.
  refreshCandidates(world, market, Math.random);
  return null;
}

// ---------- Renouvellement des contrats de l'utilisateur ----------

/** Joueurs (et coach) de l'utilisateur dont le contrat est arrivé à terme. */
export function expiredContracts(/** @type {World} */ world, /** @type {string} */ userTeamId) {
  const team = teamOf(world, userTeamId);
  return [...team.playerIds, ...(team.coachId ? [team.coachId] : [])].filter((id) => (world.players[id]?.contract.seasonsLeft ?? 1) <= 0);
}

/**
 * Salaire demandé pour prolonger : comme un nouveau contrat (niveau, poste, durée), sans le facteur
 * « équipe plus faible » puisqu'il connaît déjà le club. Équipe sans org : 0.
 */
export function renewalDemand(/** @type {World} */ world, /** @type {Player} */ p, /** @type {Team} */ team, /** @type {Terms} */ terms) {
  if (!isOrg(team)) return 0;
  if (isCoach(p)) return coachSalary(coachingOf(p));
  const T = CONTRACT_TALKS;
  let demand = salaryFor(ovrOf(p), p.region);
  if (terms.position && terms.position !== positionOf(p)) demand *= T.wrongPositionFactor;
  if (terms.bench) demand *= T.benchFactor;
  if (p.age >= T.veteranAge && terms.seasons === 1) demand *= T.shortDealFactor;
  if (p.age <= T.prospectAge && p.potential - ovrOf(p) >= T.prospectGap && terms.seasons === 3) demand *= T.longDealFactor;
  // Fidélité gagnée avec les primes de performance (sim/bonuses.js) : il demande moins pour rester.
  demand *= 1 - (/** @type {any} */ (p).loyalty?.discount ?? 0);
  // Personnalité : le fidèle prolonge moins cher (encore moins dans son club formateur), l'ambitieux financier plus cher,
  // le chasseur de trophées plus cher si l'équipe a raté son objectif de saison.
  demand *= renewalFactor(p, team.id, lastGoalResults(state.career)[team.id] === false);
  return Math.round(demand);
}

/** Le joueur (ou le coach) quitte l'équipe en fin de contrat : agents libres, ou coachs libres. */
function leaveOnExpiry(/** @type {World} */ world, /** @type {Market} */ market, /** @type {string} */ playerId, /** @type {Rng} */ rng) {
  const team = teamOf(world, market.userTeamId);
  const p = world.players[playerId];
  if (team.coachId === playerId) freeCoach(world, team);
  else {
    team.playerIds = team.playerIds.filter((id) => id !== playerId);
    delete world.players[playerId];
    world.prospects.push({ ...p, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
  }
  team.rating = teamRating(team, world.players);
  if (!team.coachId && !market.coachCandidates?.length) {
    market.coachCandidates = coachCandidates(rng, team, 0, () => `staff-${market.season}-${market.window}-${++market.seq}`, world);
  }
  refreshCandidates(world, market, rng);
}

/**
 * Prolongation proposée à un joueur (ou au coach) en fin de contrat : mêmes réponses qu'un recrutement
 * (signe, donne son prix, « trop bas », ou part s'il se sent sous-estimé).
 * @param {World} world
 * @param {Market} market
 * @param {string} playerId
 * @param {Terms} terms
 * @param {Rng} [rng]
 * @returns {{ status: "signed" | "countered" | "tooLow" | "walkedAway" | "refusesBench", demand: number } | { error: string }}
 */
export function offerRenewal(world, market, playerId, terms, rng = Math.random) {
  const renewal = market.renewals?.find((r) => r.playerId === playerId && r.status === "pending");
  const p = world.players[playerId];
  if (!renewal || !p) return { error: "No contract to renew." };
  const team = teamOf(world, market.userTeamId);
  // Demande de départ refusée (sim/morale.js) : il ne prolonge pas, il part libre.
  if (/** @type {any} */ (p).exitDecision === "refused" && /** @type {any} */ (p).wantsOut) {
    renewal.status = "left";
    leaveOnExpiry(world, market, playerId, rng);
    return { status: "walkedAway", demand: 0 };
  }
  // Club en dette : le conseil ne prolonge plus que les jeunes (on ne re-signe pas sans argent).
  const debtBlocker = isOrg(team) ? debtRenewalBlocker(teamDebtLevel(state.career?.budgets, team.id), p) : null;
  if (debtBlocker) return { error: debtBlocker };
  const seasons = CONTRACT_TALKS.seasons.includes(terms.seasons) ? terms.seasons : CONTRACT_TALKS.seasons[0];
  const position = isCoach(p) ? undefined : POSITIONS.list.includes(terms.position ?? "") ? terms.position : assignedOrPreferred(p);
  const bench = !isCoach(p) && Boolean(terms.bench);
  const clean = { seasons, salary: isOrg(team) ? Math.max(0, Math.round(terms.salary)) : 0, position, bench };
  if (bench && wouldStart(world, team, p)) return { status: "refusesBench", demand: 0 };
  const demand = renewalDemand(world, p, team, clean);
  if (clean.salary >= demand) {
    // Sans clause, il garde le rôle choisi par l'utilisateur (titulaire, remplaçant, réserve).
    const role = bench ? { role: "bench", benchClause: true } : p.contract.role && !p.contract.benchClause ? { role: p.contract.role } : {};
    p.contract = { teamId: team.id, salary: clean.salary, seasonsLeft: seasons, ...(position ? { position } : {}), ...role };
    renewal.status = "renewed";
    team.rating = teamRating(team, world.players);
    return { status: "signed", demand };
  }
  if (clean.salary >= demand * CONTRACT_TALKS.counterFrom) {
    renewal.demand = demand;
    return { status: "countered", demand };
  }
  if (clean.salary >= demand * CONTRACT_TALKS.walkAwayBelow) return { status: "tooLow", demand };
  renewal.status = "left";
  leaveOnExpiry(world, market, playerId, rng);
  return { status: "walkedAway", demand };
}

/** Laisse partir un joueur (ou le coach) en fin de contrat, sans frais. */
export function letContractExpire(/** @type {World} */ world, /** @type {Market} */ market, /** @type {string} */ playerId, rng = Math.random) {
  const renewal = market.renewals?.find((r) => r.playerId === playerId && r.status === "pending");
  if (!renewal) return { error: "No contract to end." };
  renewal.status = "left";
  leaveOnExpiry(world, market, playerId, rng);
  return null;
}

const assignedOrPreferred = (/** @type {Player} */ p) => p.contract.position ?? positionOf(p);

// ---------- Clause Remplaçant, rôles dans l'effectif et prêts (docs/design.md, section 1) ----------

/**
 * Vrai si le joueur serait titulaire dans l'équipe : meilleur OVR que le 3e titulaire actuel (lui exclu),
 * ou moins de 3 titulaires. Un tel joueur refuse la clause Remplaçant.
 */
export function wouldStart(/** @type {World} */ world, /** @type {Team} */ team, /** @type {Player} */ p) {
  const others = { ...team, playerIds: team.playerIds.filter((id) => id !== p.id) };
  const starters = squadOf(others, world.players).starters;
  if (starters.length < ROSTER.starters) return true;
  return ovrOf(p) > Math.min(...starters.map((id) => ovrOf(world.players[id])));
}

/**
 * Rôle d'un joueur de l'utilisateur dans l'effectif : "starter", "bench", "reserve" ou "" (automatique, selon l'OVR).
 * Au plus 3 titulaires et 1 remplaçant choisis : le rôle déjà pris par un autre repasse en automatique
 * (pour les titulaires, le plus faible d'entre eux). Possible à tout moment, hors fenêtre comprise.
 * @param {World} world
 * @param {string} userTeamId
 * @param {string} playerId
 * @param {string} role
 */
export function setSquadRole(world, userTeamId, playerId, role) {
  const team = teamOf(world, userTeamId);
  const p = world.players[playerId];
  if (!team.playerIds.includes(playerId) || !p) return { error: "This player is not in your team." };
  if (role && !SQUAD_ROLES.includes(role)) return { error: "Unknown role." };
  const others = team.playerIds.filter((id) => id !== playerId).map((id) => world.players[id]);
  const cap = role === "starter" ? ROSTER.starters : role === "bench" ? ROSTER.size - ROSTER.starters : Infinity;
  const same = others.filter((x) => x.contract.role === role).sort((a, b) => ovrOf(a) - ovrOf(b));
  while (same.length >= cap) delete /** @type {Player} */ (same.shift()).contract.role;
  if (role) p.contract.role = role;
  else delete p.contract.role;
  team.rating = teamRating(team, world.players);
  return null;
}

/**
 * Clubs qui accepteraient le joueur en prêt (pendant les Worlds, pas ceux qui les jouent), le plus intéressé d'abord :
 * celui dont le plus faible titulaire est le plus loin derrière lui.
 * @param {World} world
 * @param {Market} market
 * @param {Player} p
 * @param {Record<string, number>} budgets
 */
export function loanHosts(world, market, p, budgets) {
  return world.teams
    .filter((t) => t.id !== market.userTeamId && !(market.window === "worlds" && market.worldsField?.includes(t.id)))
    .filter((t) => !loanRefusal(world, p, t, budgets))
    .sort((a, b) => (a.region === p.region ? 0 : 1) - (b.region === p.region ? 0 : 1) || teamRating(a, world.players) - teamRating(b, world.players));
}

/**
 * Prête un joueur de la réserve de l'utilisateur jusqu'à la fin de la saison.
 * @param {World} world
 * @param {Market} market
 * @param {string} playerId
 * @param {string} hostId
 * @param {Record<string, number>} budgets
 */
export function loanOut(world, market, playerId, hostId, budgets) {
  const user = teamOf(world, market.userTeamId);
  const p = world.players[playerId];
  if (!p || !user.playerIds.includes(playerId)) return { error: "This player is not in your team." };
  if (!squadOf(user, world.players).reserve.includes(playerId)) return { error: "Only reserve players can be loaned: move him to the reserve first." };
  if (p.contract.seasonsLeft <= 0) return { error: "His contract has ended: extend it first." };
  const host = world.teams.find((t) => t.id === hostId);
  if (!host) return { error: "Unknown club." };
  if (market.window === "worlds" && market.worldsField?.includes(host.id)) return { error: "This team is playing the Worlds: wait for the next window." };
  const refusal = loanRefusal(world, p, host, budgets);
  if (refusal) return { error: refusal };
  startLoan(world, p, host, market.season);
  refreshCandidates(world, market, Math.random);
  return null;
}

// ---------- Liste des prêts (onglet Roster) ----------

/** Le joueur est-il sur la liste des prêts de son club ? */
export const isLoanListed = (/** @type {Player | null | undefined} */ p) => Boolean(p && /** @type {any} */ (p).loanListed);

/**
 * Demande de prêt du club le plus intéressé pour un joueur listé de l'utilisateur, ou null :
 * contrat en cours, pas déjà prêté, sans demande en attente, et un club qui l'accepterait (loanHosts).
 * @param {World} world
 * @param {Market} market
 * @param {string} playerId
 * @param {Record<string, number>} budgets
 * @returns {LoanOffer | null}
 */
function loanRequestFor(world, market, playerId, budgets) {
  const p = world.players[playerId];
  if (!isLoanListed(p) || isOnLoan(p) || isCoach(p) || p.contract.seasonsLeft <= 0) return null;
  if (market.loanOffers?.some((o) => o.playerId === playerId && o.status === "pending")) return null;
  const host = loanHosts(world, market, p, budgets)[0];
  return host ? { id: `loan-${market.season}-${market.window}-${++market.seq}`, playerId, hostId: host.id, status: "pending" } : null;
}

/** Demandes de prêt encore sans réponse pour des joueurs toujours dans l'équipe de l'utilisateur. */
export const pendingLoanOffers = (/** @type {Market | null | undefined} */ market, /** @type {World} */ world) => {
  const user = market && world.teams.find((t) => t.id === market.userTeamId);
  return market?.loanOffers?.filter((o) => o.status === "pending" && user?.playerIds.includes(o.playerId)) ?? [];
};

/** Demandes de prêt d'un joueur qui part (vendu, prêté) : plus de réponse à donner. */
function dropLoanRequests(/** @type {Market} */ market, /** @type {string} */ playerId) {
  for (const o of market.loanOffers ?? []) if (o.playerId === playerId && o.status === "pending") o.status = "refused";
}

/**
 * Place ou retire un joueur de l'utilisateur de la liste des prêts. Pendant une fenêtre ouverte, un club intéressé
 * envoie aussitôt sa demande ; hors fenêtre, les demandes arrivent à l'ouverture de la suivante.
 * @param {World} world
 * @param {string} userTeamId
 * @param {string} playerId
 * @param {{ market?: Market | null, budgets?: Record<string, number> }} [ctx] market : fenêtre ouverte, ou rien
 * @returns {{ error: string } | null}
 */
export function toggleLoanList(world, userTeamId, playerId, { market = null, budgets = {} } = {}) {
  const team = teamOf(world, userTeamId);
  const p = /** @type {any} */ (world.players[playerId]);
  if (!p || !team.playerIds.includes(playerId) || isCoach(p)) return { error: "Only your own players can be listed." };
  if (isOnLoan(p)) return { error: "He is already on loan." };
  p.loanListed = !p.loanListed;
  if (!p.loanListed) delete p.loanListed;
  if (!market) return null;
  if (!p.loanListed) {
    dropLoanRequests(market, playerId);
    return null;
  }
  const request = loanRequestFor(world, market, playerId, budgets);
  if (request) (market.loanOffers ??= []).push(request);
  return null;
}

/**
 * Accepte une demande de prêt : le joueur part jusqu'à la fin de la saison, même s'il était titulaire
 * (60 % de son salaire payé par l'utilisateur, 40 % par l'hôte). Le club doit toujours vouloir de lui.
 * @param {World} world
 * @param {Market} market
 * @param {string} offerId
 * @param {Record<string, number>} budgets
 * @returns {{ error: string } | null}
 */
export function acceptLoanOffer(world, market, offerId, budgets) {
  const offer = pendingLoanOffers(market, world).find((o) => o.id === offerId);
  if (!offer) return { error: "This loan request is no longer valid." };
  const p = world.players[offer.playerId];
  const host = world.teams.find((t) => t.id === offer.hostId);
  const refusal = !host ? "Unknown club." : p.contract.seasonsLeft <= 0 ? "His contract has ended: extend it first." : loanRefusal(world, p, host, budgets);
  if (refusal || !host) {
    offer.status = "refused";
    return { error: refusal ?? "Unknown club." };
  }
  startLoan(world, p, host, market.season); // il quitte l'effectif, titulaire ou non : son rôle choisi est effacé
  delete /** @type {any} */ (p).loanListed;
  offer.status = "accepted";
  dropLoanRequests(market, p.id);
  // Une offre de transfert en attente pour lui n'a plus d'objet : il joue ailleurs jusqu'à la fin de la saison.
  for (const o of market.offers) if (o.playerId === p.id && o.status === "pending") o.status = "refused";
  refreshCandidates(world, market, Math.random);
  return null;
}

/** Refuse une demande de prêt : le joueur reste listé, d'autres clubs pourront demander à la fenêtre suivante. */
export function refuseLoanOffer(/** @type {Market} */ market, /** @type {string} */ offerId) {
  const offer = market.loanOffers?.find((o) => o.id === offerId && o.status === "pending");
  if (offer) offer.status = "refused";
}
