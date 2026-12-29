// @ts-check
// Nouvelle carrière (Gauthier 04/12/2026) : pseudo de l'utilisateur et mode de jeu.
// - Carrière classique : il dirige l'équipe choisie ; s'il prend un roster sans org, il nomme l'org qu'il fonde
//   (garder le nom actuel ou en choisir un nouveau) et devient CEO et GM du club (domain/clubs/userOrg.js).
// - My Team : il remplace ce roster par 3 joueurs de ranked de la région, sous un nom à lui, sans argent
//   (domain/clubs/myTeam.js).
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { isOrg, ovrOf } from "../../domain/players/players.js";
import { orgNameNoteHTML } from "./orgNameNote.js";
import { NAME_MAX, cleanName, orgNameRefusal } from "../../domain/clubs/userOrg.js";
import { MY_TEAM_SIZE } from "../../domain/clubs/myTeam.js";
import { positionOf } from "../../domain/players/positions.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { DIFFICULTY, SCENARIOS } from "../../domain/rules/careerRules.js";
import { nationName, playerNameHTML } from "../components/flag.js";
import { REGION_NATIONALITIES } from "../../domain/players/nationalities.js";
import { faceHTML } from "../components/face.js";

/** Saisies gardées quand l'utilisateur change d'équipe dans le sélecteur. */
const typed = { manager: "", orgName: "", keep: true, nation: "fr", mode: "classic", teamName: "", /** @type {Set<string>} */ picked: new Set(), difficulty: "normal", scenario: "", sacking: true, invented: false };

/** Ligne d'un joueur de ranked à cocher (au plus MY_TEAM_SIZE cochés). */
function rankedRowHTML(/** @type {any} */ p) {
  const checked = typed.picked.has(p.id);
  const full = typed.picked.size >= MY_TEAM_SIZE && !checked;
  const gem = p.pepite ? ` <span class="ms-gem">${t("Gem")}</span>` : "";
  const info = t("{age} y.o. · {pos} man · OVR {ovr} · Pot. {pot}", { age: p.age, pos: t(POSITIONS.short[positionOf(p)]), ovr: Math.round(ovrOf(p)), pot: p.potential });
  return `<label class="ms-ranked"><input type="checkbox" data-ms-pick="${esc(p.id)}"${checked ? " checked" : ""}${full ? " disabled" : ""}>
    ${faceHTML(p)}<span>${playerNameHTML(p, { link: false })}${gem}<small>${info}</small></span></label>`;
}

/**
 * Remplit le bloc sous le sélecteur d'équipe.
 * @param {HTMLElement | null} root
 * @param {any} team équipe affichée dans le sélecteur
 * @param {string} [error]
 * @param {{ ranked?: any[], onMode?: (mode: string) => void }} [options] ranked : joueurs de ranked de la région (mode My Team) ;
 *   onMode : départ choisi ("classic", "open" ou "myTeam"), pour changer les équipes proposées
 */
