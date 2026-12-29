// @ts-check
// Circuit académique par zones et vrais matchs (Gauthier, 28/12/2026). Lancer : node tests/academy/academyCircuit.test.js
import assert from "node:assert/strict";
import { playAcademyMajor, playAcademyOpen, playAcademyWorlds } from "../../src/domain/academy/academyFormats.js";
import { newCircuit, playCircuitStep, zoneOf } from "../../src/domain/academy/academyCircuit.js";
import { recordAcademySeason, recordCircuitTitles } from "../../src/domain/academy/academyRecords.js";
import { SEASON_STEPS } from "../../src/domain/competition/season/seasonRunner.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { statsForOvr } from "../../src/domain/players/players.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { REGIONS } from "../../src/domain/rules/constants.js";
import { seededRng } from "../../src/shared/random.js";

const rng = seededRng(11);
/** La mieux classée des deux gagne toujours, 3-0 ou 4-0. */
const favourite = (/** @type {string} */ a, /** @type {string} */ b, /** @type {number} */ bo) => {
  const aWins = Number(a) < Number(b), n = Math.ceil(bo / 2);
  return { winnerId: aWins ? a : b, scoreA: aWins ? n : 0, scoreB: aWins ? 0 : n };
};
const ids = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => String(i));

// 1. Formats : tout le monde est classé une fois, la favorite gagne.
for (const n of [8, 9, 10, 12, 15]) {
  const r = playAcademyOpen(ids(n), favourite);
  assert.deepEqual([...r.ranking].sort(), ids(n).sort(), `Open à ${n}`);
  assert.deepEqual(r.ranking.slice(0, 2), ["0", "1"], "les deux meilleures en finale");
  assert.equal(r.groups.length, n > 10 ? 4 : 2);
  assert.equal(r.matches.filter((m) => m.round === "qf").length, n > 10 ? 4 : 0);
}
const zones = Object.fromEntries(ids(16).map((id, i) => [id, ["EU", "AM", "ME", "AP"][i % 4]]));
const major = playAcademyMajor(["0", "1", "2", "3"], ["4", "5", "6", "7"], zones, favourite);
assert.equal(major.matches.length, 7);
assert.ok(major.matches.slice(0, 4).every((m) => zones[m.a] !== zones[m.b]), "pas de quart entre deux équipes de la même zone");
assert.equal(major.ranking[0], "0");
const worlds = playAcademyWorlds(ids(16), zones, favourite);
assert.equal(new Set(worlds.ranking).size, 16);
assert.equal(worlds.matches.length, 4 * 8 + 7);
assert.equal(worlds.ranking[0], "0");

// 2. Chaque région a sa zone.
for (const region of REGIONS) assert.ok(ACADEMY.circuit.zones.some((z) => z.id === zoneOf(region) && z.regions.includes(region)));

// 3. Une saison : une académie de 2 jeunes n'est pas inscrite, les amateurs remplissent, les stats sont au carnet.
let seq = 0;
const squad = (/** @type {string} */ id, /** @type {string} */ region, /** @type {number} */ n, ovr = 60) => ({
  id, name: id.toUpperCase(), region, coach: null,
  players: Array.from({ length: n }, () => Object.assign(createNormalRegen(rng, `c-${++seq}`, region), { age: 15, stats: statsForOvr(rng, ovr, 15) })),
});
const squads = [squad("a", "EU", 4, 75), squad("b", "NA", 3), squad("c", "OCE", 2)];
const circuit = newCircuit(1);
for (const step of SEASON_STEPS) playCircuitStep(circuit, step, squads, rng, { mine: ["a"] });
const played = circuit.events;
assert.equal(played.length, 27);
assert.ok(played.every((e) => !e.ranking.includes("c")), "2 jeunes : elle ne joue pas");
assert.ok(played.filter((e) => e.kind === "open").every((e) => e.ranking.length === ACADEMY.circuit.zoneSize));
assert.equal(played.find((e) => e.kind === "worlds")?.ranking.length, 16);
const starters = squads[0].players.filter((p) => /** @type {any} */ (p).academyLog[0].stats);
assert.equal(starters.length, 3, "le 4e est resté sur le banc : pas de stats");
const { stats } = /** @type {any} */ (starters[0]).academyLog[0];
assert.ok(stats.series >= 30 && stats.won <= stats.series && stats.games >= stats.series * 3);
assert.ok(stats.score / stats.games > 4 && stats.score / stats.games < 9, "note entre 4 et 9");
assert.ok(circuit.final && [circuit.final.a, circuit.final.b].includes("a") && circuit.final.games.length >= 3, "dernière finale à revoir");
assert.ok(JSON.stringify(circuit).length < 150_000, "le circuit reste léger dans la sauvegarde");

// 4. Bilan : séries, plus longue suite de victoires, score des finales ; les amateurs n'ont pas de bilan.
/** @type {any} */
const records = {};
recordCircuitTitles(records, 1, played);
recordAcademySeason(records, circuit, { a: { trio: [], coach: null }, b: { trio: [], coach: null } });
const [row] = records.a.seasons;
assert.equal(row.won + row.lost, stats.series);
assert.ok(row.streak >= 1 && row.streak <= row.won);
assert.ok(records.a.titles.every((/** @type {any} */ x) => /^[34]-[0-3]$/.test(x.score)));
assert.ok(!records.c?.seasons);
console.log("OK : zones, formats, vrais matchs et bilan du circuit académique.");
