// @ts-check
// Places partagées : sortis au même tour, même place, mêmes points et mêmes gains.
import assert from "node:assert/strict";
import { eventRange, placeRange } from "../../src/domain/competition/placeRange.js";
import { OPEN_POINTS, MAJOR_POINTS } from "../../src/domain/competition/season/config.js";
import { EVENT_PRIZES } from "../../src/domain/rules/economy.js";

assert.deepEqual(placeRange("open", 1), [1, 1]);
assert.deepEqual(placeRange("open", 4), [3, 4], "sorti en demi");
assert.deepEqual([5, 6, 7, 8].map((p) => placeRange("open", p)[1]), [6, 6, 8, 8], "quart puis tour 1 du Lower");
assert.deepEqual(eventRange("open", { hybrid: true }, 6), [5, 6]);
assert.deepEqual(eventRange("open", { hybrid: true, qualifier: { size: 72 } }, 35), [33, 40], "Lower tour 3 des Opens à 72");
// Totaux de l'annexe A du règlement.
const sum = (/** @type {number[]} */ list) => list.reduce((a, b) => a + b, 0);
assert.deepEqual([OPEN_POINTS[1], OPEN_POINTS[2], MAJOR_POINTS[1], MAJOR_POINTS[2]].map(sum), [67, 78, 142, 172]);
assert.deepEqual(eventRange("open", {}, 6), [5, 8], "ancien Open : quarts à élimination directe");
assert.deepEqual(placeRange("open", 20), [17, 32], "sorti en phase suisse des qualifications");
assert.deepEqual(placeRange("major", 6), [5, 6]);
assert.deepEqual(placeRange("worlds", 19), [19, 20]);
for (const [kind, table] of /** @type {const} */ ([["open", OPEN_POINTS[1]], ["open", OPEN_POINTS[2]], ["major", MAJOR_POINTS[1]], ["major", MAJOR_POINTS[2]], ["open", EVENT_PRIZES.open], ["major", EVENT_PRIZES.major], ["worlds", EVENT_PRIZES.worlds]])) {
  table.forEach((/** @type {number} */ v, /** @type {number} */ i) => assert.equal(v, table[placeRange(kind, i + 1)[0] - 1], `${kind}, place ${i + 1}`));
}
console.log("OK : places partagées, points et gains égaux dans une même tranche");
