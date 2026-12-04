// @ts-check
// Nouvelle carrière (Gauthier 04/12/2026) : pseudo de l'utilisateur et mode de jeu.
// - Carrière classique : il dirige l'équipe choisie ; s'il prend un roster sans org, il nomme l'org qu'il fonde
//   (garder le nom actuel ou en choisir un nouveau) et devient CEO et GM du club (domain/clubs/userOrg.js).
// - My Team : il remplace ce roster par 3 joueurs de ranked de la région, sous un nom à lui, sans argent
//   (domain/clubs/myTeam.js).
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { isOrg, ovrOf } from "../../domain/players/players.js";
import { NAME_MAX, cleanName, orgNameRefusal } from "../../domain/clubs/userOrg.js";
import { MY_TEAM_SIZE } from "../../domain/clubs/myTeam.js";
import { positionOf } from "../../domain/players/positions.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { playerNameHTML } from "../components/flag.js";

/** Saisies gardées quand l'utilisateur change d'équipe dans le sélecteur. */
const typed = { manager: "", orgName: "", keep: true, mode: "classic", teamName: "", /** @type {Set<string>} */ picked: new Set() };

/** Ligne d'un joueur de ranked à cocher (au plus MY_TEAM_SIZE cochés). */
function rankedRowHTML(/** @type {any} */ p) {
  const checked = typed.picked.has(p.id);
  const full = typed.picked.size >= MY_TEAM_SIZE && !checked;
  const gem = p.pepite ? ` <span class="ms-gem">${t("Gem")}</span>` : "";
  const info = t("{age} y.o. · {pos} man · OVR {ovr} · Pot. {pot}", { age: p.age, pos: t(POSITIONS.short[positionOf(p)]), ovr: Math.round(ovrOf(p)), pot: p.potential });
  return `<label class="ms-ranked"><input type="checkbox" data-ms-pick="${esc(p.id)}"${checked ? " checked" : ""}${full ? " disabled" : ""}>
    <span>${playerNameHTML(p, { link: false })}${gem}<small>${info}</small></span></label>`;
}

/**
 * Remplit le bloc sous le sélecteur d'équipe.
 * @param {HTMLElement | null} root
 * @param {any} team équipe affichée dans le sélecteur
 * @param {string} [error]
 * @param {{ ranked?: any[] }} [options] ranked : joueurs de ranked de la région de l'équipe (mode My Team)
 */
export function renderManagerSetup(root, team, error = "", { ranked = [] } = {}) {
  if (!root || !team) return;
  // Joueurs cochés d'une autre région : retirés quand on change de région.
  const ids = new Set(ranked.map((p) => p.id));
  typed.picked = new Set([...typed.picked].filter((id) => ids.has(id)));
  const myTeam = typed.mode === "myTeam";
  const orgless = !isOrg(team);
  const mode = `<div class="ms-choice" role="radiogroup" aria-label="${esc(t("Game mode"))}">
      <label><input type="radio" name="ms-mode" value="classic"${myTeam ? "" : " checked"}> ${t("Classic career")}</label>
      <label><input type="radio" name="ms-mode" value="myTeam"${myTeam ? " checked" : ""}> ${t("My Team")}</label>
    </div>`;
  const pseudo = `<label>${t(orgless || myTeam ? "Your pseudo (CEO and GM, required)" : "Your pseudo (GM)")}
      <input type="text" data-ms="manager" maxlength="${NAME_MAX}" value="${esc(typed.manager)}" autocomplete="nickname"></label>`;
  let body = "";
  if (myTeam) {
    body = `<p class="hint">${t("My Team: you take the place of {team} with 3 ranked players of {region} and your own team name. No org and no money: you only sign ranked players until your team turns pro.", { team: esc(team.name), region: esc(team.region) })}</p>
      <label>${t("Name of your team")}<input type="text" data-ms="teamName" maxlength="${NAME_MAX}" value="${esc(typed.teamName)}"></label>
      <fieldset class="ms-pool"><legend>${t("Pick {n} ranked players ({picked}/{n})", { n: MY_TEAM_SIZE, picked: typed.picked.size })}</legend>
        ${ranked.map(rankedRowHTML).join("")}</fieldset>`;
  } else if (orgless) {
    body = `<p class="hint">${t("{team} has no org: you become its CEO and GM and turn the club pro (salaries, sponsors, a first budget).", { team: team.name })}</p>
      <div class="ms-choice" role="radiogroup" aria-label="${esc(t("Name of your org"))}">
        <label><input type="radio" name="ms-name" value="keep"${typed.keep ? " checked" : ""}> ${t("Keep the name {team}", { team: esc(team.name) })}</label>
        <label><input type="radio" name="ms-name" value="new"${typed.keep ? "" : " checked"}> ${t("New name")}</label>
      </div>
      <label${typed.keep ? " hidden" : ""} data-ms-new>${t("Name of your org")}
        <input type="text" data-ms="orgName" maxlength="${NAME_MAX}" value="${esc(typed.orgName)}"></label>`;
  }
  root.innerHTML = `${mode}${body}${pseudo}${error ? `<p class="ms-error" role="alert">${esc(t(error))}</p>` : ""}`;
  root.oninput = (e) => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (el.dataset.ms === "manager") typed.manager = el.value;
    if (el.dataset.ms === "orgName") typed.orgName = el.value;
    if (el.dataset.ms === "teamName") typed.teamName = el.value;
  };
  root.onchange = (e) => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (el.name === "ms-mode") {
      typed.mode = el.value;
      return renderManagerSetup(root, team, "", { ranked });
    }
    if (el.dataset.msPick) {
      if (el.checked) typed.picked.add(el.dataset.msPick);
      else typed.picked.delete(el.dataset.msPick);
      return renderManagerSetup(root, team, "", { ranked });
    }
    if (el.name !== "ms-name") return;
    typed.keep = el.value === "keep";
    root.querySelector("[data-ms-new]")?.toggleAttribute("hidden", typed.keep);
    if (!typed.keep) /** @type {HTMLInputElement | null} */ (root.querySelector('[data-ms="orgName"]'))?.focus();
  };
}

/**
 * Choix de l'utilisateur pour cette équipe, ou l'erreur à afficher.
 * @param {any} team
 * @returns {{ mode: "classic" | "myTeam", manager: string, orgName: string | null, teamName: string, picked: string[], error: string | null }}
 */
export function readManagerSetup(team) {
  const manager = cleanName(typed.manager);
  const base = { manager, orgName: null, teamName: cleanName(typed.teamName), picked: [...typed.picked] };
  if (typed.mode === "myTeam") {
    if (!manager) return { ...base, mode: "myTeam", error: "Enter your pseudo: you are the CEO and GM of this club." };
    if (!base.teamName) return { ...base, mode: "myTeam", error: "Choose a name for your team." };
    if (base.picked.length !== MY_TEAM_SIZE) return { ...base, mode: "myTeam", error: "Pick 3 ranked players of the region." };
    return { ...base, mode: "myTeam", error: orgNameRefusal(team, base.teamName) };
  }
  const orgless = !isOrg(team);
  if (!orgless) return { ...base, mode: "classic", error: null };
  if (!manager) return { ...base, mode: "classic", error: "Enter your pseudo: you are the CEO and GM of this club." };
  if (typed.keep) return { ...base, mode: "classic", error: null };
  const orgName = cleanName(typed.orgName);
  return { ...base, mode: "classic", orgName, error: orgNameRefusal(team, orgName) };
}
