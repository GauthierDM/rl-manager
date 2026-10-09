import { $ } from "../core/dom.js";
import { state, teamById } from "../core/state.js";
import { esc } from "../core/format.js";
import { saveCareer } from "../core/auth.js";
import { lastSeason } from "../sim/career.js";
import { openCard, groupsPlayoffsHTML, playInHTML, lcqSummaryHTML, playoffsHTML, LCQ_COLUMNS } from "./tournamentView.js";
import { majorTablesHTML, worldsTablesHTML } from "./qualifyTables.js";

// ---------- Contenu de chaque page ----------
function openPageHTML(open, uid) {
  return openCard(open, uid, true);
}

function majorPageHTML(result, split, team) {
  return `${majorTablesHTML(result, split, team)}
    <p class="hint">Teams: ${split.major.field.map((id) => esc(teamById(id).name)).join(", ")}</p>
    ${groupsPlayoffsHTML(split.major.stage, team.id, split.major.name)}`;
}

function lcqPageHTML(l, team) {
  const won = l.winnerId === team.id;
  const text = won
    ? "Your team wins the LCQ and goes to the Worlds play-in."
    : `Your team is eliminated. Winner: ${esc(teamById(l.winnerId).name)}.`;
  return `<p>${text}</p>${playoffsHTML(l.bracket.matches, team.id, LCQ_COLUMNS)}`;
}

function worldsPageHTML(result, team) {
  return `${worldsTablesHTML(result, team)}${groupsPlayoffsHTML(result.worlds.stage, team.id, "World Championship")}`;
}

function worldsSpectatorHTML(result, team) {
  return `<p>Your team is not in the Worlds. You are watching the whole event.</p>
    <h4>LCQ summary</h4>${lcqSummaryHTML(result, team.id)}
    <h4>Play-in</h4>${playInHTML(result.worlds.stage, team.id)}
    ${worldsTablesHTML(result, team)}
    ${groupsPlayoffsHTML(result.worlds.stage, team.id, "World Championship")}`;
}

// ---------- Construction des pages ----------
// Chaque page est { title, html() }.
export function buildPages(result, team) {
  const uid = team.id;
  const pages = [];

  for (const s of result.splits) {
    s.opens
      .filter((o) => o.region === team.region)
      .forEach((o) => pages.push({ title: `Split ${s.split} · ${o.name}`, html: () => openPageHTML(o, uid) }));
    if (s.major.field.includes(uid)) {
      pages.push({ title: `Split ${s.split} · ${s.major.name}`, html: () => majorPageHTML(result, s, team) });
    }
  }

  const lcqMine = result.worlds.lcq?.find((l) => l.bracket.matches.some((m) => m.teamA === uid || m.teamB === uid));
  if (lcqMine) pages.push({ title: `LCQ · ${lcqMine.region}`, html: () => lcqPageHTML(lcqMine, team) });

  const status = result.worlds.qualifiedVia[uid];
  if (status) {
    if (result.worlds.lcq?.length) {
      pages.push({ title: "LCQ · summary", html: () => lcqSummaryHTML(result, uid) });
    }
    pages.push({ title: "Worlds · Play-in", html: () => playInHTML(result.worlds.stage, uid) });
    pages.push({ title: "World Championship", html: () => worldsPageHTML(result, team) });
  } else {
    pages.push({ title: "World Championship (spectator)", html: () => worldsSpectatorHTML(result, team) });
  }
  return pages;
}

// ---------- Affichage ----------
export function renderPage(i) {
  if (!state.viewerPages?.length) return;
  state.viewerIndex = Math.max(0, Math.min(i, state.viewerPages.length - 1));
  const page = state.viewerPages[state.viewerIndex];
  $("home").style.display = "none";
  $("viewer").style.display = "block";
  $("v-progress").textContent = `${state.viewerIndex + 1} / ${state.viewerPages.length}`;
  $("v-title").textContent = page.title;
  $("v-content").innerHTML = page.html();
  $("v-prev").disabled = state.viewerIndex === 0;
  $("v-next").textContent = state.viewerIndex === state.viewerPages.length - 1 ? "End" : "Next";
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
    await saveCareer();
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