// @ts-check
// Tournois hors circuit : tableau complet, inscriptions contrôlées, argent et fatigue. Lancer : node tests/competition/offCircuit.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { openOffCircuit, playOffCircuit, closeOffCircuit, isInvited, OFF_CIRCUIT } from "../../src/domain/competition/offCircuit.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const team = /** @type {any} */ (state.teams.find((t) => t.id === "karmine-corp"));
const career = /** @type {any} */ (state.career = { season: 2, userTeamId: team.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 0])), office: { fans: 30 } });
const world = /** @type {any} */ ({ teams: state.teams, players: state.players });
openOffCircuit(career, ["nrg"]);
assert.deepEqual(career.offCircuit.events.map((/** @type {any} */ e) => e.id), ["solo", "duo", "summer", "nations"]);

const [a, b] = team.playerIds;
assert.ok("error" in playOffCircuit(career, world, "solo", ["ghost"]));
assert.ok("error" in playOffCircuit(career, world, "duo", [a, a]));
assert.ok(!isInvited(career, team) && "error" in playOffCircuit(career, world, "summer", ["team"]));
career.office.fans = 80;
for (const [id, picks] of /** @type {[any, string[]][]} */ ([["solo", [a]], ["duo", [a, b]], ["summer", ["team"]], ["nations", []]])) {
  const e = /** @type {any} */ (playOffCircuit(career, world, id, picks));
  const { size, bestOf } = OFF_CIRCUIT[/** @type {"solo"} */ (id)];
  assert.equal(e.entries.length, size, id);
  assert.equal(new Set(e.ranking).size, size);
  assert.equal(e.matches.length, size - 1);
  assert.equal(new Set(e.entries.map((/** @type {any} */ x) => x.key)).size, size);
  for (const m of e.matches) assert.equal(Math.max(m.sa, m.sb), Math.ceil(bestOf / 2));
  const final = e.matches.at(-1);
  assert.equal(e.ranking[0], final.sa > final.sb ? final.a : final.b);
  if (picks.length) assert.equal(e.entries.filter((/** @type {any} */ x) => x.mine).length, 1);
  assert.ok("error" in playOffCircuit(career, world, id, []), "une seule fois");
}
assert.ok(/** @type {any} */ (state.players[a]).fatigue >= OFF_CIRCUIT.solo.fatigue + OFF_CIRCUIT.duo.fatigue);
assert.ok(Object.values(career.budgets).some((v) => Number(v) > 0));
career.season = 3;
openOffCircuit(career, []);
assert.equal(career.offCircuit.events.length, 3);
closeOffCircuit(career, world);
assert.ok(career.offCircuit.events.every((/** @type {any} */ e) => e.done && !e.entries.some((/** @type {any} */ x) => x.mine)));
console.log("OK : hors circuit.");
