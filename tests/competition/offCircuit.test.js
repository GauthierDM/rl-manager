// @ts-check
// Tournois hors circuit : tableau complet, inscriptions contrôlées, argent et fatigue. Lancer : node tests/competition/offCircuit.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { SEASON_STEPS } from "../../src/domain/competition/season/seasonRunner.js";
import { answerFifae, continentalBusy, fifaeOffer, playFifaeRound, startFifae } from "../../src/domain/competition/fifae.js";
import { inQualifiers } from "../../src/domain/competition/nationsCup.js";
import { openOffCircuit, playOffCircuit, closeOffCircuit, isInvited, OFF_CIRCUIT } from "../../src/domain/competition/offCircuit.js";
import { answerOffer, closeNational, closeQualification, nationPool, nationalOffer, nationsAvailable, playNationalRound, qualificationOf, squadSize, startNationalCup, substitute } from "../../src/domain/competition/national.js";

const continentalPool = () => nationPool(world, "fr", continentalBusy(career)).map((/** @type {any} */ p) => p.id);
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
  if (id === "nations") { assert.equal(new Set(e.ranking).size, 48); assert.equal(e.matches.length, 8 * 15 + 15); continue; }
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

// Sélectionneur national (domain/competition/national.js) : appel avant le LCQ, qualifications, phase finale.
const winter = () => { career.currentRun = { run: { stepIndex: SEASON_STEPS.findIndex((s) => s.kind === "lcq") } }; };
const summer = () => { delete career.currentRun; openOffCircuit(career, []); };
const cupOf = () => career.offCircuit.events.find((/** @type {any} */ e) => e.id === "nations");
career.season = 3;
career.nation = "fr";
winter();
assert.equal(nationalOffer(career, world, 0), null, "réputation trop faible");
assert.ok(nationalOffer(career, world, 100));
assert.equal(answerOffer(career, world, 100, true), null);
assert.equal(nationalOffer(career, world, 100), null, "déjà répondu");
assert.ok(career.nations.direct.includes("fr"), "la France est invitée");
assert.ok("error" in /** @type {any} */ (playNationalRound(career, world)), "rien à jouer pour un invité");
assert.equal(closeQualification(career, world).length, 48);
assert.equal(new Set(career.nations.field).size, 48);
career.season = 4;
summer();
const pool = nationPool(world, "fr").map((/** @type {any} */ p) => p.id);
assert.ok("error" in /** @type {any} */ (startNationalCup(career, world, pool.slice(0, 2))));
const picks = pool.slice(0, squadSize(world, "fr"));
assert.equal(startNationalCup(career, world, picks), null);
assert.ok("error" in playOffCircuit(career, world, "nations", []), "en cours");
assert.equal(cupOf().groups.flat().length, 48);
if (picks.length === 4) {
  assert.equal(substitute(career, world, picks[0]), null);
  assert.equal(career.national.picks[0], picks[3]);
}
for (let day = 0; day < 5; day++) assert.equal(playNationalRound(career, world), null);
assert.equal(cupOf().alive.length, 16);
assert.equal(cupOf().matches.length, 120);
assert.equal(playNationalRound(career, world), null);
assert.equal(playNationalRound(career, world), null);
// Tableau fixe : au tour suivant, les vainqueurs des matchs voisins se rencontrent.
const [first, second] = [1, 2].map((r) => cupOf().matches.filter((/** @type {any} */ m) => m.round === r));
const through = (/** @type {any} */ m) => (m.sa > m.sb ? m.a : m.b);
second.forEach((/** @type {any} */ m, /** @type {number} */ k) => assert.deepEqual([m.a, m.b], [through(first[2 * k]), through(first[2 * k + 1])]));
closeNational(career, world);
const cup = cupOf();
assert.ok(cup.done && !cup.alive);
assert.equal(cup.matches.filter((/** @type {any} */ m) => m.round === 4).length, 1);
assert.equal(new Set(cup.ranking).size, 48);
assert.equal(career.nationalRecord.at(-1).place, cup.ranking.findIndex((/** @type {number} */ i) => cup.entries[i].coached) + 1);
career.nationalRecord.at(-1).place = 1;
career.season = 5;
winter();
assert.equal(nationalOffer(career, world, 0)?.renewed, true);
console.log("OK : sélectionneur national.");

// Qualifications : un pays non invité joue quatre tours ; trois par région passent.
career.season = 7;
winter();
const q = /** @type {any} */ (qualificationOf(career, world));
const outsider = nationsAvailable(world).find((/** @type {string} */ c) => inQualifiers(q, c));
assert.ok(outsider, "un pays du jeu passe par les qualifications");
career.nation = outsider;
assert.equal(answerOffer(career, world, 100, true), null);
assert.equal(startNationalCup(career, world, nationPool(world, outsider).slice(0, squadSize(world, outsider)).map((/** @type {any} */ p) => p.id)), null);
for (let step = 0; step < 4 && !q.field; step++) assert.equal(playNationalRound(career, world), null);
assert.equal(q.field.length, 48);
assert.equal(career.national.place === 49, !q.field.includes(outsider));
// Un joueur d'une équipe prise n'est pas sélectionnable.
const frTeam = state.players[picks[0]].teamId;
assert.ok(!nationPool(world, "fr", [frTeam]).some((/** @type {any} */ p) => p.teamId === frTeam));
console.log("OK : qualifications.");

// Circuit FIFAe : Continental avant les Worlds, puis World Cup à 16 à l'intersaison.
career.season = 8;
career.nation = "fr";
career.currentRun = { run: { stepIndex: SEASON_STEPS.findIndex((s) => s.kind === "worlds"), worldsPrep: { qualifiedIds: [frTeam], lcqWinners: [] } } };
assert.equal(fifaeOffer(career, world, 0), null);
assert.equal(answerFifae(career, world, 100, true), null);
assert.ok(!continentalPool().includes(picks[0]), "un joueur parti aux Worlds reste au club");
assert.equal(startFifae(career, world, continentalPool().slice(0, squadSize(world, "fr", [frTeam]))), null);
for (let step = 0; step < 4 && !career.fifae.q.field; step++) assert.equal(playFifaeRound(career, world), null);
assert.equal(new Set(career.fifae.q.field).size, 16);
if (!career.fifae.q.field.includes("fr")) { career.fifae.q.field[0] = "fr"; career.fifae.place = 0; }
career.season = 9;
delete career.currentRun;
assert.equal(startFifae(career, world, nationPool(world, "fr").slice(0, 4).map((/** @type {any} */ p) => p.id)), null);
for (let round = 0; round < 4; round++) assert.equal(playFifaeRound(career, world), null);
assert.equal(new Set(career.fifae.cup.ranking).size, 16);
assert.equal(career.fifaeRecord.at(-1).place, career.fifae.place);
console.log("OK : FIFAe.");
