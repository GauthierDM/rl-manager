// @ts-check
// Lien d'équipe cliquable (ouvre la fiche équipe, voir ui/club/teamSheet.js) et pastille de note colorée.
// Composant sans dépendance vers les vues, utilisable partout.
import { state, teamById } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { teamFlag, orgFlagByName } from "./flag.js";

// Niveaux d'une note, palette « Arcade » (Gauthier, 27/12/2026) : 90 vert vif, 85 or, 81 rose, 75 orange, en dessous turquoise.
// La classe pose la couleur dans --tier (styles/rating.css) ; chaque affichage de note l'utilise à sa façon.
export function tierClass(/** @type {number} */ value) {
  const v = Math.round(value); // le niveau suit le chiffre affiché : 74,6 s'écrit 75
  return `tier-${v >= 90 ? "elite" : v >= 85 ? "strong" : v >= 81 ? "good" : v >= 75 ? "fair" : "low"}`;
}

/** Note dans une pastille colorée selon son palier. */
export function ratingPill(/** @type {number | null | undefined} */ value) {
  if (value == null || Number.isNaN(+value)) return `<span class="dim">-</span>`;
  const v = Math.round(value);
  return `<span class="ovr ${tierClass(v)}">${v}</span>`;
}

/** Équipe retrouvée par son nom (titres réels, palmarès) : null si elle n'existe plus dans le jeu. */
export function teamByName(/** @type {string} */ name) {
  const key = String(name ?? "").trim().toLowerCase();
  return key ? state.teams.find((x) => x.name.toLowerCase() === key) ?? null : null;
}

/** Petite étiquette de région d'une équipe (visible si shown, sinon seulement dans un conteneur .show-regions). */
export const regionTagHTML = (/** @type {{ region?: string }} */ team, shown = false) =>
  team.region ? ` <small class="team-region${shown ? " team-region--on" : ""}">${esc(team.region)}</small>` : "";

/**
 * Nom d'équipe cliquable qui ouvre sa fiche. Accepte l'équipe, son id ou son nom.
 * Sans équipe connue (org disparue, TBD), renvoie le texte seul.
 * Région de la structure à côté du nom (Gauthier 04/12/2026) : toujours dans le HTML, montrée seulement dans un conteneur
 * .show-regions (Majors, Worlds) ou avec region: true (offres de vente) ; voir styles/teams.css.
 * @param {any} teamOrId
 * @param {{ fallback?: string, cls?: string, region?: boolean }} [opts]
 */
export function teamLinkHTML(teamOrId, { fallback = "", cls = "", region = false } = {}) {
  const team = typeof teamOrId === "string" ? teamById(teamOrId) ?? teamByName(teamOrId) : teamOrId;
  if (!team) {
    const text = fallback || (typeof teamOrId === "string" ? teamOrId : "");
    return `${orgFlagByName(text)}${esc(text)}`; // org du palmarès disparue du jeu : drapeau seul
  }
  // Équipe amateur des qualifs ouvertes : pas de fiche, son nom en italique.
  if (team.amateur) return `${teamFlag(team)}<span class="team-amateur" title="${esc(t("Amateur team (open qualifiers)"))}">${esc(team.name)}</span>${regionTagHTML(team, region)}`;
  const label = t("Open the {team} team sheet", { team: team.name });
  return `${teamFlag(team)}<span class="team-link${cls ? ` ${cls}` : ""}" role="button" tabindex="0" data-team-id="${esc(team.id)}" title="${esc(label)}">${esc(team.name)}</span>${regionTagHTML(team, region)}`;
}
