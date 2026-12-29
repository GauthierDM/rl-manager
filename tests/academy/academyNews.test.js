// @ts-check
// Messages et bilan de l'académie (Gauthier, 28/12/2026). Lancer : node tests/academy/academyNews.test.js
import assert from "node:assert/strict";
import { academyMessages } from "../../src/domain/academy/academyNews.js";
import { academyYear } from "../../src/domain/academy/academyHonours.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { ovrOf, statsForOvr } from "../../src/domain/players/players.js";
import { seededRng } from "../../src/shared/random.js";

const rng = seededRng(3);
const kid = (/** @type {number} */ ovr) => {
  const p = createNormalRegen(rng, `kid-${ovr}`, "EU");
  p.stats = statsForOvr(rng, ovr, p.age);
  return /** @type {any} */ (p);
};
const event = (/** @type {string} */ kind, /** @type {string[]} */ ranking) => /** @type {any} */ ({ id: `${kind}1`, kind, title: "Open 1", ranking, names: { a: "A", b: "B" }, trio: [{ id: "x", name: "X", age: 15 }] });
const say = (/** @type {any} */ ctx) => academyMessages({ titles: [], season: 2, kids: [], teamId: "a", ...ctx }).map((m) => m.key);

assert.deepEqual(say({ event: event("open", ["b", "a"]) }), [], "une finale d'Open perdue ne fait pas de message");
const won = { event: event("open", ["a", "b"]), titles: [{ event: "open1", season: 2 }] };
assert.match(say(won)[0], /First title/);
assert.deepEqual(say({ ...won, titles: [{ event: "open1", season: 1 }, ...won.titles] }), [], "le deuxième titre non plus");
assert.match(say({ event: event("worlds", ["b", "a"]) })[0], /lost against/);
assert.match(say({ event: event("worlds", ["a", "b"]) })[0], /world champion/);
const strong = kid(77);
assert.match(say({ kids: [strong, kid(60)] })[0], /ready for the pros/);
assert.deepEqual(say({ kids: [strong] }), [], "prêt pour les pros : annoncé une seule fois");

strong.academyLog = [{ season: 2, teamId: "a", ovr: 70, stats: { games: 10, goals: 12, score: 70 } }];
const rec = /** @type {any} */ ({ titles: [{ season: 2, kind: "open" }, { season: 1, kind: "open" }], promoted: [], seasons: [{ season: 2, place: 1, of: 8, opens: [1], majors: [], worlds: null }] });
const year = academyYear(rec, 2, [strong, kid(50)], "a");
assert.equal(year?.titles.open, 1);
assert.deepEqual(year?.kids.map((k) => [k.from, k.to, k.note]), [[70, Math.round(ovrOf(strong)), 7]]);
assert.equal(academyYear(rec, 1, [strong], "a"), null);
console.log("OK : messages et bilan de l'académie.");
