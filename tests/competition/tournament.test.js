// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" tournament/test.js
import assert from "node:assert/strict";
import { groupStandings, MajorStage, OpenStage, SwissStage, WorldsStage, serpentineGroups } from "../../src/domain/competition/tournament/engine.js";
import { firstSlots, seedBySlot, slotsAfter } from "../../src/domain/competition/season/regionSlots.js";
import { lcqRegions } from "../../src/domain/competition/season/qualification.js";

/** Fausse série : pile ou face par manche. */
const fakeSeries = (rng) => (a, b, bestOf) => {
  const need = Math.ceil(bestOf / 2);
  let wa = 0;
  let wb = 0;
  while (wa < need && wb < need) (rng() < 0.5 ? wa++ : wb++);
  return { winnerId: wa === need ? a : b, scoreA: wa, scoreB: wb };
};

const playSeries = fakeSeries(Math.random);
const t16 = Array.from({ length: 16 }, (_, i) => `T${i + 1}`);
const t20 = Array.from({ length: 20 }, (_, i) => `T${i + 1}`);

assert.equal(new Set(serpentineGroups(t16).flat()).size, 16, "serpentine uses each seed once");

// Swiss.
for (let k = 0; k < 300; k++) {
  const swiss = new SwissStage("swiss", t16).play(playSeries);
  assert.equal(swiss.qualified.length, 8, "Swiss: 8 qualified");
  assert.equal(swiss.eliminated.length, 8, "Swiss: 8 eliminated");
  assert.equal(new Set(swiss.ranking).size, 16, "Swiss: 16 distinct places");
}

// Open.
const open = new OpenStage("Open", t16).play(playSeries);
assert.equal(new Set(open.ranking).size, 16, "Open: 16 distinct places");

for (let k = 0; k < 300; k++) {
  // Major : 4 groupes de 4, 9 matchs de playoffs.
  const major = new MajorStage("Major", t16).play(playSeries);
  assert.equal(major.groups.length, 4, "Major: 4 groups");
  for (const g of major.groups) {
    assert.equal(g.standings.length, 4, "Major: 4 teams per group");
    assert.equal(g.matches.length, 6, "Major: 6 group matches");
  }
  assert.equal(major.playoffs.matches.length, 9, "Major: 9 playoff matches");
  assert.equal(new Set(major.ranking).size, 16, "Major: 16 distinct places");

  // Worlds : play-in 10 matchs, 4 qualifiés, 4 groupes, playoffs 13 matchs.
  const worlds = new WorldsStage("World Championship", t20.slice(0, 12), t20.slice(12)).play(playSeries);
  assert.equal(worlds.playIn.matches.length, 10, "Worlds: 10 play-in matches");
  assert.equal(worlds.playInQualifiers.length, 4, "Worlds: 4 play-in qualifiers");
  assert.equal(worlds.groups.length, 4, "Worlds: 4 groups");
  assert.equal(worlds.playoffs.matches.length, 13, "Worlds: 13 playoff matches");
  assert.equal(new Set(worlds.ranking).size, 20, "Worlds: 20 distinct places");
}

