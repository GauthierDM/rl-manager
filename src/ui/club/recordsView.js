// Onglet Panthéon : défi en cours, succès, légendes du club, records du club et rivalités.
// Règles : domain/career/challenges.js et domain/history/clubRecords.js.
import { $ } from "../../shared/dom.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { ACHIEVEMENTS, SCENARIOS } from "../../domain/rules/careerRules.js";
import { hallOfFame } from "../../domain/history/clubLegends.js";
import { legendReason } from "./legendText.js";
import { clubRecords, topRivals } from "../../domain/history/clubRecords.js";
import { seasonYear } from "../../domain/history/honours.js";
import { playerNameByIdHTML } from "../components/flag.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { logoHTML } from "../components/logo.js";

const STATUS = { running: "In progress", won: "Won", lost: "Lost" };
const RECORD_LABEL = { note: "Best season rating", goals: "Most goals in a season", saves: "Most saves in a season" };
const TOTAL_LABEL = { games: "Games played", goals: "Goals", saves: "Saves" };

/** Défi en cours, repris sur l'accueil. */
export function scenarioHTML() {
  const s = state.career.scenario;
  const rule = s && SCENARIOS[s.id];
  if (!rule) return "";
  return `<section class="panel scenario is-${s.status}"><p class="flow-kicker">${t("Challenge")} · ${t(STATUS[s.status])}</p><h2>${t(rule.label)}</h2><p>${t(rule.help)}</p>
    ${s.status === "running" ? `<p class="hint">${t("Deadline: end of the {year} season.", { year: seasonYear(s.endSeason) })}</p>` : ""}</section>`;
}

export function renderRecords() {
  const { career } = state;
  const team = teamById(career.userTeamId);
  const done = career.achievements ?? {};
  const badges = Object.entries(ACHIEVEMENTS).map(([k, a]) => `<li class="badge${done[k] ? " is-done" : ""}"><b>${t(a.label)}</b><small>${t(a.help)}</small>${done[k] ? `<span>${seasonYear(done[k])}</span>` : ""}</li>`).join("");
  // Légendes désignées par le jeu : maillot accroché une fois à la retraite, et la raison en une phrase.
  const shirts = hallOfFame(career, team.id).map((l) => {
    const retired = career.retired?.[l.id];
    const worlds = l.worlds ? `${"★".repeat(l.worlds)} · ` : "";
    return `<li class="shirt${retired ? " is-hung" : ""}"><svg viewBox="0 0 64 56" aria-hidden="true"><path d="M20 4 4 14l7 13 7-4v29h28V23l7 4 7-13L44 4c-2 5-7 8-12 8S22 9 20 4z"/></svg><b>${playerNameByIdHTML(l.id)}</b><small>${worlds}${t("legend since {year}", { year: seasonYear(l.since) })}</small><p>${esc(legendReason(l))}</p>${retired ? `<small>${t("Shirt retired")}</small>` : ""}</li>`;
  }).join("");
  const { season, total } = clubRecords(career, team.id);
  const best = Object.entries(season).filter(([, r]) => r).map(([k, r]) => `<tr><th scope="row">${t(RECORD_LABEL[k])}</th><td>${playerNameByIdHTML(r.id)}</td><td class="num"><b>${k === "note" ? r.value.toFixed(2) : r.value}</b></td><td class="num dim">${seasonYear(r.season)}</td></tr>`).join("");
  const totals = Object.entries(total).filter(([, l]) => l.length).map(([k, l]) => `<div><h4>${t(TOTAL_LABEL[k])}</h4><ol class="life-list">${l.map((x) => `<li><span>${playerNameByIdHTML(x.id)}</span><b>${x.value}</b></li>`).join("")}</ol></div>`).join("");
  const rivals = topRivals(career).map((r) => `<li><span class="cell-team">${logoHTML(teamById(r.teamId))} ${teamLinkHTML(r.teamId)}</span><b>${r.w} – ${r.l}</b></li>`).join("");
  $("records").innerHTML = `${scenarioHTML()}
    <section class="panel"><h2>${t("Achievements")} <span class="dim">${Object.keys(done).length} / ${Object.keys(ACHIEVEMENTS).length}</span></h2><ul class="badges">${badges}</ul></section>
    <section class="panel"><h2>${t("Club legends")}</h2>${shirts ? `<ul class="shirts">${shirts}</ul>` : `<p class="hint">${t("The game names a club legend when a player has left his mark: many games, titles, a record season, loyalty. When he retires, his shirt hangs here.")}</p>`}</section>
    <section class="panel"><h2>${t("Club records")}</h2>${best ? `<table class="sheet"><tbody>${best}</tbody></table><div class="life-cards">${totals}</div>` : `<p class="hint">${t("Your first records arrive at the end of the season.")}</p>`}</section>
    <section class="panel"><h2>${t("Rivalries")}</h2>${rivals ? `<p class="hint">${t("Series won and lost against the teams you meet the most.")}</p><ul class="life-list">${rivals}</ul>` : `<p class="hint">${t("Meet the same team three times to start a rivalry.")}</p>`}</section>`;
}
