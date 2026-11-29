// @ts-check
// Composition d'équipe : les 3 meilleurs OVR jouent, les autres sont remplaçants.
// S'il manque un titulaire, le coach joue avec son OVR de joueur.
// Une équipe avec coach peut se contenter de 3 joueurs : le coach est alors le remplaçant.
// Un blessé ne joue que si ni un joueur valide ni le coach ne peuvent le remplacer (sim/injuries.js).
import { ovrOf } from "../data/players.js";
import { ROSTER } from "../data/playerRules.js";
import { positionModifier } from "./positions.js";
import { isInjured, injuryMalus } from "./injuries.js";

/**
 * @param {{ playerIds: string[], coachId?: string | null }} team
 * @param {Record<string, import("../data/players.js").Player>} players
 * @returns {string[]}
 */
export function lineupIds(team, players) {
  const byOvr = [...team.playerIds].sort((a, b) => ovrOf(players[b]) - ovrOf(players[a]));
  const starters = byOvr.filter((id) => !isInjured(players[id])).slice(0, ROSTER.starters);
  if (starters.length < ROSTER.starters && team.coachId && players[team.coachId]) starters.push(team.coachId);
  // Dernier recours : les blessés jouent diminués plutôt que de laisser une place vide.
  for (const id of byOvr) if (starters.length < ROSTER.starters && isInjured(players[id])) starters.push(id);
  return starters;
}

/** Nombre de joueurs visé : le coach compte comme remplaçant. */
export const rosterTarget = (/** @type {{ coachId?: string | null }} */ team) => (team.coachId ? ROSTER.starters : ROSTER.size);

/** Note d'équipe = moyenne des OVR des titulaires, moins le malus de postes (sim/positions.js). */
export function teamRating(/** @type {Parameters<typeof lineupIds>[0]} */ team, /** @type {Parameters<typeof lineupIds>[1]} */ players) {
  const ids = lineupIds(team, players);
  const avg = ids.reduce((s, id) => s + ovrOf(players[id]) - injuryMalus(players[id]), 0) / Math.max(1, ids.length);
  return avg + positionModifier(ids.map((id) => players[id]));
}
