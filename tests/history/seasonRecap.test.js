// @ts-check
// Bilan de saison : meilleur tournoi, bête noire, victime, MVP de l'équipe, et une ancienne saison sans ces détails.
import assert from "node:assert/strict";
import { MAJOR_POINTS } from "../../src/domain/competition/season/config.js";
import { archiveSeason } from "../../src/infra/persistence/historyArchive.js";
import { mateTraits, seasonRecap } from "../../src/domain/history/seasonRecap.js";

const others = Array.from({ length: 15 }, (_, i) => `t${i}`);
const at = (/** @type {number} */ place) => [...others.slice(0, place - 1), "me", ...others.slice(place - 1)];
const teams = ["me", ...others].map((id, i) => ({ id, region: "EU", rating: 80 - i }));
const stat = (/** @type {number} */ note, /** @type {number} */ goals, /** @type {number} */ saves) => ({ games: 100, score: note * 100, goals, saves, assists: goals / 2, teamIds: ["me"] });
const season = {
  splits: [
    { opens: [{ name: "Open 1 (EU)", region: "EU", ranking: at(6) }, { name: "Open 1 (NA)", region: "NA", ranking: others }], major: { name: "Major 1", ranking: at(7) } },
    { opens: [{ name: "Open 4 (EU)", region: "EU", ranking: others, qualifier: { eliminated: ["x", "me"] } }], major: { name: "Major 2", ranking: others } },
  ],
  worlds: { ranking: others }, totals: { me: 20, t0: 50 },
  players: { a: stat(6, 100, 20), b: stat(7.5, 60, 90), c: stat(5, 40, 30), d: { ...stat(9, 1, 1), teamIds: ["t0"] } },
  rivals: { t0: { w: 1, l: 7 }, t1: { w: 5, l: 2 }, t2: { w: 1, l: 2 } },
};
const r = seasonRecap(season, { id: "me", region: "EU" }, teams);
assert.deepEqual(r.events.map((e) => e.range), [[5, 8], [7, 8], [17, 32], null, null]);
assert.equal(r.best?.name, "Major 1", "à égalité, le Major compte plus que l'Open");
assert.deepEqual(r.mates.map((m) => m.id), ["b", "a", "c"], "le MVP de l'équipe en premier");
assert.equal(r.nemesis?.teamId, "t0");
assert.equal(r.victim?.teamId, "t1");
assert.equal(r.rank, 2);
const traits = mateTraits(r.mates);
assert.ok(traits.a.key === "goals" && traits.a.value === 50 && traits.b.key === "saves" && traits.c);

const old = seasonRecap({ ...season, rivals: undefined }, { id: "me", region: "EU" }, teams);
assert.ok(old.nemesis === null && old.victim === null && old.board === null, "ancienne saison : ces images sont sautées");

// Saison archivée : même carte. Les totaux restent, et la place d'un club sorti en qualifications aussi.
const played = { ...season, userTeamId: "me", season: 1, majorPoints: { me: 6 } };
const kept = seasonRecap(archiveSeason(played), { id: "me", region: "EU" }, teams);
assert.deepEqual([kept.rank, kept.points, kept.events[2].range], [2, 20, [17, 32]]);
// Archivée avant le 27/12/2026, sans ses totaux : recalculés si le barème est certain, sinon laissés vides.
const me = { id: "me", region: "EU" };
/** @param {number} place @param {boolean} hybrid */
const archivedAt = (place, hybrid) => {
  const majors = [at(1), others].map((ranking) => ({ ranking }));
  /** @type {Record<string, number>} */
  const majorPoints = {};
  majors.forEach((m, k) => m.ranking.forEach((id, i) => (majorPoints[id] = (majorPoints[id] ?? 0) + MAJOR_POINTS[k === 0 ? 1 : 2][i])));
  const open = { name: "Open 1 (EU)", region: "EU", ranking: at(place), ...(hybrid ? { hybrid } : {}) };
  return { archived: true, season: 1, splits: [{ opens: [open], major: majors[0] }, { opens: [], major: majors[1] }], worlds: { ranking: others }, players: {}, majorPoints };
};
assert.equal(seasonRecap(archivedAt(1, false), me, teams).points, 45);
assert.equal(seasonRecap(archivedAt(6, true), me, teams).points, 35);
assert.equal(seasonRecap(archivedAt(6, false), me, teams).points, null, "deux barèmes possibles : pas de points inventés");
assert.equal(seasonRecap({ ...archivedAt(1, false), majorPoints: { me: 31 } }, me, teams).rank, null, "barème inconnu");
console.log("OK : bilan de saison");
