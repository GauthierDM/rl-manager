import { $ } from "./core/dom.js";
import { state, teamById } from "./core/state.js";
import { sb, saveCareer, signUp, signIn, signOut } from "./core/auth.js";
import { loadData } from "./data/loader.js";
import { snapshotWorld, restoreWorld } from "./data/careerStore.js";
import {
  salaryCost, lastSeason, mustWatchFirst, mustHandleMarket, startCareer,
  acceptTransfer, refuseTransfer, signRecruit, bidForPlayer, pitchToPlayer, acceptCounterOffer, releaseFromRoster, hireStaffCoach,
  proposeContract, releaseTeamCoach, changePosition, renewContract, letGo,
} from "./sim/career.js";
import { renderMarket, initMarket } from "./ui/marketView.js";
import { enterViewer, exitViewer, goPage, closeViewer, initViewer } from "./ui/viewer.js";
import { initSeasonFlow, enterSeasonFlow, closeSeasonFlow } from "./ui/seasonFlow.js";
import { liveRun } from "./season/liveSeason.js";
import { summaryHTML, rosterHTML, leadersHTML, allPlayersHTML, clubFiguresHTML, initAllPlayersSort } from "./ui/homeView.js";
import { logoHTML } from "./ui/logo.js";
import { mountTeamPicker } from "./ui/teamPicker.js";
import { t, tr, translatePage, mountLanguageSelect } from "./core/i18n.js";
import { styleOf, teamGoal } from "./sim/recruiting.js";
import { initTabs, setTabBadge } from "./ui/tabs.js";
import { overviewHTML } from "./ui/overviewView.js";
import { seasonYear } from "./data/honours.js";
import { qualificationHTML } from "./ui/qualificationView.js";
import { confirmRelease } from "./ui/releaseDialog.js";
import { releaseCost } from "./sim/transfers.js";
import { allRostersHTML, initRostersFilter } from "./ui/rostersView.js";
import { renderClubProjects, initClubProjects, pendingBonusCount } from "./ui/clubProjectsView.js";
import * as clubProjects from "./sim/career.js";
import { initTeamLinks } from "./ui/teamSheet.js";
import { showClubEvents } from "./ui/clubEventModal.js";

// Sélecteur d'équipe de l'écran "New career", remonté à chaque affichage (les équipes changent après un reset).
let teamPicker = null;

// Affiche une seule section parmi auth, setup et game.
const show = (view) => ["auth", "setup", "game"].forEach((v) => ($(v).style.display = v === view ? "block" : "none"));

// Rafraîchit l'accueil, ou l'écran de création de carrière.
function render() {
  closeViewer();
  closeSeasonFlow();
  if (!state.career) {
    show("setup");
    teamPicker?.destroy();
    teamPicker = mountTeamPicker($("team-picker"), {
      onChange: (team) => ($("new-career").textContent = t("Start with {team}", { team: team.name })),
    });
    return;
  }
  show("game");
  const team = teamById(state.career.userTeamId);
  const last = lastSeason();
  const sp = shownStats();
  $("team-crest").innerHTML = logoHTML(team);
  $("team-title").textContent = team.name;
  $("team-season").textContent = String(seasonYear(state.career.season));
  const style = styleOf(team);
  const ambition = style && { label: tr(style.label), goal: tr(teamGoal(team, state.teams, state.players)) };
  $("team-info").innerHTML = clubFiguresHTML(Math.round(state.career.budgets[team.id]), salaryCost(team), ambition);
  $("view-season").style.display = last ? "inline-block" : "none";
  $("sim").disabled = mustWatchFirst() || mustHandleMarket();
  $("sim").textContent = t(liveRun() ? "Continue season" : "Play season");
  renderMarket();
  showClubEvents(); // fenêtre des événements de club de l'intersaison, une fois
  // Onglet Transfer window : panneau du marché si la fenêtre est ouverte, sinon message "fermée".
  const marketOpen = $("market").style.display !== "none" && $("market").innerHTML !== "";
  $("market-closed").hidden = marketOpen;
  setTabBadge("market", marketOpen);
  $("overview").innerHTML = overviewHTML(team, { marketOpen: mustHandleMarket() });
  $("qualification").innerHTML = qualificationHTML(team, last);
  $("summary").innerHTML = last ? summaryHTML(last, team) : `<p class="summary-why">${t("No season played yet.")}</p>`;
  $("roster").innerHTML = rosterHTML(team, sp);
  $("leaders").innerHTML = Object.keys(sp).length ? leadersHTML(sp) : `<p class="hint">${t("No season played yet.")}</p>`;
  $("all-players").innerHTML = allPlayersHTML(sp, team);
  $("all-rosters").innerHTML = allRostersHTML(team);
  // Académie et primes de performance, sous le roster ; pastille sur Roster quand une prime attend une réponse.
  renderClubProjects();
  setTabBadge("roster", pendingBonusCount() > 0);
}

// Stats affichées (notes, buts...) : celles de la saison en cours dès qu'elle a commencé, sinon la dernière jouée.
function shownStats() {
  return liveRun()?.seasonStats ?? lastSeason()?.players ?? {};
}

// ---------- Events ----------
$("signup").onclick = async () => {
  const { data, error } = await signUp($("email").value, $("password").value);
  if (error) $("msg").textContent = error.message;
  else if (data.session) start();
  else $("msg").textContent = t("Account created. Confirm your email, then log in.");
};

