// @ts-check
// Offres de l'utilisateur : cibles, prix demandé, négociation, contrats, libérations, postes et coach.
// Partie de domain/market/transfers.js (façade qui réexporte tout le mercato).
import { isRankedTeam, isRankedPlayer, amateurContract } from "../clubs/myTeam.js";
import { amateurDemand, judgePromise, cleanGoal, promiseSeason, bonusSteps, AMATEUR_GOALS } from "../clubs/amateurTalks.js";
import { cleanTitleBonus, withTitleBonus, salaryDemandWithBonus } from "./contractBonus.js";
import { ovrOf, regionLevel, isOrg, proSalaryFor, structureRevenue } from "../players/players.js";
import { isContestedPepite } from "../players/regens.js";
import { PRO_MIN_AGE, CONTRACT_TALKS, RELEASE, POSITIONS, TRIO_PITCH } from "../rules/playerRules.js";
import { acceptsOffer } from "./lowOffer.js";
import { USER_BIDS, COACH_HIRING, TRANSFER_FEE_CAP } from "../rules/economy.js";
import { lineupIds, teamRating, recordSigningFee } from "../clubs/lineup.js";
import { isOnLoan } from "./loans.js";
import { fillRoster } from "./offseason.js";
import { coachCandidates, installCoach, freeCoach, coachPay, isTrainee, teamOfCoach } from "../clubs/coaches.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { positionOf, assignedPosition } from "../players/positions.js";
import { talksFactor, pitchModifier, markFirstClub } from "../players/personality.js";
import { isListed, listedPriceFactor, clearMood } from "../players/morale.js";
import { state } from "../../app/state.js";
import { teamDebtLevel, fireSaleFactor } from "../economy/debt.js";
import { noteSpending } from "../career/challenges.js";
import { agentOf, agentDemand, askingWith, offerValue, upfront, recordDues, paySellOn } from "./dealTerms.js";
import { DEALS, AGENTS } from "../rules/dealRules.js";
import { renewalDemand } from "./renewals.js";
import { regionPremium, regionRefusal, wantsFarewell } from "../regions/attractiveness.js";
import { farewellSalary, isFarewell, recordFarewell } from "../regions/goldenRetirement.js";
import { APPEAL, GOLDEN_RETIREMENT } from "../rules/regionRules.js";
import { closePlayerTalks, isCoach, justLeft, markLeftClub, refreshCandidates, salaryLeft, teamOf, transferFee, wouldStart } from "./marketShared.js";

/** @typedef {import("./transfers.js").Bid} Bid */
/** @typedef {import("./transfers.js").Market} Market */
/** @typedef {import("./transfers.js").Player} Player */
/** @typedef {import("./transfers.js").Rng} Rng */
/** @typedef {import("./transfers.js").Team} Team */
/** @typedef {import("./transfers.js").Terms} Terms */
/** @typedef {import("./transfers.js").TransferWindow} TransferWindow */
/** @typedef {import("./transfers.js").World} World */
// ---------- Offres de l'utilisateur (étape 4 du mercato) ----------