export function renderManagerSetup(root, team, error = "", { ranked = [], onMode } = {}) {
  if (!root || !team) return;
  // Joueurs cochés d'une autre région : retirés quand on change de région.
  const ids = new Set(ranked.map((p) => p.id));
  typed.picked = new Set([...typed.picked].filter((id) => ids.has(id)));
  const myTeam = typed.mode === "myTeam";
  const orgless = !isOrg(team);
  const start = myTeam ? "myTeam" : team.amateur ? "open" : "classic";
  const mode = `<div class="ms-starts" role="radiogroup" aria-label="${esc(t("Game mode"))}">
      ${[["classic", "Manage a club", "An existing club, with its players and its money."], ["open", "Take an Open team", "A team from the qualifiers: no org, no money."], ["myTeam", "Create my team", "From scratch: your name and 3 ranked players."]]
    .map(([k, label, help]) => `<label><input type="radio" name="ms-mode" value="${k}"${k === start ? " checked" : ""}><b>${t(label)}</b><small>${t(help)}</small></label>`).join("")}
    </div>`;
  const pseudo = `<label>${t(orgless || myTeam ? "Your pseudo (CEO and GM, required)" : "Your pseudo (GM)")}
      <input type="text" data-ms="manager" maxlength="${NAME_MAX}" value="${esc(typed.manager)}" autocomplete="nickname"></label>`;
  const countries = Object.keys(Object.fromEntries(Object.values(REGION_NATIONALITIES).flat())).map((c) => [c, nationName(c)]).sort((a, b) => a[1].localeCompare(b[1]));
  const nation = `<label>${t("Your nationality")} <select data-ms="nation">${countries.map(([c, n]) => `<option value="${c}"${c === typed.nation ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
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
        <input type="text" data-ms="orgName" maxlength="${NAME_MAX}" value="${esc(typed.orgName)}">${orgNameNoteHTML(team.name)}</label>`;
  }
  const pick = (/** @type {string} */ name, /** @type {[string, string][]} */ list, /** @type {string} */ value) => `<select data-ms="${name}">${list.map(([v, l]) => `<option value="${v}"${v === value ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select>`;
  const scenario = SCENARIOS[typed.scenario];
  const options = `<details class="ms-options"${typed.scenario || typed.difficulty !== "normal" || typed.invented || !typed.sacking ? " open" : ""}><summary>${t("Difficulty, challenge and options")}</summary>
      <label>${t("Difficulty")} ${pick("difficulty", Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]), typed.difficulty)}</label>
      <p class="hint">${t("Easy: more cash, a small bonus in matches, exact potentials. Hard: less cash, a small malus, vaguer potentials.")}</p>
      <label>${t("Challenge")} ${pick("scenario", [["", "None"], ...Object.entries(SCENARIOS).map(([k, s]) => /** @type {[string, string]} */ ([k, s.label]))], typed.scenario)}</label>
      ${scenario ? `<p class="hint">${t(scenario.help)}</p>` : ""}
      <label class="deal-check"><input type="checkbox" data-ms="sacking"${typed.sacking ? " checked" : ""}> ${t("The board can dismiss me")}</label>
      <label class="deal-check"><input type="checkbox" data-ms="invented"${typed.invented ? " checked" : ""}> ${t("Invented players and teams (new names and logos, shuffled rosters)")}</label></details>`;
  root.innerHTML = `${mode}${body}${pseudo}${nation}${options}${error ? `<p class="ms-error" role="alert">${esc(t(error))}</p>` : ""}`;
  root.oninput = (e) => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (el.dataset.ms === "manager") typed.manager = el.value;
    if (el.dataset.ms === "orgName") typed.orgName = el.value;
    if (el.dataset.ms === "teamName") typed.teamName = el.value;
  };
  root.onchange = (e) => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (el.dataset.ms === "nation") typed.nation = el.value;
    if (el.dataset.ms === "difficulty") typed.difficulty = el.value;
    if (el.dataset.ms === "sacking") typed.sacking = el.checked;
    if (el.dataset.ms === "invented") typed.invented = el.checked;
    if (el.dataset.ms === "scenario") {
      typed.scenario = el.value;
      return renderManagerSetup(root, team, "", { ranked, onMode });
    }
    if (el.name === "ms-mode") {
      typed.mode = el.value === "myTeam" ? "myTeam" : "classic";
      return onMode ? onMode(el.value) : renderManagerSetup(root, team, "", { ranked, onMode });
    }
    if (el.dataset.msPick) {
      if (el.checked) typed.picked.add(el.dataset.msPick);
      else typed.picked.delete(el.dataset.msPick);
      return renderManagerSetup(root, team, "", { ranked, onMode });
    }
    if (el.name !== "ms-name") return;
    typed.keep = el.value === "keep";
    root.querySelector("[data-ms-new]")?.toggleAttribute("hidden", typed.keep);
    if (!typed.keep) /** @type {HTMLInputElement | null} */ (root.querySelector('[data-ms="orgName"]'))?.focus();
  };
}

/** Texte du bouton qui lance la carrière, selon le départ choisi. */
export const startLabel = (/** @type {any} */ team) => t(typed.mode === "myTeam" ? "Create my team in place of {team}" : "Start with {team}", { team: team.name });

/**
 * Options de la nouvelle carrière : difficulté, défi, licenciement, base inventée.
 */
export const readCareerOptions = () => ({ difficulty: typed.difficulty, scenario: typed.scenario || null, sacking: typed.sacking, invented: typed.invented });

/**
 * Choix de l'utilisateur pour cette équipe, ou l'erreur à afficher.
 * @param {any} team
 * @returns {{ mode: "classic" | "myTeam", manager: string, nation: string, orgName: string | null, teamName: string, picked: string[], error: string | null }}
 */
export function readManagerSetup(team) {
  const manager = cleanName(typed.manager);
  const base = { manager, nation: typed.nation, orgName: null, teamName: cleanName(typed.teamName), picked: [...typed.picked] };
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
