// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" tournament/test.js
import assert from "node:assert/strict";
import { LcqStage, LcqRegional, MajorStage, OpenStage, SwissStage, WorldsStage, serpentineGroups } from "../../src/domain/competition/tournament/engine.js";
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
const t32 = Array.from({ length: 32 }, (_, i) => `T${i + 1}`);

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

// LCQ : 2 Swiss, 2 GSL, playoffs, un seul vainqueur.
for (let k = 0; k < 100; k++) {
  const lcq = new LcqStage(t32).play(playSeries);
  assert.equal(lcq.swiss.length, 2, "LCQ: 2 Swiss");
  for (const s of lcq.swiss) assert.equal(s.qualified.length, 8, "LCQ: 8 qualified per Swiss");
  assert.equal(lcq.gsl.length, 2, "LCQ: 2 GSL groups");
  for (const g of lcq.gsl) assert.equal(new Set(g.ranking()).size, 4, "LCQ: 4 advance per GSL");
  assert.equal(lcq.playoffs.matches.length, 9, "LCQ: 9 playoff matches");
  assert.ok(t32.includes(lcq.winnerId), "LCQ: winner is an entrant");
}


// Tirages aléatoires (cahier des charges, section 1).
{
  // Suisse : chaque ronde n'oppose que des équipes au même bilan, et la ronde 1 change d'un tournoi à l'autre.
  const firstRounds = new Set();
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
    firstRounds.add(r1.map((m) => [m.teamA, m.teamB].sort().join("-")).sort().join("|"));
  }
  assert.ok(firstRounds.size > 150, `Swiss : ronde 1 tirée au sort (${firstRounds.size} tirages différents sur 200)`);
}
{
  // Open : 2 groupes GSL de 8 ; les 2 premiers en upper, les 3es et 4es en lower, contre l'autre groupe.
  for (let k = 0; k < 200; k++) {
    const o = new OpenStage("Open", t16).play(playSeries);
    assert.equal(o.groups.length, 2, "Open : 2 groupes");
    for (const g of o.groups) {
      assert.equal(g.matches.length, 12, "Open : 12 matchs par groupe GSL de 8");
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
    const before = new OpenStage("Open", t16, Math.random, { direct: true }).play(playSeries);
    assert.ok(new Set(before.ranking).size === 16 && before.playoffs.matches.length === 7, "Open commencé avant : élimination directe");
    assert.deepEqual(new Set(r.slice(8, 12)), new Set(o.groups.flatMap((g) => g.eliminated()[0])), "Open : sortis au Lower tour 2, 9e-12e");
    assert.deepEqual(new Set(r.slice(12)), new Set(o.groups.flatMap((g) => g.eliminated()[1])), "Open : sortis au Lower tour 1, 13e-16e");
    assert.equal(new Set(o.groups.flatMap((g) => g.matches.map((m) => m.id))).size, 24, "Open : ids de match uniques");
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
  const lcq = new LcqRegional("EU", t16.slice(0, 8)).play(playSeries);
  assert.ok(t16.slice(0, 8).includes(lcq.winnerId), "LCQ régional : un vainqueur");
}
{
  // LCQ : les 4 meilleures régions aux points de Major, pas une liste figée.
  const byRegion = { EU: [{ id: "e" }], NA: [{ id: "n" }], MENA: [{ id: "m" }], SAM: [{ id: "s" }], OCE: [{ id: "o" }] };
  assert.deepEqual(lcqRegions({ e: 50, n: 40, m: 5, s: 10, o: 30 }, byRegion), ["EU", "NA", "OCE", "SAM"], "LCQ : OCE devant MENA");
  assert.deepEqual(lcqRegions({}, byRegion), ["EU", "NA", "MENA", "SAM"], "LCQ : à égalité, ordre habituel");
}

console.log("Tournament checks passed");