// @ts-check
// Roster sans org pris par l'utilisateur (Gauthier 04/12/2026) : il en devient le CEO et le GM et professionnalise
// le club. L'équipe devient une org (revenus de structure par défaut de sa région, salaires au barème, budget d'une
// saison de revenus, comme une org qui revient : clubEvents.js, resumeStructure), sous son nom actuel ou un nouveau
// nom choisi par l'utilisateur. Enregistré dans career.userOrg, réappliqué au chargement (careerStore.js).
import { state } from "../../app/state.js";
import { ovrOf, salaryFor, isOrg } from "../players/players.js";
import { coachPay } from "./coaches.js";
import { coachingOf } from "./coachInfluence.js";
import { clubRevenue, renameTeam } from "./clubs.js";
import { lineupIds, teamRating } from "./lineup.js";
import { moraleOf } from "../players/morale.js";
import { isClubName, RENAME } from "../rules/orgNames.js";
import { sendMessage } from "../career/inbox.js";
import { bookMoney, officeOf, officePrice } from "./clubOffice.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {{ name: string, logo?: string, renamed: boolean, players: string[] }} LostName vrai nom de club abandonné : logo d'alors, joueurs déçus */
/** @typedef {{ teamId: string, season: number, formerName: string, renamed: boolean, lostName?: LostName }} UserOrg */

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
 * L'équipe devient une org sous un nouveau nom : ses joueurs sont déçus s'ils portaient un vrai nom de club.
 * @param {Team} team
 * @param {string} name
 * @param {boolean} [ownLogo] elle avait déjà un logo à ses initiales (équipe My Team)
 * @returns {LostName | undefined} ce qu'il faut pour revenir en arrière ; rien pour un nom pour rire
 */
export function renameToOrg(team, name, ownLogo = false) {
  const lost = isClubName(team.name) ? { name: team.name, logo: /** @type {any} */ (team).logo, renamed: ownLogo, players: team.playerIds.filter((id) => state.players[id]) } : undefined;
  if (lost) {
    addMorale(lost.players, -RENAME.morale);
    say(team, "We were proud to play as {team}. Losing that name hurts, for all of us.", lost.name);
  }
  renameTeam(team, name, state.players);
  return lost;
}

function addMorale(/** @type {string[]} */ ids, /** @type {number} */ delta) {
  for (const id of ids) {
    const p = /** @type {any} */ (state.players[id]);
    p.morale = Math.max(0, Math.min(100, moraleOf(p) + delta));
  }
}

/** Message du premier titulaire au manager, au nom de l'équipe. */
function say(/** @type {Team} */ team, /** @type {string} */ key, /** @type {string} */ name) {
  const speaker = state.players[lineupIds(team, state.players)[0]];
  if (speaker) sendMessage(state.career, { from: "player", step: "Off-season", playerId: speaker.id, params: { player: speaker.name, team: name }, key, tab: "roster" });
}

/** Vrai nom que l'org de l'utilisateur peut reprendre, et son prix en K$ ; null s'il n'y en a pas. */
export function lostOrgName(/** @type {any} */ career) {
  const org = /** @type {UserOrg | undefined} */ (career.userOrg);
  return org?.lostName && org.teamId === career.userTeamId ? { name: org.lostName.name, cost: officePrice(officeOf(career), RENAME.cost) } : null;
}

/** Reprend le vrai nom et le logo d'avant : le moral perdu revient aux joueurs encore là, avec un peu plus de confiance. */
export function restoreOrgName(/** @type {any} */ career) {
  const offer = lostOrgName(career);
  const team = /** @type {any} */ (state.teams.find((t) => t.id === career.userTeamId));
  if (!offer || !team) return { error: "This club has no former name to take back." };
  const refusal = orgNameRefusal(team, offer.name);
  if (refusal) return { error: refusal };
  if ((career.budgets[team.id] ?? 0) < offer.cost) return { error: "Not enough budget." };
  const { lostName, ...org } = /** @type {Required<UserOrg>} */ (career.userOrg);
  bookMoney(career, "name", -offer.cost);
  renameTeam(team, lostName.name, state.players);
  team.logo = lostName.logo;
  career.userOrg = { ...org, renamed: lostName.renamed };
  addMorale(lostName.players.filter((id) => team.playerIds.includes(id)), RENAME.morale + RENAME.trust);
  say(team, "You gave us back the name {team}. That means a lot: we trust you more than ever.", lostName.name);
  return null;
}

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
  let lostName;
  if (name && name !== formerName) {
    const refusal = orgNameRefusal(team, name);
    if (refusal) return { error: refusal };
    lostName = renameToOrg(team, name);
  }
  team.org = true;
  /** @type {UserOrg} */
  const org = { teamId: team.id, season: state.career.season, formerName, renamed: team.name !== formerName, ...(lostName ? { lostName } : {}) };
  state.career.userOrg = org;
  applyUserOrgLogo(team, org);
  // Les joueurs et le coach passent pro : salaire au barème de leur niveau, au moins une saison de contrat.
  for (const id of [...team.playerIds, team.coachId].filter(Boolean)) {
    const p = state.players[id ?? ""];
    if (!p) continue;
    p.contract = { ...p.contract, teamId: team.id, salary: p.role === "coach" ? coachPay(p) : salaryFor(ovrOf(p), p.region), seasonsLeft: Math.max(p.contract?.seasonsLeft ?? 0, 1) };
  }
  // Budget de départ : une saison de revenus de structure (la trésorerie d'un roster sans org est nulle).
  state.career.budgets[team.id] = clubRevenue(team);
  team.rating = teamRating(team, state.players);
  return {};
}