// Règlement RLCS 2026 : têtes de série, aucun tirage au sort.
{
  // Suisse : chaque ronde n'oppose que des équipes au même bilan ; ronde 1 par têtes de série.
  for (let k = 0; k < 200; k++) {
    const swiss = new SwissStage("swiss", t16).play(playSeries);
    const rec = Object.fromEntries(t16.map((id) => [id, [0, 0]]));
    const rounds = Math.max(...swiss.bracket.matches.map((m) => m.round));
    for (let r = 1; r <= rounds; r++) {
      const ms = swiss.bracket.matches.filter((m) => m.round === r);
      for (const m of ms) assert.deepEqual(rec[m.teamA], rec[m.teamB], `Swiss ronde ${r} : même bilan`);
      for (const m of ms) {
        rec[m.winnerId][0]++;
        rec[m.loserId][1]++;
      }
    }
    const r1 = swiss.bracket.matches.filter((m) => m.round === 1);
    assert.deepEqual([r1[0].teamA, r1[0].teamB, r1[7].teamA, r1[7].teamB], ["T1", "T16", "T8", "T9"], "Swiss : 1 contre 16, 8 contre 9");
    assert.ok(swiss.bracket.matches.every((m) => m.bestOf === 5), "Swiss en BO5");
    const tops = swiss.placings;
    assert.ok(tops.every((x, i) => !i || tops[i - 1].w > x.w || tops[i - 1].l < x.l || (tops[i - 1].w === x.w && tops[i - 1].buchholz >= x.buchholz)), "Swiss : Buchholz à bilan égal");
  }
}
{
  // Open : 2 groupes GSL de 8 ; les 2 premiers en upper, les 3es et 4es en lower, contre l'autre groupe.
  for (let k = 0; k < 200; k++) {
    const o = new OpenStage("Open", t16).play(playSeries);
    assert.equal(o.groups.length, 2, "Open : 2 groupes");
    for (const g of o.groups) {
      assert.equal(g.matches.length, 10, "Open : 10 matchs par groupe GSL de 8 (2 victoires pour passer)");
      const wins = Object.fromEntries(g.standings.map((x) => [x.id, x.w]));
      assert.ok(g.ranking().every((/** @type {string} */ id) => wins[id] === 2), "Open : 2 victoires pour passer");
      assert.equal(new Set(g.ranking()).size, 4, "Open : 4 qualifiés distincts par groupe");
    }
    const firsts = new Set(o.groups.flatMap((g) => g.ranking().slice(0, 2)));
    const groupOf = Object.fromEntries(o.groups.flatMap((g) => g.teamIds.map((id) => [id, g.id])));
    for (const id of ["uq1", "uq2", "lr1a", "lr1b"]) {
      const m = o.playoffs.get(id);
      assert.deepEqual([firsts.has(m.teamA), firsts.has(m.teamB)], Array(2).fill(id.startsWith("uq")), "Open : les 2 premiers en upper, les autres en lower");
      assert.notEqual(groupOf[m.teamA], groupOf[m.teamB], "Open : pas deux équipes du même groupe au premier tour");
    }
    const r = o.ranking;
    const lost = (/** @type {string[]} */ ids) => new Set(ids.map((id) => o.playoffs.get(id).loserId));
    assert.deepEqual(new Set(r.slice(4, 6)), lost(["lqf1", "lqf2"]), "Open : 5-6, quart du Lower");
    assert.deepEqual(new Set(r.slice(6, 8)), lost(["lr1a", "lr1b"]), "Open : 7-8, tour 1 du Lower");
    assert.ok(o.groups.every((g) => g.matches.every((m) => m.bestOf === 5)) && o.playoffs.matches.every((m) => m.bestOf === 7), "Open : BO5 puis BO7");
    assert.deepEqual(new Set(r.slice(8, 12)), new Set(o.groups.flatMap((g) => g.eliminated()[0])), "Open : sortis au Lower tour 2, 9e-12e");
    assert.deepEqual(new Set(r.slice(12)), new Set(o.groups.flatMap((g) => g.eliminated()[1])), "Open : sortis au Lower tour 1, 13e-16e");
    assert.equal(new Set(o.groups.flatMap((g) => g.matches.map((m) => m.id))).size, 20, "Open : ids de match uniques");
  }
}
{
  // Major et Worlds : vainqueurs de groupe en upper ; Worlds, un 2e ne retrouve pas un 3e de son groupe.
  for (let k = 0; k < 200; k++) {
    const major = new MajorStage("Major", t16).play(playSeries);
    const winners = new Set(major.groups.map((g) => g.standings[0].id));
    for (const id of ["uq1", "uq2"]) {
      const m = major.playoffs.get(id);
      assert.ok(winners.has(m.teamA) && winners.has(m.teamB), "Major : upper QF entre vainqueurs de groupe");
    }
    assert.deepEqual(["uq1", "uq2", "lr1a", "lr1b"].map((id) => [major.playoffs.get(id).teamA, major.playoffs.get(id).teamB]),
      [[0, 0, 3, 0], [1, 0, 2, 0], [2, 1, 1, 1], [3, 1, 0, 1]].map(([g, r, h, q]) => [major.groups[g].standings[r].id, major.groups[h].standings[q].id]), "Major 1 : 1-4, 2-3, 6-7, 5-8");
    const major2 = new MajorStage("Major", t16, null, { perGroup: 3 }).play(playSeries);
    assert.equal(major2.playoffs.matches.length, 13, "Major 2 : 12 équipes en playoffs");
    assert.equal(new Set(major2.ranking).size, 16);
    assert.deepEqual(new Set(major2.ranking.slice(12)), new Set(major2.groups.map((g) => g.standings[3].id)), "Major 2 : les 4es de groupe finissent 13-16");
    const worlds = new WorldsStage("Worlds", t20.slice(0, 12), t20.slice(12)).play(playSeries);
    const groupOf = Object.fromEntries(worlds.groups.flatMap((g) => g.teamIds.map((id) => [id, g.id])));
    for (const id of ["lr1a", "lr1b", "lr1c", "lr1d"]) {
      const m = worlds.playoffs.get(id);
      assert.notEqual(groupOf[m.teamA], groupOf[m.teamB], "Worlds : pas de revanche de groupe au premier tour");
    }
    const hi = new Set(t20.slice(12, 16));
    for (const id of ["pu1", "pu2", "pu3", "pu4"]) {
      const m = worlds.playIn.get(id);
      assert.equal(Number(hi.has(m.teamA)) + Number(hi.has(m.teamB)), 1, "Play-in : seeds 13-16 contre seeds 17-20");
    }
  }
  // Égalité à une victoire : B a battu C, C a battu D, D a battu B ; l'écart entre elles départage avant l'écart du groupe.
  const m = (/** @type {string} */ a, /** @type {string} */ b, /** @type {number} */ x, /** @type {number} */ y) => ({ teamA: a, teamB: b, scoreA: x, scoreB: y, winnerId: x > y ? a : b, done: true });
  const tied = groupStandings(["A", "B", "C", "D"], [m("A", "B", 3, 2), m("A", "C", 3, 0), m("A", "D", 3, 2), m("B", "C", 3, 2), m("C", "D", 3, 0), m("D", "B", 3, 2)]);
  assert.deepEqual(tied.map((r) => r.id), ["A", "C", "B", "D"]);
  const duel = groupStandings(["A", "B", "C", "D"], [m("A", "B", 3, 0), m("A", "C", 0, 3), m("A", "D", 3, 2), m("B", "C", 3, 0), m("B", "D", 3, 0), m("D", "C", 3, 2)]);
  assert.deepEqual(duel.map((r) => r.id), ["A", "B", "D", "C"], "match entre les deux équipes avant l'écart de manches");
}
{
  // LCQ : les 4 meilleures régions aux points de Major, pas une liste figée.
  const byRegion = { EU: [{ id: "e" }], NA: [{ id: "n" }], MENA: [{ id: "m" }], SAM: [{ id: "s" }], OCE: [{ id: "o" }] };
  assert.deepEqual(lcqRegions({ e: 50, n: 40, m: 5, s: 10, o: 30 }, byRegion), ["EU", "NA", "OCE", "SAM"], "LCQ : OCE devant MENA");
  assert.deepEqual(lcqRegions({}, byRegion), ["EU", "NA", "MENA", "SAM"], "LCQ : à égalité, ordre habituel");
}

