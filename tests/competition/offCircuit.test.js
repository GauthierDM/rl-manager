// @ts-check
// Tournois hors circuit : tableau complet, inscriptions contrôlées, argent et fatigue. Lancer : node tests/competition/offCircuit.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { openOffCircuit, playOffCircuit, closeOffCircuit, isInvited, OFF_CIRCUIT } from "../../src/domain/competition/offCircuit.js";
import { answerOffer, closeNational, nationPool, nationalOffer, playNationalRound, squadSize, startNationalCup, substitute } from "../../src/domain/competition/national.js";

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

// Sélectionneur national (domain/competition/national.js) : offre, liste, Coupe tour par tour, reconduction.
career.season = 4;
career.nation = "fr";
openOffCircuit(career, []);
assert.equal(nationalOffer(career, world, 0), null, "réputation trop faible");
assert.ok(nationalOffer(career, world, 100));
assert.equal(answerOffer(career, world, 100, true), null);
assert.equal(nationalOffer(career, world, 100), null, "déjà répondu");
const pool = nationPool(world, "fr").map((/** @type {any} */ p) => p.id);
assert.ok("error" in /** @type {any} */ (startNationalCup(career, world, pool.slice(0, 2))));
const picks = pool.slice(0, squadSize(world, "fr"));
assert.equal(startNationalCup(career, world, picks), null);
assert.ok("error" in playOffCircuit(career, world, "nations", []), "en cours");
if (picks.length === 4) {
  assert.equal(substitute(career, world, picks[0]), null);
  assert.equal(career.national.picks[0], picks[3]);
}
assert.equal(playNationalRound(career, world), null);
closeNational(career, world);
const cup = career.offCircuit.events.find((/** @type {any} */ e) => e.id === "nations");
assert.ok(cup.done && !cup.alive);
assert.equal(cup.matches.length, 15);
assert.equal(new Set(cup.ranking).size, 16);
assert.equal(career.nationalRecord.at(-1).place, cup.ranking.findIndex((/** @type {number} */ i) => cup.entries[i].coached) + 1);
career.nationalRecord.at(-1).place = 1;
career.season = 6;
openOffCircuit(career, []);
assert.equal(nationalOffer(career, world, 0)?.renewed, true);
console.log("OK : sélectionneur national.");

// Tableau fixe : au tour suivant, les vainqueurs des matchs voisins se rencontrent.
career.season = 8;
openOffCircuit(career, []);
answerOffer(career, world, 100, true);
startNationalCup(career, world, picks);
playNationalRound(career, world);
playNationalRound(career, world);
const tree = career.offCircuit.events.find((/** @type {any} */ e) => e.id === "nations");
const [first, second] = [1, 2].map((r) => tree.matches.filter((/** @type {any} */ m) => m.round === r));
const through = (/** @type {any} */ m) => (m.sa > m.sb ? m.a : m.b);
second.forEach((/** @type {any} */ m, /** @type {number} */ k) => assert.deepEqual([m.a, m.b], [through(first[2 * k]), through(first[2 * k + 1])]));
console.log("OK : tableau fixe.");
