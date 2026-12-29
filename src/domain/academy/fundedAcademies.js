// @ts-check
// Académie payée par un club champion du monde à une autre équipe de sa région (Gauthier, 27/12/2026 ; réglages ACADEMY.funding).
// Petite équipe (sans org, ou peu de revenus) : le club payeur reste son parrain (academy.sponsor) et paie chaque saison
// l'entretien et le coach, jamais les salaires des jeunes. Les autres orgs font vivre l'académie elles-mêmes.
import { state } from "../../app/state.js";
import { ACADEMY } from "../rules/economy.js";
import { isOrg } from "../players/players.js";
import { clubRevenue } from "../clubs/clubs.js";
import { coachPay, coachSalary } from "../clubs/coaches.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { academyFoundingCost, academyUpkeep, aiAcademies, budgetOf, keepLists, liveWorld, userTeam } from "./academyCore.js";
import { academyRunningCost } from "./academyShared.js";
import { aiCoachPick, openAcademy } from "./aiAcademies.js";

/** @typedef {import("../market/offseason.js").Team} Team */

/** Prix payé par l'utilisateur ($K). */
export const fundingCost = () => Math.round(academyFoundingCost(userTeam()?.region) * ACADEMY.funding.costShare);

/** Petite équipe : son parrain paie aussi l'entretien et le coach. */
export const isSmallTeam = (/** @type {Team} */ team) => !isOrg(team) || clubRevenue(team) < ACADEMY.funding.smallRevenue;

/** Dernière saison où le dernier titre mondial du club permet de payer une académie, ou null sans titre. */
function fundingUntil() {
  const id = userTeam()?.id;
  const title = (state.career?.history ?? []).findLast((/** @type {any} */ h) => h.champion === id);
  return title ? title.season + ACADEMY.funding.titleSeasons : null;
}

/**
 * Où en est l'utilisateur : pas d'org, pas de titre récent, déjà payé cette saison, aucune équipe à aider, ou possible.
 * La fenêtre de transferts est vérifiée par l'appelant (app/academyActions.js).
 * @returns {{ kind: "noOrg" | "noTitle" | "done" | "noTeam" | "ready", until: number | null }} until : dernière saison possible
 */
export function fundingState() {
  const until = fundingUntil();
  if (!isOrg(userTeam())) return { kind: "noOrg", until: null };
  if (until == null || state.career.season > until) return { kind: "noTitle", until: null };
  if (state.career.fundedAcademySeason === state.career.season) return { kind: "done", until };
  return { kind: fundableClubs().length ? "ready" : "noTeam", until };
}

/**
 * Équipes de la région que l'utilisateur peut aider, sans org comprises : vide sans titre mondial récent.
 * Une org dans le rouge fermerait aussitôt son académie.
 */
export function fundableClubs() {
  const team = userTeam();
  const until = fundingUntil();
  if (!team || !isOrg(team) || until == null || state.career.season > until) return [];
  return state.teams.filter((t) => t.region === team.region && t.id !== team.id && !aiAcademies()[t.id] && (!isOrg(t) || (state.career.budgets[t.id] ?? 0) > 0));
}

/** Ce que l'utilisateur paierait ensuite chaque saison pour cette équipe ($K) : entretien et coach, 0 pour une org qui a les moyens. */
export function yearlyCostFor(/** @type {Team} */ team) {
  if (!isSmallTeam(team)) return 0;
  const coach = aiCoachPick(liveWorld(), team.region);
  return academyUpkeep(team.region) + (coach ? coachPay(coach) : coachSalary(ACADEMY.trainee.coaching[1]));
}

/** Paie l'académie d'une équipe de la région, une fois par saison. Renvoie { error } si ce n'est pas possible. */
export function fundAcademy(/** @type {string} */ teamId) {
  const career = state.career;
  const club = fundableClubs().find((t) => t.id === teamId);
  if (!club) return { error: "You cannot fund an academy for this club." };
  if (career.fundedAcademySeason === career.season) return { error: "You have already funded an academy this season." };
  const cost = fundingCost();
  if (budgetOf() < cost) return { error: "You do not have enough money to fund this academy." };
  career.budgets[career.userTeamId] -= cost;
  career.fundedAcademySeason = career.season;
  const world = liveWorld();
  openAcademy(/** @type {any} */ (world), aiAcademies(), club, career.season);
  if (isSmallTeam(club)) aiAcademies()[club.id].sponsor = career.userTeamId;
  keepLists(world);
  return {};
}

// ---------- Parrainage : entretien et coach payés chaque saison ----------

/** Académies qu'un club fait vivre (par défaut celui de l'utilisateur), avec leur coût par saison. */
export function sponsoredAcademies(clubId = state.career?.userTeamId) {
  if (!clubId) return [];
  return Object.entries(aiAcademies())
    .filter(([, a]) => a.sponsor === clubId)
    .map(([teamId, academy]) => ({ teamId, academy, cost: academyRunningCost(academy, academyUpkeep(academy.region)) }));
}

/** Total payé par l'utilisateur pour ces académies, par saison ($K). */
export const sponsoringCost = () => sponsoredAcademies().reduce((s, a) => s + a.cost, 0);

/** Fin de saison : chaque parrain paie. L'équipe aidée ne repaie pas ces frais à l'intersaison (aiAcademies.js). */
export function paySponsors() {
  const { budgets, season } = state.career;
  for (const payer of state.teams.filter(isOrg)) {
    for (const { academy, cost } of sponsoredAcademies(payer.id)) {
      budgets[payer.id] = (budgets[payer.id] ?? 0) - cost;
      academy.sponsorPaid = season;
    }
  }
}

/** L'utilisateur arrête de payer : l'équipe assume seule, et une équipe sans org perd son académie à l'intersaison. */
export function stopSponsoring(/** @type {string} */ teamId) {
  const academy = aiAcademies()[teamId];
  if (!academy || academy.sponsor !== state.career.userTeamId) return { error: "You do not pay for this academy." };
  delete academy.sponsor;
  return {};
}

/** Une nouvelle structure reprend une équipe parrainée : l'académie suit le roster, et c'est elle qui la paie désormais. */
export function handOverAcademy(/** @type {string} */ fromId, /** @type {string} */ toId) {
  const academies = aiAcademies();
  if (!academies[fromId] || academies[toId]) return;
  academies[toId] = academies[fromId];
  delete academies[fromId];
  delete academies[toId].sponsor;
}
