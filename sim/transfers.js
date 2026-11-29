// @ts-check
// Fenêtres de transferts (docs/design.md, sections 3 et 7).
// L'équipe de l'utilisateur n'est jamais modifiée automatiquement : les offres de l'IA
// pour ses joueurs lui sont présentées, et c'est lui qui complète son roster.
// Pendant une fenêtre, l'utilisateur peut aussi faire des offres aux autres équipes,
// signer des agents libres, libérer un joueur et recruter un coach.
import { ovrOf, newContract, regionLevel, isOrg, salaryFor } from "../data/players.js";
import { PRO_MIN_AGE, PROSPECT_READY_GAP, ROSTER, CONTRACT_TALKS, RELEASE, POSITIONS, TRIO_PITCH } from "../data/playerRules.js";
import { TRANSFER_FEE_TIERS, TRANSFER_FEE_CAP, TRANSFER_YOUTH_AGE, AI_OFFERS, SIGNING_CHOICES, USER_BIDS, COACH_HIRING } from "../data/economy.js";
import { randInt } from "../core/random.js";
import { lineupIds, rosterTarget, teamRating } from "./lineup.js";
import { createReplacement } from "./regens.js";
import { fillRoster } from "./offseason.js";
import { coachCandidates, installCoach, freeCoach, coachSalary } from "./coaches.js";
import { coachingOf } from "./coach.js";
import { positionOf } from "./positions.js";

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
 * @typedef {{ seasons: number, salary: number, position?: string }} Terms contrat proposé au joueur ou au coach
 * @typedef {{
 *   id: string, kind: "player" | "coach", playerId: string, fromTeamId: string | null, fee: number, asking: number,
 *   status: "pitch" | "agreed" | "refused" | "countered" | "signed" | "walkedAway" | "stays", demand?: number
 * }} Bid offre de l'utilisateur pour un joueur ou un coach d'une autre équipe (ou libre).
 *   pitch : joueur d'un trio sans org, à convaincre de quitter son projet avant le contrat ; stays : il reste avec son trio.
 *   countered : le club veut le prix demandé ; agreed : le club est d'accord, reste le contrat avec le joueur
 *   (demand = sa contre-proposition de salaire) ; signed : transfert fait ; walkedAway : le joueur a refusé.
 * @typedef {{ playerId: string, status: "pending" | "renewed" | "left", demand?: number }} Renewal
 *   contrat expiré d'un joueur (ou du coach) de l'utilisateur : à renouveler ou à laisser partir
 * @typedef {{
 *   window: TransferWindow, season: number, userTeamId: string,
 *   offers: Offer[], candidates: Player[], seq: number,
 *   bids?: Bid[], coachCandidates?: Player[], released?: string[],
 *   renewals?: Renewal[], worldsField?: string[], aiTransfers?: import("./aiMarket.js").AiTransfer[]
 * }} Market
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

/** Chance qu'un joueur reçoive une offre pendant une fenêtre. */
export function offerChance(/** @type {Player} */ p) {
  const c = AI_OFFERS.baseChance + Math.max(0, ovrOf(p) - 80) * AI_OFFERS.perOvrAbove80 + (p.age <= 20 ? AI_OFFERS.youthBonus : 0);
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
  for (const playerId of user.playerIds) {
    if (offers.length >= AI_OFFERS.maxPerWindow) break;
    const p = world.players[playerId];
    // Contrat expiré : le joueur n'est plus sous contrat, il n'y a rien à racheter (renouvellement d'abord).
    if (p.contract.seasonsLeft <= 0 || rng() >= offerChance(p)) continue;
    const [lo, hi] = AI_OFFERS.feeMarkup;
    const fee = Math.round(transferFee(p) * (1 + lo + rng() * (hi - lo)));
    const total = fee + salaryLeft(p);
    const bidders = world.teams.filter(
      (t) =>
        t.id !== user.id &&
        t.region === user.region &&
        (ctx.budgets[t.id] ?? 0) >= total &&
        ovrOf(p) - weakestStarter(t, world) >= AI_OFFERS.minUpgrade
    );
    if (!bidders.length) continue;
    // Les équipes les plus riches ont plus de chances de se positionner.
    const bidder = bidders.sort((a, b) => (ctx.budgets[b.id] ?? 0) - (ctx.budgets[a.id] ?? 0))[randInt(rng, 0, Math.min(2, bidders.length - 1))];
    offers.push({ id: `offer-${ctx.season}-${ctx.window}-${offers.length + 1}`, playerId, toTeamId: bidder.id, fee, salaryLeft: salaryLeft(p), total, status: "pending" });
  }
  return offers;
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
  if (!user.coachId) market.coachCandidates = coachCandidates(rng, user, ctx.budgets[user.id] ?? 0, () => `staff-${ctx.season}-${ctx.window}-${++market.seq}`, world.coachPool);
  return market;
}

