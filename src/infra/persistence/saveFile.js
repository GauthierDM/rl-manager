// @ts-check
// Sauvegarde en fichier : télécharger sa carrière et la recharger, sur ce compte ou un autre. Le fichier porte un numéro de
// format : une version plus récente du jeu n'est jamais ouverte à moitié.
import { packCareer, unpackCareer } from "./historyPack.js";

/** Format des carrières. À augmenter seulement quand une ancienne version du jeu ne saurait plus lire la sauvegarde. */
export const SAVE_FORMAT = 2; // 2 : calendrier avec l'Esports World Cup (29/12/2026). L'ancien jeu y sauterait les Worlds.
const FILE_KIND = "rl-manager-save";

/** Sauvegarde écrite par une version plus récente du jeu. */
export class NewerSaveError extends Error {
  constructor() {
    super("This save comes from a newer version of the game: reload the page to update it.");
  }
}

/** Refuse une sauvegarde plus récente que cette version du jeu. */
export function checkFormat(/** @type {any} */ payload) {
  if ((payload?.saveFormat ?? 1) > SAVE_FORMAT) throw new NewerSaveError();
  return payload;
}

/** Texte du fichier de sauvegarde. */
export async function toSaveFile(/** @type {any} */ career) {
  return JSON.stringify({ kind: FILE_KIND, saveFormat: SAVE_FORMAT, savedAt: new Date().toISOString(), career: await packCareer(career) });
}

/**
 * Carrière lue dans un fichier. Lève une erreur au message affichable si ce n'est pas une sauvegarde du jeu.
 * @param {string} text
 */
export async function fromSaveFile(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file is not a RL Manager save.");
  }
  if (data?.kind !== FILE_KIND || !data.career?.userTeamId || !data.career.players) throw new Error("This file is not a RL Manager save.");
  checkFormat(data);
  const { saveMeta, ...career } = await unpackCareer(data.career);
  return career;
}
