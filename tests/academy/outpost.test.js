// @ts-check
// Antenne, la deuxième académie de l'utilisateur (Gauthier, 28/12/2026). Lancer : node tests/academy/outpost.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { restoreWorld, snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { statsForOvr } from "../../src/domain/players/players.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { REGIONS } from "../../src/domain/rules/constants.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import {
  academyCost, academyKindOf, academyOf, academyRoom, academyTeamId, allAcademiesCost, closeAcademy, closingRefusal, everyLeaver, foundAcademy, graduateBuyers, inAcademy,
  loanKid, loanedKids, openOutpost, outpostRefusal, outpostRegions, promoteFromAcademy, prospectList, releaseFromAcademy, youngProTargets, youthLoanHosts,
} from "../../src/domain/academy/academy.js";
import { academyContract, markJoined } from "../../src/domain/academy/academyShared.js";
import { newCircuit, playCircuitStep } from "../../src/domain/academy/academyCircuit.js";
import { finishAcademySeason, academyOffseason } from "../../src/domain/academy/academySeason.js";
import { liveWorld, teamName } from "../../src/domain/academy/academyCore.js";
import { returnAllLoans } from "../../src/domain/market/loans.js";
import { academyRecordsOf } from "../../src/domain/academy/academyRecap.js";
import { seededRng } from "../../src/shared/random.js";
import { youngChoiceHTML } from "../../src/ui/academy/youngExitModal.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const userId = "karmine-corp", rng = seededRng(9);
state.career = /** @type {any} */ ({
  season: 2, userTeamId: userId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 5000])),
  worlds: {}, history: [], seenSeason: true, prospects: [], coachPool: [], retired: {}, market: { window: "postWorlds", season: 2, phase: 2, offers: [], candidates: [] }, seasonGrowth: 0.4,
});
const career = /** @type {any} */ (state.career);
snapshotWorld(career);
const out = (/** @type {() => any} */ fn) => inAcademy("outpost", fn);

// 1. Il faut une académie de 3 saisons, de l'argent, et une région à développer hors de la sienne.
assert.match(String(outpostRefusal()), /Found the academy/);
assert.deepEqual(foundAcademy(), {});
assert.match(String(outpostRefusal()), /3 seasons/);
career.season = 5;
const regions = outpostRegions();
assert.ok(regions.length && regions.length <= 3 && !regions.includes("EU"));
career.budgets[userId] = 900;
assert.match(String(outpostRefusal()), /1000K/);
career.budgets[userId] = 5000;
assert.ok("error" in openOutpost(/** @type {string} */ (REGIONS.find((r) => !regions.includes(r)))));
const region = regions[0];
assert.deepEqual(openOutpost(region), {});
assert.equal(career.budgets[userId], 4000);
assert.ok("error" in openOutpost(regions.at(-1) ?? ""), "une seule");

// 2. Contexte : chaque règle travaille sur son académie ; 3 places, plein tarif.
assert.ok(academyOf() === career.academy && out(academyOf) === career.outpost && academyOf() === career.academy);
assert.equal(out(academyRoom), 3);
assert.equal(out(academyCost), 200);
assert.equal(allAcademiesCost(), academyCost() + 200);
let seq = 0;
const kid = (/** @type {"main" | "outpost"} */ kind, /** @type {number} */ ovr, age = 16, from = region) => {
  const p = /** @type {any} */ (createNormalRegen(rng, `op-${++seq}`, from));
  Object.assign(p, { age, stats: statsForOvr(rng, ovr, age), potential: 90, contract: academyContract(15) });
  markJoined(p, 5, 15);
  inAcademy(kind, academyOf)?.players.push(p);
  return p;
};
for (const r of [region, "EU"]) career.prospects.push(...[11, 12].map((age, i) => Object.assign(createNormalRegen(rng, `pr-${r}-${i}`, r), { age })));
assert.ok(out(prospectList).length && out(prospectList).every((/** @type {any} */ p) => p.region === region));
assert.ok(out(youngProTargets).every((/** @type {any} */ x) => x.p.region === region));

