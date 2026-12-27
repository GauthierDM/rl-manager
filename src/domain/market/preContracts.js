// @ts-check
// Pré-contrats (docs/design.md, section 3) : un joueur dans la dernière saison de son contrat négocie librement dès que son
// équipe ne peut plus aller aux Worlds. Indemnité nulle, départ à l'ouverture de la fenêtre d'après-Worlds.
// L'accord est porté par le joueur (p.preContract), donc sauvegardé avec lui ; un accord avec son propre club est une
// prolongation anticipée. Réglages : PRE_CONTRACTS dans domain/rules/economy.js.
import { ovrOf, isOrg } from "../players/players.js";
import { PRE_CONTRACTS, AI_MARKET, AI_OFFERS } from "../rules/economy.js";
import { CONTRACT_TALKS, POSITIONS } from "../rules/playerRules.js";
import { lineupIds, teamRating, recordSigningFee } from "../clubs/lineup.js";
import { clubRevenue } from "../clubs/clubs.js";
import { acceptsAiMove, loyalStayChance } from "../players/personality.js";
import { positionOf } from "../players/positions.js";
import { clearMood } from "../players/morale.js";
import { isGolden } from "../regions/goldenAges.js";
import { acceptsRegion, regionRefusal } from "../regions/attractiveness.js";
import { isFarewell } from "../regions/goldenRetirement.js";
import { teamDebtLevel, debtRenewalBlocker } from "../economy/debt.js";
import { isRankedTeam } from "../clubs/myTeam.js";
import { payrollOf, isOnLoan } from "./loans.js";
import { salaryIn } from "./aiMarket.js";
import { fillRoster } from "./offseason.js";
import { acceptsOffer } from "./lowOffer.js";
import { contractDemand } from "./userBids.js";
import { renewalDemand } from "./renewals.js";
import { cleanTitleBonus, salaryDemandWithBonus, withTitleBonus } from "./contractBonus.js";
import { releaseSurplus } from "./transferWindow.js";
import { isCoach, wouldStart } from "./marketShared.js";

/** @typedef {import("./offseason.js").World} World */
/** @typedef {import("./offseason.js").Team} Team */
/** @typedef {import("./transfers.js").Terms} Terms */
/** @typedef {{ teamId: string, salary: number, seasons: number, position?: string, bench?: boolean, clause?: boolean, titleBonus?: number }} PreContract */
/** @typedef {import("../players/players.js").Player & { preContract?: PreContract }} PrePlayer */
/**
 * @typedef {{ season: number, outIds: string[], refused: string[], demands: Record<string, number>, aiRounds: string[] }} PreContractPeriod
 *   outIds : équipes qui n'iront pas aux Worlds ; refused : joueurs qui ne parlent plus à l'utilisateur ;
 *   demands : dernière contre-offre de chaque joueur ; aiRounds : étapes où les IA ont déjà signé
 */

/** Accord déjà signé par le joueur pour la saison suivante, ou null. */
export const preContractOf = (/** @type {import("../players/players.js").Player | undefined} */ p) => /** @type {PrePlayer | undefined} */ (p)?.preContract ?? null;

/** Le joueur est-il en dernière saison de contrat, sans accord pour la suite ? */
const inLastSeason = (/** @type {import("../players/players.js").Player} */ p) => p.contract.seasonsLeft === 1 && !preContractOf(p) && !isOnLoan(p) && !isFarewell(p);

/**
 * Ouvre ou met à jour la période de pré-contrats de la saison.
 * @param {any} career
 * @param {string[]} outIds équipes éliminées de la course aux Worlds
 * @returns {PreContractPeriod}
 */
export function openPreContracts(career, outIds) {
  if (career.preContracts?.season !== career.season) career.preContracts = { season: career.season, outIds, refused: [], demands: {}, aiRounds: [] };
  career.preContracts.outIds = outIds;
  return career.preContracts;
}

/** Période en cours, ou null (avant la fin du Major 2, ou une autre saison). */
export const preContractPeriod = (/** @type {any} */ career) => /** @type {PreContractPeriod | null} */ (career?.preContracts?.season === career?.season ? career?.preContracts ?? null : null);

/** Joueurs (et coach) de l'utilisateur en dernière saison : il peut les prolonger tout de suite. */
export function expiringOwn(/** @type {World} */ world, /** @type {string} */ userTeamId) {
  const team = world.teams.find((t) => t.id === userTeamId);
  if (!team || !isOrg(team) || isRankedTeam(userTeamId)) return [];
  return [...team.playerIds, ...(team.coachId ? [team.coachId] : [])].map((id) => world.players[id]).filter((p) => p && inLastSeason(p));
}

