// @ts-check
// Drapeaux de nationalité (flags/<code>.svg, jeu flag-icons, licence MIT) à côté des pseudos et des noms d'équipe.
// Les emojis drapeaux ne s'affichent pas sous Windows : on utilise des images.
import { state } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { getLang, t } from "../../shared/i18n/i18n.js";
import { SPECIAL_NATION_NAMES } from "../../domain/players/nationalities.js";
import { nationalityOf, teamNationality, orgNationalityByName, nationalityByName } from "../../domain/players/nationality.js";
import { findPerson, findPersonByName } from "../../domain/history/people.js";
import { amateurPlayer } from "../../domain/competition/season/amateurs.js";

/** @type {Map<string, Intl.DisplayNames | null>} */
const displayNames = new Map();

/** Nom du pays dans la langue de l'interface (infobulle et texte alternatif). */
export function nationName(/** @type {string} */ code) {
  const lang = getLang();
  const special = /** @type {Record<string, Record<string, string>>} */ (SPECIAL_NATION_NAMES)[lang]?.[code];
  if (special) return special;
  if (!displayNames.has(lang)) {
    try {
      displayNames.set(lang, new Intl.DisplayNames([lang], { type: "region" }));
    } catch {
      displayNames.set(lang, null);
    }
  }
  try {
    return displayNames.get(lang)?.of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

/** Image du drapeau (chaîne vide sans code). */
export function flagHTML(/** @type {string | null | undefined} */ code) {
  if (!code) return "";
  const name = esc(nationName(code));
  return `<img class="flag" src="assets/flags/${esc(code)}.svg" alt="${name}" title="${name}" width="20" height="15" loading="lazy" onerror="this.remove()">`;
}

/** Drapeau d'un joueur ou coach. */
export const playerFlag = (/** @type {any} */ p) => (p?.id ? flagHTML(nationalityOf(p)) : "");

/**
 * Drapeau suivi du pseudo échappé : à utiliser partout où un pseudo est affiché.
 * Le pseudo est cliquable et ouvre la fiche joueur (ui/playerSheet.js) ; link: false pour le titre de la fiche.
 * @param {any} p
 * @param {{ link?: boolean }} [opts]
 */
export function playerNameHTML(p, { link = true } = {}) {
  if (!p) return "";
  const name = esc(p.name ?? "");
  if (!link || !p.id) return `${playerFlag(p)}${name}`;
  const label = esc(t("Open the {name} player sheet", { name: p.name ?? "" }));
  return `${playerFlag(p)}<span class="player-link" role="button" tabindex="0" data-player-id="${esc(p.id)}" title="${label}">${name}</span>`;
}

/** Pseudo cliquable d'un joueur ou coach connu par son id : en poste, libre, à l'académie ou retraité (sinon l'id seul). */
export function playerNameByIdHTML(/** @type {string} */ id) {
  const found = findPerson(id);
  return found ? playerNameHTML(found.person) : esc(amateurPlayer(id)?.name ?? id ?? "");
}

/**
 * Joueur ou coach d'une ligne du palmarès (data/honours.js) : drapeau et pseudo cliquable dès que la personne
 * existe dans le jeu, même retraitée ou devenue coach. Légende absente du jeu : drapeau et pseudo seuls.
 * @param {import("../../domain/history/honours.js").PersonRef} ref
 */
export function personRefHTML(ref) {
  const found = ref.id ? findPerson(ref.id) : findPersonByName(ref.name);
  if (!found) return nameWithFlagHTML(ref.name);
  // Titre réel : pseudo de l'époque, et nationalité vérifiée du palmarès en priorité (homonymes Liquipedia).
  const historic = ref.id ? null : nationalityByName(ref.name, {});
  const p = found.person;
  return playerNameHTML({ ...p, name: ref.id ? p.name : ref.name, nationality: historic ?? p.nationality });
}

/** Drapeau d'une équipe (org : pays du siège ; sans org : nationalité dominante de ses joueurs). */
export const teamFlag = (/** @type {any} */ team) => (team?.id ? flagHTML(teamNationality(team, state.players)) : "");

/** Drapeau d'une org du palmarès qui n'est pas une équipe du jeu (vide si inconnue). */
export const orgFlagByName = (/** @type {string} */ name) => flagHTML(orgNationalityByName(name));

/** Drapeau et pseudo d'un joueur connu par son seul pseudo (palmarès réel ou effectif sacré). */
export const nameWithFlagHTML = (/** @type {string} */ name) => {
  const found = findPersonByName(name);
  const code = nationalityByName(name, {}) ?? (found ? nationalityOf(found.person) : null);
  return `${flagHTML(code)}${esc(name ?? "")}`;
};
