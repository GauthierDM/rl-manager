// @ts-check
// Panthéon : trophées par paliers, joueurs les plus titrés, frise. Lancer : node tests/history/titles.test.js
import assert from "node:assert/strict";
import { playerTitles, timeline, trophies } from "../../src/domain/history/titles.js";
import { ageCoachPool } from "../../src/domain/clubs/coaches.js";
import { RETIRED_TO_COACH } from "../../src/domain/rules/playerRules.js";
import { REAL_WORLD_CHAMPIONS } from "../../src/domain/history/worldChampions.js";

// 1. Un trophée d'une autre couleur pour 10 titres, puis pour 100.
assert.deepEqual(trophies(0), []);
assert.deepEqual(trophies(9), [{ step: 1, count: 9 }]);
assert.deepEqual(trophies(10), [{ step: 10, count: 1 }]);
assert.deepEqual(trophies(168), [{ step: 100, count: 1 }, { step: 10, count: 6 }, { step: 1, count: 8 }]);

// 2. Joueurs : le titre va au club du joueur au moment du split ; les Worlds, à tout l'effectif sacré.
const season = {
  season: 1, champion: "x", championSquad: { name: "X", starters: ["a", "b"], subbedIn: ["c"], bench: ["d"], coach: "k" },
  splits: [
    { opens: [{ region: "EU", ranking: ["x", "y"] }, { region: "EU", ranking: ["x", "y"] }], major: { ranking: ["y", "x"] } },
    { opens: [{ region: "EU", ranking: ["y", "x"] }], major: { ranking: ["x", "y"] } },
  ],
  worlds: { ranking: ["x", "y"] },
  players: { a: { games: 9, teamIds: ["x"] }, b: { games: 9, teamIds: ["y", "x"] }, c: { games: 0, teamIds: [] } },
};
const by = Object.fromEntries(playerTitles([season], null, { withReal: false }).map((p) => [p.id, [p.worlds, p.majors, p.opens]]));
assert.deepEqual(by, { a: [1, 1, 2], b: [1, 2, 0], c: [1, 0, 0], d: [1, 0, 0] });
const live = { run: { season: 2, splits: [{ opens: [{ region: "EU", ranking: ["x"] }] }] }, seasonStats: { a: { games: 3, teamIds: ["x"] } } };
assert.equal(playerTitles([season], live, { withReal: false }).find((p) => p.id === "a")?.opens, 3, "la saison en cours compte");
const real = playerTitles([], null, { idOf: (name) => (name === "zen" ? "eu-zen" : null) });
assert.equal(real[0].worlds, 4, "Turbopolsa, quatre fois champion du monde");
assert.ok(real.some((p) => p.id === "eu-zen" && p.worlds === 1 && p.majors >= 1), "titres réels rattachés au joueur du jeu");

// 3. Frise : saisons réelles puis carrière ; absent n'est pas « pas encore joué ».
const line = timeline([season], { season: 2, splits: [] }, "z");
assert.equal(line.length, REAL_WORLD_CHAMPIONS.length + 2);
assert.deepEqual([line.at(-2)?.name, line.at(-2)?.place, line.at(-2)?.majors], ["2027", 0, ["y", "x"]]);
assert.deepEqual([line.at(-1)?.worlds, line.at(-1)?.place], [null, null]);
assert.equal(timeline([season], null, "y", false)[0].place, 2);

// 4. Un coach libre écarté faute de place garde sa fiche : le palmarès ne perd pas son nom.
const pool = Array.from({ length: RETIRED_TO_COACH.poolMax + 3 }, (_, i) => ({ id: `k${i}`, name: `Coach ${i}`, role: "coach", age: 35, region: "EU", proYears: 5, nationality: "fr", coachPotential: 70, stats: { coaching: 40 + i, mental: 60, pressure: 60 } }));
const world = /** @type {any} */ ({ coachPool: pool, retired: {}, players: {}, teams: [] });
ageCoachPool(world, () => 0.99, 3);
assert.equal(world.coachPool.length, RETIRED_TO_COACH.poolMax);
for (const c of pool) assert.ok(world.coachPool.includes(c) || world.retired[c.id]?.name === c.name, `${c.name} retrouvé`);
console.log("OK titres du Panthéon");
