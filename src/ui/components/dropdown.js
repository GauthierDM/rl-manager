// @ts-check
// Listes déroulantes du jeu, style « La fiche » (Gauthier, 26/12/2026) : nom, détail dessous, chiffre à droite, visage pour un joueur.
// Le menu reste un vrai <select> : un navigateur qui ne sait pas l'habiller montre le texte complet (« 1st man · Attaquant · 88 »).
import { state } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { overall } from "../../infra/persistence/loader.js";
import { REGIONS } from "../../domain/rules/constants.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { findPerson } from "../../domain/history/people.js";
import { faceHTML } from "./face.js";

/**
 * Une ligne de liste. Les textes sont échappés ici.
 * @param {string | number} value
 * @param {string} label
 * @param {{ detail?: string, number?: string | number, faceId?: string, selected?: boolean, disabled?: boolean }} [more]
 */
export function optionHTML(value, label, { detail = "", number = "", faceId = "", selected = false, disabled = false } = {}) {
  const data = `${detail ? ` data-detail="${esc(detail)}"` : ""}${number !== "" ? ` data-number="${esc(String(number))}"` : ""}${faceId ? ` data-face-id="${esc(faceId)}"` : ""}`;
  const text = [label, detail, number].filter((x) => x !== "").join(" · ");
  return `<option value="${esc(String(value))}" data-label="${esc(label)}"${data}${selected ? " selected" : ""}${disabled ? " disabled" : ""}>${esc(text)}</option>`;
}

/** Ligne d'un joueur : visage, pseudo, OVR (ou un autre chiffre). */
export const playerOption = (/** @type {any} */ p, /** @type {{ detail?: string, number?: string | number, selected?: boolean }} */ more = {}) =>
  optionHTML(p.id, p.name, { faceId: p.id, number: Math.round(overall(p)), ...more });

/** Lignes des 3 postes. more : chiffre et étoile d'un poste, pour un joueur précis. */
export const positionOptions = (/** @type {string | null | undefined} */ selected, /** @type {(pos: string) => { number?: number, star?: boolean }} */ more = () => ({})) =>
  POSITIONS.list.map((pos) => {
    const [name, detail] = t(/** @type {Record<string, string>} */ (POSITIONS.label)[pos]).split(" · ");
    const { number, star } = more(pos);
    return optionHTML(pos, `${name}${star ? " ★" : ""}`, { detail, number, selected: pos === selected });
  }).join("");

/** « Toutes les régions », puis chaque région et son nombre d'équipes. */
export function regionOptions(/** @type {string} */ selected, /** @type {readonly string[]} */ regions = REGIONS) {
  const teams = /** @type {any[]} */ (state.teams);
  const count = (/** @type {number} */ n) => t("{n} teams", { n });
  return optionHTML("", t("All regions"), { detail: count(teams.length), selected: !selected })
    + regions.map((r) => optionHTML(r, r, { detail: count(teams.filter((x) => x.region === r).length), selected: r === selected })).join("");
}

// ---------- Habillage, une fois la liste dans la page ----------

function dress(/** @type {HTMLSelectElement} */ select) {
  for (const option of select.options) {
    const { label, detail, number, faceId } = option.dataset;
    if (label == null || option.firstElementChild || !(detail || number || faceId)) continue;
    const person = faceId ? findPerson(faceId)?.person : null;
    option.innerHTML = `${person ? faceHTML(person) : ""}<span class="opt-text">${esc(label)}${detail ? `<small>${esc(detail)}</small>` : ""}</span>${number ? `<b>${esc(number)}</b>` : ""}`;
  }
  // Ce que montre le champ fermé : une copie de la ligne choisie, dont le CSS ne garde que le nom.
  if (select.querySelector("selectedcontent")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.append(document.createElement("selectedcontent"));
  select.prepend(button);
}

/** Habille les listes présentes et toutes celles que le jeu affichera. Sans effet si le navigateur ne sait pas le faire. */
export function initDropdowns() {
  if (!CSS.supports("appearance", "base-select")) return;
  document.querySelectorAll("select").forEach(dress);
  new MutationObserver((changes) => {
    for (const { target, addedNodes } of changes) {
      if (target instanceof HTMLSelectElement) dress(target);
      for (const node of addedNodes) {
        if (node instanceof HTMLSelectElement) dress(node);
        else if (node instanceof Element) node.querySelectorAll("select").forEach(dress);
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
}
