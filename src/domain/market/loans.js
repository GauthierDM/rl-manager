// @ts-check
// Prêts de joueurs de la réserve (docs/design.md, section 1 « Effectif, réserve et prêts »). Fonctions pures : rng injectable.
// Un joueur prêté passe dans l'effectif de l'hôte jusqu'à la fin de la saison : p.loan = { fromTeamId, toTeamId, season },
// p.teamId = l'hôte, mais son contrat reste celui de son club (p.contract.teamId). Retour avant l'intersaison (returnAllLoans).
import { state } from "../../app/state.js";
import { refusesAbroad } from "../regions/goldenAges.js";
import { ovrOf, isOrg } from "../players/players.js";
import { LOANS } from "../rules/economy.js";
import { notebookYear } from "../academy/academyNotebook.js";
import { lineupIds, rosterTarget, squadOf, teamRating } from "../clubs/lineup.js";

/** @typedef {import("../players/players.js").Player & { loan?: Loan }} LoanablePlayer */
/**
 * @typedef {{ fromTeamId: string, toTeamId: string, season: number, academy?: { salary: number, outpost?: boolean } }} Loan
 *   academy : jeune prêté par une académie (academy/academyLoans.js) ; salary : son salaire d'académie, repris à son retour.
 */
/** @typedef {import("./offseason.js").World} World */
/** @typedef {import("./offseason.js").Team} Team */

export const isOnLoan = (/** @type {LoanablePlayer | undefined} */ p) => Boolean(p?.loan);

/** Club propriétaire du contrat (le prêteur pour un joueur prêté). */
export const ownerTeamId = (/** @type {LoanablePlayer} */ p) => p.loan?.fromTeamId ?? p.teamId;

/** Joueur prêté accueilli par l'équipe, ou null. */
export const loaneeOf = (/** @type {Team} */ team, /** @type {Record<string, LoanablePlayer>} */ players) =>
  team.playerIds.map((id) => players[id]).find((p) => p?.loan) ?? null;

/** Joueurs du club prêtés ailleurs. */
export const loanedOut = (/** @type {Record<string, LoanablePlayer>} */ players, /** @type {string} */ teamId) =>
  Object.values(players).filter((p) => p.loan?.fromTeamId === teamId);

/** Part du salaire payée par l'hôte d'un prêt : tout pour un jeune d'académie, LOANS.hostShare pour un pro. */
const hostShareOf = (/** @type {LoanablePlayer} */ p) => (p.loan?.academy ? 1 : LOANS.hostShare);

/** Part du salaire d'un joueur payée par une équipe : 100 % chez lui ; en prêt, 60 % pour le prêteur et 40 % pour l'hôte (jeune d'académie : 0 et 100 %). */
export function salaryShare(/** @type {LoanablePlayer} */ p, /** @type {string} */ teamId) {
  if (!p.loan) return p.teamId === teamId ? p.contract.salary : 0;
  if (p.loan.fromTeamId === teamId) return p.contract.salary * (1 - hostShareOf(p));
  if (p.loan.toTeamId === teamId) return p.contract.salary * hostShareOf(p);
  return 0;
}

/**
 * Salaires annuels d'une équipe, coach compris, joueurs prêtés et accueillis comptés à leur part.
 * @param {Record<string, LoanablePlayer>} players
 * @param {Team} team
 */
export function payrollOf(players, team) {
  const own = [...team.playerIds, ...(team.coachId ? [team.coachId] : [])]
    .map((id) => players[id])
    .filter(Boolean)
    .reduce((sum, p) => sum + (p.loan ? salaryShare(p, team.id) : p.contract.salary), 0);
  return Math.round(own + loanedOut(players, team.id).reduce((sum, p) => sum + salaryShare(p, team.id), 0));
}

/** OVR du plus faible titulaire (aucun titulaire : 0). */
export const weakestStarter = (/** @type {Team} */ team, /** @type {Record<string, LoanablePlayer>} */ players) => {
  const ovrs = lineupIds(team, players).map((id) => ovrOf(players[id]));
  return ovrs.length ? Math.min(...ovrs) : 0;
};

/**
 * Raison pour laquelle l'hôte refuse ce prêt, ou null s'il l'accepte : un seul prêté à la fois, une org qui peut payer
 * sa part du salaire, et un joueur qui renforce l'équipe (meilleur que son plus faible titulaire, ou roster incomplet).
 * @param {World} world
 * @param {LoanablePlayer} p
 * @param {Team} host
 * @param {Record<string, number>} budgets
 * @param {number} [hostPays] part du salaire payée par l'hôte ($K)
 * @returns {string | null}
 */
export function loanRefusal(world, p, host, budgets, hostPays = p.contract.salary * LOANS.hostShare) {
  if (host.id === ownerTeamId(p)) return "This is his own club.";
  if (refusesAbroad(p, host.region, state.career?.season ?? 0)) return "He is part of a golden generation: he does not want to leave his region for now.";
  if (!isOrg(host)) return "A team without an org pays no salary: it cannot take a loan.";
  if (loaneeOf(host, world.players)) return "This club already has a player on loan.";
  if ((budgets[host.id] ?? 0) < hostPays) return "This club cannot pay its share of the salary.";
  const short = host.playerIds.length < rosterTarget(host);
  if (!short && ovrOf(p) <= weakestStarter(host, world.players)) return "He would not play there: the club is not interested.";
  return null;
}

