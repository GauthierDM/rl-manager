// @ts-check
// Registre des retraités (Gauthier, 29/12/2026). Lancer : node tests/academy/retirees.test.js
import assert from "node:assert/strict";
import { retirees, starCondition } from "../../src/domain/academy/retirees.js";
import { freeAcademyCoach, hireAcademyCoachFrom } from "../../src/domain/academy/academyShared.js";
import * as coaches from "../../src/domain/clubs/coaches.js";
import { seededRng } from "../../src/shared/random.js";

function createCoach(/** @type {string} */ id, /** @type {number} */ proYears, name = id) {
  return /** @type {any} */ ({ ...coaches.createCoach(seededRng(1), id, "EU", 60), id, name, proYears, age: 30 });
}
const createTrainee = (/** @type {string} */ id, /** @type {object} */ extra) => ({ ...createCoach(id, 5), ...extra });

const retired = (/** @type {any} */ extra) => ({ name: "Ace", age: 27, season: 3, ovr: 90, proYears: 8, teamId: "them", teamName: "Them", region: "EU", nationality: "fr", ...extra });
const career = () => /** @type {any} */ ({
  season: 5, userTeamId: "me",
  coachPool: [createCoach("qualified", 8), createTrainee("pupil", { trainee: { seasons: 0, alone: 0 } }), createCoach("invented", 0, "Coach Ben"), createTrainee("grad", { trainee: undefined, reservedFor: "them" })],
  history: [{ season: 2, offseason: { newCoaches: ["converted"] } }, { season: 4, offseason: { newCoaches: ["recent"] } }],
  academyRecords: { them: { titles: [], promoted: [], coaches: [{ id: "alumni-coach", kind: "diploma" }] } },
  academy: { coach: { id: "taken" }, players: [] },
  retired: {
    ace: retired({}), mine: retired({ name: "Mine", teamId: "me", ovr: 80 }), modest: retired({ name: "Modest", ovr: 70, mental: 90, pressure: 90 }),
    taken: retired({ name: "Taken" }), stopped: retired({ name: "Stopped", coachRetired: true }), tooOld: retired({ name: "Old", age: 39 }),
    playing: retired({ name: "Playing" }), qualified: retired({ name: "Qualified" }), dropped: retired({ name: "Dropped", diploma: true }),
    converted: retired({ name: "Converted" }), recent: retired({ name: "Recent" }), "alumni-coach": retired({ name: "Alumni" }),
  },
});

const list = retirees(career(), /** @type {any} */ ({ playing: { id: "playing", age: 25, stats: { mental: 70 } } }));
const by = Object.fromEntries(list.map((r) => [r.id, r]));
assert.deepEqual(list.map((r) => r.id).sort(), ["ace", "mine", "modest", "pupil", "recent"], "ni poste, ni inventé, ni diplômé, ni arrêté, ni trop vieux");
assert.deepEqual([by.ace.fee, by.ace.star, by.mine.fee, by.mine.own, by.modest.fee], [40, true, 0, true, 0]);
assert.equal(by.modest.coach.stats.coaching, 72, "un gros mental fait un bon coach (plafond de départ)");
assert.equal(by.ace.coach.age, 29, "il a vieilli depuis sa retraite");
assert.deepEqual(retirees(career(), {}).find((r) => r.id === "ace")?.coach.stats, by.ace.coach.stats, "toujours le même coach pour la même personne");

// Engagé à l'académie, l'aspirant le reste ; un diplômé repassé en académie avant la règle garde son diplôme en la quittant.
const academy = /** @type {any} */ ({ coach: null, players: [] }), world = /** @type {any} */ ({ coachPool: [] });
hireAcademyCoachFrom(world, academy, by.pupil.coach);
assert.ok(academy.coach.trainee);
academy.coach.diploma = true;
freeAcademyCoach(world, academy);
assert.equal(world.coachPool[0].trainee, undefined);

// Ancienne star : top 4 de la région, ou académie titrée.
const teams = ["a", "b", "c", "d", "me"].map((id, i) => ({ id, region: "EU", rating: 90 - i }));
const with_ = (/** @type {any} */ extra) => starCondition({ userTeamId: "me", ...extra }, teams);
assert.equal(with_({}).met, false);
assert.equal(with_({ history: [{ totals: { me: 500, a: 10 } }] }).met, true);
assert.equal(with_({ academyRecords: { me: { titles: [{ kind: "open" }], promoted: [] } } }).met, true);
console.log("OK retirees");
