// @ts-check
// Mode My Team (Gauthier 04/12/2026) : l'utilisateur prend la place d'un roster et le remplace par 3 joueurs de ranked
// de la région, sous un nom à lui. L'équipe part sans org et sans argent ; tant qu'elle n'est pas pro, elle ne recrute que
// des joueurs de ranked (jamais passés pro). Les anciens joueurs et le coach deviennent libres (les IA les recrutent
// pendant la pré-saison). Enregistré dans career.myTeam, réappliqué au chargement (careerStore.js).
// Équipe amateur (Gauthier 04/12/2026) : quand l'org de l'utilisateur se retire (org vendue), son équipe repasse
// en amateur de la même façon (career.myTeam, cause "orgSold") : joueurs sans salaire listés comme libres, retenus par
// la réputation du manager (reputation.js), remplaçant et réserve libres mais liés au roster.
import { state } from "../../app/state.js";
import { renameTeam, clubRevenue } from "./clubs.js";
import { teamRating, squadOf, lineupIds } from "./lineup.js";
import { applyUserOrgLogo, cleanName, orgNameRefusal, renameToOrg } from "./userOrg.js";
import { asFreeProspect } from "../academy/academyShared.js";
import { freeCoach, coachPay } from "./coaches.js";
import { coachingOf } from "./coachInfluence.js";
import { ovrOf, salaryFor, isOrg, regionLevel } from "../players/players.js";
import { MY_TEAM_PRO, AMATEUR_TEAM, SALARY_TIERS } from "../rules/economy.js";
import { managerReputation } from "./reputation.js";
import { noteKeptPlayer, proPath, trackProPath } from "./proPath.js";
import { releaseSurplus } from "../market/transferWindow.js";
import { rollDonation } from "../economy/donation.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../players/players.js").Player} Player */
/**
 * @typedef {{ teamId: string, season: number, formerName: string, status: "ranked" | "pro", proSeason?: number, cause?: "orgSold" | "restart", wasMyTeam?: boolean, path?: import("./proPath.js").ProPath }} MyTeam
 *   cause "orgSold" : équipe redevenue amateur après le retrait de son org (wasMyTeam : c'était déjà une équipe My Team) ;
 *   cause "restart" : équipe sans org reprise par un manager trop longtemps au sommet (managerJobs.js)
 */

/** Joueurs de ranked à choisir au départ. */
export const MY_TEAM_SIZE = 3;
/**
 * « Contrat » d'un joueur ou d'un coach d'une équipe amateur (Gauthier 04/12/2026 : pas de contrat tant que l'équipe
 * n'est pas pro) : ni salaire ni durée, donc rien à renouveler ; il signe un vrai contrat au passage pro.
 */
export const amateurContract = (/** @type {string} */ teamId) => ({ teamId, salary: 0, seasonsLeft: 0, amateur: true });

/** Vrai si l'équipe de l'utilisateur est une équipe My Team encore en ranked (pas pro). */
export const isRankedTeam = (/** @type {string | null | undefined} */ teamId = state.career?.userTeamId) =>
  Boolean(teamId) && state.career?.myTeam?.teamId === teamId && state.career.myTeam.status === "ranked";

/**
 * Vrai si un joueur peut signer dans une équipe en ranked : libre et jamais passé pro, ou ancien joueur de l'équipe amateur
 * de l'utilisateur, lié à son roster (p.tiedTo).
 */
export const isRankedPlayer = (/** @type {Player} */ p) =>
  !p.teamId && p.role !== "coach" && (!(p.proYears > 0) || (Boolean(p.tiedTo) && p.tiedTo === state.career?.userTeamId));

/** Logo d'une équipe My Team : initiales générées (le logo du roster remplacé n'est plus le sien). */
export const applyMyTeamLogo = (/** @type {any} */ team) => {
  team.logo = `user-org-${team.id}`;
};

/**
 * Remplace le roster par 3 joueurs de ranked, au début de la carrière (state.career créé, avant startCareer).
 * @param {Team} team roster choisi
 * @param {{ name: string, playerIds: string[] }} choice nom de l'équipe et 3 joueurs de ranked de career.prospects
 * @returns {{ error?: string }}
 */
