// @ts-check
// Prêt d'un jeune de l'académie (Gauthier, 28/12/2026) : le club d'accueil paie tout, le jeune garde sa place et revient à la fin de la
// saison avec ses matchs dans son carnet. Liste des prêts : plusieurs clubs demandent, un refus laisse la place au suivant.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { ovrOf, statsForOvr } from "../../src/domain/players/players.js";
import { ACADEMY, LOANS } from "../../src/domain/rules/economy.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { academyOf, academyRoom, foundAcademy, loanKid, loanedKids, youthLoanBlocker, youthLoanHosts } from "../../src/domain/academy/academy.js";
import { academyContract, keepSalaryOf, markJoined, needsDecision } from "../../src/domain/academy/academyShared.js";
import { payrollOf, returnAllLoans, salaryShare, weakestStarter } from "../../src/domain/market/loans.js";
import { loanRequestsFor, refuseLoanOffer } from "../../src/domain/market/squadRoles.js";
import { liveWorld } from "../../src/domain/academy/academyCore.js";
import { youngChoiceHTML } from "../../src/ui/academy/youngExitModal.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const userId = "karmine-corp";
state.career = /** @type {any} */ ({
  season: 2, userTeamId: userId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 3000])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {}, market: { window: "postWorlds", season: 2 }, seasonGrowth: 0.4,
});
snapshotWorld(state.career);
assert.deepEqual(foundAcademy(), {});
const academy = /** @type {any} */ (academyOf());
let seq = 0;
const kidAt = (/** @type {number} */ ovr, age = 16) => {
  const p = /** @type {any} */ (createNormalRegen(Math.random, `loan-${++seq}`, "EU"));
  Object.assign(p, { age, stats: statsForOvr(Math.random, ovr, age), potential: 92, contract: academyContract(10) });
  markJoined(p, 2, 10);
  academy.players.push(p);
  return p;
};
const world = /** @type {any} */ (liveWorld());
const user = /** @type {any} */ (state.teams.find((t) => t.id === userId));

// 1. Trop jeune ou trop âgé : pas de prêt. Les clubs proposés le feraient tous jouer titulaire, régions mineures d'abord.
assert.match(String(youthLoanBlocker(kidAt(60, 12))), /Too young/);
assert.ok(youthLoanBlocker(kidAt(60, 19)));
academy.players = [];
const kid = kidAt(78);
const hosts = youthLoanHosts(kid);
assert.ok(hosts.length > 1, "des clubs le veulent");
const lastMinor = hosts.findLastIndex((h) => h.minor), firstMajor = hosts.findIndex((h) => !h.minor);
assert.ok(hosts[0].minor && (firstMajor < 0 || lastMinor < firstMajor), "les régions mineures d'abord");
for (const h of hosts) assert.ok(ovrOf(kid) > weakestStarter(/** @type {any} */ (state.teams.find((t) => t.id === h.teamId)), state.players), `titulaire chez ${h.name}`);
assert.ok(youngChoiceHTML(kid, true).includes(`value="${hosts[0].teamId}"`), "proposés dans la fenêtre");
assert.ok(!/undefined|NaN|\{\w+\}/.test(youngChoiceHTML(kid, true)));

// 2. Prêté : l'hôte paie tout, le salaire demandé à son niveau ; sa place reste prise.
const room = academyRoom(), before = payrollOf(state.players, user);
const host = /** @type {any} */ (state.teams.find((t) => t.id === hosts[0].teamId));
assert.deepEqual(loanKid(kid.id, host.id), {});
assert.ok(host.playerIds.includes(kid.id) && !academy.players.includes(kid));
assert.equal(academyRoom(), room, "il garde sa place");
assert.deepEqual(loanedKids().map((p) => p.id), [kid.id]);
assert.equal(salaryShare(kid, host.id), keepSalaryOf(kid), "l'hôte paie 100 %");
assert.equal(payrollOf(state.players, user), before, "rien pour son club");

// 3. Retour : ses matchs dans le carnet, son ancien salaire, et une décision à prendre.
state.seasonStats = { [kid.id]: { games: 40, goals: 30, saves: 20, mvps: 9, score: 280 } };
returnAllLoans(world);
assert.ok(academy.players.includes(kid) && !host.playerIds.includes(kid.id) && !state.players[kid.id]);
assert.deepEqual(kid.academyLog.at(-1).loan, { teamId: host.id, games: 40, goals: 30, saves: 20, mvps: 9, note: 7 });
assert.equal(kid.contract.salary, 10);
assert.ok(needsDecision(kid) && Math.abs(kid.loanReturn.share - 0.6) < 1e-9);

// 4. Académie fermée pendant le prêt : il revient libre.
assert.deepEqual(loanKid(kid.id, host.id), {});
state.career.academy = null;
returnAllLoans(world);
assert.ok(state.career.prospects.some((/** @type {any} */ p) => p.id === kid.id));

// 5. Liste des prêts : jusqu'à 3 clubs, pas deux fois le même, un refus appelle le suivant.
const pro = /** @type {any} */ (state.players[user.playerIds[0]]);
pro.loanListed = true;
pro.contract.seasonsLeft = 2;
const market = /** @type {any} */ ({ window: "postWorlds", season: 2, userTeamId: userId, seq: 0, loanOffers: [] });
const budgets = state.career.budgets;
market.loanOffers.push(...loanRequestsFor(world, market, pro.id, budgets));
assert.equal(market.loanOffers.length, LOANS.listRequests);
assert.deepEqual(loanRequestsFor(world, market, pro.id, budgets), [], "pas plus à la fois");
refuseLoanOffer(world, market, market.loanOffers[0].id, budgets);
assert.equal(market.loanOffers.length, LOANS.listRequests + 1, "un autre club demande à son tour");
assert.equal(new Set(market.loanOffers.map((/** @type {any} */ o) => o.hostId)).size, market.loanOffers.length, "jamais deux fois le même club");

assert.equal(ACADEMY.keepSalaries[79], 110);
console.log("youthLoan OK");
