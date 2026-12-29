// @ts-check
// Académie (Gauthier 03/12/2026) : déménagement payant vers une autre région, salaire pro au prix du marché du club
// pour un jeune formé en académie venu d'une région faible, jeune fort gardé plus cher ou vendu, sortie obligatoire à 80 d'OVR.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { ovrOf, statsForOvr, salaryFor, proSalaryFor } from "../../src/domain/players/players.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import {
  foundAcademy, academyOf, academyRegion, academyMoveCost, moveAcademy, moveRefusal, bidForYoung, promoteFromAcademy,
  academyLeavers, graduateBuyers, keepInAcademy, sellGraduate, resolveGraduates, academyScouting, youngProTargets, signYoungPro,
} from "../../src/domain/academy/academy.js";
import { isGraduate, keepSalaryOf, markJoined, mustLeave, academyContract } from "../../src/domain/academy/academyShared.js";
import { signableProspects } from "../../src/domain/academy/aiAcademies.js";
import { homegrownDemand } from "../../src/domain/academy/homegrownPay.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const userId = "karmine-corp";
state.career = /** @type {any} */ ({
  season: 1, userTeamId: userId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
const user = /** @type {any} */ (state.teams.find((t) => t.id === userId));
assert.equal(user.region, "EU");
let seq = 0;
/** Jeune de l'académie de l'utilisateur, à l'OVR voulu. */
const kidAt = (/** @type {number} */ ovr, region = "SSA", age = 16) => {
  const p = createNormalRegen(Math.random, `x-${++seq}`, region);
  p.age = age;
  p.stats = statsForOvr(Math.random, ovr, age);
  p.potential = Math.max(ovr + 5, 85);
  p.contract = academyContract(ACADEMY.bids[0]);
  markJoined(p, 1, ACADEMY.bids[0]);
  /** @type {any} */ (academyOf()).players.push(p);
  return p;
};

// 1. Déménagement : fondée en Europe, l'académie part en SSA (moitié du prix de fondation de SSA), une fois par saison.
state.career.budgets[userId] = 5000;
assert.deepEqual(foundAcademy(), {});
assert.equal(academyRegion(), "EU");
const cost = academyMoveCost("SSA");
assert.ok(cost > 0 && cost < academyMoveCost("EU"), `SSA moins chère que l'Europe (${cost})`);
assert.match(String(moveRefusal("EU")), /already there/, "déjà en Europe");
const before = state.career.budgets[userId];
assert.deepEqual(moveAcademy("SSA"), {});
assert.equal(academyRegion(), "SSA", "l'académie recrute maintenant en SSA");
assert.equal(state.career.budgets[userId], before - cost, "le déménagement est payé");
assert.match(String(moveAcademy("EU").error), /already moved/, "un seul déménagement par saison");
state.career.season = 2;
state.career.budgets[userId] = academyMoveCost("EU") - 1;
assert.match(String(moveAcademy("EU").error), /costs/, "pas assez d'argent pour revenir");
state.career.budgets[userId] = 5000;
assert.deepEqual(moveAcademy("EU"), {}, "retour dans la région du club la saison suivante");
assert.deepEqual(moveAcademy("SSA").error !== undefined, true);
state.career.season = 3;
assert.deepEqual(moveAcademy("SSA"), {});

// 2. Salaire : un jeune de SSA formé en académie et promu en Europe demande le barème européen.
const pro = kidAt(72);
const plain = { ...pro, academyJoin: undefined };
assert.equal(proSalaryFor(/** @type {any} */ (plain), "EU"), salaryFor(ovrOf(pro), "SSA"), "pro venu de SSA hors académie : barème SSA");
assert.equal(proSalaryFor(pro, "EU"), salaryFor(ovrOf(pro), "EU"), "formé en académie : prix du marché européen");
assert.equal(proSalaryFor(pro, "SSA"), salaryFor(ovrOf(pro), "SSA"), "dans un club de SSA : barème SSA");
const asked = homegrownDemand(pro, user).salary; // prétentions affichées dans l'onglet Académie (homegrownPay.test.js)
assert.deepEqual(promoteFromAcademy(pro.id), {});
assert.equal(state.players[pro.id].contract.salary, asked, "promu : il signe à ses prétentions affichées");

// 3. Sortie à 75 : impossible de signer un jeune déjà à 75, le diplômé est vendu ou promu.
const strong = createNormalRegen(Math.random, "strong", "SSA");
strong.age = 15;
strong.stats = statsForOvr(Math.random, 78, 15);
state.career.prospects.push(strong);
assert.ok(!signableProspects(state.career.prospects, "SSA").some((p) => p.id === strong.id), "les IA ne signent pas un jeune à 75+");
assert.ok(!academyScouting().some((p) => p.id === strong.id), "pas proposé à l'utilisateur");
assert.match(String(bidForYoung(strong.id, ACADEMY.bids[0]).error), /no longer available|Too strong/);

const grad = kidAt(76);
const small = kidAt(60);
assert.ok(isGraduate(grad) && !isGraduate(small));
assert.deepEqual(academyLeavers().map((p) => p.id), [grad.id]);
const buyers = graduateBuyers(grad);
assert.ok(buyers.length > 0, "des clubs veulent l'acheter");
assert.ok(buyers.every((b) => b.teamId !== userId && b.fee > 0));
const buyer = buyers[0];
const userBudget = state.career.budgets[userId];
const buyerBudget = state.career.budgets[buyer.teamId];
const sold = sellGraduate(grad.id, buyer.teamId);
assert.ok(!("error" in sold), String(/** @type {any} */ (sold).error));
assert.equal(state.career.budgets[userId], userBudget + buyer.fee, "l'indemnité revient au club");
assert.equal(state.career.budgets[buyer.teamId], buyerBudget - buyer.fee);
assert.ok(state.teams.find((t) => t.id === buyer.teamId)?.playerIds.includes(grad.id), "il joue chez l'acheteur");
assert.equal(academyOf()?.alumni?.[0]?.kind, "sold");
assert.match(String(sellGraduate(small.id).error), /75|Unknown/, "un jeune sous 75 ne se vend pas depuis l'académie");

// 4. De 75 à 79, il peut rester si on le paie (Gauthier, 28/12/2026) ; la question revient quand il progresse encore.
const kept = kidAt(76);
assert.ok(academyLeavers().includes(kept), "son salaire doit monter : une décision est attendue");
state.career.budgets[userId] = 10;
assert.match(String(keepInAcademy(kept.id).error), /afford/);
state.career.budgets[userId] = 5000;
assert.deepEqual(keepInAcademy(kept.id), {});
assert.equal(kept.contract.salary, keepSalaryOf(kept));
assert.ok(kept.contract.salary >= 40 && !academyLeavers().length, "payé : plus rien à décider");
kept.stats = statsForOvr(Math.random, 79.5, 16);
assert.ok(academyLeavers().includes(kept), "plus fort : nouveau salaire à accepter");
kept.stats = statsForOvr(Math.random, 82, 16);
assert.ok(mustLeave(kept));
assert.match(String(keepInAcademy(kept.id).error), /no longer/, "à 80, il ne peut plus rester");

// Fin du mercato sans décision : à 80 il part (vendu, sinon promu) ; à 77 il est gardé si le club peut payer.
const late = kidAt(77);
const exits = resolveGraduates();
assert.deepEqual(exits.map((e) => e.id).sort(), [kept.id, late.id].sort());
assert.ok(["sold", "promoted"].includes(String(exits.find((e) => e.id === kept.id)?.kind)));
assert.equal(exits.find((e) => e.id === late.id)?.kind, "kept");
assert.ok(academyOf()?.players.some((p) => p.id === late.id) && academyOf()?.players.some((p) => p.id === small.id));

// 5. Jeunes pros d'autres clubs : remplaçant ou réserve, 13-18 ans, sous 75 ; une tentative par fenêtre.
const host = /** @type {any} */ (state.teams.find((t) => t.id !== userId && t.playerIds.length >= 3));
const youngPro = createNormalRegen(Math.random, "ypro", host.region);
youngPro.age = 17;
youngPro.stats = statsForOvr(Math.random, 60, 17);
youngPro.potential = 80;
youngPro.teamId = host.id;
youngPro.contract = { teamId: host.id, salary: 40, seasonsLeft: 2 };
state.players[youngPro.id] = youngPro;
host.playerIds.push(youngPro.id);
const target = youngProTargets().find((x) => x.p.id === youngPro.id);
assert.ok(target, "un jeune remplaçant d'un autre club est proposé");
assert.ok(youngProTargets().every((x) => x.p.age <= ACADEMY.maxAge && ovrOf(x.p) < ACADEMY.graduateOvr));
assert.match(String(signYoungPro(youngPro.id, () => 0.99).error), /prefers to stay/, "il peut refuser");
assert.match(String(signYoungPro(youngPro.id, () => 0).error), /already said no/, "une seule tentative par fenêtre");
state.career.market = /** @type {any} */ ({ window: "midSeason", losses: [] });
const hostBudget = state.career.budgets[host.id];
const fee = /** @type {any} */ (target).fee;
assert.deepEqual(signYoungPro(youngPro.id, () => 0), { signed: true }, "nouvelle fenêtre : il accepte");
assert.ok(academyOf()?.players.some((p) => p.id === youngPro.id) && !host.playerIds.includes(youngPro.id) && !state.players[youngPro.id]);
assert.equal(state.career.budgets[host.id], hostBudget + fee, "son club touche l'indemnité");
assert.deepEqual(state.career.market.losses, [host.id], "son club cherchera un remplaçant");

console.log("academyExits OK");