export function startMyTeam(team, { name, playerIds }) {
  const career = state.career;
  if (!career) return { error: "No career." };
  const clean = cleanName(name);
  const refusal = orgNameRefusal(team, clean);
  if (refusal) return { error: refusal === "Choose a name for your org." ? "Choose a name for your team." : refusal };
  const prospects = (career.prospects ??= []);
  const picked = [...new Set(playerIds)].map((id) => prospects.find((/** @type {Player} */ p) => p.id === id));
  if (picked.length !== MY_TEAM_SIZE || picked.some((p) => !p || p.region !== team.region || !isRankedPlayer(p))) {
    return { error: "Pick 3 ranked players of the region." };
  }
  const formerName = team.name;
  // Anciens joueurs et coach : libres.
  for (const id of team.playerIds) {
    const p = state.players[id];
    if (!p) continue;
    delete state.players[id];
    prospects.push(asFreeProspect(p));
  }
  const world = { players: state.players, coachPool: (career.coachPool ??= []) };
  if (team.coachId && state.players[team.coachId]) freeCoach(/** @type {any} */ (world), team);
  career.coachPool = world.coachPool;
  team.coachId = null;
  // Les 3 joueurs de ranked : sans salaire (pas d'org), ils viennent pour les cash prizes.
  career.prospects = prospects.filter((/** @type {Player} */ p) => !picked.includes(p));
  team.playerIds = picked.map((p) => {
    const player = /** @type {Player} */ (p);
    player.teamId = team.id;
    player.contract = amateurContract(team.id);
    state.players[player.id] = player;
    return player.id;
  });
  renameTeam(team, clean, state.players);
  team.org = false;
  applyMyTeamLogo(team);
  career.budgets[team.id] = 0;
  /** @type {MyTeam} */
  const myTeam = { teamId: team.id, season: career.season, formerName, status: "ranked" };
  career.myTeam = myTeam;
  team.rating = teamRating(team, state.players);
  return {};
}

// ---------- Passage pro ----------

/** Salaire annuel d'un joueur à bas salaire de la région (plus bas palier du barème). */
export const lowSalary = (/** @type {string} */ region) => salaryFor(SALARY_TIERS.at(-1)?.minOvr ?? 0, region);

/** Une saison de salaires de joueurs à bas salaire pour le roster (au moins MY_TEAM_SIZE joueurs). */
export function lowSalaryPayroll(/** @type {Team} */ team) {
  return Math.max(MY_TEAM_SIZE, team.playerIds.length) * lowSalary(team.region);
}

const cashNeeded = (/** @type {Team} */ team) => Math.ceil(lowSalaryPayroll(team) * MY_TEAM_PRO.salarySeasons);
/** Équipe amateur de l'utilisateur, ou null. */
const amateurTeam = () => (isRankedTeam() ? /** @type {Team | undefined} */ (state.teams.find((t) => t.id === state.career?.userTeamId)) ?? null : null);

/**
 * Où en est l'équipe amateur de l'utilisateur sur le chemin du passage pro (proPath.js), ou null.
 * @returns {ReturnType<typeof proPath> | null}
 */
export function proProgress() {
  const team = amateurTeam();
  return team && proPath(state.career, team, state, cashNeeded(team));
}

/** Après un tournoi ou en fin de saison : objectifs atteints par l'équipe amateur de l'utilisateur. */
export function trackAmateurTeam(/** @type {{ lineup?: string[], ended?: boolean }} */ step) {
  const team = amateurTeam();
  if (team) trackProPath(state.career, team, state, { ...step, cashNeeded: cashNeeded(team) });
}

/**
 * L'équipe My Team passe pro : elle devient une org (l'utilisateur en est le CEO et le GM), ses joueurs et son coach
 * touchent le salaire du barème (au moins une saison de contrat), les sponsors ajoutent une saison de revenus à sa caisse,
 * et le mercato s'ouvre à tous les joueurs.
 * @param {{ orgName?: string | null }} [opts] nouveau nom (absent ou identique : l'équipe garde son nom)
 * @returns {{ error?: string }}
 */
