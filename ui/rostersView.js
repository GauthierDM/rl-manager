// @ts-check
// Onglet « All rosters » : toutes les équipes du jeu, par région, avec titulaires, remplaçants et coach.
// Chaque carte ouvre la fiche équipe (ui/teamSheet.js) au clic sur le nom.
import { state } from "../core/state.js";
import { esc } from "../core/format.js";
import { t } from "../core/i18n.js";
import { REGIONS } from "../data/constants.js";
import { logoHTML } from "./logo.js";
import { overall } from "../data/loader.js";
import { coachingOf } from "../sim/coach.js";
import { teamRating } from "../sim/lineup.js";
import { assignedPosition } from "../sim/positions.js";
import { POSITIONS } from "../data/playerRules.js";
import { injuryEventsLeft } from "../sim/injuries.js";
import { teamLinkHTML, ratingPill, rosterGroups } from "./teamSheet.js";

const STORAGE_KEY = "rlManager.rostersRegion";
/** Région filtrée ("" = toutes). Gardée dans le navigateur. */
let region = (() => {
  try {
    const v = localStorage.getItem(STORAGE_KEY) ?? "";
    return v === "" || REGIONS.includes(v) ? v : "";
  } catch {
    return "";
  }
})();

function memberLine(/** @type {any} */ p, /** @type {"starter" | "bench" | "coach"} */ kind, coachPlays = false) {
  if (!p) return "";
  const hurt = injuryEventsLeft(p) ? ` <span class="injury">${t("Injured")}</span>` : "";
  const pos = t(POSITIONS.short[assignedPosition(p)]);
  const meta = kind === "coach" ? t("Coaching {value}", { value: Math.round(coachingOf(p)) }) : coachPlays ? `${t("Coach (plays)")} · ${pos}` : pos;
  const note = kind === "coach" ? "" : ratingPill(overall(p));
  return `<li class="rc-member rc-${kind}"><span class="rc-name">${esc(p.name)}${hurt}</span><span class="rc-meta">${meta}</span>${note}</li>`;
}

function teamCard(/** @type {any} */ team, /** @type {string | undefined} */ uid) {
  const { starters, bench, coach, coachPlays } = rosterGroups(team);
  const pl = (/** @type {string} */ id) => state.players[id];
  const block = (/** @type {string} */ title, /** @type {string} */ items) =>
    items ? `<div class="rc-block"><h4>${title}</h4><ul>${items}</ul></div>` : "";
  const startersHTML = starters.map((id) => memberLine(pl(id), "starter", id === team.coachId)).join("");
  return `<article class="roster-card${team.id === uid ? " is-mine" : ""}">
    <header class="rc-head">${logoHTML(team)}<h3>${teamLinkHTML(team)}</h3>${ratingPill(teamRating(team, state.players))}</header>
    ${block(t("Starters"), startersHTML)}
    ${block(t("Bench"), bench.map((/** @type {string} */ id) => memberLine(pl(id), "bench")).join(""))}
    ${block(t("Coach"), coach && !coachPlays ? memberLine(coach, "coach") : coach ? "" : `<li class="rc-member dim">${t("No coach.")}</li>`)}
  </article>`;
}

/** Contenu de l'onglet : filtre de région, puis une grille de cartes par région (équipes triées par note). */
export function allRostersHTML(/** @type {any} */ userTeam) {
  const uid = userTeam?.id;
  const regions = region ? [region] : REGIONS;
  const options = [["", t("All regions")], ...REGIONS.map((r) => [r, r])]
    .map(([v, l]) => `<option value="${v}"${v === region ? " selected" : ""}>${esc(l)}</option>`)
    .join("");
  const sections = regions
    .map((r) => {
      const teams = state.teams.filter((x) => x.region === r).sort((a, b) => teamRating(b, state.players) - teamRating(a, state.players));
      if (!teams.length) return "";
      return `<section class="rosters-region"><h3>${esc(r)} <span class="dim">· ${t("{n} teams", { n: teams.length })}</span></h3>
        <div class="rosters-grid">${teams.map((x) => teamCard(x, uid)).join("")}</div></section>`;
    })
    .join("");
  return `<div class="rosters-tools"><label class="field field--inline"><span>${t("Region")}</span><select data-rosters-region>${options}</select></label>
    <p class="hint">${t("Teams sorted by team rating (average OVR of the starters). Click a team name to open its sheet.")}</p></div>${sections}`;
}

/** Changement de région : seul l'onglet est redessiné. */
export function initRostersFilter(/** @type {HTMLElement} */ el, /** @type {() => void} */ onChange) {
  el.addEventListener("change", (e) => {
    const sel = /** @type {HTMLSelectElement} */ (e.target);
    if (!sel.matches?.("[data-rosters-region]")) return;
    region = sel.value;
    try {
      localStorage.setItem(STORAGE_KEY, region);
    } catch {
      /* stockage bloqué : filtre gardé jusqu'au rechargement */
    }
    onChange();
  });
}
