// @ts-check
// Académies et argent (docs/design.md, section 5) : une org IA ouvre la sienne dès qu'elle en a les moyens, la ferme en vraie difficulté,
// met de côté puis la rouvre ; l'utilisateur peut fermer la sienne entre deux saisons.
// Lancer : node --import ./tests/seed.js tests/academy/academyMoney.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { isOrg, statsForOvr } from "../../src/domain/players/players.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { payrollOf } from "../../src/domain/market/loans.js";
import { aiAcademiesOffseason, foundAiAcademies, savesForAcademy } from "../../src/domain/academy/aiAcademies.js";
import { academyCost, academyFoundingCost, closeAcademy, closingFates, closingRefusal, foundAcademy } from "../../src/domain/academy/academy.js";
import { academyRecordsOf } from "../../src/domain/academy/academyRecords.js";
import * as game from "../../src/app/career.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const userTeamId = "karmine-corp", id = "pioneers";
state.career = /** @type {any} */ ({ season: 1, userTeamId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 0])), worlds: {}, history: [], retired: {}, prospects: [], coachPool: [], settings: { sacking: false }, seenSeason: true });
snapshotWorld(state.career);
const world = () => /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: [], coachPool: [], retired: {} });
const team = /** @type {any} */ (state.teams.find((t) => t.id === id)), pay = payrollOf(state.players, team);
const never = () => { throw new Error("pas de tirage au sort"); };

// 1. Ouverture : fondation + réserve + 3 saisons de fonctionnement, sans hasard, la même règle partout, jamais l'utilisateur ni une équipe sans org.
const open = (/** @type {number} */ money, /** @type {any} */ more = {}) => foundAiAcademies(world(), {}, Object.fromEntries(state.teams.map((t) => [t.id, money])), { season: 1, userTeamId, revenueOf: (t) => payrollOf(state.players, t), ...more });
const yearly = ACADEMY.upkeep + ACADEMY.salary * (ACADEMY.ai.signsPerSeason + ACADEMY.ai.maxPlayers) / 2;
const enough = ACADEMY.foundingCost + ACADEMY.ai.reserve + ACADEMY.ai.sustainSeasons * yearly;
assert.deepEqual(open(enough - 1).founded, []);
assert.deepEqual(open(enough).founded.sort(), state.teams.filter((t) => isOrg(t) && t.id !== userTeamId).map((t) => t.id).sort(), "toutes les régions");
assert.ok(open(enough - ACADEMY.ai.sustainSeasons * ACADEMY.ai.sportShare * 40, { sportIncome: { [id]: 40 } }).founded.includes(id), "ses gains sportifs comptent en partie");
assert.deepEqual(open(-10).founded, [], "jamais un club en dette");

// 2. Fermeture seulement si la saison suivante la mettrait dans le rouge ; ensuite la rouvrir est son but, pas avant 2 saisons et avec une réserve double.
const academies = /** @type {any} */ ({}), closures = /** @type {any} */ ({});
const budgets = Object.fromEntries(state.teams.map((t) => [t.id, 0]));
const pass = (/** @type {number} */ season, /** @type {number} */ money) => {
  budgets[id] = money;
  return aiAcademiesOffseason(world(), academies, budgets, { season, userTeamId, revenueOf: () => pay, closures }, () => 0.5);
};
assert.deepEqual(pass(1, enough).founded, [id]);
assert.deepEqual(pass(2, 2 * ACADEMY.upkeep).forced, [], "un peu juste : elle la garde");
assert.deepEqual(pass(3, 50).forced, [id]);
assert.ok(!academies[id] && closures[id] === 3 && savesForAcademy({ aiAcademies: academies, academyClosures: closures }, id));
assert.deepEqual(pass(4, 9999).founded, [], "pas de réouverture aussitôt");
assert.deepEqual(pass(5, enough).founded, [], "il faut plus de réserve qu'à la première ouverture");
const back = pass(6, enough + ACADEMY.ai.reserve);
assert.deepEqual([back.founded, back.reopened], [[id], [id]]);
assert.ok(!(id in closures) && !savesForAcademy({ aiAcademies: academies, academyClosures: closures }, id));

// 3. Début de carrière : les clubs riches ont déjà la leur, l'utilisateur non.
state.career.budgets = Object.fromEntries(state.teams.map((t) => [t.id, /** @type {any} */ (t).budget]));
game.startCareer();
assert.ok(state.career.aiAcademies["team-falcons"] && !state.career.academy && !state.career.aiAcademies[userTeamId]);
assert.ok(Object.keys(state.career.aiAcademies).every((x) => state.career.budgets[x] >= 0));

// 4. L'utilisateur ferme la sienne : un jeune promu, un vendu, un libéré ; plus de frais, anciens et palmarès gardés, coach libre.
state.career.budgets[userTeamId] = 5000;
for (const t of state.teams) if (t.id !== userTeamId) state.career.budgets[t.id] += 3000;
assert.deepEqual(foundAcademy(), {});
const kid = (/** @type {string} */ name, /** @type {number} */ age, /** @type {number} */ ovr) => ({ ...createNormalRegen(Math.random, name, "EU"), age, stats: statsForOvr(Math.random, ovr, age), potential: 88 });
Object.assign(state.career.academy, { players: [kid("small", 12, 40), kid("ready", 16, 70), kid("strong", 17, 78)], coach: { ...structuredClone(state.players[state.teams.find((t) => t.coachId)?.coachId ?? ""]), id: "academy-coach", contract: { teamId: null, salary: 60, seasonsLeft: 0 } } });
const [small, ready, strong] = state.career.academy.players;
assert.deepEqual([closingFates(small), closingFates(ready), closingFates(strong)], [["release"], ["release", "promote"], ["release", "promote", "sell"]]);
assert.ok(academyCost() > ACADEMY.upkeep && !closingRefusal());
state.career.currentRun = { run: {} };
assert.ok("error" in closeAcademy(), "pas en pleine saison");
state.career.currentRun = null;
const cash = state.career.budgets[userTeamId], size = state.teams.find((t) => t.id === userTeamId)?.playerIds.length ?? 0;
assert.equal(game.closeAcademyAction("ready:promote,strong:sell,small:sell"), null);
assert.ok(!state.career.academy && academyCost() === 0 && state.career.budgets[userTeamId] > cash);
assert.ok(state.players.ready.teamId === userTeamId && state.teams.find((t) => t.id === userTeamId)?.playerIds.length === size + 1);
assert.ok(state.players.strong.teamId && state.players.strong.teamId !== userTeamId);
assert.ok(state.career.prospects.some((/** @type {any} */ p) => p.id === "small") && state.career.coachPool.some((/** @type {any} */ c) => c.id === "academy-coach"));
assert.ok(academyRecordsOf(state.career)[userTeamId], "palmarès gardé");
state.career.budgets[userTeamId] = academyFoundingCost();
assert.deepEqual(foundAcademy(), {});
assert.equal(state.career.budgets[userTeamId], 0, "rouvrir coûte le plein tarif");
assert.deepEqual(state.career.academy.alumni.map((/** @type {any} */ a) => a.kind).sort(), ["promoted", "released", "sold"], "ses anciens reviennent");
console.log("OK : les académies suivent l'argent des clubs.");