const teamOfPlayer = (/** @type {World} */ world, /** @type {Player} */ p) =>
  world.teams.find((t) => t.playerIds.includes(p.id) || t.coachId === p.id) ?? null;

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
 * @returns {{ fee: number, salaryLeft: number, total: number, hold?: { fee: number, minOvr: number } }} hold : le club tient à sa star ;
 *   fee est alors son prix fort, hold.fee le prix normal qu'il accepte contre un remplaçant d'au moins hold.minOvr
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
  const H = USER_BIDS.hold;
  const lastSeason = p.contract.seasonsLeft <= 1;
  const normal = Math.min(TRANSFER_FEE_CAP, Math.round(transferFee(p) * (1 + (isStarter ? USER_BIDS.starterMarkup : 0) + (isBest ? USER_BIDS.bestPlayerMarkup : 0)) * listedPriceFactor(p) * (lastSeason ? USER_BIDS.lastSeasonFactor : 1) * sale));
  // Entre clubs IA (market absent), pas de prix fort : leur mercato a ses propres règles.
  const holds = market && sale === 1 && !lastSeason && listedPriceFactor(p) === 1 && !(/** @type {any} */ (p).wantsOut) && (isBest || (isStarter && ovrOf(p) >= H.minOvr)) && structureRevenue(seller) >= H.minRevenue;
  if (!holds) return { fee: normal, salaryLeft: left, total: normal + left };
  const fee = Math.min(TRANSFER_FEE_CAP, Math.round(normal * H.factor));
  if (fee === normal) return { fee, salaryLeft: left, total: fee + left }; // déjà au plafond
  return { fee, salaryLeft: left, total: fee + left, hold: { fee: normal, minOvr: Math.round(ovrOf(p)) - H.replacementGap } };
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
  // Équipe My Team encore en ranked (domain/clubs/myTeam.js) : seulement des joueurs de ranked, jamais passés pro.
  const rankedOnly = isRankedTeam(market.userTeamId);
  const pool =
    kind === "coach"
      ? [...others.filter((t) => t.coachId && world.players[t.coachId]).map((t) => world.players[/** @type {string} */ (t.coachId)]), ...(world.coachPool ?? []).filter((c) => !isTrainee(c))]
      : rankedOnly
        ? world.prospects.filter((p) => p.age >= PRO_MIN_AGE && isRankedPlayer(p))
        : [
          // Un joueur prêté appartient à un autre club : on ne l'achète pas à son hôte.
          ...others.flatMap((t) => t.playerIds.map((id) => world.players[id])).filter((p) => !isOnLoan(p) && !(/** @type {any} */ (p).preContract)),
          // Pépite de ranked : une équipe pro passe par son académie (academy/pepiteContest.js).
          ...world.prospects.filter((p) => p.age >= PRO_MIN_AGE && ovrOf(p) >= regionLevel(p.region) - USER_BIDS.freeAgentMinOvrGap && !isContestedPepite(p)),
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
  world.players[id] ?? world.prospects.find((p) => p.id === id && p.age >= PRO_MIN_AGE) ?? world.coachPool?.find((c) => c.id === id && !isTrainee(c)) ?? null; // un aspirant ne signe que dans une académie

/**
 * Salaire annuel demandé par le joueur (ou le coach) pour ces conditions.
 * Base = salaire de son niveau ; il veut plus pour jouer hors de son poste, pour rejoindre une équipe
 * nettement plus faible que la sienne, pour 1 seule saison passé 24 ans, pour 3 saisons s'il est un jeune à fort potentiel,
 * ou pour quitter le trio sans org qu'il a monté. Agent libre qui vient de quitter ce club : au moins le prix de sa
 * prolongation, pour que le laisser partir et le rappeler ne coûte jamais moins cher (Gauthier 27/12/2026).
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
  if (isCoach(p)) return Math.round(coachPay(p) * (weaker ? T.weakerTeamFactor : 1));
  if (wantsFarewell(p, team)) return Math.max(farewellSalary(p, team.region), Math.round(p.contract.salary * GOLDEN_RETIREMENT.salaryFactor)); // retraite dorée : pas d'autre condition
  let demand = proSalaryFor(p, team.region); // jeune formé en académie : prix du marché du club (players.js)
  if (terms.position && terms.position !== positionOf(p)) demand *= T.wrongPositionFactor;
  if (terms.bench) demand *= T.benchFactor;
  if (terms.clause) demand *= DEALS.clause.salaryFactor;
  demand *= agentDemand(p);
  demand *= 1 + regionPremium(p, team.region); // région moins attractive que la sienne
  if (weaker) demand *= T.weakerTeamFactor;
  // Personnalité (sim/personality.js) : l'argent, la fidélité à son club, l'envie de gagner.
  const ratingGap = current ? teamRating(team, world.players) - teamRating(current, world.players) : 0;
  demand *= talksFactor(p, { fromTeamId: current?.id ?? null, weaker: Boolean(weaker), ratingGap });
  if (p.age >= T.veteranAge && terms.seasons === 1) demand *= T.shortDealFactor;
  if (p.age <= T.prospectAge && p.potential - ovrOf(p) >= T.prospectGap && terms.seasons === 3) demand *= T.longDealFactor;
  // Joueur d'un trio sans org : il lâche son projet et ses coéquipiers, il veut plus (encore plus s'il le porte).
  const trio = trioOf(world, p);
  if (trio) demand *= T.leaveTrioFactor * (leadsTrio(world, trio, p) ? T.trioLeaderFactor : 1);
  if (!current && justLeft(p, team.id, state.career?.season ?? 0)) demand = Math.max(demand, renewalDemand(world, p, team, terms));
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
 * @param {import("./dealTerms.js").Deal | null} [deal] montage : échange, deux fois, prime, pourcentage à la revente
 * @returns {Bid | { error: string }}
 */
export function placeBid(world, market, playerId, fee, budgets, deal = null) {
  const p = findTarget(world, playerId);
  if (!p || p.teamId === market.userTeamId) return { error: "Unknown player." };
  market.bids ??= [];
  const previous = market.bids.find((b) => b.playerId === playerId && b.status !== "countered");
  if (previous?.status === "refused") return { error: "This club no longer answers your offers for this player." };
  if (previous?.status === "walkedAway") return { error: `${p.name} does not want to talk to you again during this window.` };
  if (previous?.status === "agreed") return { error: previous.amateur ? `Negotiate with ${p.name} first.` : "The club already accepted: agree a contract with the player." };
  if (previous?.status === "stays") return { error: `${p.name} stays with his teammates for this window.` };
  if (previous?.status === "pitch") return { error: `Convince ${p.name} to leave his teammates first.` };
  if (/** @type {any} */ (p).preContract) return { error: "He has already signed a pre-contract for next season." };
  const refusal = regionRefusal(p, teamOf(world, market.userTeamId));
  if (refusal) return { error: refusal };
  if (isFarewell(p)) return { error: "He is playing his last season: he will not change clubs again." };
  const kind = isCoach(p) ? "coach" : "player";
  if (kind === "player" && !isRankedTeam(market.userTeamId) && isContestedPepite(p)) {
    return { error: "Ranked gems only sign for amateur teams or academies: recruit him through your academy." };
  }
  if (kind === "player" && isRankedTeam(market.userTeamId) && !isRankedPlayer(p)) {
    return { error: "Your team is still a ranked team: you can only sign ranked players (never pro). Turn pro first." };
  }
  if (market.window === "worlds" && p.teamId && market.worldsField?.includes(p.teamId)) return { error: "This team is playing the Worlds: wait for the next window." };
  // Équipe amateur (pas encore pro, Gauthier 04/12/2026) : aucun contrat. Un coach libre la rejoint tout de suite, sans salaire
  // ni durée ; un coach sous contrat ailleurs ne peut pas venir. Un joueur de ranked négocie d'abord l'objectif qu'il exige
  // pour rester dans le roster (Gauthier 08/12/2026, clubs/amateurTalks.js) : place à la pop-up de contrat (offerContract).
  if (isRankedTeam(market.userTeamId)) {
    if (kind === "coach" || p.teamId) return joinAmateurTeam(world, market, p, kind, budgets);
    /** @type {Bid} */
    const talks = { id: `bid-${market.season}-${market.window}-${++market.seq}`, kind, playerId, fromTeamId: null, fee: 0, asking: 0, status: "agreed", amateur: true };
    market.bids = market.bids.filter((b) => b.playerId !== playerId || b.status === "signed");
    market.bids.push(talks);
    return talks;
  }
  const price = askingPrice(world, p, market, budgets);
  const offered = Math.max(0, Math.round(fee));
  // Montage d'offre : seulement pour un joueur sous contrat avec une org (rien à racheter sinon).
  const user = teamOf(world, market.userTeamId);
  const terms = price.total > 0 && kind === "player" && deal ? { ...deal, bonus: Math.max(0, Math.round(deal.bonus ?? 0)) } : null;
  const swap = terms?.swapId ? world.players[terms.swapId] : undefined;
  if (terms?.swapId && (!swap || !user.playerIds.includes(swap.id) || isOnLoan(swap) || swap.contract.seasonsLeft <= 0)) return { error: "This player cannot be part of a swap." };
  // Un gros club cède sa star au prix normal s'il reçoit un remplaçant assez fort.
  const asking = askingWith(price.hold && swap && ovrOf(swap) >= price.hold.minOvr ? price.hold.fee : price.fee, terms);
  const blocker = bidBlocker(world, market, upfront(offered + price.salaryLeft, terms), budgets, kind);
  if (blocker) return { error: blocker };
  /** @type {Bid} */
  const bid = { id: `bid-${market.season}-${market.window}-${++market.seq}`, kind, playerId, fromTeamId: p.teamId, fee: offered, asking, status: "refused", ...(terms ? { deal: terms } : {}) };
  const value = offerValue(offered, terms, swap);
  if (value >= asking) bid.status = trioOf(world, p) ? "pitch" : "agreed";
  else if (value >= asking * USER_BIDS.counterFrom) bid.status = "countered";
  if (previous?.status === "cancelled" && previous.bluffed) bid.bluffed = true; // son agent ne bluffe qu'une fois par fenêtre
  market.bids = market.bids.filter((b) => b.playerId !== playerId || b.status === "signed");
  market.bids.push(bid);
  return bid;
}

/**
 * Annule une négociation en cours (Gauthier, 27/12/2026) : rien n'est payé, et une nouvelle offre reste possible pendant la fenêtre.
 * @param {Market} market
 * @param {string} bidId
 * @returns {{ error: string } | null}
 */
export function cancelBid(market, bidId) {
  const bid = market.bids?.find((b) => b.id === bidId && ["pitch", "agreed", "countered"].includes(b.status));
  if (!bid) return { error: "These talks are already over." };
  bid.status = "cancelled";
  return null;
}

/**
 * Un joueur de ranked ou un coach libre rejoint l'équipe amateur de l'utilisateur, sans contrat.
 * @param {World} world
 * @param {Market} market
 * @param {Player} p
 * @param {"player" | "coach"} kind
 * @param {Record<string, number>} budgets
 * @returns {Bid | { error: string }}
 */
function joinAmateurTeam(world, market, p, kind, budgets) {
  if (p.teamId) return { error: "Your team is not pro yet: you cannot sign contracts. Only free players and coaches can join you." };
  const user = teamOf(world, market.userTeamId);
  /** @type {Bid} */
  const bid = { id: `bid-${market.season}-${market.window}-${++market.seq}`, kind, playerId: p.id, fromTeamId: null, fee: 0, asking: 0, status: "signed" };
  const terms = { seasons: 0, salary: 0, position: positionOf(p), bench: false };
  if (kind === "coach") {
    if (user.coachId) return { error: "You already have a coach: release your coach first." };
    completeCoachTransfer(world, market, p, 0, terms, budgets, Math.random);
  } else completeTransfer(world, market, p, 0, terms, budgets, Math.random);
  const joined = world.players[p.id];
  if (joined) joined.contract = { ...amateurContract(user.id), ...(kind === "player" ? { position: terms.position } : {}) };
  market.bids = [...(market.bids ?? []).filter((b) => b.playerId !== p.id || b.status === "signed"), bid];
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
  // Il veut le prix demandé : l'argent complète ce que valent déjà le joueur échangé et la prime.
  const extra = offerValue(0, bid.deal, bid.deal?.swapId ? world.players[bid.deal.swapId] : undefined);
  return placeBid(world, market, bid.playerId, Math.max(0, bid.asking - extra), budgets, bid.deal ?? null);
}

/** Part du salaire que paie le club : un sponsor en prend une partie pour une retraite dorée. */
export const clubShare = (/** @type {Player} */ p, /** @type {Team} */ team, /** @type {number} */ salary) =>
  Math.round(salary * (wantsFarewell(p, team) ? 1 - GOLDEN_RETIREMENT.sponsorShare : 1));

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
 * @returns {{ status: "signed" | "countered" | "tooLow" | "walkedAway" | "refusesBench", demand: number, bluff?: boolean } | { error: string }}
 *   bluff : son agent a parlé d'une offre rivale ;
 *   refusesBench : il serait titulaire chez toi, il refuse la clause Remplaçant (rien n'est rompu, propose sans la clause)
 */
export function offerContract(world, market, bidId, terms, budgets, rng = Math.random) {
  const bid = market.bids?.find((b) => b.id === bidId && b.status === "agreed");
  const p = bid && findTarget(world, bid.playerId);
  if (!bid || !p) return { error: "No contract to discuss." };
  const user = teamOf(world, market.userTeamId);
  if (bid.amateur) return offerPromise(world, market, bid, p, terms, budgets, rng);
  const farewell = bid.kind === "player" && wantsFarewell(p, user);
  const from = teamOfPlayer(world, p)?.region ?? p.region;
  const seasons = farewell ? 1 : CONTRACT_TALKS.seasons.includes(terms.seasons) ? terms.seasons : CONTRACT_TALKS.seasons[0];
  const position = bid.kind === "player" && POSITIONS.list.includes(terms.position ?? "") ? terms.position : positionOf(p);
  const bench = bid.kind === "player" && Boolean(terms.bench);
  // Prime par titre (contractBonus.js) : elle fait baisser le salaire qu'il demande.
  const clean = { seasons, salary: isOrg(user) ? Math.max(0, Math.round(terms.salary)) : 0, position, bench, clause: bid.kind === "player" && isOrg(user) && Boolean(terms.clause), titleBonus: cleanTitleBonus(terms.titleBonus) };
  if (bench && wouldStart(world, user, p)) return { status: "refusesBench", demand: 0 };
  const total = bid.fee + askingPrice(world, p, market, budgets).salaryLeft;
  const now = upfront(total, bid.deal);
  if (bid.deal?.swapId && !user.playerIds.includes(bid.deal.swapId)) return { error: "This player cannot be part of a swap." };
  const blocker = bidBlocker(world, market, now, budgets, bid.kind);
  if (blocker) return { error: blocker };
  // Marge salariale : après le buyout, le budget doit encore couvrir une saison du salaire proposé.
  if ((budgets[user.id] ?? 0) - now < clubShare(p, user, clean.salary)) return { error: "Not enough salary room." };
  const demand = salaryDemandWithBonus(contractDemand(world, p, user, clean), clean.titleBonus);
  if (acceptsOffer(clean.salary, demand, rng)) {
    bid.status = "signed";
    if (bid.kind === "coach") completeCoachTransfer(world, market, p, total, clean, budgets, rng);
    else completeTransfer(world, market, p, total, clean, budgets, rng, bid.deal);
    // Retraite dorée : la news part avec celles de l'intersaison, et le sponsor verse sa part.
    if (farewell && state.career) (state.career.history?.at(-1)?.clubEvents ?? []).push(recordFarewell(world, state.career, world.players[p.id], user, from, state.career.season));
    return { status: "signed", demand };
  }
  if (clean.salary >= demand * CONTRACT_TALKS.counterFrom) {
    // L'agent joue la concurrence : il fait monter la demande une fois.
    const bluff = !bid.bluffed && rng() < AGENTS[agentOf(p)].bluff;
    if (bluff) bid.bluffed = true;
    bid.demand = bluff ? Math.round(demand * 1.05) : demand;
    return { status: "countered", demand: bid.demand, ...(bluff ? { bluff: true } : {}) };
  }
  if (clean.salary >= demand * CONTRACT_TALKS.walkAwayBelow) return { status: "tooLow", demand };
  bid.status = "walkedAway";
  return { status: "walkedAway", demand };
}

/**
 * Équipe amateur : l'objectif promis au joueur de ranked (terms.goal) face à celui qu'il exige (amateurDemand).
 * Il signe (sans salaire ni durée, avec la promesse à tenir cette saison), redit son exigence, ou met fin aux discussions.
 * @param {World} world
 * @param {Market} market
 * @param {Bid} bid
 * @param {Player} p
 * @param {Terms} terms
 * @param {Record<string, number>} budgets
 * @param {Rng} rng
 * @returns {{ status: "signed" | "countered" | "walkedAway" | "refusesBench", demand: number, goal: string }}
 */
function offerPromise(world, market, bid, p, terms, budgets, rng) {
  const user = teamOf(world, market.userTeamId);
  const goal = cleanGoal(terms.goal);
  const position = POSITIONS.list.includes(terms.position ?? "") ? terms.position : positionOf(p);
  const bench = Boolean(terms.bench);
  // Banc : il le refuse s'il serait titulaire ; accepté, il vise moins haut.
  if (bench && wouldStart(world, user, p)) return { status: "refusesBench", demand: 0, goal: "" };
  const titleBonus = cleanTitleBonus(terms.titleBonus);
  const demand = amateurDemand(world, p, user, { bench });
  const steps = bonusSteps(titleBonus, user.region);
  const status = judgePromise(goal, demand, rng, steps);
  // Ce qu'il redit en cas de refus : son exigence, prime comprise.
  const asked = AMATEUR_GOALS[Math.max(0, AMATEUR_GOALS.indexOf(demand) - steps)];
  if (status === "signed") {
    bid.status = "signed";
    completeTransfer(world, market, p, 0, { seasons: 0, salary: 0, position, bench }, budgets, rng);
    const joined = world.players[p.id];
    if (joined) {
      const role = bench ? { role: "bench", benchClause: true } : {};
      joined.contract = withTitleBonus({ ...amateurContract(user.id), position, ...role, promise: { goal, season: promiseSeason(market) } }, titleBonus);
    }
  } else if (status === "countered") bid.demandGoal = asked;
  else bid.status = "walkedAway";
  return { status, demand: 0, goal: asked };
}

/** Fait venir le joueur chez l'utilisateur avec le contrat signé ; le vendeur IA complète son roster. */
function completeTransfer(
  /** @type {World} */ world, /** @type {Market} */ market, /** @type {Player} */ p, /** @type {number} */ total,
  /** @type {Terms} */ terms, /** @type {Record<string, number>} */ budgets, /** @type {Rng} */ rng,
  /** @type {import("./dealTerms.js").Deal | null | undefined} */ deal = null
) {
  const user = teamOf(world, market.userTeamId);
  const seller = teamOfPlayer(world, p);
  const fee = seller ? Math.max(0, total - askingPrice(world, p, market, budgets).salaryLeft) : 0; // indemnité, hors salaire restant
  const now = upfront(total, deal);
  budgets[user.id] -= now;
  noteSpending(state.career, fee);
  if (seller) {
    budgets[seller.id] = (budgets[seller.id] ?? 0) + now;
    if (state.career) recordDues(state.career, seller.id, p.name, total, deal);
    paySellOn(p, fee, seller.id, budgets);
    seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
    if (deal?.swapId) sendInSwap(world, market, user, seller, deal.swapId);
    fillRoster(world, seller, () => `rec-${market.season}-${market.window}-${++market.seq}`, rng);
    (market.losses ??= []).push(seller.id); // phase 3 : le vendeur cherchera un vrai remplaçant
  } else {
    world.prospects = world.prospects.filter((x) => x.id !== p.id);
  }
  world.players[p.id] = {
    ...p, teamId: user.id, teamName: user.name,
    contract: withTitleBonus({ teamId: user.id, salary: terms.salary, seasonsLeft: terms.seasons, position: terms.position, ...(terms.bench ? { role: "bench", benchClause: true } : {}), ...(terms.clause ? { clause: true } : {}) }, terms.titleBonus ?? 0),
  };
  if (seller && deal?.sellOn) /** @type {any} */ (world.players[p.id]).sellOn = { teamId: seller.id, share: DEALS.sellOn.share };
  clearMood(world.players[p.id]); // nouveau club : plus de liste ni de demande de départ
  recordSigningFee(world.players[p.id], user.id, fee);
  if (!seller) markFirstClub(world.players[p.id], user.id, rng); // jeune agent libre : ton équipe devient son club formateur
  user.playerIds.push(p.id);
  user.rating = teamRating(user, world.players);
  refreshCandidates(world, market, rng);
}

/** Le joueur donné en échange rejoint le vendeur, avec son contrat en cours. */
function sendInSwap(/** @type {World} */ world, /** @type {Market} */ market, /** @type {Team} */ user, /** @type {Team} */ seller, /** @type {string} */ id) {
  const p = world.players[id];
  user.playerIds = user.playerIds.filter((x) => x !== id);
  seller.playerIds.push(id);
  p.teamId = seller.id;
  p.teamName = seller.name;
  p.contract = { teamId: seller.id, salary: p.contract.salary, seasonsLeft: p.contract.seasonsLeft, position: p.contract.position };
  clearMood(p);
  recordSigningFee(p, seller.id, 0);
  closePlayerTalks(market, id);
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
  const hired = world.players[coach.id];
  if (hired) hired.contract = /** @type {any} */ (withTitleBonus(hired.contract, terms.titleBonus ?? 0));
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
  delete /** @type {any} */ (p).preContract;
  const cost = releaseCost(p, market.window);
  if ((budgets[user.id] ?? 0) < cost.total) return { error: `Releasing ${p.name} costs ${cost.total}K: not enough budget.` };
  budgets[user.id] -= cost.total;
  user.playerIds = user.playerIds.filter((id) => id !== playerId);
  delete world.players[playerId];
  world.prospects.push({ ...markLeftClub(p, user.id, state.career?.season ?? market.season), teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
  (market.released ??= []).push(playerId);
  closePlayerTalks(market, playerId);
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
  delete /** @type {any} */ (coach).preContract;
  freeCoach(world, user);
  closePlayerTalks(market, coach.id);
  market.coachCandidates = coachCandidates(rng, user, budgets[user.id] ?? 0, () => `staff-${market.season}-${market.window}-${++market.seq}`, world);
  user.rating = teamRating(user, world.players);
  refreshCandidates(world, market, rng);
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
    market.coachCandidates = (market.coachCandidates ?? []).filter((c) => c.id !== coachId);
    return { error: `${coach.name} has signed with another team.` };
  }
  const salary = isOrg(user) ? coach.contract.salary : 0;
  if ((budgets[user.id] ?? 0) < salary) return { error: "Not enough budget." };
  installCoach(world, user, coach);
  // Équipe amateur : le coach vient sans contrat (domain/clubs/myTeam.js).
  if (isRankedTeam(user.id)) world.players[coach.id].contract = amateurContract(user.id);
  market.coachCandidates = [];
  // Avec un coach, le roster visé passe à 3 : les recrues encore proposées peuvent ne plus être nécessaires.
  refreshCandidates(world, market, Math.random);
  return null;
}
