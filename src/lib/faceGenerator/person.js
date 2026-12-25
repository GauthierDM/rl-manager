// @ts-check
// Du personnage d'un jeu à son portrait : relie les vrais joueurs à leur description, invente les autres.
import { generateFace } from "./faceGenerator.js";
import { REAL_PLAYERS } from "./data/realPlayers.js";
import { PLAYER_LINKS } from "./data/playerLinks.js";
import { INVENTED_FACES_ONLY } from "./settings.js";

const FROM_WEB = Object.fromEntries(Object.entries(PLAYER_LINKS).map(([card, web]) => [web, card]));

/** Clé commune d'un vrai joueur (identifiant RL-TCG), depuis l'identifiant de n'importe quel projet ; null si inconnu. */
export const realPlayerKey = (/** @type {string} */ id) => (id in PLAYER_LINKS || id in REAL_PLAYERS ? id : FROM_WEB[id] ?? null);

/**
 * Options de dessin d'un personnage, pour generateFace ou faceLayer. Un vrai joueur décrit garde le même visage dans tous les projets.
 * @param {object} person
 * @param {string} person.id            identifiant dans le projet (RL-TCG, jeu web ou 3D)
 * @param {string} [person.name]        pseudo : différencie deux jeunes générés qui ont le même identifiant dans deux carrières
 * @param {string} [person.nationality]
 * @param {number} [person.age]
 * @param {{ primary?: string, secondary?: string }} [person.kit]
 * @param {string} [person.background]
 * @param {boolean} [person.inventedOnly]  visage inventé même pour un vrai joueur (par défaut : src/settings.js)
 * @param {import("./faceGenerator.js").Pose} [person.pose]  humeur, yeux, bouche (animation)
 */
export function personOptions({ id, name = "", nationality, age, kit, background, pose, inventedOnly = INVENTED_FACES_ONLY }) {
  const key = inventedOnly ? null : realPlayerKey(id), traits = key ? REAL_PLAYERS[key] : undefined;
  return { seed: traits && key ? key : `${id}:${name}`, nationality, age, kit, background, pose, traits };
}

/** Portrait complet d'un personnage. */
export const personFace = (/** @type {Parameters<typeof personOptions>[0]} */ person) => generateFace(personOptions(person));
