// Onglet d'accueil : derniers tournois, orgs les plus titrées, historique des champions du monde.
// Lecture seule : les titres réels viennent de data/worldChampions.js, ceux de la carrière de la sauvegarde.
import { state, teamById } from "../core/state.js";
import { esc } from "../core/format.js";
import { t, tr } from "../core/i18n.js";
import { playerName } from "../data/careerStore.js";
import { championHistory, championOrgs, seasonYear } from "../data/honours.js";
import { logoHTML } from "./logo.js";
import { teamLinkHTML } from "./teamSheet.js";


const nameOfTeam = (id) => teamById(id)?.name ?? id;
// Saison de carrière affichée par son année (saison 1 = 2026, voir data/honours.js).
const careerLabel = (season) => String(seasonYear(season));

/**
 * Tournois terminés d'une saison (Opens de la région du club, Majors, Worlds), dans l'ordre joué.
 * run : saison en cours (state.career.currentRun.run) ou saison archivée (career.history[i]), même format.
 */
function eventsOf(run, region) {
  const events = [];
  for (const split of run.splits ?? []) {
    for (const open of split.opens ?? []) {
      if (open.region === region && open.ranking?.length) events.push({ name: open.name, kind: "open", ranking: open.ranking });
    }
    if (split.major?.ranking) events.push({ name: split.major.name, kind: "major", ranking: split.major.ranking });
  }
  if (run.worlds?.ranking) events.push({ name: "World Championship", kind: "worlds", ranking: run.worlds.ranking });
  return events.map((e) => ({ ...e, season: run.season }));
}

/** Tous les tournois joués, du plus récent au plus ancien (saison en cours puis précédentes). */
function recentEvents(region) {
  const archived = (state.career?.history ?? []).filter((h) => h.splits);
  const current = state.career?.currentRun?.run;
  const seasons = current ? [...archived, current] : archived;
  return seasons.flatMap((run) => eventsOf(run, region)).reverse();
}

const teamCell = (id, uid) => {
  const team = teamById(id);
  if (!team) return `<span class="dim">-</span>`;
  return `<span class="cell-team${id === uid ? " is-mine" : ""}">${logoHTML(team)} ${teamLinkHTML(team)}</span>`;
};

function recentHTML(team) {
  const events = recentEvents(team.region);
  if (!events.length) return `<p class="hint">${t("No tournament played yet. Start the season to fill this list.")}</p>`;
  const rows = events
    .map((e) => {
      const place = e.ranking.indexOf(team.id);
      const yours = place < 0 ? `<span class="dim">-</span>` : `#${place + 1}`;
      return `<tr class="ev-${e.kind}"><td><b>${esc(tr(e.name))}</b><small class="dim"> · ${careerLabel(e.season)}</small></td><td>${teamCell(e.ranking[0], team.id)}</td><td>${teamCell(e.ranking[1], team.id)}</td><td class="num">${yours}</td></tr>`;
    })
    .join("");
  // Liste complète dans une zone qui défile, en-tête fixe (.scroll, styles.css).
  return `<div class="scroll"><table class="sheet"><thead><tr><th>${t("Event")}</th><th>${t("Winner")}</th><th>${t("Runner-up")}</th><th class="num">${t("You")}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function orgsHTML() {
  const rows = championOrgs(state.career?.history, nameOfTeam, careerLabel, state.career?.currentRun?.run)
    .map((o, i) => `<tr><td class="rank">${i + 1}</td><td><b>${teamLinkHTML(o.org)}</b></td><td class="num">${o.real}</td><td class="num">${o.career || `<span class="dim">0</span>`}</td><td class="num" title="${t("{real} real + {career} career", { real: o.realMajors, career: o.majors })}">${o.realMajors + o.majors || `<span class="dim">0</span>`}</td><td class="num"><b>${o.total}</b></td><td class="dim">${esc(o.last)}</td></tr>`)
    .join("");
  // Toutes les orgs titrées (Worlds ou Majors), dans une zone qui défile.
  return `<div class="scroll"><table class="sheet"><thead><tr><th>#</th><th>${t("Organization")}</th><th class="num" title="${t("Real RLCS titles")}">RLCS</th><th class="num" title="${t("World titles won in your career")}">${t("Career")}</th><th class="num" title="${t("Majors won, real and career")}">Majors</th><th class="num" title="${t("World titles, real and career")}">${t("Total")}</th><th>${t("Last title")}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// Effectif sacré : titulaires, puis remplaçants entrés en jeu, remplaçants restés sur le banc et coach.
function squadHTML(c) {
  const starters = c.players.map(esc).join(", ") || `<span class="dim">-</span>`;
  const line = (label, names) => (names?.length ? `<br><small><span class="dim">${label}</span> ${names.map(esc).join(", ")}</small>` : "");
  return starters + line(t("Came in:"), c.subbedIn) + line(t("Bench:"), c.bench) + line(t("Coach:"), c.coach ? [c.coach] : []);
}

function championsHTML() {
  const rows = championHistory(state.career?.history, nameOfTeam, playerName, careerLabel)
    .map((c) => {
      const tag = c.careerSeason ? ` <span class="tag">${t("Career")}</span>` : "";
      return `<tr${c.careerSeason ? ` class="is-career"` : ""}><td>${esc(c.label)}${tag}</td><td><b>${teamLinkHTML(c.team)}</b></td><td>${squadHTML(c)}</td><td class="dim">${teamLinkHTML(c.runnerUp)}</td></tr>`;
    })
    .join("");
  return `<div class="scroll"><table class="sheet"><thead><tr><th>${t("Season")}</th><th>${t("World champion")}</th><th>${t("Players")}</th><th>${t("Runner-up")}</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="hint">${t("Real results from Liquipedia. Season 9 (2020) was cancelled and RLCS X had no World Championship. Titles won in your career are saved with your career only.")}</p>`;
}

/** Contenu complet de l'onglet d'accueil. marketOpen : la fenêtre de transferts attend des décisions. */
export function overviewHTML(team, { marketOpen = false } = {}) {
  const callout = marketOpen
    ? `<div class="callout"><p>${t("The transfer window is open.")}</p><button type="button" class="btn btn--primary" data-goto-tab="market">${t("Open the transfer window")}</button></div>`
    : "";
  return `${callout}
    <div class="overview-grid">
      <section class="panel overview-recent"><h2>${t("Latest tournaments")}</h2>${recentHTML(team)}</section>
      <section class="panel overview-orgs"><h2>${t("Most titled organizations")}</h2>${orgsHTML()}</section>
      <section class="panel overview-champions"><h2>${t("World champions")}</h2>${championsHTML()}</section>
    </div>`;
}
