// @ts-check
// Un gros mental de joueur fait un bon coach (docs/design.md, section 1 « Coach »), et personne ne baisse à cause des autres.
// Lancer : node --import ./tests/seed.js tests/clubs/coachFromMental.test.js
import assert from "node:assert/strict";
import { coachFromRetired, coachingCareerChance, createCoach, mentalRank, progressCoach } from "../../src/domain/clubs/coaches.js";
import { statsForOvr } from "../../src/domain/players/players.js";
import { COACH_GROWTH, RETIRED_TO_COACH } from "../../src/domain/rules/playerRules.js";

const player = (/** @type {number} */ ovr, /** @type {number} */ mental) => /** @type {any} */ ({
  id: "p", name: "P", region: "EU", age: 27, proYears: 8, stats: { ...statsForOvr(Math.random, ovr), mental, pressure: mental },
});
/** Potentiel de coach moyen sur 400 retraites. */
const potential = (/** @type {any} */ p, /** @type {number} */ rank) =>
  Array.from({ length: 400 }, () => coachFromRetired(Math.random, p, rank).coachPotential).reduce((a, b) => a + b, 0) / 400;

// 1. Le rang de mental compare aux joueurs du moment.
assert.equal(mentalRank(player(70, 80), [60, 70, 80, 90]), 0.5);
assert.equal(mentalRank(player(70, 80), []), 0);

// 2. Le mental décide, pas le niveau : un joueur moyen au gros mental fait un meilleur coach qu'une star au mental faible.
const modest = potential(player(72, 88), 0.99), star = potential(player(92, 62), 0.2);
assert.ok(modest > 80, `gros mental : ${modest.toFixed(1)}`);
assert.ok(star < 70, `star au mental faible : ${star.toFixed(1)}`);
const ranks = [0, 0.5, 0.8, 0.9, 0.95, 1].map((rank) => potential(player(70, 45), rank));
for (let i = 1; i < ranks.length; i++) assert.ok(ranks[i] > ranks[i - 1], "plus le rang est haut, plus le potentiel est gros");
for (const rank of [0, 1]) assert.ok(coachFromRetired(Math.random, player(80, 99), rank).coachPotential >= RETIRED_TO_COACH.max + RETIRED_TO_COACH.minMargin);

// 3. Un gros mental donne un peu plus envie de coacher.
assert.ok(coachingCareerChance(player(70, 88), 0.97) > coachingCareerChance(player(70, 88), 0.5));

// 4. Loin de son potentiel, un coach apprend plus vite, sans le dépasser ; au-delà de 39 ans, il baisse quand même.
const coachAt = (/** @type {number} */ age, /** @type {number} */ coaching, /** @type {number} */ coachPotential) =>
  Object.assign(createCoach(Math.random, "c", "EU", coaching), { age, coachPotential });
const { gap, bonus } = COACH_GROWTH.farFromPotential;
assert.equal(progressCoach(coachAt(33, 60, 60 + gap), null), 1 + bonus);
assert.equal(progressCoach(coachAt(33, 60, 60 + gap - 1), null), 1);
assert.equal(progressCoach(coachAt(33, 60, 60), null), 0);
assert.ok(progressCoach(coachAt(42, 60, 60 + gap), null) < 0);
console.log("OK : un gros mental de joueur fait un bon coach.");
