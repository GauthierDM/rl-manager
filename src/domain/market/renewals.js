// @ts-check
// Renouvellement des contrats expirés des joueurs et du coach de l'utilisateur.
// Partie de domain/market/transfers.js (façade qui réexporte tout le mercato).
import { recentWorldTitles, titleSalaryFactor } from "../clubs/dynasty.js";
import { ovrOf, isOrg, proSalaryFor, salaryFor } from "../players/players.js";
import { CONTRACT_TALKS, POSITIONS } from "../rules/playerRules.js";
import { HOMEGROWN_PAY } from "../rules/economy.js";
import { acceptsOffer } from "./lowOffer.js";
import { cleanTitleBonus, salaryDemandWithBonus, withTitleBonus } from "./contractBonus.js";
import { teamRating } from "../clubs/lineup.js";
import { regionPremium } from "../regions/attractiveness.js";
import { coachCandidates, freeCoach, coachSalary } from "../clubs/coaches.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { positionOf } from "../players/positions.js";
import { renewalFactor } from "../players/personality.js";
import { isHomegrownAt, homegrownBaseSalary } from "../academy/homegrownPay.js";
import { lastGoalResults } from "../clubs/objectives.js";
import { state } from "../../app/state.js";
import { teamDebtLevel, debtRenewalBlocker } from "../economy/debt.js";
import { isCoach, markLeftClub, refreshCandidates, teamOf, wouldStart } from "./marketShared.js";
import { agentDemand } from "./dealTerms.js";
import { DEALS } from "../rules/dealRules.js";
import { isRankedTeam } from "../clubs/myTeam.js";

/** @typedef {import("./transfers.js").Market} Market */
/** @typedef {import("./transfers.js").Player} Player */
/** @typedef {import("./transfers.js").Rng} Rng */
/** @typedef {import("./transfers.js").Team} Team */
/** @typedef {import("./transfers.js").Terms} Terms */
/** @typedef {import("./transfers.js").World} World */
// ---------- Renouvellement des contrats de l'utilisateur ----------

/** Joueurs (et coach) de l'utilisateur dont le contrat est arrivé à terme. */
export function expiredContracts(/** @type {World} */ world, /** @type {string} */ userTeamId) {
  // Équipe amateur : personne n'a de contrat, il n'y a rien à renouveler (domain/clubs/myTeam.js).
  if (isRankedTeam(userTeamId)) return [];
  const team = teamOf(world, userTeamId);
  return [...team.playerIds, ...(team.coachId ? [team.coachId] : [])].filter((id) => (world.players[id]?.contract.seasonsLeft ?? 1) <= 0);
}

/**
 * Salaire demandé pour prolonger : comme un nouveau contrat (niveau, poste, durée), sans le facteur
 * « équipe plus faible » puisqu'il connaît déjà le club. Équipe sans org : 0.
 * Un joueur parti libre puis rappelé demande au moins ce prix (contractDemand, userBids.js).
 */
export function renewalDemand(/** @type {World} */ world, /** @type {Player} */ p, /** @type {Team} */ team, /** @type {Terms} */ terms) {
  if (!isOrg(team)) return 0;
  if (isCoach(p)) return coachSalary(coachingOf(p));
  const T = CONTRACT_TALKS;
  // Formé dans l'académie du club : base alignée sur ses finances (homegrownPay.js) ; sinon barème (players.js).
  const homegrown = isHomegrownAt(p, team);
  const scale = proSalaryFor(p, team.region);
  let demand = homegrown ? homegrownBaseSalary(p, team) : scale;
  demand *= agentDemand(p);
  // Fidélité gagnée avec les primes de performance (sim/bonuses.js) : il demande moins pour rester.
  demand *= 1 - (/** @type {any} */ (p).loyalty?.discount ?? 0);
  // Personnalité : le fidèle prolonge moins cher (encore moins dans son club formateur), l'ambitieux financier plus cher,
  // le chasseur de trophées plus cher si l'équipe a raté son objectif de saison.
  demand *= renewalFactor(p, team.id, lastGoalResults(state.career)[team.id] === false);
  // Champion du monde : chaque titre récent du club fait monter les prétentions (clubs/dynasty.js).
  demand *= titleSalaryFactor(recentWorldTitles(state.career?.history, team.id));
  // Tous ces facteurs se multiplient : plafond par rapport au prix du marché.
  const marketPrice = homegrown ? Math.max(scale, salaryFor(ovrOf(p), HOMEGROWN_PAY.marketRegion)) : scale;
  demand = Math.min(demand, marketPrice * T.maxRenewalFactor);
  demand *= 1 + regionPremium(p, team.region); // toujours loin de sa région, moins attractive : le surcoût reste
  // Conditions choisies par l'utilisateur.
  if (terms.position && terms.position !== positionOf(p)) demand *= T.wrongPositionFactor;
  if (terms.bench) demand *= T.benchFactor;
  if (terms.clause) demand *= DEALS.clause.salaryFactor;
  if (p.age >= T.veteranAge && terms.seasons === 1) demand *= T.shortDealFactor;
  if (p.age <= T.prospectAge && p.potential - ovrOf(p) >= T.prospectGap && terms.seasons === 3) demand *= T.longDealFactor;
  return Math.round(demand);
}

/** Le joueur (ou le coach) quitte l'équipe en fin de contrat : agents libres, ou coachs libres. */
function leaveOnExpiry(/** @type {World} */ world, /** @type {Market} */ market, /** @type {string} */ playerId, /** @type {Rng} */ rng) {
  const team = teamOf(world, market.userTeamId);
  const p = world.players[playerId];
  if (!p) return; // déjà parti (sauvegarde d'avant le 23/12/2026 : le renouvellement d'un joueur libéré restait ouvert)
  if (team.coachId === playerId) freeCoach(world, team);
  else {
    team.playerIds = team.playerIds.filter((id) => id !== playerId);
    delete world.players[playerId];
    world.prospects.push({ ...markLeftClub(p, team.id, state.career?.season ?? market.season), teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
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
  const clean = { seasons, salary: isOrg(team) ? Math.max(0, Math.round(terms.salary)) : 0, position, bench, clause: !isCoach(p) && Boolean(terms.clause), titleBonus: cleanTitleBonus(terms.titleBonus) };
  if (bench && wouldStart(world, team, p)) return { status: "refusesBench", demand: 0 };
  // Prime par titre (contractBonus.js) : elle fait baisser le salaire qu'il demande.
  const demand = salaryDemandWithBonus(renewalDemand(world, p, team, clean), clean.titleBonus);
  if (acceptsOffer(clean.salary, demand, rng)) {
    // Sans clause, il garde le rôle choisi par l'utilisateur (titulaire, remplaçant, réserve).
    const role = bench ? { role: "bench", benchClause: true } : p.contract.role && !p.contract.benchClause ? { role: p.contract.role } : {};
    p.contract = withTitleBonus({ teamId: team.id, salary: clean.salary, seasonsLeft: seasons, ...(position ? { position } : {}), ...role, ...(clean.clause ? { clause: true } : {}) }, clean.titleBonus);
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
