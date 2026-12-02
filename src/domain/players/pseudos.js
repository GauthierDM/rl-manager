// @ts-check
// Pseudos des nouveaux joueurs (régens, cracks, remplaçants), via le générateur autonome lib/pseudoGenerator
// (copie du dépôt pseudo-generator). Un seul générateur pour toute la partie : il retient les pseudos pris
// pour qu'un régen ne reprenne jamais le nom d'un joueur existant, d'un retraité ou d'un champion réel.
import { createPseudoGenerator } from "../../lib/pseudoGenerator/index.js";
import { REAL_WORLD_CHAMPIONS } from "../history/worldChampions.js";
import { REAL_MAJOR_CHAMPIONS } from "../history/majorChampions.js";

/** @typedef {import("../../shared/random.js").Rng} Rng */

const generator = createPseudoGenerator();

// Joueurs et coachs du palmarès réel : le palmarès retrouve les personnes par pseudo (data/people.js).
generator.reserve(
  [...REAL_WORLD_CHAMPIONS, ...REAL_MAJOR_CHAMPIONS].flatMap((c) => [...c.players, ...(c.coach ? [c.coach] : [])]),
);

/**
 * Nouveau pseudo libre, aussitôt réservé.
 * @param {Rng} rng rng de la simulation
 * @param {string} [nationality] code ISO : oriente les prénoms utilisés
 */
export const newPseudo = (rng, nationality) => generator.next({ rng, nationality });

/** Marque des pseudos comme pris (données de base, sauvegarde rechargée). */
export const reservePseudos = (/** @type {Iterable<string>} */ names) => generator.reserve(names);

/**
 * Réserve les pseudos de toutes les personnes d'une liste (joueurs, coachs, jeunes) et des retraités.
 * @param {Iterable<{ name?: string } | null | undefined>} people
 * @param {Record<string, { name?: string }>} [retired]
 */
export function reservePeople(people, retired = {}) {
  const names = [];
  for (const p of people) if (p?.name) names.push(p.name);
  for (const r of Object.values(retired)) if (r?.name) names.push(r.name);
  generator.reserve(names);
}
