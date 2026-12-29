import { $ } from "../../shared/dom.js";
import { state, teamById } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { saveCareer } from "../../infra/supabase/auth.js";
import { lastSeason } from "../../app/career.js";
import { openCard, groupHTML, groupsPlayoffsHTML, playInHTML, lcqSummaryHTML, playoffsHTML } from "./tournamentView.js";
import { majorTablesHTML, worldsTablesHTML } from "./qualifyTables.js";
import { placedNameHTML } from "./eventPlace.js";
import { cupSwissTableHTML } from "./cupView.js";
import { EWC_NAME } from "../../domain/competition/season/seasonRunner.js";
import { CUP_NAME } from "../../domain/rules/cupName.js";
import { teamLinkHTML } from "../components/teamLink.js";

// ---------- Contenu de chaque page ----------
function openPageHTML(open, uid) {
  return openCard(open, uid, true);
}

function kickoffPageHTML(kickoff, uid) {
  return `<p>${t("{team} win the Kick-Off: {region} gets one more place at both Majors and the Worlds.", { team: teamLinkHTML(kickoff.ranking[0]), region: esc(kickoff.region) })}</p>${playoffsHTML(kickoff.matches, uid, "kickoff")}`;
}

function majorPageHTML(result, split, team) {
  return `${majorTablesHTML(result, split, team)}
    <p class="hint">${t("Teams:")} ${split.major.field.map((id) => teamLinkHTML(id)).join(", ")}</p>
    ${groupsPlayoffsHTML(split.major.stage, team.id, split.major.name)}`;
}

function lcqPageHTML(l, team) {
  const won = l.winnerId === team.id;
  const text = won
    ? t("Your team wins the LCQ and goes to the Worlds play-in.")
    : t("Your team is eliminated. Winner: {team}.", { team: teamLinkHTML(l.winnerId) });
  return `<p>${text}</p>${l.bracket ? playoffsHTML(l.bracket.matches, team.id, "lcq") : openCard(l, team.id, true)}`;
}

function ewcPageHTML(ewc, uid) {
  return `<p class="hint">${t("Winner: {team}", { team: teamLinkHTML(ewc.ranking[0]) })}</p>
    <div class="stage-view"><h3>Playoffs</h3>${playoffsHTML(ewc.stage.playoffs.matches, uid, "ewc")}
    <h3>${t("Group stage")}</h3><div class="groups">${ewc.stage.groups.map((g) => groupHTML(g, uid, 4)).join("")}</div>
    <h3>LCQ</h3>${playoffsHTML(ewc.stage.lcq.matches, uid, "ewcLcq")}</div>`;
}

function challengersPageHTML(cup, uid) {
  return `<p class="hint">${t("The Worlds of the teams that did not qualify: 32 teams in one Swiss stage of 5 rounds, then the first 8 in single elimination.")}</p>
    <p class="hint">${t("Winner: {team}", { team: teamLinkHTML(cup.ranking[0]) })}</p>
    <div class="stage-view"><h3>Playoffs</h3>${playoffsHTML(cup.stage.playoffs.matches, uid, "challengers")}
    <h3>${t("Swiss stage")}</h3>${cupSwissTableHTML(cup.stage.swiss.matches.map((m) => ({ ...m, a: m.teamA, b: m.teamB })), uid, cup.field)}</div>`;
}

function worldsPageHTML(result, team) {
  return `${worldsTablesHTML(result, team)}${groupsPlayoffsHTML(result.worlds.stage, team.id, "World Championship")}`;
}

function worldsSpectatorHTML(result, team) {
  return `<p>${t("Your team is not in the Worlds. You are watching the whole event.")}</p>
    <h4>${t("LCQ summary")}</h4>${lcqSummaryHTML(result, team.id)}
    <h4>Play-in</h4>${playInHTML(result.worlds.stage, team.id)}
    ${worldsTablesHTML(result, team)}
    ${groupsPlayoffsHTML(result.worlds.stage, team.id, "World Championship")}`;
}

