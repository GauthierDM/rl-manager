// @ts-check
// Mode My Team (Gauthier 04/12/2026) : l'utilisateur prend la place d'un roster et le remplace par 3 joueurs de ranked
// de la région, sous un nom à lui. L'équipe part sans org et sans argent ; tant qu'elle n'est pas pro, elle ne recrute que
// des joueurs de ranked (jamais passés pro). Les anciens joueurs et le coach deviennent libres (les IA les recrutent
// pendant la pré-saison). Enregistré dans career.myTeam, réappliqué au chargement (careerStore.js).
import { state } from "../../app/state.js";
import { renameTeam } from "./clubs.js";
import { teamRating } from "./lineup.js";
import { cleanName, orgNameRefusal } from "./userOrg.js";
import { asFreeProspect } from "../academy/academyShared.js";
import { freeCoach } from "./coaches.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {{ teamId: string, season: number, formerName: string, status: "ranked" | "pro", openPlayoffs: number, proSeason?: number }} MyTeam */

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
  const myTeam = { teamId: team.id, season: career.season, formerName, status: "ranked", openPlayoffs: 0 };
  career.myTeam = myTeam;
  team.rating = teamRating(team, state.players);
  return {};
}
