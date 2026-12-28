// @ts-check
// Places des régions, puis titre mondial d'une petite région : élan des orgs, académies (docs/design.md, section 24).
// Lancer : node tests/competition/championPlace.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as careerFacade from "../../src/app/career.js";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { computeRegionReview } from "../../src/domain/competition/season/regionReview.js";
import { REGION_BOOST } from "../../src/domain/rules/economy.js";
import { boostRegion, boostedRegions } from "../../src/domain/economy/regionBoost.js";
import { clubRevenue } from "../../src/domain/clubs/clubs.js";
import { isOrg } from "../../src/domain/players/players.js";
import { aiAcademiesOffseason } from "../../src/domain/academy/aiAcademies.js";
import { academyPrices, aiAcademies, fundableClubs, fundAcademy, fundingCost } from "../../src/domain/academy/academy.js";

// 1. Bilan : chaque place se gagne grâce à une équipe, 1 à 7 par région, même règle pour toutes, total constant.
const total = (/** @type {Record<string, number>} */ o) => Object.values(o).reduce((a, b) => a + b, 0);
/** Bilan de saisons où chaque région aligne ces points, de la 1re à la dernière équipe. */
const reviewOf = (/** @type {Record<string, number[]>[]} */ seasons, /** @type {number} */ places) => {
  const regions = Object.keys(seasons[0]);
  const history = seasons.map((season) => ({ majorPoints: Object.fromEntries(regions.flatMap((r) => (season[r] ?? []).map((pts, i) => [`${r}-${i}`, pts]))) }));
  const regionOfTeam = Object.fromEntries(regions.flatMap((r) => Array.from({ length: 9 }, (_, i) => [`${r}-${i}`, r])));
  const now = Object.fromEntries(regions.map((r, i) => [r, i ? 1 : places - regions.length + 1]));
  return computeRegionReview({ history, current: { major: now, worlds: now }, regionOfTeam });
};
const twice = (/** @type {Record<string, number[]>} */ season) => [season, season];
// MENA : 100, puis 50 et 25 faute de 2e et de 3e équipe. EU, profonde, passe devant avec ses 5 équipes.
const deep = reviewOf(twice({ EU: [50, 45, 40, 35, 30], NA: [40, 30, 20], MENA: [100] }), 9);
assert.deepEqual(deep.after.major, { EU: 5, NA: 2, MENA: 2 }, "une énorme équipe seule n'a pas 3 places, une région profonde en a plus");
assert.deepEqual(deep.regions, { EU: { last: 30, next: 15 }, NA: { last: 30, next: 20 }, MENA: { last: 50, next: 25 } }, "points de la dernière place gagnée et de l'équipe suivante");
assert.equal(reviewOf([{ EU: [50, 45, 40], NA: [40, 30] }, { EU: [50], NA: [40, 30] }], 4).after.major.NA, 2, "une 2e équipe EU vue une seule saison ne compte pas encore : 25 contre 30");
// Petite région championne : son titre vaut une 2e place, sans 2e équipe.
const small = { EU: [60, 50, 40, 30, 20], NA: [50, 40, 30, 20], SSA: [3] };
assert.equal(reviewOf(twice(small), 9).after.worlds.SSA, 1);
assert.equal(reviewOf([small, { ...small, SSA: [100] }], 9).after.worlds.SSA, 2, "(3 + 100) / 2 / 2 = 25,75, mieux que la 5e équipe EU");
const giant = reviewOf(twice({ EU: [90, 90, 90, 90, 90, 90, 90, 90, 90], NA: [5], OCE: [] }), 12).after.major;
assert.deepEqual(giant, { EU: 7, NA: 4, OCE: 1 }, "jamais plus de 7, jamais moins de 1");
const none = reviewOf([{ EU: [], NA: [], MENA: [], SAM: [], OCE: [], APAC: [], SSA: [] }], 15).after.major;
assert.ok(total(none) === 15 && Math.max(...Object.values(none)) === 3, "sans aucun résultat, partage égal");
// Points des Worlds ajoutés à ceux des Majors ; équipe remplacée depuis et région sans point comptées.
const worlds = computeRegionReview({ history: [{ majorPoints: { ancienne: 10 }, worlds: { ranking: ["ancienne", "EU"] } }], current: { major: { EU: 1, SSA: 1 }, worlds: { EU: 1, SSA: 1 } }, regionOfTeam: { EU: "EU", ancienne: "SSA" } });
assert.deepEqual([worlds.regions.SSA.last, worlds.regions.EU.last], [58, 36]);

