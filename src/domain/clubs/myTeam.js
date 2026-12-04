// @ts-check
// Mode My Team (Gauthier 04/12/2026) : l'utilisateur prend la place d'un roster et le remplace par 3 joueurs de ranked
// de la région, sous un nom à lui. L'équipe part sans org et sans argent ; tant qu'elle n'est pas pro, elle ne recrute que
// des joueurs de ranked (jamais passés pro). Les anciens joueurs et le coach deviennent libres (les IA les recrutent
// pendant la pré-saison). Enregistré dans career.myTeam, réappliqué au chargement (careerStore.js).
import { state } from "../../app/state.js";
import { renameTeam, clubRevenue } from "./clubs.js";
import { teamRating } from "./lineup.js";
import { cleanName, orgNameRefusal } from "./userOrg.js";
import { asFreeProspect } from "../academy/academyShared.js";
import { freeCoach, coachSalary } from "./coaches.js";
import { coachingOf } from "./coachInfluence.js";
import { ovrOf, salaryFor } from "../players/players.js";
import { MY_TEAM_PRO } from "../rules/economy.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {{ teamId: string, season: number, formerName: string, status: "ranked" | "pro", proSeason?: number }} MyTeam */

/** Joueurs de ranked à choisir au départ. */
export const MY_TEAM_SIZE = 3;
/** Durée du contrat (saisons) des joueurs de ranked choisis au départ. */
const START_SEASONS = 2;

/** Vrai si l'équipe de l'utilisateur est une équipe My Team encore en ranked (pas pro). */
export const isRankedTeam = (/** @type {string | null | undefined} */ teamId = state.career?.userTeamId) =>
  Boolean(teamId) && state.career?.myTeam?.teamId === teamId && state.career.myTeam.status === "ranked";

/** Vrai si un joueur est un joueur de ranked : libre et jamais passé pro. */
export const isRankedPlayer = (/** @type {Player} */ p) => !p.teamId && !(p.proYears > 0) && p.role !== "coach";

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
  const picked = [...new Set(playerIds)].map((id) => prospects.find((p) => p.id === id));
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
  career.prospects = prospects.filter((p) => !picked.includes(p));
  team.playerIds = picked.map((p) => {
    const player = /** @type {Player} */ (p);
    player.teamId = team.id;
    player.contract = { teamId: team.id, salary: 0, seasonsLeft: START_SEASONS };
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

/** Tournois d'une saison (archivée ou en cours) : Opens où l'équipe a fini dans le Top 8 (playoffs). */
const openPlayoffsIn = (/** @type {any} */ run, /** @type {string} */ teamId) =>
  (run?.splits ?? []).flatMap((/** @type {any} */ s) => s.opens ?? []).filter((/** @type {any} */ o) => {
    const i = (o.ranking ?? []).indexOf(teamId);
    return i >= 0 && i < 8;
  }).length;

/** Top 8 d'Open de l'équipe My Team depuis sa création (saisons passées et saison en cours). */
export function openPlayoffsOf(/** @type {string} */ teamId) {
  const career = state.career;
  const since = career?.myTeam?.season ?? 1;
  const past = (career?.history ?? []).filter((/** @type {any} */ h) => h.splits && h.season >= since);
  return [...past, career?.currentRun?.run].reduce((n, run) => n + openPlayoffsIn(run, teamId), 0);
}

/** Salaires pro d'une saison du roster (barème de son niveau) et du coach. */
export function proPayroll(/** @type {Team} */ team) {
  const players = team.playerIds.map((id) => state.players[id]).filter(Boolean);
  const coach = team.coachId ? state.players[team.coachId] : null;
  return players.reduce((sum, p) => sum + salaryFor(ovrOf(p), p.region), 0) + (coach ? coachSalary(coachingOf(coach)) : 0);
}

/**
 * Où en est l'équipe My Team sur la route du passage pro.
 * @returns {{ playoffs: number, playoffsNeeded: number, cash: number, cashNeeded: number, ready: boolean } | null}
 */
export function proProgress() {
  const career = state.career;
  const myTeam = career?.myTeam;
  if (!career || !myTeam || myTeam.status !== "ranked") return null;
  const team = /** @type {Team} */ (state.teams.find((t) => t.id === myTeam.teamId));
  if (!team) return null;
  const playoffs = openPlayoffsOf(team.id);
  const cash = Math.round(career.budgets[team.id] ?? 0);
  const cashNeeded = Math.ceil(proPayroll(team) * MY_TEAM_PRO.salaryCover);
  return { playoffs, playoffsNeeded: MY_TEAM_PRO.openPlayoffs, cash, cashNeeded, ready: playoffs >= MY_TEAM_PRO.openPlayoffs && cash >= cashNeeded };
}

/**
 * L'équipe My Team passe pro : elle devient une org (l'utilisateur en est le CEO et le GM), ses joueurs et son coach
 * touchent le salaire du barème (au moins une saison de contrat), les sponsors ajoutent une saison de revenus à sa caisse,
 * et le mercato s'ouvre à tous les joueurs.
 * @returns {{ error?: string }}
 */
export function turnPro() {
  const career = state.career;
  const progress = proProgress();
  if (!career || !progress) return { error: "Your team is already pro." };
  if (progress.playoffs < progress.playoffsNeeded) return { error: "Reach the playoffs (Top 8) of more Opens first." };
  if (progress.cash < progress.cashNeeded) return { error: "Not enough money to pay the salaries yet." };
  const myTeam = /** @type {MyTeam} */ (career.myTeam);
  const team = /** @type {Team} */ (state.teams.find((t) => t.id === myTeam.teamId));
  team.org = true;
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) {
    const p = state.players[id ?? ""];
    if (!p) continue;
    p.contract = { ...p.contract, teamId: team.id, salary: p.role === "coach" ? coachSalary(coachingOf(p)) : salaryFor(ovrOf(p), p.region), seasonsLeft: Math.max(p.contract?.seasonsLeft ?? 0, 1) };
  }
  career.budgets[team.id] = (career.budgets[team.id] ?? 0) + clubRevenue(team);
  myTeam.status = "pro";
  myTeam.proSeason = career.season;
  // Org fondée par l'utilisateur : CEO et GM, org réappliquée au chargement (careerStore.js).
  career.userOrg = { teamId: team.id, season: career.season, formerName: myTeam.formerName, renamed: true };
  team.rating = teamRating(team, state.players);
  return {};
}
