// @ts-check
// Déclin des coachs (docs/design.md, section 1 « Coach ») : dès 40 ans, coaching et potentiel baissent, de plus en plus vite.
// Lancer : node --import ./tests/seed.js tests/clubs/coachDecline.test.js
import assert from "node:assert/strict";
import { createCoach, progressCoach, declineCoach, coachSalary } from "../../src/domain/clubs/coaches.js";
import { trainAcademy } from "../../src/domain/academy/academyShared.js";
import { COACH_GROWTH } from "../../src/domain/rules/playerRules.js";

const coachAt = (/** @type {number} */ age, /** @type {number} */ coaching, coachPotential = coaching) =>
  Object.assign(createCoach(Math.random, `c-${age}-${coaching}`, "EU", coaching), { age, coachPotential });

/** Vieillit le coach jusqu'à l'âge voulu et renvoie sa note. */
function coachingAt(/** @type {ReturnType<typeof coachAt>} */ coach, /** @type {number} */ age, /** @type {number | null} */ worldsPlace = null) {
  for (; coach.age < age; coach.age++) progressCoach(coach, worldsPlace);
  return coach.stats.coaching;
}

// 1. Un coach à 89 : intact jusqu'à 40 ans, puis −1, −2, −3 et −4 par saison.
const star = coachAt(35, 89);
assert.deepEqual([40, 45, 50, 55, 60].map((age) => coachingAt(star, age)), [89, 84, 74, 59, 40]);
assert.equal(star.coachPotential, 40, "le potentiel baisse avec la note");
assert.equal(star.contract.salary, coachSalary(40), "coach libre : son salaire suit sa note");

// 2. De bons Worlds ralentissent la baisse, sans jamais faire remonter un coach de 40 ans et plus.
assert.equal(coachingAt(coachAt(40, 80), 45, 1), 80);
assert.equal(coachingAt(coachAt(45, 80), 50, 1), 75);

// 3. Un potentiel jamais atteint fond jusqu'à la note de coaching.
const late = coachAt(40, 60, 78);
coachingAt(late, 42);
assert.deepEqual([late.stats.coaching, late.coachPotential], [58, 72]);
coachingAt(late, 50);
assert.equal(late.coachPotential, late.stats.coaching);

// 4. Sauvegarde commencée avant la règle : un coach de 50 ans perd une saison de baisse, pas dix d'un coup.
const old = coachAt(50, 89);
assert.equal(progressCoach(old, null), -3);

// 5. Un coach déjà sous le plancher garde sa note, et un coach sous contrat garde son salaire.
assert.equal(declineCoach(coachAt(60, COACH_GROWTH.declineFloor - 5)), 0);
const signed = coachAt(50, 71);
signed.contract = { teamId: "x", salary: 90, seasonsLeft: 2 };
progressCoach(signed, null);
assert.equal(signed.contract.salary, 90);

// 6. Le coach d'académie baisse aussi.
const academy = /** @type {any} */ ({ founded: 1, players: [], coach: coachAt(45, 70) });
trainAcademy(academy, null, 1, Math.random);
assert.equal(academy.coach.stats.coaching, 68);
console.log("OK : les coachs baissent dès 40 ans, sans chute brutale.");
