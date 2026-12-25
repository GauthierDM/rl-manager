// @ts-check
// Roster sans org pris par l'utilisateur (Gauthier 04/12/2026) : il en devient le CEO et le GM et professionnalise
// le club. L'équipe devient une org (revenus de structure par défaut de sa région, salaires au barème, budget d'une
// saison de revenus, comme une org qui revient : clubEvents.js, resumeStructure), sous son nom actuel ou un nouveau
// nom choisi par l'utilisateur. Enregistré dans career.userOrg, réappliqué au chargement (careerStore.js).
import { state } from "../../app/state.js";
import { ovrOf, salaryFor, isOrg } from "../players/players.js";
import { coachSalary } from "./coaches.js";
import { coachingOf } from "./coachInfluence.js";
import { clubRevenue, renameTeam } from "./clubs.js";
import { teamRating } from "./lineup.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {{ teamId: string, season: number, formerName: string, renamed: boolean }} UserOrg */

/** Longueur maximale d'un pseudo ou d'un nom d'org saisi par l'utilisateur. */
export const NAME_MAX = 24;

/** Nom saisi nettoyé (espaces en trop retirés, longueur bornée) ; "" s'il est vide. */
export const cleanName = (/** @type {unknown} */ value) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);

/**
 * Refus éventuel du nom d'org : vide, ou déjà pris par une autre équipe.
 * @param {Team} team
 * @param {string} name
 * @returns {string | null}
 */
export function orgNameRefusal(team, name) {
  const clean = cleanName(name);
  if (!clean) return "Choose a name for your org.";
  const taken = state.teams.some((t) => t.id !== team.id && t.name.toLowerCase() === clean.toLowerCase());
  return taken ? "Another team already has this name." : null;
}

/** Logo d'une org renommée par l'utilisateur : initiales générées (le logo du roster d'avant n'est plus le sien). */
export const applyUserOrgLogo = (/** @type {any} */ team, /** @type {UserOrg | null | undefined} */ org) => {
  if (org?.teamId === team.id && org?.renamed) team.logo = `user-org-${team.id}`;
};

/**
 * Professionnalise le roster sans org de l'utilisateur, au début de la carrière (avant startCareer).
 * @param {Team} team
 * @param {{ orgName?: string | null }} [opts] nouveau nom (absent ou identique : il garde son nom)
 * @returns {{ error?: string }}
 */
export function foundUserOrg(team, { orgName = null } = {}) {
  if (!state.career) return { error: "No career." };
  if (isOrg(team)) return { error: "This team already has an org." };
  const formerName = team.name;
  const name = cleanName(orgName);
  if (name && name !== formerName) {
    const refusal = orgNameRefusal(team, name);
    if (refusal) return { error: refusal };
    renameTeam(team, name, state.players);
  }
  team.org = true;
  /** @type {UserOrg} */
  const org = { teamId: team.id, season: state.career.season, formerName, renamed: team.name !== formerName };
  state.career.userOrg = org;
  applyUserOrgLogo(team, org);
  // Les joueurs et le coach passent pro : salaire au barème de leur niveau, au moins une saison de contrat.
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) {
    const p = state.players[id ?? ""];
    if (!p) continue;
    p.contract = { ...p.contract, teamId: team.id, salary: p.role === "coach" ? coachSalary(coachingOf(p)) : salaryFor(ovrOf(p), p.region), seasonsLeft: Math.max(p.contract?.seasonsLeft ?? 0, 1) };
  }
  // Budget de départ : une saison de revenus de structure (la trésorerie d'un roster sans org est nulle).
  state.career.budgets[team.id] = clubRevenue(team);
  team.rating = teamRating(team, state.players);
  return {};
}
