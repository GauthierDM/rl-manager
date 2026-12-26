// @ts-check
// Barrages du règlement RLCS 2026 (2.2.9, annexe E) : qui joue, combien de matchs, qui passe.
import assert from "node:assert/strict";
import { splitTie, playTiebreak } from "../../src/domain/competition/season/tiebreak.js";
import { qualifyForMajor } from "../../src/domain/competition/season/qualification.js";

const team = (/** @type {number} */ i) => ({ id: `t${i}`, region: "EU", rating: 80 - i });
const list = (/** @type {number[]} */ points) => points.map((p, i) => ({ ...team(i + 1), p }));
const tie = (/** @type {number[]} */ points, /** @type {number} */ n) => {
  const r = splitTie(list(points), (t) => t.p, n);
  return [r.safe.map((t) => t.id).join(), r.tied.map((t) => t.id).join(), r.spots];
};
assert.deepEqual(tie([30, 20, 10, 5], 2), ["t1,t2", "", 0], "pas d'égalité");
assert.deepEqual(tie([30, 20, 20, 5], 3), ["t1,t2,t3", "", 0], "égalité entre qualifiés : rien à jouer");
assert.deepEqual(tie([30, 20, 20, 20, 5], 3), ["t1", "t2,t3,t4", 2]);
assert.deepEqual(tie([30, 1, 1, 1, 1, 1, 1, 1, 1], 4), ["t1,t2,t3", "t4,t5,t6,t7,t8,t9", 1], "plus de 6 : les mieux placées passent");
assert.deepEqual(tie([30, 20], 2), ["t1,t2", "", 0], "toute la région passe");

/** Nombre de matchs de l'annexe E, par places puis équipes. */
const COUNTS = { 1: { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5 }, 2: { 3: 2, 4: 2, 5: 3, 6: 4 }, 3: { 4: 3, 5: 4, 6: 5 }, 4: { 5: 4, 6: 4 }, 5: { 6: 5 } };
for (const [spots, byTeams] of Object.entries(COUNTS)) for (const [n, count] of Object.entries(byTeams)) {
  for (let k = 0; k < 40; k++) {
    /** @type {Record<string, number>} */ const lost = {};
    let played = 0;
    const res = playTiebreak("EU", Array.from({ length: +n }, (_, i) => team(i + 1)), +spots, (/** @type {string} */ a, /** @type {string} */ b, /** @type {number} */ bestOf) => {
      assert.ok(a !== b && bestOf === 7);
      played++;
      const aWins = Math.random() < 0.5;
      lost[aWins ? b : a] = (lost[aWins ? b : a] ?? 0) + 1;
      return { winnerId: aWins ? a : b, scoreA: aWins ? 4 : 0, scoreB: aWins ? 0 : 4 };
    });
    assert.equal(played, count, `${n} équipes, ${spots} places`);
    assert.equal(new Set(res.through).size, +spots, `${n} équipes : ${spots} qualifiées différentes`);
    assert.ok(res.ids.filter((id) => !res.through.includes(id)).every((id) => lost[id] >= 1), "une équipe écartée a perdu");
  }
}

// Major : le barrage décide, la gagnante du Kick-Off garde sa place.
const eu = [1, 2, 3, 4].map(team);
const points = { t1: 10, t2: 5, t3: 5, t4: 0 };
/** @type {string[]} */ const asked = [];
const field = qualifyForMajor({ EU: eu }, points, { EU: 3 }, {}, () => "t4", (/** @type {string} */ _r, /** @type {any[]} */ tied, /** @type {number} */ spots) => {
  asked.push(`${tied.map((t) => t.id)}/${spots}`);
  return ["t3"];
});
assert.deepEqual(asked, ["t2,t3/1"]);
assert.deepEqual(field.map((t) => t.id), ["t1", "t3", "t4"]);
console.log("OK : barrages.");
