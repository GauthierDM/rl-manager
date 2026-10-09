import { $ } from "./core/dom.js";
import { state, teamById } from "./core/state.js";
import { sb, saveCareer, signUp, signIn, signOut } from "./core/auth.js";
import { loadData } from "./data/loader.js";
import { REGIONS } from "./data/constants.js";
import { runSeason, salaryCost, lastSeason, mustWatchFirst, applySeason } from "./sim/career.js";
import { enterViewer, exitViewer, goPage, closeViewer, initViewer } from "./ui/viewer.js";
import { summaryHTML, rosterHTML, leadersHTML, allPlayersHTML } from "./ui/homeView.js";

// Affiche une seule section parmi auth, setup et game.
const show = (view) => ["auth", "setup", "game"].forEach((v) => ($(v).style.display = v === view ? "block" : "none"));

// Rafraîchit l'accueil, ou l'écran de création de carrière.
function render() {
  closeViewer();
  if (!state.career) {
    show("setup");
    $("team-select").innerHTML = REGIONS.map((r) => {
      const list = state.teams.filter((t) => t.region === r);
      if (!list.length) return "";
      return `<optgroup label="${r}">${list.map((t) => `<option value="${t.id}">${t.name}</option>`).join("")}</optgroup>`;
    }).join("");
    return;
  }
  show("game");
  const team = teamById(state.career.userTeamId);
  const last = lastSeason();
  const sp = last?.players ?? {};
  $("team-title").textContent = `${team.name}: Season ${state.career.season}`;
  $("team-info").textContent = `Budget: $${Math.round(state.career.budgets[team.id])}K | Salary cost per season: $${salaryCost(team)}K`;
  $("view-season").style.display = last ? "inline-block" : "none";
  $("sim").disabled = mustWatchFirst();
  $("summary").innerHTML = last ? summaryHTML(last, team) : "<p>No season played yet.</p>";
  $("roster").innerHTML = rosterHTML(team, sp);
  $("leaders").innerHTML = last ? leadersHTML(sp) : "";
  $("all-players").innerHTML = allPlayersHTML(sp);
}

// ---------- Events ----------
$("signup").onclick = async () => {
  const { data, error } = await signUp($("email").value, $("password").value);
  if (error) $("msg").textContent = error.message;
  else if (data.session) start();
  else $("msg").textContent = "Account created. Confirm your email, then log in.";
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
    userTeamId: $("team-select").value,
    budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
    worlds: {},
    history: [],
    seenSeason: true,
  };
  await saveCareer();
  render();
};

$("reset").onclick = async () => {
  if (!confirm("Delete your career and start over?")) return;
  state.career = null;
  await saveCareer();
  render();
};

$("view-season").onclick = () => enterViewer(0);
$("v-back").onclick = () => exitViewer();
$("v-prev").onclick = () => goPage(state.viewerIndex - 1);
$("v-next").onclick = () =>
  state.viewerIndex === state.viewerPages.length - 1 ? exitViewer() : goPage(state.viewerIndex + 1);

$("sim").onclick = async () => {
  if (mustWatchFirst()) return;
  $("sim").disabled = true;
  $("sim").textContent = "Simulating...";

  const result = runSeason(state.career.season);
  applySeason(result);

  await saveCareer();
  $("sim").disabled = false;
  $("sim").textContent = "Simulate season";
  if (location.hash) location.hash = "";
  render();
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
  render();
  // Réouvre la visionneuse à la même page après un rechargement (ex. "#p3").
  const m = location.hash.match(/^#p(\d+)$/);
  if (m) enterViewer(+m[1]);
}

initViewer();
start();