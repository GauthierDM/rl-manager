// @ts-check
// Palmarès des académies (domain/academy/academyHonours.js) : mur des trophées, records, classement et carnet. Lancer : node tests/academy/academyHonours.test.js
import assert from "node:assert/strict";
import { academyFeats, bestAcademies, bestPlace, notebookPages, rlcsStarters, trophyWall } from "../../src/domain/academy/academyHonours.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";

const ann = { id: "ann", name: "Ann", age: 14 }, bob = { id: "bob", name: "Bob", age: 13 }, cid = { id: "cid", name: "Cid", age: 17 };
const title = (/** @type {number} */ season, /** @type {any} */ kind, /** @type {string} */ event, /** @type {any[]} */ trio = []) => ({ season, event, kind, title: event, runnerUp: "b", trio });
const season = (/** @type {number} */ n, /** @type {any} */ x = {}) => ({ season: n, place: 1, of: 4, points: 9, opens: [], majors: [], worlds: null, trio: [ann, cid], coach: null, ...x });
/** @type {Record<string, import("../../src/domain/academy/academyRecords.js").AcademyRecord>} */
const records = {
  a: {
    titles: [title(1, "open", "open1"), title(2, "open", "open3", [ann, bob]), title(2, "worlds", "worlds", [ann, cid])],
    promoted: [{ id: "bob", name: "Bob", season: 3 }],
    exits: [{ id: "cid", name: "Cid", season: 3, kind: "sold", age: 17, ovr: 70, potential: 80, fee: 100 }, { id: "zed", name: "Zed", season: 3, kind: "released", age: 17, ovr: 50, potential: 60 }],
    seasons: [season(2, { opens: [1], worlds: 1 }), season(3, { opens: [4, 2], majors: [2] })],
  },
  b: { titles: [title(1, "major", "major1", [ann]), title(3, "open", "open1", [ann])], promoted: [] },
  c: { titles: [], promoted: [{ id: "none", name: "None", season: 1 }] },
};

// 1. Le mur : du plus récent au plus ancien, le plus grand trophée d'abord, et la meilleure place d'une année sans titre.
const wall = trophyWall(records.a);
assert.deepEqual(wall.map((y) => [y.season, y.titles.length]), [[3, 0], [2, 2], [1, 1]]);
assert.equal(wall[1].titles[0].kind, "worlds");
assert.deepEqual(wall[1].trio.map((p) => p.id), ["ann", "cid"], "l'équipe du plus beau titre");
assert.deepEqual(wall[0].best, { kind: "major", place: 2 }, "à place égale, le plus grand événement");
assert.equal(wall[2].trio.length, 0, "titre d'une ancienne sauvegarde, sans équipe");
assert.deepEqual(trophyWall(undefined), []);
assert.equal(bestPlace({ opens: [], majors: [], worlds: null }), null);

// 2. Records.
const feats = academyFeats(records.a);
assert.equal(feats.youngest?.name, "Bob");
assert.deepEqual(feats.mostTitles, { name: "Ann", titles: 2 });
assert.equal(feats.bestYear?.season, 2);
assert.equal(academyFeats(undefined).youngest, null);

// 3. Classement : titres et joueurs formés devenus titulaires ; un jeune libéré ne compte pas, une académie sans point n'apparaît pas.
const { starterGames, points } = ACADEMY.ranking;
const starters = rlcsStarters([{ players: { bob: { games: starterGames }, cid: { games: starterGames - 1 }, zed: { games: 200 } } }], { cid: { games: starterGames } });
const [first, second, ...rest] = bestAcademies(records, starters);
assert.deepEqual([first.teamId, first.points, first.trained], ["a", points.worlds + 2 * points.open + 2 * points.trained, 2]);
assert.deepEqual([second.teamId, second.points], ["b", points.major + points.open]);
assert.equal(rest.length, 0);

// 4. Le carnet relit coéquipiers et trophées, même après un changement d'académie.
const year = (/** @type {number} */ n, /** @type {string} */ teamId, /** @type {number} */ ovr, /** @type {any} */ x = {}) => ({ season: n, teamId, age: 12 + n, ovr, potential: 90, boosts: 0, of: 4, opens: [], majors: [], worlds: null, ...x });
const pages = notebookPages({ id: "ann", academyFirst: { ovr: 40 }, academyLog: [year(3, "b", 66, { opens: [1] }), year(2, "a", 55, { opens: [1], worlds: 1 })] }, records);
assert.deepEqual(pages.map((p) => [p.year.season, p.from, p.year.ovr]), [[2, 40, 55], [3, 55, 66]]);
assert.deepEqual(pages[0].titles.map((x) => x.kind), ["open", "worlds"]);
assert.deepEqual(pages[0].mates.map((p) => p.id), ["cid"]);
assert.equal(pages[0].firstTitle?.event, "open3");
assert.equal(pages[1].firstTitle, null, "le premier titre n'est raconté qu'une fois");
console.log("OK : palmarès, records, classement des académies et carnet.");
