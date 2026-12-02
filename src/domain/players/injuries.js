// @ts-check
// Blessures (docs/design.md, section 1 « Blessures »). Fonctions pures : rng injectable.
// Une blessure est stockée sur le joueur : p.injury = { eventsLeft }, sauvegardée avec la carrière.
// Maladie longue (section 7) : p.illness = { eventsLeft, ovrLoss }, ne guérit pas à l'intersaison ; perte d'OVR au retour.
// Un malade est indisponible comme un blessé (isInjured vrai), la composition et le malus de match ne font pas la différence.
import { INJURY, ILLNESS } from "../rules/playerRules.js";
import { pickByWeight, randInt } from "../../shared/random.js";
import { ovrOf, shiftOvr } from "./players.js";

/** @typedef {import("./players.js").Player & { injury?: { eventsLeft: number }, illness?: { eventsLeft: number, ovrLoss: number } }} InjurablePlayer */

/** Vrai si le joueur a une maladie longue. */
export const isIll = (/** @type {InjurablePlayer | undefined} */ p) => (p?.illness?.eventsLeft ?? 0) > 0;

/** Vrai si le joueur est blessé ou malade (indisponible). */
export const isInjured = (/** @type {InjurablePlayer | undefined} */ p) => (p?.injury?.eventsLeft ?? 0) > 0 || isIll(p);

/** Événements restants avant le retour (0 si valide) : le plus long de la blessure et de la maladie. */
export const injuryEventsLeft = (/** @type {InjurablePlayer | undefined} */ p) => Math.max(p?.injury?.eventsLeft ?? 0, p?.illness?.eventsLeft ?? 0);

/** Malus d'OVR de match d'un joueur qui joue blessé. */
export const injuryMalus = (/** @type {InjurablePlayer | undefined} */ p) => (isInjured(p) ? INJURY.playHurtMalus : 0);

/**
 * Fin d'un événement de la saison : les blessés se rapprochent du retour, puis de nouvelles blessures
 * sont tirées (sauf à la fenêtre entre les splits, qui ne fait que reposer).
 * Les coachs ne se blessent pas. Renvoie les ids des nouveaux blessés.
 * @param {{ playerIds: string[] }[]} teams
 * @param {Record<string, InjurablePlayer>} players
 * @param {{ rollNew?: boolean }} [options]
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {string[]}
 */
export function advanceInjuries(teams, players, { rollNew = true } = {}, rng = Math.random) {
  /** @type {string[]} */
  const injured = [];
  for (const team of teams) {
    for (const id of team.playerIds) {
      const p = players[id];
      if (!p) continue;
      // Blessure en cours : on la fait avancer. Un malade sans blessure (p.injury absent) n'est ni soigné ni re-blessé ici.
      if (p.injury) {
        const left = p.injury.eventsLeft - 1;
        if (left > 0) p.injury = { eventsLeft: left };
        else delete p.injury;
      } else if (isIll(p)) {
        continue;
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

/**
 * Fin d'un événement de la saison, pour les maladies longues : les malades se rapprochent du retour (et perdent
 * leur OVR en revenant), puis de nouvelles maladies sont tirées (sauf à la fenêtre entre les splits).
 * Les coachs ne tombent pas malades.
 * @param {{ playerIds: string[] }[]} teams
 * @param {Record<string, InjurablePlayer>} players
 * @param {{ rollNew?: boolean }} [options]
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {{ fallen: { id: string, events: number }[], recovered: { id: string, ovrLoss: number }[] }}
 */
export function advanceIllnesses(teams, players, { rollNew = true } = {}, rng = Math.random) {
  const fallen = [];
  const recovered = [];
  for (const team of teams) {
    for (const id of team.playerIds) {
      const p = players[id];
      if (!p || p.role === "coach") continue;
      if (isIll(p)) {
        const illness = /** @type {{ eventsLeft: number, ovrLoss: number }} */ (p.illness);
        if (--illness.eventsLeft > 0) continue;
        recovered.push({ id, ovrLoss: recoverFromIllness(p, illness.ovrLoss) });
      } else if (rollNew && rng() < ILLNESS.chancePerEvent) {
        const events = randInt(rng, ILLNESS.events[0], ILLNESS.events[1]);
        p.illness = { eventsLeft: events, ovrLoss: randInt(rng, ILLNESS.ovrLoss[0], ILLNESS.ovrLoss[1]) };
        fallen.push({ id, events });
      }
    }
  }
  return { fallen, recovered };
}

/** Retour de maladie : l'OVR et le potentiel baissent de ovrLoss (stats bornées). Retourne la perte réelle d'OVR. */
export function recoverFromIllness(/** @type {InjurablePlayer} */ p, /** @type {number} */ ovrLoss) {
  const before = ovrOf(p);
  shiftOvr(p, -ovrLoss);
  p.potential = Math.max(Math.ceil(ovrOf(p)), p.potential - ovrLoss);
  delete p.illness;
  return Math.round(before - ovrOf(p));
}