// ---------- Construction des pages ----------
// Chaque page est { title, phase, step, html() } : phase et step alimentent la frise de la saison.
export function buildPages(result, team) {
  const uid = team.id;
  const pages = [];

  const kickoff = result.kickoff?.ranking.includes(uid) ? result.kickoff : null;
  for (const s of result.splits) {
    s.opens
      .filter((o) => o.region === team.region)
      .forEach((o) => pages.push({ title: o.name, phase: `Split ${s.split}`, step: o.name, html: () => openPageHTML(o, uid) }));
    if (kickoff && s.split === 1) pages.splice(1, 0, { title: "Kick-Off", phase: "Split 1", step: "Kick-Off", html: () => kickoffPageHTML(kickoff, uid) });
    if (s.major.field.includes(uid)) {
      pages.push({ title: s.major.name, season: result.season, phase: `Split ${s.split}`, step: s.major.name, html: () => majorPageHTML(result, s, team) });
    }
  }

  if (result.ewc?.stage) pages.push({ title: EWC_NAME, season: result.season, phase: "Split 2", step: EWC_NAME, html: () => ewcPageHTML(result.ewc, uid) });

  const lcqMine = result.worlds.lcq?.find((l) => (l.bracket ? l.bracket.matches.some((m) => m.teamA === uid || m.teamB === uid) : l.ranking.includes(uid) || l.qualifier?.eliminated.includes(uid)));
  if (lcqMine) pages.push({ title: `LCQ ${lcqMine.region}`, phase: "Worlds", step: `LCQ ${lcqMine.region}`, html: () => lcqPageHTML(lcqMine, team) });

  if (result.challengers?.stage) pages.push({ title: CUP_NAME.full, phase: "Worlds", step: CUP_NAME.full, html: () => challengersPageHTML(result.challengers, uid) });

  const status = result.worlds.qualifiedVia[uid];
  if (status) {
    if (result.worlds.lcq?.length) {
      pages.push({ title: "LCQ summary", phase: "Worlds", step: "LCQ summary", html: () => lcqSummaryHTML(result, uid) });
    }
    pages.push({ title: "Worlds play-in", phase: "Worlds", step: "Play-in", html: () => playInHTML(result.worlds.stage, uid) });
    pages.push({ title: "World Championship", phase: "Worlds", step: "Championship", html: () => worldsPageHTML(result, team) });
  } else {
    pages.push({ title: "World Championship (spectator)", phase: "Worlds", step: "Spectator", html: () => worldsSpectatorHTML(result, team) });
  }
  return pages;
}

// ---------- Affichage ----------
function timelineHTML(pages, current) {
  return pages
    .map((p, i) => {
      const cls = i < current ? " is-done" : "";
      const aria = i === current ? ` aria-current="step"` : "";
      return `<li><button type="button" class="tl-step${cls}" data-page="${i}"${aria}><small>${esc(tr(p.phase))}</small><span>${esc(tr(p.step))}</span></button></li>`;
    })
    .join("");
}

export function renderPage(i) {
  if (!state.viewerPages?.length) return;
  state.viewerIndex = Math.max(0, Math.min(i, state.viewerPages.length - 1));
  const page = state.viewerPages[state.viewerIndex];
  $("home").style.display = "none";
  $("viewer").style.display = "block";
  $("v-progress").textContent = `${state.viewerIndex + 1} / ${state.viewerPages.length}`;
  $("v-title").innerHTML = placedNameHTML(page.title, page.season);
  $("v-timeline").innerHTML = timelineHTML(state.viewerPages, state.viewerIndex);
  // Sur petit écran la frise défile : garde l'étape en cours visible.
  $("v-timeline").querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  $("v-content").innerHTML = page.html();
  // Majors et Worlds (pages de la phase Worlds, Major du split) : région à côté du nom des équipes (teamLink.js).
  $("v-content").classList.toggle("show-regions", page.phase === "Worlds" || page.step === EWC_NAME || /major/i.test(String(page.step)));
  $("v-prev").disabled = state.viewerIndex === 0;
  $("v-next").textContent = t(state.viewerIndex === state.viewerPages.length - 1 ? "End" : "Next");
  window.scrollTo(0, 0);
}

// Change de page. Le hash suit, donc le bouton retour du navigateur fonctionne.
export function goPage(i) {
  location.hash = `p${i}`;
  renderPage(i);
}

// Ouvrir la visionneuse marque la saison comme regardée, ce qui débloque la suivante.
async function markSeasonSeen() {
  if (state.career && state.career.seenSeason !== true) {
    state.career.seenSeason = true;
    saveCareer();
    $("sim").disabled = false;
  }
}

export async function enterViewer(i = 0) {
  if (!lastSeason()) return;
  state.viewerPages ??= buildPages(lastSeason(), teamById(state.career.userTeamId));
  await markSeasonSeen();
  goPage(i);
}

export function closeViewer() {
  state.viewerPages = null;
  $("viewer").style.display = "none";
  $("home").style.display = "block";
}

export function exitViewer() {
  if (location.hash) location.hash = "";
  closeViewer();
}

// À appeler une fois au démarrage : boutons précédent / suivant du navigateur.
export function initViewer() {
  // Clic sur une étape de la frise : délégation sur la liste.
  $("v-timeline").addEventListener("click", (e) => {
    const step = e.target.closest("[data-page]");
    if (step) goPage(+step.dataset.page);
  });
  window.addEventListener("hashchange", () => {
    const m = location.hash.match(/^#p(\d+)$/);
    if (m && lastSeason()) {
      state.viewerPages ??= buildPages(lastSeason(), teamById(state.career.userTeamId));
      renderPage(+m[1]);
    } else {
      closeViewer();
    }
  });
}
