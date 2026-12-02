// @ts-check
// Impact du coach sur la force de l'équipe (docs/design.md, section 1 « Coach »).
// Fonctions pures, réutilisables par la simulation rapide et par le moteur de match.
import { COACHING } from "../rules/playerRules.js";

/** @typedef {import("../players/players.js").Player} Player */

/**
 * Note de coaching (0-99) : champ "coaching" de stats.json, sinon la stat mental du coach.
 * @param {Player | null | undefined} coach
 */
export const coachingOf = (coach) => (coach ? coach.stats.coaching ?? coach.stats.mental : COACHING.noCoach);

/**
 * Modificateur de note d'équipe dû au coach, à ajouter à la moyenne des titulaires.
 * Plus la pression est forte (Major, Worlds), plus le coach pèse.
 * Un coach qui joue (titulaire manquant) garde une présence mentale : la moitié de son effet (COACHING.playingFactor).
 * @param {{ coachId?: string | null }} team
 * @param {Record<string, Player>} players
 * @param {number} [pressure]
 * @param {string[]} [lineup] titulaires de la manche, pour détecter un coach sur le terrain
 */
export function coachModifier(team, players, pressure = 0, lineup = []) {
  const coach = team.coachId ? players[team.coachId] : null;
  const playing = !!coach && lineup.includes(team.coachId ?? "");
  const raw = (coachingOf(coach) - COACHING.baseline) * COACHING.perPoint * (playing ? COACHING.playingFactor : 1);
  const scaled = raw * (1 + COACHING.pressureWeight * pressure);
  return Math.min(COACHING.max, Math.max(COACHING.min, scaled));
}
