// @ts-check
// Onglet « All rosters » : toutes les équipes du jeu, par région, avec titulaires, remplaçants et coach.
// Chaque carte ouvre la fiche équipe (ui/teamSheet.js) au clic sur le nom.
import { state } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { REGIONS } from "../../domain/rules/constants.js";
import { logoHTML } from "../components/logo.js";
import { overall } from "../../infra/persistence/loader.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { teamRating } from "../../domain/clubs/lineup.js";
import { assignedPosition } from "../../domain/players/positions.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { injuryEventsLeft, absenceLabel } from "../../domain/players/injuries.js";
import { rosterGroups, loanTag } from "./teamSheet.js";
import { teamLinkHTML, ratingPill } from "../components/teamLink.js";
import { playerNameHTML } from "../components/flag.js";
import { faceHTML } from "../components/face.js";
import { isPhone, isTabbed } from "../components/fit.js";
import { pagerHTML } from "./homeView.js";
import { regionOptions } from "../components/dropdown.js";

const STORAGE_KEY = "rlManager.rostersRegion";
const MODE_KEY = "rlManager.rostersMode";
/** Affichage : cartes par région ("cards") ou classement de toutes les équipes par note ("ranking"). */
let mode = (() => {
  try {
    return localStorage.getItem(MODE_KEY) === "ranking" ? "ranking" : "cards";
  } catch {
    return "cards";
  }
})();
/** Région filtrée ("" = toutes). Gardée dans le navigateur. */
let region = (() => {
  try {
    const v = localStorage.getItem(STORAGE_KEY) ?? "";
    return v === "" || REGIONS.includes(v) ? v : "";
  } catch {
    return "";
  }
})();

function memberLine(/** @type {any} */ p, /** @type {"starter" | "bench" | "reserve" | "coach"} */ kind, coachPlays = false) {
  if (!p) return "";
  const hurt = injuryEventsLeft(p) ? ` <span class="injury">${t(absenceLabel(p))}</span>` : "";
  const pos = t(POSITIONS.short[assignedPosition(p)]);
  const meta = kind === "coach" ? t("Coaching {value}", { value: Math.round(coachingOf(p)) }) : coachPlays ? `${t("Coach (plays)")} · ${pos}` : pos;
  const note = kind === "coach" ? "" : ratingPill(overall(p));
  return `<li class="rc-member rc-${kind}">${faceHTML(p)}<span class="rc-name">${playerNameHTML(p)}${hurt}${loanTag(p)}</span><span class="rc-meta">${meta}</span>${note}</li>`;
}

function teamCard(/** @type {any} */ team, /** @type {string | undefined} */ uid) {
  const { starters, bench, reserve, coach, coachPlays } = rosterGroups(team);
  const pl = (/** @type {string} */ id) => state.players[id];
  const block = (/** @type {string} */ title, /** @type {string} */ items) =>
    items ? `<div class="rc-block"><h4>${title}</h4><ul>${items}</ul></div>` : "";
  const startersHTML = starters.map((id) => memberLine(pl(id), "starter", id === team.coachId)).join("");
  return `<article class="roster-card${team.id === uid ? " is-mine" : ""}">
    <header class="rc-head">${logoHTML(team)}<h3>${teamLinkHTML(team)}</h3>${ratingPill(teamRating(team, state.players))}</header>
    ${block(t("Starters"), startersHTML)}
    ${block(t("Bench"), bench.map((/** @type {string} */ id) => memberLine(pl(id), "bench")).join(""))}
    ${block(t("Reserve"), reserve.map((/** @type {string} */ id) => memberLine(pl(id), "reserve")).join(""))}
    ${block(t("Coach"), coach && !coachPlays ? memberLine(coach, "coach") : coach ? "" : `<li class="rc-member dim">${t("No coach.")}</li>`)}
  </article>`;
}

