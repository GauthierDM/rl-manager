// @ts-check
// Difficulté, défis, succès, panthéon, éditeur et base inventée. Lancer : node tests/career/challenges.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { restoreWorld, snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { setupCareer, inventDatabase, changeDatabase, startCareer, finishUserWindow, refuseTransfer } from "../../src/app/career.js";
import { playNext, skipStep, seasonFinished, finishSeason } from "../../src/app/liveSeason.js";
import { checkAfterEvent, checkSeasonEnd, difficultyBonus, noteSpending } from "../../src/domain/career/challenges.js";
import { clubRecords, recordSeries, topRivals, retireShirts } from "../../src/domain/history/clubRecords.js";
import { exportPack, isSafeLogo, PACK_KIND } from "../../src/domain/career/customDatabase.js";
import { championOrgs } from "../../src/domain/history/honours.js";
import { amateurTeam } from "../../src/domain/competition/season/amateurs.js";
import { REAL_AMATEUR_NAMES } from "../../src/domain/competition/season/amateurNames.js";
import { isOrg, ovrOf } from "../../src/domain/players/players.js";
import { isComeback } from "../../src/domain/competition/match/seriesStats.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const load = () => buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
load();
const realTeams = Object.fromEntries(state.teams.map((t) => [t.id, t.name]));
const realPlayers = new Set(Object.values(state.players).map((p) => p.name));
const realTrio = Object.fromEntries(state.teams.map((t) => [t.id, t.playerIds.join()]));
const fresh = () => {
  load();
  const team = /** @type {any} */ (state.teams.find((t) => t.id === "team-vitality"));
  state.career = /** @type {any} */ ({ season: 1, userTeamId: team.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])), worlds: {}, history: [], seenSeason: true, prospects: [], retired: {} });
  return { career: state.career, team };
};

// Difficulté et défi de départ.
let { career, team } = fresh();
setupCareer({ difficulty: "hard", scenario: "debt" });
assert.ok(career.budgets[team.id] < 0 && career.scenario.status === "running");
assert.ok(difficultyBonus(career, team.id) < 0 && difficultyBonus(career, "nrg") === 0);
career.season = 1;
checkSeasonEnd(career, { team, legends: 0 });
assert.equal(career.scenario.status, "running");
career.season = 2;
career.budgets[team.id] = 10;
checkSeasonEnd(career, { team, legends: 0 });
assert.equal(career.scenario.status, "won");
assert.ok(career.achievements.survivor, "au-dessus de zéro après une saison en dette");

// Succès et défi sans acheter.
({ career, team } = fresh());
setupCareer({ scenario: "noTransfer" });
const run = /** @type {any} */ ({ splits: [{ opens: [{ ranking: [team.id] }], major: { ranking: [team.id], field: [team.id] } }, { opens: [], major: null }], worlds: null });
checkAfterEvent(career, { run, team, players: state.players, comeback: true });
for (const k of ["firstOpen", "firstMajor", "noSpending", "comeback"]) assert.ok(career.achievements[k], k);
assert.ok(!career.achievements.worldChampion && career.scenario.status === "won");
({ career, team } = fresh());
setupCareer({ scenario: "noTransfer" });
noteSpending(career, 50);
checkAfterEvent(career, { run, team, players: state.players });
assert.ok(career.scenario.status === "running" && !career.achievements.noSpending);
career.season = 6;
checkSeasonEnd(career, { team, legends: 0 });
assert.equal(career.scenario.status, "lost");
assert.ok(isComeback([false, false, true, true, true].map((aWins) => ({ aWins }))) && !isComeback([false, true, true].map((aWins) => ({ aWins }))));

// Rivalités et maillots.
for (const w of [true, false, true]) recordSeries(career, "nrg", w);
recordSeries(career, "furia", true);
assert.deepEqual(topRivals(career).map((r) => [r.teamId, r.w, r.l]), [["nrg", 2, 1]]);
career.history = [{ season: 1, legends: [{ id: "a", name: "A", titles: 2, teamId: team.id }] }];
retireShirts(career, ["a", "b"]);
retireShirts(career, ["a"]);
assert.deepEqual(career.shirts.map((/** @type {any} */ s) => s.id), ["a"]);

// Éditeur : valeurs contrôlées, images embarquées seulement.
({ career, team } = fresh());
const [pid] = team.playerIds;
const png = "data:image/png;base64,iVBORw0KGgo=";
assert.ok(isSafeLogo(png) && !isSafeLogo("https://example.com/x.png") && !isSafeLogo("data:image/svg+xml;base64,AAAA"));
assert.ok("error" in changeDatabase({ kind: "other" }));
assert.deepEqual(changeDatabase({ kind: PACK_KIND, version: 1, teams: { [team.id]: { name: "  My   Club ", logo: png }, ghost: { name: "x" } }, players: { [pid]: { name: "New<b>", ovr: 150, potential: 50 }, ghost: { ovr: 1 } } }), { teams: 1, players: 1 });
assert.equal(team.name, "My Club");
assert.ok(ovrOf(state.players[pid]) <= 99 && state.players[pid].potential >= Math.round(ovrOf(state.players[pid])));
const saved = JSON.parse(JSON.stringify(career));
load();
state.career = saved;
restoreWorld(saved);
const again = /** @type {any} */ (state.teams.find((t) => t.id === team.id));
assert.ok(again.name === "My Club" && again.customLogo === png && state.players[pid].name === "New<b>");
assert.equal(exportPack(saved).teams[team.id].logo, png);

// Base inventée : aucun vrai nom d'équipe ni de joueur, aucun trio d'origine, salaires cohérents ; tient au rechargement.
({ career, team } = fresh());
inventDatabase();
setupCareer({});
for (const t of state.teams) {
  assert.notEqual(t.name, realTeams[t.id]);
  assert.notEqual(t.playerIds.join(), realTrio[t.id]);
  for (const id of t.playerIds) assert.ok(!realPlayers.has(state.players[id].name) && state.players[id].teamId === t.id && (state.players[id].contract.salary > 0) === isOrg(t));
}
assert.equal(new Set(state.teams.map((t) => t.name)).size, state.teams.length);
assert.ok(!Object.values(REAL_AMATEUR_NAMES).flat().includes(amateurTeam("am-eu-01")?.name ?? ""));
assert.equal(championOrgs([], (/** @type {string} */ x) => x, String, null, false).length, 0);
startCareer();
finishUserWindow();
while (!seasonFinished()) {
  playNext();
  skipStep();
  for (const o of career.market?.offers ?? []) refuseTransfer(o.id);
  finishUserWindow();
}
finishSeason();
assert.ok(Object.keys(career.rivals).length > 0);
const records = clubRecords(career, team.id);
assert.ok(records.season.goals && records.total.games.length >= 3);
snapshotWorld(career);
const copy = JSON.parse(JSON.stringify(career));
const names = state.teams.map((t) => t.name);
load();
state.career = copy;
restoreWorld(copy);
assert.deepEqual(state.teams.map((t) => t.name), names);
console.log("OK : défis, succès et base personnalisée.");
