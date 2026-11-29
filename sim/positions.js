// @ts-check
// Postes en 3v3 (docs/design.md, section 1 « Postes ») : 1er, 2e et 3e homme. Fonctions pures.
import { POSITIONS } from "../data/playerRules.js";

/** @typedef {import("../data/players.js").Player} Player */
/** @typedef {"first" | "second" | "third"} Position */

/** Tendance offensive d'un joueur : attaque moins la moyenne défense / arrêts. */
const attackLean = (/** @type {Player} */ p) => p.stats.attack - (p.stats.defense + p.stats.goalkeeping) / 2;

/** Poste déduit des stats, pour un joueur sans poste connu. */
export function statPosition(/** @type {Player} */ p) {
  const lean = attackLean(p);
  return /** @type {Position} */ (lean >= 2 ? "first" : lean <= -2 ? "third" : "second");
}

/** Poste préféré du joueur. */
export const positionOf = (/** @type {Player} */ p) => /** @type {Position} */ (p.position ?? statPosition(p));

/** Poste tenu dans l'équipe : celui du contrat, sinon le poste préféré. */
export const assignedPosition = (/** @type {Player} */ p) => /** @type {Position} */ (p.contract?.position ?? positionOf(p));

/**
 * Postes de départ des 3 premiers joueurs d'un roster réel : les postes connus (stats.json) d'abord,
 * puis les autres joueurs du plus offensif au plus défensif sur les postes restants.
 * @param {Player[]} players
 * @param {Record<string, string | undefined>} known
 * @returns {Record<string, Position>}
 */
export function initialPositions(players, known) {
  /** @type {Record<string, Position>} */
  const out = {};
  const starters = players.slice(0, 3);
  const free = [...POSITIONS.list];
  for (const p of starters) {
    const pos = known[p.id];
    if (pos && free.includes(pos)) {
      out[p.id] = /** @type {Position} */ (pos);
      free.splice(free.indexOf(pos), 1);
    }
  }
  const rest = starters.filter((p) => !out[p.id]).sort((a, b) => attackLean(b) - attackLean(a));
  rest.forEach((p, i) => (out[p.id] = /** @type {Position} */ (free[i] ?? statPosition(p))));
  for (const p of players.slice(3)) out[p.id] = /** @type {Position} */ (known[p.id] ?? statPosition(p));
  return out;
}

/** Stats qui comptent à chaque poste : attaque en 1er homme, les deux en 2e, défense et arrêts en 3e. */
const POSITION_FIT = {
  first: (/** @type {Player["stats"]} */ s) => s.attack,
  second: (/** @type {Player["stats"]} */ s) => (s.attack + s.defense) / 2,
  third: (/** @type {Player["stats"]} */ s) => (s.defense + s.goalkeeping) / 2,
};

/**
 * Malus d'OVR de match d'un joueur placé à ce poste : 0 à son poste préféré ; ailleurs, un minimum
 * plus ce qui lui manque en stats pour ce poste par rapport à son poste préféré (POSITIONS.outOfPosition).
 * @param {Player} p
 * @param {Position} pos
 */
export function positionMalus(p, pos) {
  const pref = positionOf(p);
  if (pos === pref) return 0;
  const { min, perStatPoint, max } = POSITIONS.outOfPosition;
  const gap = Math.max(0, POSITION_FIT[pref](p.stats) - POSITION_FIT[pos](p.stats));
  return Math.min(max, min + perStatPoint * gap);
}

/** Malus d'OVR de match d'un joueur au poste qu'il tient dans l'équipe. */
export const outOfPositionMalus = (/** @type {Player} */ p) => positionMalus(p, assignedPosition(p));

/** Malus d'équipe pour les postes non couverts par les titulaires (deux 1er homme, aucun 3e homme…). */
export function missingPositionsMalus(/** @type {Player[]} */ lineup) {
  const covered = new Set(lineup.map(assignedPosition));
  return Math.max(0, Math.min(POSITIONS.list.length, lineup.length) - covered.size) * POSITIONS.missingMalus;
}

/**
 * Modificateur de note d'équipe (négatif ou nul) : postes non couverts,
 * plus la moyenne des malus des joueurs hors de leur poste.
 * @param {Player[]} lineup
 */
export function positionModifier(lineup) {
  const outOfPos = lineup.reduce((s, p) => s + outOfPositionMalus(p), 0) / Math.max(1, lineup.length);
  return -(missingPositionsMalus(lineup) + outOfPos) || 0;
}