// 2. Élan de la région, sur les vraies équipes.
const readJson = (/** @type {string} */ name) => JSON.parse(readFileSync(new URL(`../../data/${name}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const champion = "pioneers";
state.career = /** @type {any} */ ({ season: 3, userTeamId: champion, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 200])), worlds: {}, history: [], prospects: [], retired: {}, coachPool: [] });
snapshotWorld(state.career);
const world = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] });
const others = state.teams.filter((t) => t.region === "SSA" && isOrg(t) && t.id !== champion);
const revenue = others.map((t) => clubRevenue(t));
assert.deepEqual(boostRegion(world, state.career, { championId: champion, region: "EU", places: 4 }), [], "une grande région n'a pas d'élan");
const [event] = boostRegion(world, state.career, { championId: champion, region: "SSA", places: 1 });
assert.equal(event.params?.n, others.length);
assert.ok(others.every((t) => state.career.budgets[t.id] === 200 + REGION_BOOST.cash), "argent versé aux autres orgs");
assert.equal(state.career.budgets[champion], 200, "rien pour le champion");
assert.ok(others.every((t, i) => clubRevenue(t) > revenue[i]), "revenus en hausse");
assert.deepEqual(boostedRegions(state.career), ["SSA"]);
assert.deepEqual(boostedRegions({ ...state.career, season: 3 + REGION_BOOST.seasons }), [], "l'élan s'arrête");

// 3. Avec l'élan, ces orgs ouvrent des académies ; sans lui, leurs revenus ne suffisent jamais.
const found = (/** @type {string[]} */ boosted) => aiAcademiesOffseason({ ...world, prospects: [], coachPool: [] }, {}, { ...state.career.budgets }, { season: 3, userTeamId: champion, revenueOf: clubRevenue, prices: academyPrices(), boosted }, () => 0).founded.filter((id) => others.some((t) => t.id === id));
assert.equal(found([]).length, 0);
assert.equal(found(["SSA"]).length, others.length);

// 4. Le champion paie l'académie d'une autre org de sa région, une fois par saison.
assert.deepEqual(fundableClubs(), [], "réservé aux champions du monde");
state.career.history = [{ season: 2, champion }];
state.career.budgets[champion] = 1000;
const [first, second] = fundableClubs();
assert.ok(first.region === "SSA" && first.id !== champion);
const cost = fundingCost();
assert.ok("error" in fundAcademy("karmine-corp"), "pas une autre région");
assert.deepEqual(fundAcademy(first.id), {});
assert.equal(state.career.budgets[champion], 1000 - cost);
assert.equal(aiAcademies()[first.id].region, "SSA");
assert.ok("error" in fundAcademy(second.id), "une seule par saison");
state.career.season++;
state.career.budgets[champion] = cost - 1;
assert.ok("error" in fundAcademy(second.id), "pas assez d'argent");
assert.equal(state.career.budgets[champion], cost - 1);
// 5. main.js ne passe que par la façade app/career.js : une action oubliée là serait un bouton sans effet.
const used = new Set([...readFileSync(new URL("../../src/main.js", import.meta.url), "utf8").matchAll(/clubProjects\.(\w+)/g)].map((m) => m[1]));
assert.deepEqual([...used].filter((name) => !(name in careerFacade)), []);
console.log("OK : une petite région championne grandit.");