$("login").onclick = async () => {
  const { error } = await signIn($("email").value, $("password").value);
  if (error) $("msg").textContent = error.message;
  else start();
};

$("logout").onclick = async () => {
  await signOut();
  location.reload();
};

$("new-career").onclick = async () => {
  state.career = {
    season: 1,
    userTeamId: teamPicker.getSelectedId(),
    budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
    worlds: {},
    history: [],
    seenSeason: true,
    prospects: [],
    retired: {},
  };
  snapshotWorld(state.career);
  startCareer(); // coachs des équipes IA + fenêtre de pré-saison
  await saveCareer();
  render();
};

$("reset").onclick = async () => {
  if (!confirm(t("Delete your career and start over?"))) return;
  state.career = null;
  await loadData(); // repart des joueurs de base (âges, OVR, rosters d'origine)
  await saveCareer();
  render();
};

$("view-season").onclick = () => enterViewer(0);
$("v-back").onclick = () => exitViewer();
$("v-prev").onclick = () => goPage(state.viewerIndex - 1);
$("v-next").onclick = () =>
  state.viewerIndex === state.viewerPages.length - 1 ? exitViewer() : goPage(state.viewerIndex + 1);

// Fenêtre de transferts : chaque décision de l'utilisateur est sauvegardée aussitôt.
const MARKET_ACTIONS = {
  accept: acceptTransfer,
  refuse: refuseTransfer,
  sign: signRecruit,
  bid: bidForPlayer,
  counter: acceptCounterOffer,
  pitch: pitchToPlayer,
  release: releaseFromRoster,
  releaseCoach: releaseTeamCoach,
  hire: hireStaffCoach,
  contract: proposeContract,
  position: changePosition,
  renew: renewContract,
  letGo,
};
initMarket(async (kind, id, value) => {
  const error = MARKET_ACTIONS[kind]?.(id, value) ?? null;
  await saveCareer();
  render();
  return error;
});

// Onglet Roster : bouton « Libérer » -> modale avec le coût, puis libération (sim/transfers.js) si confirmée.
$("roster").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-release]");
  if (!btn || btn.disabled) return;
  const coach = btn.hasAttribute("data-coach");
  const p = state.players[btn.dataset.release];
  const market = state.career.market;
  if (!p || !market) return;
  const budget = state.career.budgets[state.career.userTeamId] ?? 0;
  if (!(await confirmRelease({ name: p.name, coach, cost: releaseCost(p, market.window), budget }))) return;
  const error = coach ? releaseTeamCoach() : releaseFromRoster(p.id);
  await saveCareer();
  render();
  if (error) alert(tr(error));
});

// La saison se joue match par match dans l'écran de saison (ui/seasonFlow.js).
$("sim").onclick = () => {
  if (mustWatchFirst() || mustHandleMarket()) return;
  if (location.hash) location.hash = "";
  enterSeasonFlow();
};

// ---------- Start ----------
async function start() {
  const { data } = await sb.auth.getUser();
  state.user = data.user;
  $("logout").style.display = state.user ? "inline-block" : "none";
  if (!state.user) return show("auth");
  await loadData();
  const { data: row } = await sb.from("saves").select("state").eq("user_id", state.user.id).maybeSingle();
  state.career = row?.state?.userTeamId ? row.state : null;
  if (state.career) restoreWorld(state.career);
  render();
  // Réouvre la visionneuse à la même page après un rechargement (ex. "#p3").
  const m = location.hash.match(/^#p(\d+)$/);
  if (m) enterViewer(+m[1]);
}

// Tri du tableau de tous les joueurs : seul le tableau est redessiné.
initAllPlayersSort($("all-players"), () => {
  const team = teamById(state.career.userTeamId);
  $("all-players").innerHTML = allPlayersHTML(shownStats(), team);
});

// Textes fixes de index.html et choix de la langue, avant le premier rendu.
translatePage();
mountLanguageSelect($("lang"));

// Onglet All rosters : filtre de région ; noms d'équipe cliquables partout -> fiche équipe (ui/teamSheet.js).
initRostersFilter($("all-rosters"), () => ($("all-rosters").innerHTML = allRostersHTML(teamById(state.career.userTeamId))));

// Onglet Roster : académie (fonder, recruter, promouvoir, libérer) et primes de performance (verser, refuser).
const CLUB_ACTIONS = {
  found: clubProjects.createAcademy,
  signYoung: clubProjects.signAcademyPlayer,
  promote: clubProjects.promoteAcademyPlayer,
  releaseYoung: clubProjects.releaseAcademyPlayer,
  payBonus: clubProjects.payPerformanceBonus,
  declineBonus: clubProjects.declinePerformanceBonus,
};
initClubProjects(async (kind, id) => {
  const error = CLUB_ACTIONS[kind]?.(id) ?? null;
  await saveCareer();
  render();
  return error;
});
initTeamLinks();
// Onglets du bandeau : depuis la saison en direct ou la visionneuse, un clic ramène au club.
initTabs($("main-nav"), $("home"), {
  onLeave: () => {
    if (location.hash) location.hash = "";
    render();
  },
});
initViewer();
initSeasonFlow({ onExit: render });
start();