/**
 * Prête un joueur de la réserve de son club à un hôte (contrôles faits par l'appelant).
 * @param {World} world
 * @param {LoanablePlayer} p
 * @param {Team} host
 * @param {number} season saison jouée pendant le prêt
 */
export function startLoan(world, p, host, season) {
  const owner = world.teams.find((t) => t.id === p.teamId);
  if (owner) {
    owner.playerIds = owner.playerIds.filter((id) => id !== p.id);
    owner.rating = teamRating(owner, world.players);
  }
  delete p.contract.role; // le rôle choisi valait pour son club ; chez l'hôte il joue selon son OVR
  p.loan = { fromTeamId: p.teamId ?? "", toTeamId: host.id, season };
  p.teamId = host.id;
  p.teamName = host.name;
  host.playerIds.push(p.id);
  host.rating = teamRating(host, world.players);
}

/**
 * Retour d'un jeune prêté par son académie : ses matchs entrent dans son carnet, et il retrouve sa place (en plus des autres
 * s'il le faut). Académie fermée entre-temps : il part libre.
 */
function returnToAcademy(/** @type {World} */ world, /** @type {LoanablePlayer} */ p, /** @type {Loan} */ loan) {
  const { career, seasonStats } = state;
  const academy = loan.fromTeamId === career.userTeamId ? (loan.academy?.outpost ? career.outpost : career.academy) : career.aiAcademies?.[loan.fromTeamId];
  const { games = 0, goals = 0, saves = 0, mvps = 0, score = 0 } = seasonStats?.[p.id] ?? {};
  const note = games ? score / games : null;
  notebookYear(p, loan.season, loan.fromTeamId, ovrOf(p)).loan = { teamId: loan.toTeamId, games, goals, saves, mvps, note };
  p.loanReturn = { note, share: Math.max(0, 1 - (career.seasonGrowth ?? 0)) };
  delete world.players[p.id];
  Object.assign(p, { teamId: null, teamName: "", contract: { teamId: null, salary: academy ? loan.academy?.salary ?? 0 : 0, seasonsLeft: 0 } });
  (academy ? academy.players : world.prospects).push(p);
}

/**
 * Fin d'un prêt : le joueur revient dans la réserve de son club (rôle automatique), un jeune d'académie dans son académie ;
 * si son club n'existe plus, il devient agent libre.
 * @param {World} world
 * @param {LoanablePlayer} p
 */
export function endLoan(world, p) {
  if (!p.loan) return;
  const host = world.teams.find((t) => t.id === p.loan?.toTeamId);
  if (host) host.playerIds = host.playerIds.filter((id) => id !== p.id);
  const { loan } = p;
  const owner = world.teams.find((t) => t.id === loan.fromTeamId);
  delete p.loan;
  if (host) host.rating = teamRating(host, world.players);
  if (loan.academy) return returnToAcademy(world, p, loan);
  if (!owner) {
    delete world.players[p.id];
    world.prospects.push({ ...p, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
    return;
  }
  p.teamId = owner.id;
  p.teamName = owner.name;
  owner.playerIds.push(p.id);
  owner.rating = teamRating(owner, world.players);
}

/** Tous les prêts se terminent (fin de saison, avant l'intersaison). Renvoie les ids des joueurs rentrés. */
export function returnAllLoans(/** @type {World} */ world) {
  const back = Object.values(world.players).filter((p) => /** @type {LoanablePlayer} */ (p).loan);
  for (const p of back) endLoan(world, p);
  return back.map((p) => p.id);
}

/**
 * Prêts entre équipes IA, à chaque fenêtre : une org qui a un joueur en réserve le prête (une chance sur deux)
 * à l'équipe la plus pauvre de sa région qu'il renforce le plus.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ season: number, skipTeamIds?: string[] }} ctx skipTeamIds : ni prêteur ni hôte (équipe de l'utilisateur, équipes aux Worlds)
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {import("./aiMarket.js").AiTransfer[]}
 */
export function runAiLoans(world, budgets, { season, skipTeamIds = [] }, rng = Math.random) {
  /** @type {import("./aiMarket.js").AiTransfer[]} */
  const done = [];
  const skip = new Set(skipTeamIds);
  const owners = world.teams.filter((t) => isOrg(t) && !skip.has(t.id)).sort((a, b) => (budgets[b.id] ?? 0) - (budgets[a.id] ?? 0));
  for (const owner of owners) {
    const p = squadOf(owner, world.players).reserve
      .map((id) => /** @type {LoanablePlayer} */ (world.players[id]))
      .filter((x) => x && !x.loan && x.role !== "coach" && x.contract.seasonsLeft > 0)
      .sort((a, b) => ovrOf(b) - ovrOf(a))[0];
    if (!p || rng() >= LOANS.aiChance) continue;
    const host = world.teams
      .filter((t) => !skip.has(t.id) && t.region === owner.region && (budgets[t.id] ?? 0) < (budgets[owner.id] ?? 0))
      .filter((t) => !loanRefusal(world, p, t, budgets))
      .sort((a, b) => weakestStarter(a, world.players) - weakestStarter(b, world.players))[0];
    if (!host) continue;
    startLoan(world, p, host, season);
    done.push({ kind: "loan", playerId: p.id, fromTeamId: owner.id, toTeamId: host.id, fee: 0, total: 0, reason: "loan" });
  }
  return done;
}
