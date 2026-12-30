// @ts-check
// Panthéon, « Vos joueurs » : saisons, titres et niveaux sous les ordres du manager, dans tous ses clubs.
// Lancer : node tests/history/trainedPlayers.test.js
import assert from "node:assert/strict";
import { recordManagedLevels, recordManagedPlayers } from "../../src/domain/clubs/reputation.js";
import { trainedPlayers } from "../../src/domain/history/trainedPlayers.js";
import { ovrOf, statsForOvr } from "../../src/domain/players/players.js";

const played = (/** @type {string[]} */ ...teamIds) => ({ games: 20, teamIds });
const season = (/** @type {number} */ n, /** @type {string} */ userTeamId, /** @type {string} */ champion, /** @type {string} */ open, /** @type {Record<string, any>} */ players, /** @type {string[]} */ squad) => ({
  season: n, userTeamId, champion, championRoster: squad, players, splits: [{ opens: [{ name: `Open ${n} (EU)`, region: "EU", ranking: [open, "z"] }], major: null }], worlds: { ranking: [champion, "z"] },
});
const history = [
  season(1, "a", "a", "b", { star: played("a"), rival: played("b") }, ["star"]),
  season(2, "a", "b", "a", { star: played("a"), kid: played("a") }, ["rival"]),
  // Nouveau club : star reste chez « a », qui gagne sans le manager.
  season(3, "b", "a", "b", { star: played("a"), rival: played("b"), kid: played("b") }, ["star"]),
];
/** @type {Record<string, [number, number][]>} */
const tracks = { star: [[1, 88], [2, 90], [3, 97]], kid: [[1, 60], [2, 70], [3, 78]] };
/** @type {any} */
const career = { season: 4, userTeamId: "b", history, managed: { rival: { seasons: 1, best: 93, from: 80, level: 91, last: 3 } } };
const world = { levelNow: () => null, trackOf: (/** @type {string} */ id) => tracks[id] ?? [] };
const list = trainedPlayers(career, world);
const of = (/** @type {string} */ id) => /** @type {any} */ (list.find((x) => x.id === id));

// 1. Seules les saisons, les titres et les niveaux sous ses ordres comptent.
assert.deepEqual(list.map((x) => x.id), ["rival", "star", "kid"], "classés par niveau");
assert.deepEqual([of("star").seasons, of("star").worlds, of("star").opens, of("star").level], [2, 1, 1, 90], "le titre et le 97 d'après son départ ne comptent pas");
assert.deepEqual(of("star").wins, [{ kind: "opens", team: "a", season: 2, open: 2 }, { kind: "worlds", team: "a", season: 1 }].sort((a, b) => a.season - b.season), "chaque titre garde son nom, pour la bulle du trophée");
assert.deepEqual([of("rival").seasons, of("rival").worlds, of("rival").opens], [1, 0, 1], "ses titres d'adversaire ne comptent pas");
assert.deepEqual([of("kid").seasons, of("kid").growth, of("kid").clubs], [2, 18, ["b", "a"]], "suivi dans deux clubs, arrivé à 60");
assert.equal(of("rival").growth, 11);
assert.equal(of("star").growth, null, "arrivée inconnue : pas de progression inventée");

// 2. Chaque classement.
assert.equal(trainedPlayers(career, world, "titles")[0].id, "star");
assert.equal(trainedPlayers(career, world, "growth")[0].id, "kid");
assert.deepEqual(trainedPlayers(career, world, "growth").at(-1)?.id, "star", "progression inconnue en dernier");
assert.equal(trainedPlayers(career, { ...world, levelNow: (id) => (id === "kid" ? 95 : null) })[0].id, "kid", "niveau du moment d'un joueur encore là");

// Ancien joueur devenu coach : classé sur son coaching, son histoire de joueur reste.
const coached = trainedPlayers(career, { ...world, coachingNow: (id) => (id === "rival" ? 55 : null) });
assert.deepEqual(coached.map((x) => [x.id, x.level, x.coach]), [["star", 90, false], ["kid", 78, false], ["rival", 55, true]]);
assert.deepEqual([coached[2].growth, coached[2].opens], [11, 1]);
assert.ok(!trainedPlayers(career, { ...world, coachingNow: (id) => (id === "kid" ? 55 : null) }).some((x) => x.id === "kid"), "coach jamais joueur chez lui : absent");

// 3. Fin de saison : le niveau d'arrivée est noté une fois, le meilleur niveau s'arrête à son départ.
const player = (/** @type {number} */ ovr) => ({ id: "p", role: "player", age: 20, stats: statsForOvr(Math.random, ovr, 20), track: /** @type {[number, number][]} */ ([[4, 75]]) });
/** @type {any} */
const live = { season: 5, userTeamId: "a" };
/** @type {Record<string, any>} */
const players = { p: player(80) };
const teams = [{ id: "a", playerIds: ["p"] }];
recordManagedPlayers(live, { players, teams });
players.p = player(83);
recordManagedLevels(live, players);
assert.deepEqual([live.managed.p.from, live.managed.p.level, live.managed.p.seasons], [75, Math.round(ovrOf(players.p)), 1]);
live.season = 6;
teams[0].playerIds = [];
players.p = player(95);
recordManagedPlayers(live, { players, teams });
recordManagedLevels(live, players);
assert.equal(live.managed.p.level, 83, "progresser ailleurs ne compte pas");
assert.ok(live.managed.p.best >= 94, "mais compte toujours pour la réputation");
console.log("OK : vos joueurs.");