/** Joueurs des autres équipes éliminées qui peuvent signer un pré-contrat, le meilleur d'abord. */
export function preContractTargets(/** @type {World} */ world, /** @type {PreContractPeriod} */ period, /** @type {string} */ userTeamId) {
  const out = new Set(period.outIds);
  const user = world.teams.find((t) => t.id === userTeamId);
  if (!user || !isOrg(user) || !out.has(userTeamId)) return [];
  return world.teams
    .filter((t) => t.id !== userTeamId && isOrg(t) && out.has(t.id))
    .flatMap((team) => team.playerIds.map((id) => ({ player: world.players[id], team })))
    .filter(({ player }) => player && !isCoach(player) && inLastSeason(player))
    .sort((a, b) => ovrOf(b.player) - ovrOf(a.player));
}

/**
 * Offre de l'utilisateur : pré-contrat pour un joueur d'une autre équipe, ou prolongation anticipée pour l'un des siens.
 * Mêmes réponses qu'une négociation de contrat ; vexé, il ne reparle plus avant la fenêtre d'après-Worlds.
 * @param {World} world
 * @param {any} career
 * @param {string} playerId
 * @param {Terms} terms
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {{ status: "signed" | "countered" | "tooLow" | "walkedAway" | "refusesBench", demand: number } | { error: string }}
 */
export function offerPreContract(world, career, playerId, terms, rng = Math.random) {
  const period = preContractPeriod(career);
  const team = world.teams.find((t) => t.id === career.userTeamId);
  const p = /** @type {PrePlayer | undefined} */ (world.players[playerId]);
  if (!period || !team || !p) return { error: "Pre-contracts are not open." };
  const own = p.teamId === team.id;
  const open = own ? expiringOwn(world, team.id) : preContractTargets(world, period, team.id).map((x) => x.player);
  if (!open.includes(p)) return { error: "This player cannot sign a pre-contract." };
  if (!own && !acceptsRegion(p, team.region)) return { error: regionRefusal(p, team) ?? "This player cannot sign a pre-contract." };
  if (period.refused.includes(playerId)) return { error: "He does not want to talk again before the next transfer window." };
  const debt = teamDebtLevel(career.budgets, team.id);
  if (own && debtRenewalBlocker(debt, p)) return { error: /** @type {string} */ (debtRenewalBlocker(debt, p)) };
  if (own && /** @type {any} */ (p).wantsOut) return { error: "He wants to leave: he will not extend his contract." };
  const seasons = CONTRACT_TALKS.seasons.includes(terms.seasons) ? terms.seasons : CONTRACT_TALKS.seasons[0];
  const position = isCoach(p) ? undefined : POSITIONS.list.includes(terms.position ?? "") ? terms.position : positionOf(p);
  const clean = { seasons, salary: Math.max(0, Math.round(terms.salary)), position, bench: !isCoach(p) && Boolean(terms.bench), clause: !isCoach(p) && Boolean(terms.clause), titleBonus: cleanTitleBonus(terms.titleBonus) };
  if (clean.bench && wouldStart(world, team, p)) return { status: "refusesBench", demand: 0 };
  if (!own && clean.salary > (career.budgets[team.id] ?? 0) + clubRevenue(team)) return { error: "Not enough salary room." };
  const demand = salaryDemandWithBonus(own ? renewalDemand(world, p, team, clean) : contractDemand(world, p, team, clean), clean.titleBonus);
  if (acceptsOffer(clean.salary, demand, rng)) {
    p.preContract = { teamId: team.id, ...clean };
    delete period.demands[playerId];
    return { status: "signed", demand };
  }
  if (clean.salary >= demand * CONTRACT_TALKS.counterFrom) {
    period.demands[playerId] = demand;
    return { status: "countered", demand };
  }
  if (clean.salary >= demand * CONTRACT_TALKS.walkAwayBelow) return { status: "tooLow", demand };
  period.refused.push(playerId);
  return { status: "walkedAway", demand };
}

/**
 * Pré-contrats des orgs IA éliminées, une fois par étape. Les joueurs de l'utilisateur sont visés comme les autres :
 * c'est à lui de les prolonger à temps.
 * @param {World} world
 * @param {any} career
 * @param {string} round étape de la saison (une seule passe par étape)
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {{ playerId: string, fromTeamId: string, toTeamId: string }[]}
 */
