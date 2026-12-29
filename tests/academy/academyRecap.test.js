// @ts-check
// Bilan de l'académie (fiche équipe, fenêtre « Academy info ») : titres du circuit et promus gardés hors de l'historique
// archivé, pour l'utilisateur et les IA ; récap avec club actuel ; HTML sans trou.
// Lancer depuis la racine du projet : node sim/testAcademyRecap.js
import assert from "node:assert/strict";
import { statsForOvr } from "../../src/domain/players/players.js";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { PRO_MIN_AGE } from "../../src/domain/rules/playerRules.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { runSeason, applySeason } from "../../src/app/career.js";
import { foundAcademy, academyOf, promoteFromAcademy, aiAcademies, academyAfterStep } from "../../src/domain/academy/academy.js";
import { recordCircuitTitles, recordPromotion, countTitles, academyRecordsOf } from "../../src/domain/academy/academyRecords.js";
import { academyRecap, hasAcademyRecap } from "../../src/domain/academy/academyRecap.js";
import { SEASON_STEPS } from "../../src/domain/competition/season/seasonRunner.js";
import { academyRecapHTML, academyInfoButtonHTML } from "../../src/ui/academy/academyRecapModal.js";
import { teamSheetHTML } from "../../src/ui/club/teamSheet.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const hole = /undefined|NaN|\[object|null/;

// 1. Règles pures : un titre par événement (idempotent), une promotion par joueur et saison, comptes par type.
/** @type {import("../../src/domain/academy/academyRecords.js").AcademyRecords} */
const recs = {};
const events = [
  { id: "open1", kind: "open", title: "Open 1", ranking: ["a", "b"] },
  { id: "major1", kind: "major", title: "Major 1", ranking: ["b", "a"] },
  { id: "worlds", kind: "worlds", title: "Worlds", ranking: ["a"] },
  { id: "lcq", kind: "lcq", title: "Last Chance Qualifier", ranking: ["a"] },
];
recordCircuitTitles(recs, 3, events);
recordCircuitTitles(recs, 3, events);
assert.deepEqual(countTitles(recs.a.titles), { open: 1, major: 0, worlds: 1, total: 2 }, "titres de a, sans doublon ni LCQ");
assert.deepEqual(countTitles(recs.b.titles), { open: 0, major: 1, worlds: 0, total: 1 });
recordCircuitTitles(recs, 4, events.slice(0, 1));
assert.equal(countTitles(recs.a.titles).open, 2, "même événement, autre saison : nouveau titre");
recordPromotion(recs, "a", { id: "p1", name: "Kid", age: 15 }, 3, 71.6);
recordPromotion(recs, "a", { id: "p1", name: "Kid", age: 15 }, 3, 71.6);
assert.deepEqual(recs.a.promoted, [{ id: "p1", name: "Kid", season: 3, age: 15, ovr: 72 }], "promotion notée une fois");

// 2. Ancienne sauvegarde : promus (alumni) et circuit de la dernière saison repris au premier accès.
const legacy = /** @type {any} */ ({
  userTeamId: "u", season: 5,
  academy: { alumni: [{ id: "y", name: "Young", season: 4, kind: "promoted", age: 14, ovr: 70 }, { id: "z", name: "Gone", season: 3, kind: "aged" }] },
  history: [{ season: 4, academyCircuit: [{ id: "worlds", kind: "worlds", title: "Worlds", ranking: ["u"], names: {} }] }],
});
const migrated = academyRecordsOf(legacy);
assert.equal(migrated.u.promoted.length, 1, "seuls les promus sont repris");
assert.equal(countTitles(migrated.u.titles).worlds, 1, "Worlds académiques de la dernière saison repris");
assert.equal(academyRecordsOf(legacy), migrated, "créé une seule fois");