// 3. Départs : signé au club ou prêté dans sa région, jamais vendu ; le jeune prêté revient à l'antenne.
const strong = kid("outpost", 79);
assert.equal(academyKindOf(strong.id), "outpost");
assert.ok(everyLeaver().includes(strong), "la fin du mercato attend aussi les jeunes de l'antenne");
assert.deepEqual(out(() => graduateBuyers(strong)), []);
assert.ok(!youngChoiceHTML(strong, true).includes('value="sell"') && youngChoiceHTML(strong, true).includes('value="promote"'));
const hosts = out(() => youthLoanHosts(strong));
assert.ok(hosts.length && hosts.every((/** @type {any} */ h) => h.region === region));
assert.deepEqual(out(() => loanKid(strong.id, hosts[0].teamId)), {});
assert.deepEqual([loanedKids().length, out(loanedKids).length, out(academyRoom)], [0, 1, 3], "un jeune prêté libère sa place : il en faut 3 pour jouer");
returnAllLoans(/** @type {any} */ (liveWorld()));
assert.ok(career.outpost.players.some((/** @type {any} */ p) => p.id === strong.id) && !career.academy.players.length);
const [back] = career.outpost.players;
assert.deepEqual(out(() => promoteFromAcademy(back.id)), {});
assert.ok(state.teams.find((t) => t.id === userId)?.playerIds.includes(back.id));

// 4. Même zone : une seule des deux va au Major, et la suivante prend la place.
const squad = (/** @type {string} */ id, ovr = 60) => ({ id, name: id, region: "EU", coach: null, players: [0, 1, 2].map((i) => Object.assign(createNormalRegen(rng, `${id}-${i}`, "EU"), { age: 16, stats: statsForOvr(rng, ovr, 16) })) });
for (let i = 0; i < 5; i++) {
  const circuit = newCircuit(1), squads = [squad("a", 72), squad("a+", 72), squad("b"), squad("c")];
  const play = (/** @type {string} */ id, /** @type {string} */ kind) => playCircuitStep(circuit, { id, kind, split: 1, title: id }, /** @type {any} */ (squads), rng, { mine: ["a", "a+"] });
  play("o1", "open"); play("o2", "open");
  const [major] = play("m1", "major");
  assert.equal(major.ranking.length, 8);
  assert.equal(major.ranking.filter((/** @type {string} */ id) => id === "a" || id === "a+").length, 1);
}

// 5. Une saison entière : ses propres points et son propre palmarès, puis sauvegarde et rechargement.
for (let i = 0; i < 3; i++) { kid("main", 62, 15, "EU"); kid("outpost", 60, 15); }
finishAcademySeason(rng);
const outId = out(academyTeamId);
assert.ok(outId !== userId && career.academyCircuit.points[outId] >= 0);
assert.equal(teamName(outId), `${teamName(userId)} ${region}`);
assert.ok(academyRecordsOf(career)[outId].seasons?.length && academyRecordsOf(career)[userId].seasons?.length);
const before = career.outpost.players.map((/** @type {any} */ p) => p.academyLog.length);
academyOffseason(liveWorld(), () => 0, rng);
assert.ok(before.every((/** @type {number} */ n) => n > 0));
snapshotWorld(career);
state.career = JSON.parse(JSON.stringify(career));
restoreWorld(state.career);
assert.equal(/** @type {any} */ (state.career).outpost.players.length, 3);
assert.equal(out(academyOf)?.region, region);

// 6. Fermeture : l'antenne d'abord ; ses anciens et ses titres restent.
assert.match(String(closingRefusal()), /second academy/);
const kept = /** @type {any} */ (state.career);
const [gone] = kept.outpost.players;
out(() => releaseFromAcademy(gone.id));
assert.deepEqual(out(() => closeAcademy()), {});
assert.ok(!kept.outpost && kept.academy.alumni.some((/** @type {any} */ a) => a.id === gone.id));
assert.equal(teamName(outId), `${teamName(userId)} ${region}`, "son palmarès garde son nom");
assert.equal(closingRefusal(), null);
console.log("Antenne : OK");
