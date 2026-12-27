// @ts-check
// Académie offerte par un club champion du monde à une autre org de sa région (Gauthier, 27/12/2026 ; réglages ACADEMY.funding).
// L'org aidée la fait vivre ensuite : elle forme des jeunes de la région, et l'académie compte dans le bilan des régions.
import { state } from "../../app/state.js";
import { ACADEMY } from "../rules/economy.js";
import { isOrg } from "../players/players.js";
import { academyFoundingCost, aiAcademies, budgetOf, keepLists, liveWorld, userTeam } from "./academyCore.js";
import { openAcademy } from "./aiAcademies.js";

/** Prix payé par l'utilisateur ($K). */
export const fundingCost = () => Math.round(academyFoundingCost(userTeam()?.region) * ACADEMY.funding.costShare);

/** Clubs que l'utilisateur peut aider : vide sans titre mondial récent. Un club dans le rouge fermerait aussitôt son académie. */
export function fundableClubs() {
  const team = userTeam();
  const champion = (state.career?.history ?? []).slice(-ACADEMY.funding.titleSeasons).some((/** @type {any} */ h) => h.champion === team?.id);
  if (!team || !isOrg(team) || !champion) return [];
  return state.teams.filter((t) => t.region === team.region && t.id !== team.id && isOrg(t) && !aiAcademies()[t.id] && (state.career.budgets[t.id] ?? 0) > 0);
}

/** Paie l'académie d'un club de la région, une fois par saison. Renvoie { error } si ce n'est pas possible. */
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
  keepLists(world);
  return {};
}