export function turnPro({ orgName = null } = {}) {
  const career = state.career;
  const progress = proProgress();
  if (!career || !progress) return { error: "Your team is already pro." };
  if (!progress.ready) return { error: "You have not reached every goal to become an org yet." };
  const myTeam = /** @type {MyTeam} */ (career.myTeam);
  const team = /** @type {Team} */ (state.teams.find((t) => t.id === myTeam.teamId));
  const name = cleanName(orgName), renamed = Boolean(name) && name !== team.name;
  const refusal = renamed ? orgNameRefusal(team, name) : null;
  if (refusal) return { error: refusal };
  const ownLogo = myTeam.cause !== "restart", lostName = renamed ? renameToOrg(team, name, ownLogo) : undefined;
  leaveAmateur(team);
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) {
    const p = state.players[id ?? ""];
    if (!p) continue;
    // Objectif promis à un joueur de ranked (amateurTalks.js) : remplacé par le vrai contrat.
    const { amateur, promise, ...contract } = /** @type {any} */ (p.contract ?? {});
    p.contract = { ...contract, teamId: team.id, salary: p.role === "coach" ? coachPay(p) : salaryFor(ovrOf(p), p.region), seasonsLeft: Math.max(contract.seasonsLeft ?? 0, 1) };
  }
  career.budgets[team.id] = (career.budgets[team.id] ?? 0) + clubRevenue(team);
  // Org fondée par l'utilisateur : CEO et GM, org réappliquée au chargement (careerStore.js).
  // Une équipe reprise en cours de carrière garde son logo si elle garde son nom. L'org fondée avant celle-ci en reste une.
  if (career.userOrg && career.userOrg.teamId !== team.id) (career.pastOrgs ??= []).push(career.userOrg);
  career.userOrg = { teamId: team.id, season: career.season, formerName: myTeam.formerName, renamed: renamed || ownLogo, ...(lostName ? { lostName } : {}) };
  applyUserOrgLogo(team, career.userOrg);
  team.rating = teamRating(team, state.players);
  return {};
}

/**
 * Fin de la période amateur : l'équipe redevient une org (passage pro, ou retour de l'org retirée). Une équipe redevenue
 * amateur après le retrait de son org n'est plus suivie dans career.myTeam (sauf si c'était une équipe My Team).
 * @param {Team} team
 */
export function leaveAmateur(team) {
  const career = /** @type {any} */ (state.career);
  const myTeam = /** @type {MyTeam | undefined} */ (career?.myTeam);
  team.org = true;
  if (!myTeam || myTeam.teamId !== team.id) return;
  if (myTeam.cause) {
    delete career.withdrawnOrgs?.[team.id];
    delete /** @type {any} */ (team).withdrawn;
    if (!myTeam.wasMyTeam) {
      delete career.myTeam;
      return;
    }
    delete myTeam.cause;
    delete myTeam.wasMyTeam;
  }
  myTeam.status = "pro";
  myTeam.proSeason = career.season;
}

// ---------- Équipe amateur (org retirée) ----------

/**
 * L'org de l'utilisateur se retire (org vendue, clubEvents.js), ou il reprend une équipe sans org : l'équipe est amateur. Les titulaires restent
 * sans salaire ; le remplaçant et la réserve deviennent libres, liés au roster (ils reviennent sans salaire si on les rappelle).
 * @param {{ players: Record<string, Player>, prospects: Player[], teams: Team[] }} world
 * @param {Team} team
 * @param {number} season saison qui commence (première saison amateur)
 * @param {"orgSold" | "restart"} [cause]
 * @returns {string[]} joueurs libérés
 */
export function goAmateur(world, team, season, cause = "orgSold") {
  const career = /** @type {any} */ (state.career);
  const starters = new Set(lineupIds(team, world.players).filter((id) => world.players[id]?.role !== "coach"));
  const released = team.playerIds.filter((id) => !starters.has(id) && world.players[id]);
  for (const id of released) {
    const p = world.players[id];
    delete world.players[id];
    world.prospects.push({ ...asFreeProspect(p), tiedTo: team.id });
  }
  team.playerIds = team.playerIds.filter((id) => starters.has(id));
  // Plus d'org, plus de contrat : les titulaires et le coach restent sans salaire ni durée.
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) {
    const p = world.players[id ?? ""];
    if (p) p.contract = { ...amateurContract(team.id), ...(p.contract?.position ? { position: p.contract.position } : {}) };
  }
  const previous = /** @type {MyTeam | undefined} */ (career.myTeam);
  /** @type {MyTeam} */
  const myTeam = { teamId: team.id, season, formerName: previous?.teamId === team.id ? previous.formerName : team.name, status: "ranked", cause, wasMyTeam: previous?.teamId === team.id };
  career.myTeam = myTeam;
  team.rating = teamRating(team, world.players);
  return released;
}