/** Le joueur le plus faible hors titulaires, libéré quand l'acheteur dépasse son effectif. */
export function releaseSurplus(/** @type {World} */ world, /** @type {Team} */ team) {
  while (team.playerIds.length > rosterTarget(team)) {
    const starters = new Set(lineupIds(team, world.players));
    const out = team.playerIds.filter((id) => !starters.has(id)).sort((a, b) => ovrOf(world.players[a]) - ovrOf(world.players[b]))[0];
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
  releaseSurplus(world, buyer);
  offer.status = "accepted";

  seller.rating = teamRating(seller, world.players);
  buyer.rating = teamRating(buyer, world.players);
  refreshCandidates(world, market, rng);
}

/** Refuse une offre : rien ne bouge. */
export function refuseOffer(/** @type {Market} */ market, /** @type {string} */ offerId) {
  const offer = market.offers.find((o) => o.id === offerId && o.status === "pending");
  if (offer) offer.status = "refused";
}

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
  const chance = P.base + P.perRatingPoint * gap - (leadsTrio(world, trio, p) ? P.leaderMalus : 0);
  return Math.min(P.max, Math.max(P.min, chance));
}

/**
 * Prix demandé par le club vendeur (le buyout) : indemnité de base, majorée pour un titulaire et pour la star
 * de l'équipe (pour un coach : selon sa note de coaching), plus le salaire restant. Un agent libre, un coach libre
 * ou un joueur d'une équipe sans organisation ne coûte rien : il n'y a pas de contrat à racheter.
 * @param {World} world
 * @param {Player} p
 * @param {Market | null} [market] fenêtre en cours (règle de fin de contrat pendant les Worlds)
 * @returns {{ fee: number, salaryLeft: number, total: number }}
 */
export function askingPrice(world, p, market = null) {
  const seller = teamOfPlayer(world, p);
  if (!seller || !isOrg(seller)) return { fee: 0, salaryLeft: 0, total: 0 };
  // Pendant les Worlds, un joueur en fin de contrat d'une équipe non qualifiée part gratuitement.
  if (market?.window === "worlds" && p.contract.seasonsLeft <= 1 && !market.worldsField?.includes(seller.id)) return { fee: 0, salaryLeft: 0, total: 0 };
  const left = salaryLeft(p);
  if (isCoach(p)) {
    const fee = COACH_HIRING.buyoutByCoaching.find((t) => coachingOf(p) >= t.minCoaching)?.fee ?? 0;
    return { fee, salaryLeft: left, total: fee + left };
  }
  const starters = lineupIds(seller, world.players);
  const isStarter = starters.includes(p.id);
  const isBest = starters[0] === p.id;
  const fee = Math.round(transferFee(p) * (1 + (isStarter ? USER_BIDS.starterMarkup : 0) + (isBest ? USER_BIDS.bestPlayerMarkup : 0)));
  return { fee, salaryLeft: left, total: fee + left };
}

/**
 * Cibles de l'utilisateur : joueurs des autres équipes et agents libres prêts, ou coachs (en poste ailleurs ou libres).
 * @param {World} world
 * @param {Market} market
 * @param {{ region?: string, query?: string, kind?: "player" | "coach", position?: string }} filter position : poste préféré (vide = tous)
 * @returns {{ player: Player, team: Team | null, price: ReturnType<typeof askingPrice> }[]}
 */
export function searchTargets(world, market, { region = "", query = "", kind = "player", position = "" } = {}) {
  const q = query.trim().toLowerCase();
  // Pendant les Worlds, les équipes qualifiées jouent : elles ne vendent pas.
  const others = world.teams.filter((t) => t.id !== market.userTeamId && !(market.window === "worlds" && market.worldsField?.includes(t.id)));
  const pool =
    kind === "coach"
      ? [...others.filter((t) => t.coachId && world.players[t.coachId]).map((t) => world.players[/** @type {string} */ (t.coachId)]), ...(world.coachPool ?? [])]
      : [
          ...others.flatMap((t) => t.playerIds.map((id) => world.players[id])),
          ...world.prospects.filter((p) => p.age >= PRO_MIN_AGE && ovrOf(p) >= regionLevel(p.region) - USER_BIDS.freeAgentMinOvrGap),
        ];
  const score = (/** @type {Player} */ p) => (kind === "coach" ? coachingOf(p) : ovrOf(p));
  return pool
    .filter((p) => (!region || p.region === region) && (!q || p.name.toLowerCase().includes(q) || (p.teamName ?? "").toLowerCase().includes(q)))
    // Poste préféré (joueurs seulement) : filtré avant la limite de résultats.
    .filter((p) => kind === "coach" || !position || positionOf(p) === position)
    .sort((a, b) => score(b) - score(a))
    .slice(0, USER_BIDS.maxSearchResults)
    .map((player) => ({ player, team: teamOfPlayer(world, player), price: askingPrice(world, player, market) }));
}

