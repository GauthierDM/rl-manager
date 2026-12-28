// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/testMercato.js
// Mercato en 3 phases, liste des transferts, demandes de départ, rotation des gros rosters, nouvelles orgs riches,
// objectifs dynamiques, retrait temporaire d'une org (cahier des charges du 29/11/2026, section 4).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { NEW_ORGS, TRANSFER_LIST, MORALE } from "../../src/domain/rules/economy.js";
import { runSeason, applySeason, finishUserWindow, windowIsOpen, mustHandleMarket, answerExit, refuseTransfer, signRecruit, letGo } from "../../src/app/career.js";
import { askingPrice, pendingOffers, pendingRenewals } from "../../src/domain/market/transfers.js";
import { updateMorale, isRebuildVeteran, isListed, pendingExitRequests } from "../../src/domain/players/morale.js";
import { runAiMarket } from "../../src/domain/market/aiMarket.js";
import { clubOf } from "../../src/domain/clubs/clubs.js";
import { rollClubEvents, rollNewOrgs, resumePausedClubs } from "../../src/domain/economy/clubEvents.js";
import { teamRating, lineupIds } from "../../src/domain/clubs/lineup.js";
import { teamNationality } from "../../src/domain/players/nationality.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const world = () => ({ players: state.players, teams: state.teams, prospects: (state.career.prospects ??= []), retired: (state.career.retired ??= {}), coachPool: (state.career.coachPool ??= []) });
const newCareer = () => {
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  state.formerTeams = [];
  state.career = {
    season: 1, userTeamId: "karmine-corp", budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
    worlds: {}, history: [], seenSeason: true, earnedPlaces: true, settings: { sacking: false }, prospects: [], retired: {},
  };
  snapshotWorld(state.career);
};
newCareer();

// Liste des transferts : prix demandé −20 %.
{
  const p = state.players["eu-atow"];
  const before = askingPrice(world(), p).fee;
  /** @type {any} */ (p).transferListed = true;
  assert.ok(Math.abs(askingPrice(world(), p).fee - before * TRANSFER_LIST.priceFactor) <= 1, "joueur listé : indemnité × 0,8");
  delete (/** @type {any} */ (p).transferListed);
}

// Exception vétéran : le vétéran d'un projet jeune ne demande jamais à partir, même au moral au plus bas.
{
  const kc = state.teams.find((t) => t.id === "karmine-corp");
  assert.ok(kc);
  clubOf(kc).style = "youthProject";
  const vet = lineupIds(kc, state.players).map((id) => state.players[id]).sort((a, b) => b.age - a.age)[0];
  vet.age = Math.max(vet.age, 24);
  for (let i = 0; i < 6; i++) updateMorale(world(), { goalMet: { [kc.id]: false } });
  assert.ok(isRebuildVeteran(world(), kc, vet), "le plus âgé des titulaires est le vétéran du projet");
  assert.ok(!(/** @type {any} */ (vet).wantsOut), "le vétéran ne demande pas à partir");
  assert.ok((/** @type {any} */ (vet).morale) >= MORALE.veteranFloor, "moral du vétéran au-dessus du plancher");
}

// Nouvelle org riche : sa première recrue vient du top 3 de la région.
{
  newCareer();
  const free = state.teams.filter((t) => t.org === false && t.region === "EU");
  assert.ok(free.length, "une équipe sans org en EU");
  const arrived = /** @type {any} */ ({});
  let ev = [];
  for (let i = 0; i < 50 && !ev.length; i++) ev = rollNewOrgs(world(), state.career.budgets, { season: 1, userTeamId: "karmine-corp", arrived, formerTeams: [] }, () => 0.01);
  const team = state.teams.find((t) => t.id === ev[0]?.teamId);
  assert.ok(team, "une nouvelle org arrive");
  const org = NEW_ORGS.orgs.find((o) => o.name === team.name);
  assert.equal(Boolean(clubOf(team).targetTop3), (org?.revenue ?? 0) >= 650, "nouvelle org riche : vise le top 3");
  clubOf(team).targetTop3 = true;
  state.career.budgets[team.id] = 5000; // de quoi payer n'importe qui
  const top3 = state.teams.filter((t) => t.region === team.region).sort((a, b) => teamRating(b, state.players) - teamRating(a, state.players)).slice(0, 3).map((t) => t.id);
  const moves = runAiMarket(world(), state.career.budgets, { window: "postWorlds", season: 2, skipTeamIds: ["karmine-corp"] });
  const first = moves.find((m) => m.toTeamId === team.id && m.kind === "player");
  assert.ok(first, "la nouvelle org recrute");
  assert.ok(top3.includes(first.fromTeamId ?? ""), `recrue issue du top 3 (${first.fromTeamId})`);
  assert.equal(first.reason, "newOrgTop3");
}

