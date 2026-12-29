// @ts-check
// Une nouvelle structure se retire, puis une autre reprend son équipe : la sauvegarde rechargée garde le bon effectif et le bon nom.
// Lancer : node tests/infra/newOrgChain.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { orgTeamFrom } from "../../src/domain/economy/clubEvents.js";
import { worldIssues } from "../../src/domain/career/worldCheck.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const load = () => buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
load();
const index = state.teams.findIndex((t) => t.id === "dynasty"), base = state.teams[index];
assert.ok(base, "équipe de départ");
const first = { id: "t1-sam", name: "T1", key: "t1", season: 1 }, second = { id: "guild-sam", name: "Guild Esports", key: "guild", season: 2 };
const last = orgTeamFrom(orgTeamFrom(base, first), second);
// Le trio a changé depuis le départ : les anciens joueurs n'existent plus.
const gone = last.playerIds, ids = gone.map((/** @type {string} */ id) => `new-${id}`);
gone.forEach((/** @type {string} */ id, /** @type {number} */ i) => {
  state.players[ids[i]] = { ...state.players[id], id: ids[i], teamId: last.id };
  delete state.players[id];
});
if (last.coachId) state.players[last.coachId].teamId = last.id;
state.teams[index] = { ...last, playerIds: ids };
state.career = {
  season: 3, userTeamId: "gentle-mates", budgets: Object.fromEntries(state.teams.map((t) => [t.id, 100])), worlds: {}, history: [], settings: {}, retired: {}, prospects: [],
  newOrgs: { dynasty: first, "t1-sam": second },
};
snapshotWorld(state.career);

const saved = JSON.parse(JSON.stringify(state.career));
load();
state.career = saved;
restoreWorld(saved);
assert.equal(state.teams[index].name, "Guild Esports");
assert.deepEqual(state.teams[index].playerIds, ids);
assert.deepEqual(state.formerTeams.map((t) => t.id).filter((id) => ["dynasty", "t1-sam"].includes(id)), ["dynasty", "t1-sam"]);
assert.deepEqual(worldIssues({ teams: state.teams, players: state.players, career: saved }), []);
console.log("OK : une org reprise deux fois se recharge avec son effectif.");