/**
 * Chance qu'un joueur de l'équipe amateur reste sans salaire quand une org le veut : réputation du manager, moins
 * l'attrait d'un joueur bien au-dessus du niveau de sa région.
 * @param {Player} p
 * @param {number} reputation 0 à 100
 */
export function stayChance(p, reputation) {
  const A = AMATEUR_TEAM;
  const star = Math.max(0, ovrOf(p) - regionLevel(p.region)) / A.starPenalty;
  return Math.min(A.maxStay, Math.max(A.minStay, A.stayBase + (A.stayFromReputation * reputation) / 100 - star));
}

/**
 * Fenêtre de transferts : chaque joueur de l'équipe amateur de l'utilisateur (sans salaire, listé comme libre) qu'une org IA
 * de sa région veut peut partir pour un vrai contrat, s'il n'est pas retenu (stayChance). Seulement une équipe redevenue
 * amateur après le retrait de son org ou reprise en cours de carrière : les joueurs de ranked d'une équipe My Team l'ont rejointe pour ce projet.
 * @param {{ players: Record<string, Player>, prospects: Player[], teams: Team[], coachPool?: any[] }} world
 * @param {Record<string, number>} budgets
 * @param {() => number} [rng]
 * @returns {{ kind: "player", playerId: string, fromTeamId: string, toTeamId: string, fee: number, total: number, reason: string }[]}
 */
export function amateurDepartures(world, budgets, rng = Math.random) {
  const career = state.career;
  const team = world.teams.find((t) => t.id === career?.userTeamId);
  if (!team || !isRankedTeam(team.id) || !career?.myTeam?.cause) return [];
  const reputation = managerReputation().total;
  const moves = [];
  for (const id of [...team.playerIds]) {
    const p = world.players[id];
    if (!p || p.role === "coach" || ovrOf(p) < regionLevel(team.region) - AMATEUR_TEAM.attractiveGap) continue;
    const buyer = buyerFor(world, budgets, team, p);
    if (!buyer) continue;
    if (rng() < stayChance(p, reputation)) {
      noteKeptPlayer(career);
      continue;
    }
    const salary = salaryFor(ovrOf(p), buyer.region);
    // Don éventuel à l'équipe amateur (roulette, economy/donation.js) : il va dans la caisse de l'utilisateur.
    const gift = rollDonation(p, (budgets[buyer.id] ?? 0) - salary, rng);
    budgets[buyer.id] = (budgets[buyer.id] ?? 0) - gift;
    budgets[team.id] = (budgets[team.id] ?? 0) + gift;
    team.playerIds = team.playerIds.filter((x) => x !== id);
    p.teamId = buyer.id;
    p.teamName = buyer.name;
    p.contract = { teamId: buyer.id, salary, seasonsLeft: AMATEUR_TEAM.contractSeasons };
    buyer.playerIds.push(id);
    releaseSurplus(/** @type {any} */ (world), buyer);
    buyer.rating = teamRating(buyer, world.players);
    moves.push({ kind: /** @type {const} */ ("player"), playerId: id, fromTeamId: team.id, toTeamId: buyer.id, fee: gift, total: gift, reason: "amateurLeave" });
  }
  team.rating = teamRating(team, world.players);
  return moves;
}

/** Org IA de la région qui veut le joueur : il serait meilleur que son plus faible titulaire, et elle peut payer un an de salaire. */
function buyerFor(/** @type {any} */ world, /** @type {Record<string, number>} */ budgets, /** @type {Team} */ from, /** @type {Player} */ p) {
  const salary = salaryFor(ovrOf(p), from.region);
  return world.teams
    .filter((/** @type {Team} */ t) => t.id !== from.id && t.region === from.region && isOrg(t) && (budgets[t.id] ?? 0) >= salary)
    .map((/** @type {Team} */ t) => ({ t, weakest: Math.min(...squadOf(t, world.players).starters.map((id) => ovrOf(world.players[id]))) }))
    .filter((/** @type {any} */ x) => ovrOf(p) >= x.weakest + AMATEUR_TEAM.upgradeGap)
    .sort((/** @type {any} */ a, /** @type {any} */ b) => (budgets[b.t.id] ?? 0) - (budgets[a.t.id] ?? 0))[0]?.t ?? null;
}