export function runAiPreContracts(world, career, round, rng = Math.random) {
  const period = preContractPeriod(career);
  /** @type {{ playerId: string, fromTeamId: string, toTeamId: string }[]} */
  const done = [];
  if (!period || period.aiRounds.includes(round)) return done;
  period.aiRounds.push(round);
  const out = new Set(period.outIds);
  const orgs = world.teams.filter((t) => isOrg(t) && out.has(t.id));
  /** @type {Record<string, number>} */
  const perRegion = {};
  const lost = new Set();
  const stays = new Set(orgs.flatMap((t) => t.playerIds).filter((id) => isGolden(world.players[id], career.season + 1) || rng() < loyalStayChance(world.players[id])));
  const turn = Object.fromEntries(orgs.map((t) => [t.id, Math.max(1, career.budgets[t.id] ?? 0) * rng()]));
  for (const buyer of [...orgs].sort((a, b) => turn[b.id] - turn[a.id])) {
    if (buyer.id === career.userTeamId || (perRegion[buyer.region] ?? 0) >= PRE_CONTRACTS.maxPerRegion || rng() >= PRE_CONTRACTS.aiChance) continue;
    const weakest = Math.min(...lineupIds(buyer, world.players).map((id) => ovrOf(world.players[id])));
    const room = (career.budgets[buyer.id] ?? 0) + clubRevenue(buyer) - payrollOf(world.players, buyer);
    const buyerRating = teamRating(buyer, world.players);
    const pick = orgs
      .filter((seller) => seller.id !== buyer.id && !lost.has(seller.id))
      .flatMap((seller) => seller.playerIds.map((id) => ({ seller, p: /** @type {PrePlayer} */ (world.players[id]) })))
      .filter(({ seller, p }) => {
        if (!p || isCoach(p) || !inLastSeason(p) || stays.has(p.id)) return false;
        const gap = AI_OFFERS.minUpgrade + (seller.region === buyer.region ? 0 : AI_MARKET.foreignExtraGap);
        const sellerRating = teamRating(seller, world.players);
        if (!acceptsRegion(p, buyer.region, seller.region) || ovrOf(p) - weakest < gap || salaryIn(p, buyer.region) > room) return false;
        if (sellerRating - buyerRating >= AI_MARKET.weakerTeamGap && clubRevenue(buyer) <= clubRevenue(seller)) return false;
        return acceptsAiMove(p, { buyerIsOrg: true, buyerRevenue: clubRevenue(buyer), sellerRevenue: clubRevenue(seller), buyerRating, sellerRating, unhappy: false });
      })
      .sort((a, b) => ovrOf(b.p) - ovrOf(a.p))[0];
    if (!pick) continue;
    const { p, seller } = pick;
    p.preContract = { teamId: buyer.id, salary: salaryIn(p, buyer.region), seasons: p.age >= CONTRACT_TALKS.veteranAge ? 1 : 2, position: positionOf(p) };
    lost.add(seller.id); // un départ par équipe et par étape
    perRegion[buyer.region] = (perRegion[buyer.region] ?? 0) + 1;
    done.push({ playerId: p.id, fromTeamId: seller.id, toTeamId: buyer.id });
  }
  return done;
}

/**
 * Applique les accords après l'intersaison, avant la fenêtre d'après-Worlds. Un retraité ne bouge plus ; un accord avec
 * une org qui a disparu entre-temps tombe (le joueur reste à son club, ou en fin de contrat chez l'utilisateur).
 * @param {World} world
 * @param {any} career
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {import("./aiMarket.js").AiTransfer[]}
 */
export function applyPreContracts(world, career, rng = Math.random) {
  /** @type {import("./aiMarket.js").AiTransfer[]} */
  const moves = [];
  /** @type {Set<Team>} */
  const sellers = new Set();
  /** @type {Set<Team>} */
  const buyers = new Set();
  for (const p of /** @type {PrePlayer[]} */ (Object.values(world.players))) {
    const deal = p.preContract;
    if (!deal) continue;
    delete p.preContract;
    const buyer = world.teams.find((t) => t.id === deal.teamId);
    const seller = world.teams.find((t) => t.playerIds.includes(p.id) || t.coachId === p.id);
    if (!buyer || !isOrg(buyer) || !seller) continue;
    const role = deal.bench ? { role: "bench", benchClause: true } : {};
    p.contract = withTitleBonus({ teamId: buyer.id, salary: deal.salary, seasonsLeft: deal.seasons, ...(deal.position ? { position: deal.position } : {}), ...role, ...(deal.clause ? { clause: true } : {}) }, deal.titleBonus ?? 0);
    if (seller === buyer) continue;
    seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
    buyer.playerIds.push(p.id);
    p.teamId = buyer.id;
    p.teamName = buyer.name;
    clearMood(p);
    recordSigningFee(p, buyer.id, 0);
    delete /** @type {any} */ (p).sellOn; // parti libre : rien à partager
    sellers.add(seller);
    buyers.add(buyer);
    moves.push({
      kind: "player", playerId: p.id, fromTeamId: seller.id, toTeamId: buyer.id, fee: 0, total: 0, reason: "preContract",
      ...(seller.region === buyer.region ? {} : { international: true }),
    });
  }
  // Libéré par son club entre-temps : il est libre, l'accord n'a plus d'objet.
  for (const p of /** @type {PrePlayer[]} */ ([...world.prospects, ...(world.coachPool ?? [])])) delete p.preContract;
  let seq = 0;
  for (const team of buyers) if (team.id !== career.userTeamId) releaseSurplus(world, team);
  for (const team of sellers) if (team.id !== career.userTeamId) fillRoster(world, team, () => `pre-${career.season}-${++seq}`, rng);
  for (const team of new Set([...buyers, ...sellers])) team.rating = teamRating(team, world.players);
  return moves;
}