// Budgets réalistes : Al Qadsiah (« Alcadia ») très au-dessus d'Endpoint.
{
  const by = (/** @type {string} */ k) => NEW_ORGS.orgs.find((o) => o.key === k);
  assert.ok((by("al-qadsiah")?.revenue ?? 0) >= 3 * (by("endpoint")?.revenue ?? 0), "revenus Al Qadsiah ≥ 3 × Endpoint");
  assert.ok((by("al-qadsiah")?.cash ?? 0) >= 10 * (by("endpoint")?.cash ?? 0), "trésorerie Al Qadsiah ≥ 10 × Endpoint");
}

// Retrait d'un an : nom généré, drapeau neutre, nom gardé au chargement, retour avec un roster.
{
  newCareer();
  const team = state.teams.find((t) => t.org !== false && t.region === "EU" && t.id !== "karmine-corp");
  assert.ok(team);
  const orgName = team.name;
  let r = 0;
  // Premier tirage (r) hors banqueroute puis retrait : la suite 0.5, 0.0001 force le retrait de la première org.
  const seq = [0.5, 0.0001];
  const events = rollClubEvents(world(), state.career.budgets, { season: 1, userTeamId: "karmine-corp" }, () => seq[r++] ?? 0.99);
  const ev = events.find((e) => e.kind === "withdrawal");
  assert.ok(ev, "une org se retire");
  const gone = state.teams.find((t) => t.id === ev.teamId);
  assert.ok(gone);
  assert.ok(gone.name.endsWith(" Esport"), `nom généré : ${gone.name}`);
  assert.equal(gone.org, false);
  if (gone.region === "EU") assert.equal(teamNationality(gone, state.players), "eu", "drapeau neutre EU");
  assert.ok(gone.playerIds.every((id) => state.players[id].contract.salary === 0), "joueurs plus payés");
  // Chargement d'une sauvegarde pendant la pause : le nom généré est gardé.
  state.career.season = 2;
  snapshotWorld(state.career);
  const saved = structuredClone(state.career);
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  state.career = saved;
  restoreWorld(state.career);
  const reloaded = state.teams.find((t) => t.id === ev.teamId);
  assert.equal(reloaded?.name, gone.name, "nom généré gardé au chargement");
  assert.equal(reloaded?.org, false);
  // Retour : l'org reprend son nom (son trio, ou le meilleur roster sans org de la région).
  const back = resumePausedClubs(world(), state.career.budgets, 2, "karmine-corp");
  assert.ok(back.some((e) => e.teamId === ev.teamId && e.kind.startsWith("comeback")), "l'org revient");
  assert.equal(reloaded?.name, ev.params?.org ?? orgName, "l'org reprend son nom");
  assert.ok(reloaded?.org !== false);
  assert.ok(reloaded?.playerIds.every((id) => state.players[id].teamId === reloaded.id && state.players[id].contract.salary > 0), "roster racheté et payé");
}