{
  // Têtes de série par slot de région (2.3.5.1, 2.3.6.1).
  const field = [..."12345"].map((n) => ({ id: `eu${n}`, region: "EU" })).concat([..."1234"].map((n) => ({ id: `na${n}`, region: "NA" })), { id: "sam1", region: "SAM" });
  assert.deepEqual(seedBySlot(field, null).map((t) => t.id), ["na1", "eu1", "eu2", "na2", "eu3", "sam1", "na3", "eu4", "na4", "eu5"], "premier Major : ordre du règlement");
  const regionOf = Object.fromEntries(field.map((t) => [t.id, t.region]));
  assert.deepEqual(seedBySlot(field, firstSlots("NA")).at(-1)?.id, "eu5", "Kick-Off gagné par NA : pas de EU5 prévu");
  const after = slotsAfter(null, ["sam1", "eu3", "eu1", "na1", "na2", "eu2", "eu4", "eu5", "na3", "na4"], regionOf);
  assert.deepEqual([after.SAM1, after.EU1, after.NA1], [{ score: 4, place: 1, seed: 7 }, { score: 2.5, place: 2, seed: 3 }, { score: 2.5, place: 4, seed: 1 }]);
  assert.deepEqual(seedBySlot(field, after).slice(0, 4).map((t) => t.id), ["eu1", "na1", "eu2", "sam1"], "moyenne de la place et du score d'avant");
}

console.log("Tournament checks passed");