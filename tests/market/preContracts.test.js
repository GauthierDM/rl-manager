// @ts-check
// Pré-contrats : ouverture selon la course aux Worlds, offres, signatures IA, départ sans indemnité après l'intersaison.
// Lancer : node tests/market/preContracts.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { startCareer, finishUserWindow, proposePreContract, refuseTransfer } from "../../src/app/career.js";
import { playNext, skipStep, seasonFinished, finishSeason, liveRun } from "../../src/app/liveSeason.js";
import { outOfWorlds } from "../../src/domain/competition/season/seasonRunner.js";
import { preContractPeriod, preContractTargets, expiringOwn, preContractOf, runAiPreContracts, applyPreContracts, placeBid } from "../../src/domain/market/transfers.js";
import { isOrg } from "../../src/domain/players/players.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const players = /** @type {Record<string, any>} */ (state.players);
// Une org faible d'une région sans LCQ : elle n'ira pas aux Worlds (le LCQ est ouvert à toute sa région).
const user = state.teams.filter((t) => isOrg(t) && t.region === "APAC").sort((a, b) => a.rating - b.rating)[0];
state.career = /** @type {any} */ ({
  season: 1, userTeamId: user.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 3000])), worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
for (const id of user.playerIds) for (const k of Object.keys(players[id].stats)) players[id].stats[k] -= 25; // elle finit au fond de sa région
startCareer();
finishUserWindow();
for (const p of Object.values(players)) if (p.contract) p.contract.seasonsLeft = 1;
const world = () => /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: state.career.prospects, retired: state.career.retired, coachPool: state.career.coachPool });

const step = () => {
  playNext();
  skipStep();
  for (const o of state.career.market?.offers ?? []) refuseTransfer(o.id);
};
while (liveRun()?.run.stepIndex !== 10) {
  step();
  if (liveRun().run.stepIndex < 10) assert.equal(preContractPeriod(state.career), null, "fermé avant la fin du Major 2");
}
const period = /** @type {any} */ (preContractPeriod(state.career));
assert.ok(period && !Object.values(players).some((p) => preContractOf(p)), "ouvert après le Major 2, sans signature IA avant le LCQ");
const stillIn = state.teams.length - period.outIds.length;
const outRegions = new Set(state.teams.filter((t) => period.outIds.includes(t.id)).map((t) => t.region));
assert.equal(outRegions.size, 3, "4 régions ont un LCQ, ouvert à toutes leurs équipes");
assert.equal(stillIn, state.teams.filter((t) => !outRegions.has(t.region)).length + 3, "et un qualifié aux points dans chacune des 3 autres");
assert.ok(period.outIds.includes(user.id), "l'équipe de test est éliminée");

const own = expiringOwn(world(), user.id).find((p) => p.role !== "coach");
const targets = preContractTargets(world(), period, user.id);
assert.ok(own && targets.length && targets.every((x) => period.outIds.includes(x.team.id) && x.player.contract.seasonsLeft === 1));
delete /** @type {any} */ (own).wantsOut;
assert.equal(proposePreContract(own.id, { seasons: 2, salary: 5000 }), "Contract extended.");
const target = targets.at(-1)?.player;
assert.ok(target);
assert.match(String(proposePreContract(target.id, { seasons: 2, salary: 1 })), /will not talk again/);
assert.match(String(proposePreContract(target.id, { seasons: 2, salary: 900 })), /does not want to talk/);
const signed = targets.at(-2)?.player;
assert.ok(signed);
assert.match(String(proposePreContract(signed.id, { seasons: 3, salary: 900 })), /Pre-contract signed/);
const formerTeam = signed.teamId;
assert.ok("error" in placeBid(world(), /** @type {any} */ ({ userTeamId: user.id, window: "worlds", worldsField: [], bids: [] }), signed.id, 0, state.career.budgets), "plus à vendre");

step(); // Esports World Cup
assert.ok(!Object.values(players).some((p) => preContractOf(p) && ![own.id, signed.id].includes(p.id)), "les orgs IA attendent le LCQ");
step(); // LCQ
assert.equal(state.teams.length - (outOfWorlds(liveRun().run, state.teams)?.length ?? 0), 20, "20 équipes aux Worlds");
const byAi = Object.values(players).filter((p) => preContractOf(p) && ![own.id, signed.id].includes(p.id));
assert.ok(byAi.length > 0, "des orgs IA signent");
for (const p of byAi) assert.ok(period.outIds.includes(p.teamId) && period.outIds.includes(preContractOf(p)?.teamId ?? ""), "seulement entre équipes éliminées");
assert.equal(runAiPreContracts(world(), state.career, "lcq").length, 0, "une seule passe par étape");

while (!seasonFinished()) step();
const budgetBefore = state.career.budgets[formerTeam];
finishSeason();
assert.ok(budgetBefore != null);
if (players[signed.id] ?? state.players[signed.id]) {
  assert.equal(state.players[signed.id].teamId, user.id, "il a rejoint le club");
  assert.equal(state.players[signed.id].contract.seasonsLeft, 3);
  assert.ok(user.playerIds.includes(signed.id));
  assert.ok(state.career.market.aiTransfers.some((/** @type {any} */ m) => m.playerId === signed.id && m.total === 0 && m.reason === "preContract"));
}
if (state.players[own.id]) assert.equal(state.players[own.id].contract.seasonsLeft, 2, "prolongé en avance");
assert.ok(!Object.values(state.players).some((p) => preContractOf(p)), "accords soldés");
const seen = new Set();
for (const t of state.teams) for (const id of t.playerIds) {
  assert.ok(!seen.has(id) && state.players[id]?.teamId === t.id, `${id} dans une seule équipe`);
  seen.add(id);
}

// Org signataire disparue : l'accord tombe, le joueur reste.
const [a, b] = state.teams.filter((t) => isOrg(t) && t.id !== user.id);
const p = /** @type {any} */ (state.players[a.playerIds[0]]);
p.preContract = { teamId: b.id, salary: 10, seasons: 2 };
b.org = false;
assert.equal(applyPreContracts(world(), state.career).length, 0);
assert.ok(a.playerIds.includes(p.id) && !p.preContract);
console.log("OK : pré-contrats.");