// Carrière de 10 saisons avec le mercato en 3 phases.
newCareer();
const user = () => state.teams.find((t) => t.id === state.career.userTeamId);
/** Répond à tout ce qui bloque la fenêtre, puis clôt la phase 2. */
function handleWindow() {
  const m = state.career.market;
  if (!m) return;
  // Actions de l'utilisateur par sim/career.js (comme l'interface) : les listes de la carrière restent à jour.
  for (const o of pendingOffers(m)) refuseTransfer(o.id);
  for (const r of pendingRenewals(m)) letGo(r.playerId);
  for (let i = 0; i < 6 && m.candidates.length; i++) signRecruit(m.candidates[0].id);
  for (const p of pendingExitRequests(world(), state.career.userTeamId)) answerExit(p.id, false);
  assert.ok(!mustHandleMarket(), "fenêtre débloquée");
  assert.ok(finishUserWindow(), "phase 3 jouée");
  assert.ok(!windowIsOpen(), "fenêtre close après la phase 3");
  assert.ok(!finishUserWindow(), "phase 3 une seule fois");
}
let reactions = 0;
let stale = 0;
let top3 = 0;
let listed = 0;
let wantsOut = 0;
let goalChanges = 0;
/** @type {Record<string, number>} */
const frozen = {}; // trio du top 4 inchangé : nombre de saisons
/** @type {Record<string, number>} */
const lastFrozen = {};
let maxFrozen = 0;
handleWindow(); // fenêtre de départ (sans career.market au début : rien)
for (let season = 1; season <= 10; season++) {
  state.career.season = season;
  applySeason(runSeason(season));
  const m = state.career.market;
  // Tout de suite : plus tard dans la fenêtre, le club peut le reprendre, libre, s'il perd un autre titulaire.
  for (const x of m.aiTransfers) if (x.clash) assert.ok(!state.teams.find((y) => y.id === x.toTeamId)?.playerIds.includes(x.clash.outId), "le joueur viré est parti");
  handleWindow();
  reactions += m.aiTransfers.filter((x) => x.phase === 3).length;
  for (const x of m.aiTransfers.filter((y) => y.reason === "stale")) {
    stale++;
    // Embrouille : le viré a quitté le club, les deux autres titulaires sont ceux qui l'ont mis dehors.
    assert.ok(x.clash && x.clash.byIds.length === 2 && !x.clash.byIds.includes(x.clash.outId), "embrouille racontée");
  }
  top3 += m.aiTransfers.filter((x) => x.reason === "newOrgTop3").length;
  goalChanges += Object.keys(m.goalChanges ?? {}).length;
  listed += Object.values(state.players).filter((p) => isListed(p)).length;
  wantsOut += Object.values(state.players).filter((p) => /** @type {any} */ (p).wantsOut).length;
  // Un joueur dans une seule équipe ; rosters complets.
  const seen = new Set();
  for (const t of state.teams) {
    for (const id of t.playerIds) {
      assert.ok(!seen.has(id), `${id} dans deux équipes`);
      seen.add(id);
      assert.equal(state.players[id].teamId, t.id, `teamId de ${id}`);
    }
    assert.ok(lineupIds(t, state.players).length === 3, `${t.name} aligne 3 titulaires`);
  }
  // Rosters figés du top 4 de chaque région.
  for (const region of new Set(state.teams.map((t) => t.region))) {
    const top = state.teams.filter((t) => t.region === region && t.org !== false && t.id !== state.career.userTeamId)
      .sort((a, b) => teamRating(b, state.players) - teamRating(a, state.players)).slice(0, 4);
    for (const t of top) {
      const key = `${t.id}:${lineupIds(t, state.players).sort().join("|")}`;
      // Saisons consécutives avec le même trio.
      frozen[key] = (lastFrozen[key] === season - 1 ? frozen[key] ?? 0 : 0) + 1;
      lastFrozen[key] = season;
      maxFrozen = Math.max(maxFrozen, frozen[key]);
    }
  }
}
console.log(`Réactions phase 3 : ${reactions} | rosters figés relancés : ${stale} | recrues top 3 de nouvelles orgs : ${top3}`);
console.log(`Objectifs revus : ${goalChanges} | listés (cumul fin de fenêtre) : ${listed} | demandes de départ (cumul) : ${wantsOut}`);
console.log(`Plus longue durée d'un trio du top 4 inchangé : ${maxFrozen} saisons`);
assert.ok(stale > 0, "des rosters figés bougent");
// 90 % par fenêtre d'après-Worlds, mais un club sans cible abordable peut rester figé : 6 saisons au plus.
assert.ok(maxFrozen <= 6, "aucun trio du top 4 figé 7 saisons");
assert.ok(goalChanges > 0, "des objectifs changent en cours de route");
assert.ok(wantsOut > 0, "des joueurs demandent à partir");
console.log("OK");
