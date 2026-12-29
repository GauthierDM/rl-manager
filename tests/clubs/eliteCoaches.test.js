// @ts-check
// Élite des coachs (docs/design.md, section 1 « Coach ») : au plus 15 coachs à 80 et plus, en poste ou libres.
// Lancer : node --import ./tests/seed.js tests/clubs/eliteCoaches.test.js
import assert from "node:assert/strict";
import { createCoach, limitEliteCoaches } from "../../src/domain/clubs/coaches.js";
import { COACH_GROWTH } from "../../src/domain/rules/playerRules.js";

const { from, count, loss } = COACH_GROWTH.elite;
const coachAt = (/** @type {string} */ id, /** @type {number} */ coaching) =>
  Object.assign(createCoach(Math.random, id, "EU", coaching), { coachPotential: coaching + 2 });
/** Monde réduit : des coachs en poste (un par équipe) et des coachs libres. */
function worldOf(/** @type {number[]} */ employed, /** @type {number[]} */ free) {
  const coaches = employed.map((c, i) => coachAt(`job-${i}`, c));
  return /** @type {any} */ ({
    teams: coaches.map((c, i) => ({ id: `t${i}`, coachId: c.id })),
    players: Object.fromEntries(coaches.map((c) => [c.id, c])),
    coachPool: free.map((c, i) => coachAt(`free-${i}`, c)),
  });
}
const all = (/** @type {any} */ w) => [...Object.values(w.players), ...w.coachPool];
const elite = (/** @type {any} */ w) => all(w).filter((c) => c.stats.coaching >= from).length;

// 1. Pas plus de places que prévu : personne ne bouge.
const calm = worldOf([95, 88, 70], Array(count - 2).fill(from));
const before = all(calm).map((c) => c.stats.coaching);
limitEliteCoaches(calm);
assert.deepEqual(all(calm).map((c) => c.stats.coaching), before);

// 2. Un coach de trop, qui vient d'arriver à 80 : il reste à 79, et un coach libre compte comme les autres.
const late = worldOf(Array(count).fill(from + 5), [from]);
limitEliteCoaches(late);
assert.equal(late.coachPool[0].stats.coaching, from - 1);
assert.equal(elite(late), count);

// 3. Ancienne sauvegarde : 45 coachs entre 80 et 90. Les meilleurs gardent leur note, les autres baissent sans chute brutale.
const old = worldOf(Array.from({ length: 30 }, (_, i) => from + (i % 11)), Array.from({ length: 15 }, (_, i) => from + (i % 6)));
const notes = new Map(all(old).map((c) => [c.id, c.stats.coaching]));
limitEliteCoaches(old);
for (const c of all(old)) {
  assert.ok(notes.get(c.id) - c.stats.coaching <= loss, "au plus trois points par intersaison");
  assert.ok(c.stats.coaching >= from - 1 && c.coachPotential >= c.stats.coaching);
}
assert.equal(Math.max(...all(old).map((c) => c.stats.coaching)), 90, "le meilleur garde sa note");
for (let i = 0; i < 4; i++) limitEliteCoaches(old);
assert.equal(elite(old), count);
console.log("OK : au plus 15 coachs à 80 et plus.");
