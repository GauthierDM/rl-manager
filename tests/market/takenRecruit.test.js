// @ts-check
// Une recrue proposée puis signée par un autre club pendant la même fenêtre (le vendeur d'un transfert complète aussitôt
// son effectif) ne peut plus être signée : elle se retrouvait dans deux clubs, et la saison suivante plantait.
// Lancer : node --import ./tests/seed.js tests/market/takenRecruit.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { startingProspects } from "../../src/domain/players/regens.js";
import { signCandidate } from "../../src/domain/market/transfers.js";
import { liveWorld } from "../../src/app/world.js";
import { startCareer } from "../../src/app/career.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const userId = "karmine-corp";
state.career = /** @type {any} */ ({ season: 1, userTeamId: userId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])), worlds: {}, history: [], seenSeason: true, prospects: startingProspects(Math.random, state.teams), retired: {} });
startCareer();
const world = /** @type {any} */ (liveWorld());
const { market } = state.career;
const user = world.teams.find((/** @type {any} */ t) => t.id === userId);
const rival = world.teams.find((/** @type {any} */ t) => t.id === "radosin-corp");

// Il manque un joueur : trois recrues, dont une que le rival signe avant l'utilisateur.
const free = world.prospects.find((/** @type {any} */ p) => p.age >= 13);
user.playerIds = user.playerIds.slice(0, 2);
market.candidates = [{ ...free, contract: { teamId: userId, salary: 40, seasonsLeft: 2 } }];
world.prospects = world.prospects.filter((/** @type {any} */ p) => p.id !== free.id);
world.players[free.id] = { ...free, teamId: rival.id };
rival.playerIds.push(free.id);

signCandidate(world, market, free.id);
assert.equal(user.playerIds.length, 2, "la recrue déjà prise n'est pas signée");
assert.equal(world.players[free.id].teamId, rival.id, "elle reste chez le rival");
assert.ok(market.candidates.length > 0 && !market.candidates.some((/** @type {any} */ c) => c.id === free.id), "d'autres recrues sont proposées");
signCandidate(world, market, market.candidates[0].id);
assert.equal(user.playerIds.length, 3, "une recrue encore libre signe");
console.log("OK : recrue déjà signée ailleurs.");
