// @ts-check
// Aspirants, diplôme et salaire des coachs selon leurs titres (Gauthier, 28/12/2026). Lancer : node tests/academy/coachTraining.test.js
import assert from "node:assert/strict";
import { createTrainee, fillTrainees, seasonsToDiploma, trainCoach } from "../../src/domain/academy/coachTraining.js";
import { academyCoachChoices, releaseGraduate } from "../../src/domain/academy/academyShared.js";
import { ageCoachPool, ageCoachTitles, coachPay, coachSalary, createCoach, hireMissingCoaches, isTrainee, noteCoachTitle } from "../../src/domain/clubs/coaches.js";
import { recordFormerCoach } from "../../src/domain/academy/academyRecords.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { REGIONS } from "../../src/domain/rules/constants.js";
import { seededRng } from "../../src/shared/random.js";

const rng = seededRng(5);
const empty = () => /** @type {any} */ ({ players: {}, coachPool: [], retired: {}, teams: [] });
const trainee = () => /** @type {any} */ (createTrainee(empty(), "EU", rng));

// 1. Diplôme en 3 saisons, ou 2 avec un Major ou un Mondial ; pas avec un Open.
const years = (/** @type {string | null} */ kind) => {
  const academy = { coach: trainee() };
  for (let n = 1; ; n++) {
    if (n === 1 && kind) noteCoachTitle(academy.coach, kind, true);
    const done = trainCoach(academy);
    if (done) return assert.ok(!isTrainee(done) && !academy.coach, "diplômé, il quitte l'académie"), n;
  }
};
assert.deepEqual([years(null), years("open"), years("major"), years("worlds")], [3, 3, 2, 2]);
const veteran = { coach: createCoach(rng, "old", "EU", 65) };
for (let i = 0; i < 6; i++) assert.equal(trainCoach(veteran), null, "un coach d'avant la règle garde sa place");
assert.equal(seasonsToDiploma(veteran.coach), null);

// 2. Salaire : titres récents, plafonds, et oubli après 3 saisons.
const coach = /** @type {any} */ (createCoach(rng, "c", "EU", 72));
assert.equal(coachPay(coach), coachSalary(72));
noteCoachTitle(coach, "worlds");
noteCoachTitle(coach, "major");
assert.equal(coachPay(coach), 158, "90 K$ + 75 %");
for (let i = 0; i < 9; i++) noteCoachTitle(coach, "worlds");
assert.equal(coachPay(coach), 250, "plafond d'un coach pro");
for (let i = 0; i < 3; i++) ageCoachTitles(coach);
assert.equal(coachPay(coach), 250, "les titres des 3 dernières saisons comptent encore");
ageCoachTitles(coach);
assert.equal(coachPay(coach), 90);
const star = trainee();
for (let i = 0; i < 20; i++) noteCoachTitle(star, "worlds", true);
assert.equal(coachPay(star), 60, "plafond d'un aspirant");

// 3. Un aspirant ne va dans aucune équipe première ; une académie ne prend que des aspirants.
const world = empty();
world.teams = [{ id: "t", name: "T", region: "EU", playerIds: [], coachId: null, org: true }];
world.coachPool = [{ ...trainee(), stats: { ...trainee().stats, coaching: 99 } }, { ...createCoach(rng, "kept", "EU", 98), reservedFor: "me" }];
hireMissingCoaches(world, { t: 5000 }, { season: 1, force: true }, rng);
assert.ok(world.coachPool.length === 2, "ni l'aspirant ni le diplômé réservé ne sont pris par une IA");
assert.ok(academyCoachChoices(world.coachPool).every(isTrainee));

// 4. Seul pendant 2 saisons, il passe son diplôme quand même.
const alone = empty();
alone.coachPool = [trainee()];
ageCoachPool(alone, () => 0.99);
assert.ok(isTrainee(alone.coachPool[0]));
ageCoachPool(alone, () => 0.99);
assert.ok(!isTrainee(alone.coachPool[0]));

// 5. Toujours des aspirants dans chaque région, et le diplômé réservé à son club.
const pool = empty();
fillTrainees(pool, rng);
assert.equal(pool.coachPool.length, REGIONS.length * ACADEMY.trainee.perRegion);
assert.equal(new Set(pool.coachPool.map((/** @type {any} */ c) => c.id)).size, pool.coachPool.length);
releaseGraduate(pool, /** @type {any} */ ({ graduate: coach }), "me");
assert.equal(pool.coachPool.at(-1).reservedFor, "me");

// 6. Le palmarès garde le coach et ses titres.
const records = /** @type {any} */ ({ a: { titles: [{ season: 1, kind: "open", coach: coach.name }, { season: 3, kind: "worlds", coach: coach.name }, { season: 3, kind: "open", coach: "X" }], promoted: [] } });
recordFormerCoach(records, "a", coach, { from: 2, to: 4, kind: "diploma" });
assert.deepEqual([records.a.coaches[0].open, records.a.coaches[0].worlds], [0, 1]);
console.log("OK : aspirants, diplôme et salaire des coachs.");
