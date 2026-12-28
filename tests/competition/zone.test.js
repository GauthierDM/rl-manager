// @ts-check
// État de grâce de l'équipe de l'utilisateur : jamais le top 3, bonus gardé quand l'événement est rejoué, pop-up avec les bons chiffres.
// Lancer : node tests/competition/zone.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { startCareer, finishUserWindow, refuseTransfer } from "../../src/app/career.js";
import { playNext, liveRun, liveView, ensureSeason, startSeries, decideBetweenGames } from "../../src/app/liveSeason.js";
import { UPSETS } from "../../src/domain/competition/season/config.js";
import { drawEventForm, zoneEffect } from "../../src/domain/competition/season/series.js";
import { zoneCardHTML } from "../../src/ui/season/zoneModal.js";

// 1. Tirage : même chance pour toutes les équipes hors du top 3, celle de l'utilisateur comprise.
const field = Array.from({ length: 16 }, (_, i) => ({ id: `t${i + 1}`, rating: 90 - i }));
/** @type {Record<string, number>} */ const count = {};
const N = 40000;
for (let i = 0; i < N; i++) for (const id of Object.keys(drawEventForm(field))) count[id] = (count[id] ?? 0) + 1;
for (const id of ["t1", "t2", "t3"]) assert.equal(count[id], undefined, "le top 3 n'est jamais dans la zone");
for (const id of ["t4", "t5", "t16"]) assert.ok(Math.abs(count[id] / N - UPSETS.hotChance) < 0.005, `${id} : ${count[id] / N}`);

// 2. Chiffres affichés.
assert.deepEqual(zoneEffect(82.4, 8.8), { before: 82, after: 91, gain: 9, chance: 75 });
assert.equal(zoneEffect(80, 0).chance, 50);

// 3. Vraie saison : tout le monde hors du top 3 est dans la zone, le bonus ne bouge pas quand un choix rejoue l'événement.
const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const eu = state.teams.filter((t) => t.region === "EU").sort((a, b) => b.rating - a.rating);
const user = /** @type {any} */ (eu[7]);
state.career = /** @type {any} */ ({ season: 1, userTeamId: user.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])), worlds: {}, history: [], seenSeason: true, prospects: [], retired: {} });
startCareer();
for (const o of state.career.market.offers) refuseTransfer(o.id);
finishUserWindow();
ensureSeason();
const { hotChance } = UPSETS;
UPSETS.hotChance = 1;
playNext();
const boostOf = () => liveRun().run.hotBoost[liveView().eventName];
const before = boostOf()[user.id];
assert.ok(before >= UPSETS.boost.min && before <= UPSETS.boost.max);
assert.equal(boostOf()[[...state.teams].filter((t) => t.region === "EU").sort((a, b) => b.rating - a.rating)[0].id], undefined);
startSeries();
decideBetweenGames(1, { type: "style", style: "counter" });
assert.equal(boostOf()[user.id], before, "événement rejoué : même bonus");
UPSETS.hotChance = hotChance;
const html = zoneCardHTML(user, liveView().eventName, before);
assert.ok(html.includes(`+${zoneEffect(user.rating, before).gain}</b>`) && html.includes(`${zoneEffect(user.rating, before).chance}%`));
console.log("OK : dans la zone, tirage, bonus et pop-up.");