/** Raison pour laquelle l'utilisateur ne peut pas recruter, ou null. */
export function bidBlocker(/** @type {World} */ world, /** @type {Market} */ market, /** @type {number} */ total, /** @type {Record<string, number>} */ budgets, kind = "player") {
  const user = teamOf(world, market.userTeamId);
  if (kind === "player" && user.playerIds.length >= ROSTER.size) return "Your roster is full: release a player first.";
  if (kind === "coach" && user.coachId) return "You already have a coach: release your coach first.";
  if ((budgets[user.id] ?? 0) < total) return "Not enough budget.";
  return null;
}

const findTarget = (/** @type {World} */ world, /** @type {string} */ id) =>
  world.players[id] ?? world.prospects.find((p) => p.id === id) ?? world.coachPool?.find((c) => c.id === id) ?? null;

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
  if (weaker) demand *= T.weakerTeamFactor;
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
  const price = askingPrice(world, p, market);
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
 * @returns {{ status: "signed" | "countered" | "tooLow" | "walkedAway", demand: number } | { error: string }}
 */
export function offerContract(world, market, bidId, terms, budgets, rng = Math.random) {
  const bid = market.bids?.find((b) => b.id === bidId && b.status === "agreed");
  const p = bid && findTarget(world, bid.playerId);
  if (!bid || !p) return { error: "No contract to discuss." };
  const user = teamOf(world, market.userTeamId);
  const seasons = CONTRACT_TALKS.seasons.includes(terms.seasons) ? terms.seasons : CONTRACT_TALKS.seasons[0];
  const position = bid.kind === "player" && POSITIONS.list.includes(terms.position ?? "") ? terms.position : positionOf(p);
  const clean = { seasons, salary: isOrg(user) ? Math.max(0, Math.round(terms.salary)) : 0, position };
  const total = bid.fee + askingPrice(world, p, market).salaryLeft;
  const blocker = bidBlocker(world, market, total, budgets, bid.kind);
  if (blocker) return { error: blocker };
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
  budgets[user.id] -= total;
  if (seller) {
    budgets[seller.id] = (budgets[seller.id] ?? 0) + total;
    seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
    fillRoster(world, seller, () => `rec-${market.season}-${market.window}-${++market.seq}`, rng);
  } else {
    world.prospects = world.prospects.filter((x) => x.id !== p.id);
  }
  world.players[p.id] = {
    ...p, teamId: user.id, teamName: user.name,
    contract: { teamId: user.id, salary: terms.salary, seasonsLeft: terms.seasons, position: terms.position },
  };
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
  market.coachCandidates = coachCandidates(rng, user, budgets[user.id] ?? 0, () => `staff-${market.season}-${market.window}-${++market.seq}`, world.coachPool);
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

/** Recrute un des coachs proposés (si le budget couvre une saison de salaire). */
export function hireCoach(/** @type {World} */ world, /** @type {Market} */ market, /** @type {string} */ coachId, /** @type {Record<string, number>} */ budgets) {
  const user = teamOf(world, market.userTeamId);
  const coach = market.coachCandidates?.find((c) => c.id === coachId);
  if (!coach || user.coachId) return { error: "No coach to hire." };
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
  if (p.age >= T.veteranAge && terms.seasons === 1) demand *= T.shortDealFactor;
  if (p.age <= T.prospectAge && p.potential - ovrOf(p) >= T.prospectGap && terms.seasons === 3) demand *= T.longDealFactor;
  // Fidélité gagnée avec les primes de performance (sim/bonuses.js) : il demande moins pour rester.
  demand *= 1 - (/** @type {any} */ (p).loyalty?.discount ?? 0);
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
    market.coachCandidates = coachCandidates(rng, team, 0, () => `staff-${market.season}-${market.window}-${++market.seq}`, world.coachPool);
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
 * @returns {{ status: "signed" | "countered" | "tooLow" | "walkedAway", demand: number } | { error: string }}
 */
export function offerRenewal(world, market, playerId, terms, rng = Math.random) {
  const renewal = market.renewals?.find((r) => r.playerId === playerId && r.status === "pending");
  const p = world.players[playerId];
  if (!renewal || !p) return { error: "No contract to renew." };
  const team = teamOf(world, market.userTeamId);
  const seasons = CONTRACT_TALKS.seasons.includes(terms.seasons) ? terms.seasons : CONTRACT_TALKS.seasons[0];
  const position = isCoach(p) ? undefined : POSITIONS.list.includes(terms.position ?? "") ? terms.position : assignedOrPreferred(p);
  const clean = { seasons, salary: isOrg(team) ? Math.max(0, Math.round(terms.salary)) : 0, position };
  const demand = renewalDemand(world, p, team, clean);
  if (clean.salary >= demand) {
    p.contract = { teamId: team.id, salary: clean.salary, seasonsLeft: seasons, ...(position ? { position } : {}) };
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
