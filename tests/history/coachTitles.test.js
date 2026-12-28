// @ts-check
// Panthéon des coachs : titres notés, titres retrouvés dans une ancienne sauvegarde, ancien joueur, coachs réels.
// Lancer : node tests/history/coachTitles.test.js
import assert from "node:assert/strict";
import { coachTitles, firstRecordedSeason } from "../../src/domain/history/coachTitles.js";
import { archiveSeason } from "../../src/infra/persistence/historyArchive.js";

const open = (/** @type {string} */ team, /** @type {string | null | undefined} */ coach) => ({ name: "Open", region: "EU", ranking: [team, "z"], ...(coach !== undefined ? { coach } : {}) });
const season = (/** @type {number} */ n, /** @type {string} */ champion, /** @type {string | null} */ coach, /** @type {any[]} */ opens, /** @type {any} */ major, more = {}) => ({
  season: n, champion, championSquad: { name: champion, starters: ["a"], subbedIn: [], bench: [], coach },
  splits: [{ opens, major }], worlds: { ranking: [champion, "z"] }, players: {}, ...more,
});
const totals = (/** @type {any} */ career) => Object.fromEntries(coachTitles(career, { withReal: false }).map((x) => [x.id, [x.worlds, x.majors, x.opens]]));

// 1. Titres notés avec leur coach, saison en cours comprise ; un vainqueur sans coach ne compte pour personne.
const noted = { season: 2, history: [season(1, "x", "k", [open("x", "k"), open("y", null)], open("y", "m"))], currentRun: { run: { season: 2, splits: [{ opens: [open("x", "k")] }] } }, titles: { k: { worlds: 1, majors: 0 }, m: { worlds: 0, majors: 1 } } };
assert.deepEqual(totals(noted), { k: [1, 0, 2], m: [0, 1, 0] });
assert.equal(firstRecordedSeason(noted), null);

// 2. L'archivage garde le coach, et ne l'invente pas pour une saison d'avant.
const slim = archiveSeason(noted.history[0]);
assert.deepEqual(slim.splits[0].opens.map((/** @type {any} */ o) => o.coach), ["k", null]);
assert.equal("coach" in archiveSeason(season(1, "x", "k", [open("x", undefined)], open("x", undefined))).splits[0].opens[0], false);

// 3. Ancienne sauvegarde : k champion avec x en saisons 1 et 3, il y était donc en saison 2. Le Major de y en saison 2 n'a plus de club.
const old = {
  season: 4, coaches: { x: "n", y: "m" },
  history: [season(1, "x", "k", [open("x", undefined)], open("x", undefined)), season(2, "z", null, [open("x", undefined)], open("y", undefined)), season(3, "x", "k", [open("y", undefined)], open("x", undefined))],
  titles: { k: { worlds: 2, majors: 2 }, m: { worlds: 0, majors: 1 } },
};
assert.deepEqual(totals(old), { k: [2, 2, 2], m: [0, 1, 0] });
assert.equal(coachTitles(old, { withReal: false })[1].wins.length, 0);
assert.equal(firstRecordedSeason(old), 4);

// 4. Ancien joueur : ses Majors de joueur ne comptent pas, ni ceux d'un remplaçant reconverti qui n'a jamais coaché.
const turned = {
  season: 3, coaches: { x: "p" }, titles: { p: { worlds: 0, majors: 2 }, q: { worlds: 0, majors: 1 } },
  history: [season(1, "z", null, [], open("x", undefined), { players: { p: { games: 9, teamIds: ["x"] } }, offseason: { newCoaches: ["p", "q"] } }), season(2, "z", null, [], open("x", undefined))],
};
assert.deepEqual(totals(turned), { p: [0, 1, 0] });

// 5. Coachs réels : par pseudo, ou rattachés au coach du jeu.
const real = coachTitles({ season: 1, history: [] }, { idOf: (name) => (name === "Satthew" ? "na-satthew" : null) });
assert.ok(real.find((x) => x.id === "na-satthew")?.worlds === 1, "Satthew, champion du monde 2025");
assert.ok(real.find((x) => x.name === "Mew" && x.id === null)?.wins.every((w) => w.season <= 0));
console.log("OK palmarès des coachs");
