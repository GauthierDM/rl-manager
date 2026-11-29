// @ts-check
// Blessures (docs/design.md, section 1 « Blessures »). Fonctions pures : rng injectable.
// Une blessure est stockée sur le joueur : p.injury = { eventsLeft }, sauvegardée avec la carrière.
import { INJURY } from "../data/playerRules.js";
import { pickByWeight } from "../core/random.js";

/** @typedef {import("../data/players.js").Player & { injury?: { eventsLeft: number } }} InjurablePlayer */

/** Vrai si le joueur est blessé. */
export const isInjured = (/** @type {InjurablePlayer | undefined} */ p) => (p?.injury?.eventsLeft ?? 0) > 0;

/** Événements restants avant le retour (0 si valide). */
export const injuryEventsLeft = (/** @type {InjurablePlayer | undefined} */ p) => p?.injury?.eventsLeft ?? 0;

/** Malus d'OVR de match d'un joueur qui joue blessé. */
export const injuryMalus = (/** @type {InjurablePlayer | undefined} */ p) => (isInjured(p) ? INJURY.playHurtMalus : 0);

/**
 * Fin d'un événement de la saison : les blessés se rapprochent du retour, puis de nouvelles blessures
 * sont tirées (sauf à la fenêtre entre les splits, qui ne fait que reposer).
 * Les coachs ne se blessent pas. Renvoie les ids des nouveaux blessés.
 * @param {{ playerIds: string[] }[]} teams
 * @param {Record<string, InjurablePlayer>} players
 * @param {{ rollNew?: boolean }} [options]
 * @param {import("../core/random.js").Rng} [rng]
 * @returns {string[]}
 */
export function advanceInjuries(teams, players, { rollNew = true } = {}, rng = Math.random) {
  /** @type {string[]} */
  const injured = [];
  for (const team of teams) {
    for (const id of team.playerIds) {
      const p = players[id];
      if (!p) continue;
      if (isInjured(p)) {
        const left = /** @type {{ eventsLeft: number }} */ (p.injury).eventsLeft - 1;
        if (left > 0) p.injury = { eventsLeft: left };
        else delete p.injury;
      } else if (rollNew && rng() < INJURY.chancePerEvent) {
        p.injury = { eventsLeft: pickByWeight(rng, INJURY.durations, (d) => d.weight).events };
        injured.push(id);
      }
    }
  }
  return injured;
}

/** Intersaison : tout le monde est guéri. */
export function healAll(/** @type {Record<string, InjurablePlayer>} */ players) {
  for (const p of Object.values(players)) delete p.injury;
}