// 3. Carrière : académie de l'utilisateur, promotion, puis 6 saisons simulées (académies IA, circuit, archivage).
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const userId = "karmine-corp";
state.career = /** @type {any} */ ({
  season: 1, userTeamId: userId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
const noAcademy = /** @type {any} */ (state.teams.find((t) => t.id !== userId && t.org !== false));
assert.ok(!hasAcademyRecap(noAcademy.id), "pas d'académie : pas de récap");
assert.ok(academyInfoButtonHTML(noAcademy).includes("disabled"), "case grisée sans académie");
state.career.budgets[userId] = ACADEMY.foundingCost * 4;
assert.deepEqual(foundAcademy(), {});
const kid = createNormalRegen(Math.random, "recap-kid", "EU");
kid.age = PRO_MIN_AGE;
kid.contract = { teamId: null, salary: 5, seasonsLeft: 0 };
academyOf()?.players.push(kid);
assert.ok(hasAcademyRecap(userId), "académie fondée : récap ouvert");
assert.deepEqual(promoteFromAcademy("recap-kid"), {});
assert.equal(academyRecap(userId).promoted[0]?.id, "recap-kid", "promotion de l'utilisateur notée");

for (let s = 0; s < 6; s++) {
  // Quelques jeunes dans l'académie de l'utilisateur, pour qu'elle joue le circuit.
  const a = academyOf();
  while (a && a.players.length < 3) {
    const p = createNormalRegen(Math.random, `recap-${s}-${a.players.length}`, "EU");
    p.contract = { teamId: null, salary: 5, seasonsLeft: 0 };
    p.stats = statsForOvr(Math.random, 65, p.age); // assez forts pour battre les équipes amateurs, sans palmarès
    a.players.push(p);
  }
  const result = runSeason(state.career.season);
  for (const step of SEASON_STEPS.slice(0, 3)) academyAfterStep(step); // une partie en direct, le reste en fin de saison
  applySeason(result);
  state.career.market = null;
}
const records = academyRecordsOf(state.career);
assert.ok(state.career.history[0].archived && !state.career.history[0].academyCircuit, "vieilles saisons archivées sans circuit");
const allTitles = Object.values(records).flatMap((r) => r.titles);
const played = new Set(allTitles.map((x) => `${x.season}-${x.event}`));
assert.equal(played.size, allTitles.length, "un seul vainqueur par événement et par saison");
const seasonsWithTitles = new Set(allTitles.map((x) => x.season));
assert.ok(seasonsWithTitles.size >= 4, `titres gardés sur plusieurs saisons malgré l'archivage (${[...seasonsWithTitles]})`);
const aiPromoted = Object.entries(records).filter(([id, r]) => id !== userId && r.promoted.length);
assert.ok(Object.keys(aiAcademies()).length > 0, "des académies IA existent");
console.log(`  ${allTitles.length} titres, ${aiPromoted.length} académies IA avec promus`);

// 4. Récap : chaque promu a un statut cohérent avec l'état du jeu, et le HTML n'a pas de trou.
for (const teamId of Object.keys(records)) {
  const r = academyRecap(teamId, state.career.history.at(-1)?.players ?? {});
  assert.equal(r.titles.total, r.titleList.length);
  for (const p of r.promoted) {
    if (p.status === "club") assert.ok(state.teams.find((t) => t.id === p.teamId)?.playerIds.includes(p.id), `${p.name} dans le roster de son club`);
    if (p.status === "retired") assert.ok(state.career.retired[p.id], `${p.name} retraité`);
  }
  const html = academyRecapHTML(teamId);
  if (!html) continue; // équipe disparue du jeu
  assert.ok(!hole.test(html.replace(/class="[^"]*"/g, "")), `récap sans trou (${teamId}) : ${html.match(hole)?.[0]}`);
}
const userTeam = /** @type {any} */ (state.teams.find((t) => t.id === userId));
const sheet = teamSheetHTML(userTeam);
assert.ok(sheet.includes(`data-academy-recap="${userId}"`), "case Academy info sur la fiche équipe");
const recapHtml = academyRecapHTML(userId);
assert.ok(recapHtml.includes('data-player-id="recap-kid"'), "nom du promu cliquable (fiche joueur)");

// 5. Académie fermée : le bilan reste consultable.
const closedId = Object.keys(records).find((id) => id !== userId && !aiAcademies()[id] && state.teams.some((t) => t.id === id));
if (closedId) assert.ok(hasAcademyRecap(closedId) && academyRecap(closedId).active === false, "bilan d'une académie fermée gardé");

console.log("testAcademyRecap OK");
