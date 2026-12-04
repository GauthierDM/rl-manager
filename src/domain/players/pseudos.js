// @ts-check
// Pseudos des nouveaux joueurs (régens, cracks, remplaçants), via le générateur autonome lib/pseudoGenerator
// (copie du dépôt pseudo-generator). Un seul générateur pour toute la partie : il retient les pseudos pris
// pour qu'un régen ne reprenne jamais le nom d'un joueur existant, d'un retraité ou d'un champion réel.
import { createPseudoGenerator } from "../../lib/pseudoGenerator/index.js";
import { REAL_WORLD_CHAMPIONS } from "../history/worldChampions.js";
import { REAL_MAJOR_CHAMPIONS } from "../history/majorChampions.js";
import { STAR_PSEUDOS } from "../rules/playerRules.js";

/** @typedef {import("../../shared/random.js").Rng} Rng */

const generator = createPseudoGenerator();

// Joueurs et coachs du palmarès réel : le palmarès retrouve les personnes par pseudo (data/people.js).
generator.reserve(
  [...REAL_WORLD_CHAMPIONS, ...REAL_MAJOR_CHAMPIONS].flatMap((c) => [...c.players, ...(c.coach ? [c.coach] : [])]),
);

// Pseudos réservés aux pépites (STAR_PSEUDOS) : jamais tirés par le générateur ; starUsed retient ceux déjà donnés.
const starKey = (/** @type {string} */ name) => name.toLowerCase();
const STAR_KEYS = new Set(STAR_PSEUDOS.names.map((s) => starKey(s.name)));
const starUsed = new Set();
generator.reserve(STAR_PSEUDOS.names.map((s) => s.name));

/**
 * Pseudo réservé encore libre pour une pépite de cette région (avec sa nationalité), aussitôt pris ; null s'il n'en reste pas.
 * @param {Rng} rng
 * @param {string} region
 * @returns {{ name: string, nationality: string } | null}
 */
export function newStarPseudo(rng, region) {
  const free = STAR_PSEUDOS.names.filter((s) => s.region === region && !starUsed.has(starKey(s.name)));
  if (!free.length) return null;
  const pick = free[Math.floor(rng() * free.length)];
  starUsed.add(starKey(pick.name));
  return { name: pick.name, nationality: pick.nationality };
}

/** Marque comme pris les pseudos réservés portés par des joueurs existants (sauvegarde rechargée). */
const markStars = (/** @type {Iterable<string>} */ names) => {
  for (const n of names) if (n && STAR_KEYS.has(starKey(n))) starUsed.add(starKey(n));
};

/**
 * Nouveau pseudo libre, aussitôt réservé.
 * @param {Rng} rng rng de la simulation
 * @param {string} [nationality] code ISO : oriente les prénoms utilisés
 */
export const newPseudo = (rng, nationality) => generator.next({ rng, nationality });

/** Marque des pseudos comme pris (données de base, sauvegarde rechargée). */
export const reservePseudos = (/** @type {Iterable<string>} */ names) => {
  const list = [...names];
  markStars(list);
  generator.reserve(list);
};

/**
 * Réserve les pseudos de toutes les personnes d'une liste (joueurs, coachs, jeunes) et des retraités.
 * @param {Iterable<{ name?: string } | null | undefined>} people
 * @param {Record<string, { name?: string }>} [retired]
 */
export function reservePeople(people, retired = {}) {
  const names = [];
  for (const p of people) if (p?.name) names.push(p.name);
  for (const r of Object.values(retired)) if (r?.name) names.push(r.name);
  markStars(names);
  generator.reserve(names);
}
