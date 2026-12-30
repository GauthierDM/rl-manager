// @ts-check
// Petits pays (Gauthier, 29/12/2026) : ceux qui n'ont pas assez de joueurs dans le jeu alignent des amateurs très
// faibles (diamant, platine), réservés aux sélections. Ils ne sont pas dans world.players : ni mercato ni sauvegarde.
// Le joueur "nat-<pays>-<n>" est toujours le même, recalculé à la demande.
import { createPseudoGenerator, seededRng } from "../../lib/pseudoGenerator/index.js";
import { STATS, REACTIVITY_STAT } from "../rules/constants.js";
import { POSITIONS } from "../rules/playerRules.js";
import { regionOf } from "./nationsCup.js";

const LEVEL = /** @type {Record<string, number>} */ ({ EU: 50, NA: 42, SAM: 42, MENA: 40, APAC: 38, AF: 32 });
const hash = (/** @type {string} */ s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/** @type {Map<string, any>} */
const made = new Map();

export function fillerPlayer(/** @type {string} */ code, /** @type {number} */ n) {
  const id = `nat-${code}-${n}`;
  if (!made.has(id)) {
    const seed = hash(id), rng = seededRng(seed), region = regionOf(code);
    const level = LEVEL[region] + (seed % 9) - 4;
    const name = createPseudoGenerator({ rng }).next({ nationality: code, profile: "pro" });
    made.set(id, { id, name, nationality: code, region, teamId: null, role: "player", position: POSITIONS.list[n % 3], age: 16 + (seed % 8), stats: Object.fromEntries([...STATS, REACTIVITY_STAT].map((s) => [s, level])) });
  }
  return made.get(id);
}

/** Le joueur d'une sélection : du jeu, ou amateur du pays. */
export function nationPlayer(/** @type {Record<string, any>} */ players, /** @type {string} */ id) {
  if (players[id]) return players[id];
  const m = /^nat-(.+)-(\d+)$/.exec(id);
  return m ? fillerPlayer(m[1], Number(m[2])) : undefined;
}

/** Complète une liste de joueurs d'un pays jusqu'à `size`. */
export const filled = (/** @type {string} */ code, /** @type {any[]} */ list, /** @type {number} */ size) =>
  [...list, ...Array.from({ length: Math.max(0, size - list.length) }, (_, n) => fillerPlayer(code, n))];
