// Avant de choisir le nom de l'org : ce que les joueurs pensent d'un changement (règle : domain/rules/orgNames.js).
import { isClubName, RENAME } from "../../domain/rules/orgNames.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";

export const orgNameNoteHTML = (/** @type {string} */ name) => `<p class="hint">${t(isClubName(name)
  ? "Your players are proud of the name {team}: a new name costs each of them {n} morale. You can take it back later, for a price."
  : "Nobody is really attached to the name {team}: your players will not mind a new one.", { team: `<b>${esc(name)}</b>`, n: RENAME.morale })}</p>`;
