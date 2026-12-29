// @ts-check
// Mémoire de l'académie (Gauthier, 28/12/2026) : carnet du jeune gardé à vie, une ligne par saison ; résumé de chaque saison
// de chaque académie ; tous les départs comptés ; jeunes des académies IA retrouvés par leur id.
import assert from "node:assert/strict";
import { state } from "../../src/app/state.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { statsForOvr } from "../../src/domain/players/players.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { convertNotebook, notebookRecord } from "../../src/domain/academy/academyNotebook.js";
import { newCircuit, playCircuitStep } from "../../src/domain/academy/academyCircuit.js";
import { addAlumnus, academyContract, asFreeProspect, markJoined } from "../../src/domain/academy/academyShared.js";
import { backfillExits, departuresOf, recordAcademySeason, recordCircuitTitles, recordExit, recordPromotion } from "../../src/domain/academy/academyRecords.js";
import { academyTeamIdOf, findPerson } from "../../src/domain/history/people.js";
import { seededRng } from "../../src/shared/random.js";

const rng = seededRng(7);
let seq = 0;
const kid = () => {
  const p = /** @type {any} */ (createNormalRegen(rng, `kid-${++seq}`, "EU"));
  p.stats = statsForOvr(rng, 70, p.age); // devant les équipes amateurs : il joue aussi Major et Worlds
  p.contract = academyContract(ACADEMY.salary);
  markJoined(p, 1, ACADEMY.salary);
  return p;
};
const squad = (/** @type {string} */ id, /** @type {number} */ n) => ({ id, name: id.toUpperCase(), players: Array.from({ length: n }, kid), coach: null });
const step = (/** @type {string} */ id, kind = "open", split = 1) => ({ id, kind, split, title: id });

// 1. Une ligne par saison, pour tous les jeunes, même sur le banc.
const a = squad("a", 4), b = squad("b", 3);
const circuit = newCircuit(1);
for (const s of [step("open1"), step("open2"), step("major1", "major"), step("worlds", "worlds", 2)]) playCircuitStep(circuit, s, [a, b], rng);
const star = [...a.players].sort((x, y) => y.academyLog[0].opens.length - x.academyLog[0].opens.length)[0];
assert.equal(star.academyLog.length, 1, "4 événements, une seule ligne");
assert.equal(star.academyLog[0].opens.length, 2);
assert.equal(star.academyLog[0].majors.length, 1);
assert.ok(star.academyLog[0].worlds >= 1);
assert.equal(notebookRecord(star.academyLog).events, 4);
assert.ok(a.players.every((/** @type {any} */ p) => p.academyLog.length === 1), "le remplaçant a aussi sa ligne");

// 2. Il change d'académie : son carnet et sa première arrivée restent.
const first = star.academyJoin;
markJoined(star, 2, 20);
const next = newCircuit(2);
playCircuitStep(next, step("open1"), [{ ...b, players: [...b.players.slice(1), star] }, { ...a, players: a.players.filter((/** @type {any} */ p) => p !== star) }], rng);
assert.deepEqual(star.academyLog.map((/** @type {any} */ y) => [y.season, y.teamId]), [[1, "a"], [2, "b"]]);
assert.equal(star.academyFirst, first);

// 3. La saison est archivée : classement, places, équipe, coach. Rappel sans doublon.
/** @type {any} */
const records = {};
recordCircuitTitles(records, 1, circuit.events);
for (let i = 0; i < 2; i++) recordAcademySeason(records, circuit, { a: { trio: [{ id: star.id, name: star.name }], coach: "Coach" }, b: { trio: [], coach: null } });
assert.equal(records.a.seasons.length, 1);
assert.notEqual(records.a.seasons[0].place, records.b.seasons[0].place);
assert.equal(records.a.seasons[0].opens.length, 2);
assert.equal(records.a.seasons[0].coach, "Coach");
const title = [...records.a.titles, ...records.b.titles][0];
assert.equal(title.trio.length, 3, "le trio champion est gardé");
assert.ok(["a", "b"].includes(title.runnerUp));

// 4. Tous les départs sont comptés, sans limite.
for (let i = 0; i < 40; i++) recordExit(records, "a", kid(), { season: 1, kind: "released", ovr: 50 });
recordPromotion(records, "a", star, 1, 70);
assert.equal(departuresOf(records.a), 41);
const academy = /** @type {any} */ ({ founded: 1, players: [] });
addAlumnus(academy, star, 2, "released");
assert.equal(academy.alumni[0].log.length, 2, "l'ancien garde son carnet");
assert.equal(asFreeProspect(star).academyLog?.length, 2, "libéré, il le garde aussi");

// 5. Ancienne sauvegarde : une ligne par événement, regroupée par saison ; départs repris une seule fois.
const old = /** @type {any} */ ({ id: "old", age: 17, potential: 80, academyLog: [
  { season: 3, event: "open1", title: "Open 1", place: 1, of: 8, potential: 1 },
  { season: 3, event: "major1", title: "Major 1", place: 4, of: 8, potential: 0 },
  { season: 4, event: "worlds", title: "World Championship", place: 2, of: 8, potential: 0 },
] });
convertNotebook(old, "a", 5);
convertNotebook(old, "a", 5);
assert.deepEqual(old.academyLog.map((/** @type {any} */ y) => [y.season, y.age, y.opens, y.majors, y.worlds, y.boosts]), [[3, 15, [1], [4], null, 1], [4, 16, [], [], 2, 0]]);
const legacy = /** @type {any} */ ({ userTeamId: "a", season: 5, academyRecords: {}, academy: { alumni: [{ id: "z", name: "Z", season: 3, kind: "aged", age: 19, ovr: 60, potential: 70 }, { id: "y", name: "Y", season: 2, kind: "promoted", age: 16, ovr: 70, potential: 80 }] } });
backfillExits(legacy);
backfillExits(legacy);
assert.deepEqual(legacy.academyRecords.a.exits.map((/** @type {any} */ e) => e.id), ["z"]);

// 6. Fiche d'un jeune d'une académie IA.
state.career = /** @type {any} */ ({ userTeamId: "a", season: 2, academy: { ...a }, aiAcademies: { b: { ...b } } });
assert.equal(findPerson(b.players[0].id)?.person, b.players[0]);
assert.equal(academyTeamIdOf(b.players[0].id), "b");
assert.equal(academyTeamIdOf(a.players[0].id), "a");
assert.equal(academyTeamIdOf("nobody"), null);

console.log("academyMemory OK");
