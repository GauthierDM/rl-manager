// @ts-check
// Places des régions, puis titre mondial d'une petite région : élan des orgs, académies (docs/design.md, section 24).
// Lancer : node tests/competition/championPlace.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as careerFacade from "../../src/app/career.js";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { shareSlots } from "../../src/domain/competition/season/slots.js";
import { computeRegionReview, pointsPerTeam } from "../../src/domain/competition/season/regionReview.js";
import { REGION_BOOST } from "../../src/domain/rules/economy.js";
import { boostRegion, boostedRegions } from "../../src/domain/economy/regionBoost.js";
import { clubRevenue } from "../../src/domain/clubs/clubs.js";
import { isOrg } from "../../src/domain/players/players.js";
import { aiAcademiesOffseason } from "../../src/domain/academy/aiAcademies.js";
import { academyPrices, aiAcademies, fundableClubs, fundAcademy, fundingCost } from "../../src/domain/academy/academy.js";

// 1. Bilan : on repart de zéro, 1 place par région, 7 au plus, même règle pour l'Europe, et le total ne bouge pas.
const total = (/** @type {Record<string, number>} */ o) => Object.values(o).reduce((a, b) => a + b, 0);
assert.deepEqual(shareSlots(9, { EU: 0.62, NA: 0.3, SSA: 0.08 }), { EU: 5, NA: 3, SSA: 1 }, "plus forts restes : 3,72 / 1,8 / 0,48 pour 6 places");
assert.deepEqual(shareSlots(16, { EU: 0.9, NA: 0.05, SSA: 0.05, OCE: 0 }), { EU: 7, NA: 4, SSA: 4, OCE: 1 }, "jamais plus de 7 : le surplus va aux autres");
const weakEurope = shareSlots(16, { EU: 0, NA: 0.3, MENA: 0.3, SAM: 0.1, OCE: 0.2, APAC: 0.05, SSA: 0.05 });
assert.equal(weakEurope.EU, 1, "l'Europe descend à 1 place sans résultat, comme les autres");
assert.equal(shareSlots(16, { EU: 0.1, NA: 0.3, MENA: 0.3, SAM: 0.1, OCE: 0.1, APAC: 0.05, SSA: 0.05 }).EU, 2, "ou à 2");
assert.equal(total(weakEurope), 16);
assert.equal(total(shareSlots(15, { EU: 0, NA: 0, MENA: 0, SAM: 0, OCE: 0, APAC: 0, SSA: 0 })), 15, "sans aucun résultat, partage égal");
// Une équipe SSA qui marque 40 points vaut mieux que trois équipes EU à 20 : c'est la moyenne par équipe qui compte, puis son carré.
const regionOfTeam = { EU: "EU", EU2: "EU", EU3: "EU", NA: "NA", ancienne: "SSA" };
const perTeam = pointsPerTeam([{ majorPoints: { EU: 20, EU2: 20, EU3: 20, NA: 0, ancienne: 40 } }, { majorPoints: { NA: 40 } }], regionOfTeam, ["EU", "NA", "SSA"]);
assert.deepEqual(perTeam, { EU: 10, NA: 20, SSA: 20 }, "équipes à zéro ignorées, saison sans point comptée pour zéro, équipe remplacée depuis comptée");
const review = computeRegionReview({ history: [{ majorPoints: { EU: 20, NA: 10, ancienne: 40 } }], current: { major: { EU: 5, NA: 3, SSA: 1 }, worlds: { EU: 4, NA: 3, SSA: 1 } }, regionOfTeam });
assert.deepEqual([review.regions.SSA.power, review.regions.EU.power], [76.2, 19], "parts au carré");
assert.ok(review.after.major.SSA === 6 && review.after.major.EU === 2 && total(review.after.major) === 9 && total(review.after.worlds) === 8, "plus de limite d'une place par bilan");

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