/** Classement des équipes par note d'équipe (toutes régions, ou la région filtrée). */
function rankingHTML(/** @type {string | undefined} */ uid) {
  const rows = state.teams
    .filter((x) => !region || x.region === region)
    .map((team) => ({ team, rating: teamRating(team, state.players), ...rosterGroups(team) }))
    .sort((a, b) => b.rating - a.rating)
    .map(({ team, rating, starters, coach }, i) => {
      const best = starters.map((id) => state.players[id]).filter(Boolean).sort((a, b) => overall(b) - overall(a))[0];
      const names = starters.map((id) => playerNameHTML(state.players[id])).join(", ");
      return `<tr${team.id === uid ? ` class="mine"` : ""}><td class="rank">${i + 1}</td><td><span class="cell-team">${logoHTML(team)} ${teamLinkHTML(team)}</span></td><td class="dim">${esc(team.region)}</td><td class="num">${ratingPill(rating)}</td><td>${names}</td><td>${best ? `${playerNameHTML(best)} ${ratingPill(overall(best))}` : `<span class="dim">-</span>`}</td><td class="num">${coach ? Math.round(coachingOf(coach)) : `<span class="dim">-</span>`}</td></tr>`;
    })
    .join("");
  return `<div class="scroll scroll--page"><table class="sheet rosters-ranking">
    <thead><tr><th>#</th><th>${t("Team")}</th><th>${t("Region")}</th><th class="num" title="${t("Average OVR of the starters")}">${t("Team rating")}</th><th>${t("Starters")}</th><th>${t("Best player")}</th><th class="num">${t("Coaching")}</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

// ---------- Ordinateur : huit équipes par page, quatre sur téléphone ----------
const teamsPerPage = () => (isPhone() ? 4 : 8);
let page = 0;

function teamsPageHTML(/** @type {string | undefined} */ uid) {
  const list = state.teams.filter((x) => !region || x.region === region).map((team) => ({ team, rating: teamRating(team, state.players) })).sort((a, b) => b.rating - a.rating);
  const size = teamsPerPage(), pages = Math.ceil(list.length / size);
  page = Math.max(0, Math.min(page, pages - 1));
  const cards = list.slice(page * size, (page + 1) * size).map(({ team, rating }) => {
    const { starters, bench, reserve, coach, coachPlays } = rosterGroups(team);
    const names = (/** @type {string[]} */ ids) => ids.map((id) => playerNameHTML(state.players[id])).join(", ");
    const others = [[t("Coach"), coach && !coachPlays ? playerNameHTML(coach) : ""], [t("Bench"), names(bench)], [t("Reserve"), names(reserve)]].filter(([, who]) => who).map(([role, who]) => `<span><b>${role}</b> ${who}</span>`).join("");
    return `<article class="crew${team.id === uid ? " is-mine" : ""}"><header>${logoHTML(team)}<h3>${teamLinkHTML(team)}</h3><b>${Math.round(rating)}</b></header>
      <ul>${starters.map((id) => state.players[id]).filter(Boolean).map((p) => `<li>${faceHTML(p)}<span>${playerNameHTML(p)}${injuryEventsLeft(p) ? ` <span class="injury">${t(absenceLabel(p))}</span>` : ""}</span>${ratingPill(overall(p))}</li>`).join("")}</ul><p>${others || t("No coach.")}</p></article>`;
  }).join("");
  const pills = [["", t("All regions")], ...REGIONS.map((r) => [r, r])].map(([v, l]) => `<button type="button" data-rosters-pick="${v}" aria-pressed="${v === region}">${esc(l)}</button>`).join("");
  return `<div class="world-tools"><span>${t("{n} teams", { n: list.length })}</span><div class="seg-pills">${pills}</div></div><div class="crews">${cards}</div>${pagerHTML("rosters-page", page, pages)}`;
}

/** Contenu de l'onglet : filtre de région et choix d'affichage, puis les cartes par région ou le classement. */
export function allRostersHTML(/** @type {any} */ userTeam) {
  const uid = userTeam?.id;
  if (isTabbed()) return teamsPageHTML(uid);
  const regions = region ? [region] : REGIONS;
  const options = regionOptions(region);
  const modeBtn = (/** @type {string} */ m, /** @type {string} */ label) =>
    `<button type="button" class="seg-btn" data-rosters-mode="${m}" aria-pressed="${mode === m}">${t(label)}</button>`;
  const tools = `<div class="rosters-tools"><div class="seg" role="group" aria-label="${t("Display")}">${modeBtn("cards", "Rosters by region")}${modeBtn("ranking", "Team ranking")}</div><label class="field field--inline"><span>${t("Region")}</span><select data-rosters-region>${options}</select></label>
    <p class="hint">${t("Teams sorted by team rating (average OVR of the starters). Click a team name to open its sheet.")}</p></div>`;
  if (mode === "ranking") return tools + rankingHTML(uid);
  const sections = regions
    .map((r) => {
      const teams = state.teams.filter((x) => x.region === r).sort((a, b) => teamRating(b, state.players) - teamRating(a, state.players));
      if (!teams.length) return "";
      return `<section class="rosters-region"><h3>${esc(r)} <span class="dim">· ${t("{n} teams", { n: teams.length })}</span></h3>
        <div class="rosters-grid">${teams.map((x) => teamCard(x, uid)).join("")}</div></section>`;
    })
    .join("");
  return tools + sections;
}

/** Changement de région ou d'affichage : seul l'onglet est redessiné. */
export function initRostersFilter(/** @type {HTMLElement} */ el, /** @type {() => void} */ onChange) {
  const pick = (/** @type {string} */ value) => {
    region = value;
    page = 0;
    try {
      localStorage.setItem(STORAGE_KEY, region);
    } catch {
      /* stockage bloqué : filtre gardé jusqu'au rechargement */
    }
    onChange();
  };
  el.addEventListener("click", (e) => {
    const pill = /** @type {HTMLElement} */ (e.target).closest?.("[data-rosters-pick]");
    if (pill) return pick(pill.getAttribute("data-rosters-pick") ?? "");
    const go = /** @type {HTMLElement} */ (e.target).closest?.("[data-rosters-page]");
    if (go) {
      page = Number(go.getAttribute("data-rosters-page"));
      return onChange();
    }
    const m = /** @type {HTMLElement} */ (e.target).closest?.("[data-rosters-mode]")?.getAttribute("data-rosters-mode");
    if (!m || m === mode) return;
    mode = m === "ranking" ? "ranking" : "cards";
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* stockage bloqué : affichage gardé jusqu'au rechargement */
    }
    onChange();
  });
  el.addEventListener("change", (e) => {
    const sel = /** @type {HTMLSelectElement} */ (e.target);
    if (!sel.matches?.("[data-rosters-region]")) return;
    pick(sel.value);
  });
}
