// @ts-check
// Nouvelle carrière (Gauthier 04/12/2026) : pseudo de l'utilisateur et, s'il prend un roster sans org, le nom de l'org
// qu'il fonde (garder le nom actuel ou en choisir un nouveau). Il devient alors CEO et GM du club (domain/clubs/userOrg.js).
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { isOrg } from "../../domain/players/players.js";
import { NAME_MAX, cleanName, orgNameRefusal } from "../../domain/clubs/userOrg.js";

/** Saisies gardées quand l'utilisateur change d'équipe dans le sélecteur. */
const typed = { manager: "", orgName: "", keep: true };

/** Remplit le bloc sous le sélecteur d'équipe. */
export function renderManagerSetup(/** @type {HTMLElement | null} */ root, /** @type {any} */ team, error = "") {
  if (!root || !team) return;
  const orgless = !isOrg(team);
  const pseudo = `<label>${t(orgless ? "Your pseudo (CEO and GM, required)" : "Your pseudo (GM)")}
      <input type="text" data-ms="manager" maxlength="${NAME_MAX}" value="${esc(typed.manager)}" autocomplete="nickname"></label>`;
  const org = orgless
    ? `<p class="hint">${t("{team} has no org: you become its CEO and GM and turn the club pro (salaries, sponsors, a first budget).", { team: team.name })}</p>
      <div class="ms-choice" role="radiogroup" aria-label="${esc(t("Name of your org"))}">
        <label><input type="radio" name="ms-name" value="keep"${typed.keep ? " checked" : ""}> ${t("Keep the name {team}", { team: esc(team.name) })}</label>
        <label><input type="radio" name="ms-name" value="new"${typed.keep ? "" : " checked"}> ${t("New name")}</label>
      </div>
      <label${typed.keep ? " hidden" : ""} data-ms-new>${t("Name of your org")}
        <input type="text" data-ms="orgName" maxlength="${NAME_MAX}" value="${esc(typed.orgName)}"></label>`
    : "";
  root.innerHTML = `${org}${pseudo}${error ? `<p class="ms-error" role="alert">${esc(t(error))}</p>` : ""}`;
  root.oninput = (e) => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (el.dataset.ms === "manager") typed.manager = el.value;
    if (el.dataset.ms === "orgName") typed.orgName = el.value;
  };
  root.onchange = (e) => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (el.name !== "ms-name") return;
    typed.keep = el.value === "keep";
    root.querySelector("[data-ms-new]")?.toggleAttribute("hidden", typed.keep);
    if (!typed.keep) /** @type {HTMLInputElement | null} */ (root.querySelector('[data-ms="orgName"]'))?.focus();
  };
}

/**
 * Choix de l'utilisateur pour cette équipe, ou l'erreur à afficher.
 * @param {any} team
 * @returns {{ manager: string, orgName: string | null, error: string | null }}
 */
export function readManagerSetup(team) {
  const manager = cleanName(typed.manager);
  const orgless = !isOrg(team);
  if (!orgless) return { manager, orgName: null, error: null };
  if (!manager) return { manager, orgName: null, error: "Enter your pseudo: you are the CEO and GM of this club." };
  if (typed.keep) return { manager, orgName: null, error: null };
  const orgName = cleanName(typed.orgName);
  return { manager, orgName, error: orgNameRefusal(team, orgName) };
}
