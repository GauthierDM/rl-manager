// @ts-check
// Prétentions salariales d'un joueur formé au club (Gauthier 04/12/2026) : alignées sur les finances du club,
// très hautes pour l'ambitieux financier, plus basses pour le fidèle ; même tirage de mentalité avant et après la promotion.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { statsForOvr, salaryFor, ovrOf, isOrg } from "../../src/domain/players/players.js";
import { HOMEGROWN_PAY } from "../../src/domain/rules/economy.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { markJoined } from "../../src/domain/academy/academyShared.js";
import { homegrownDemand, homegrownBaseSalary, wealthFactor, isHomegrownAt } from "../../src/domain/academy/homegrownPay.js";
import { homegrownTraitOf, markFirstClub, academyLoyalRoll, traitOf } from "../../src/domain/players/personality.js";
import { clubRevenue } from "../../src/domain/clubs/clubs.js";
import { PERSONALITY } from "../../src/domain/rules/playerRules.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
state.career = /** @type {any} */ ({
  season: 1, userTeamId: "gentle-mates", budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
const rich = /** @type {any} */ (state.teams.find((t) => t.id === "gentle-mates"));
const poor = /** @type {any} */ (state.teams.filter((t) => t.region === "SSA" && isOrg(t)).sort((a, b) => clubRevenue(a) - clubRevenue(b))[0]);
assert.ok(poor, "une org de SSA");

let seq = 0;
/** Joueur de 91 d'OVR formé dans l'académie de `team`, avec la mentalité voulue. */
const homegrown = (/** @type {any} */ team, /** @type {string} */ trait) => {
  const p = /** @type {any} */ (createNormalRegen(Math.random, `hg-${++seq}`, "SSA"));
  p.age = 17;
  p.stats = statsForOvr(Math.random, 91, 17);
  markJoined(p, 1, 10);
  p.homeClubId = team.id;
  p.trait = trait;
  return p;
};
const market = (/** @type {any} */ p) => salaryFor(ovrOf(p), HOMEGROWN_PAY.marketRegion);

// 1. Courbe des finances : bornée, croissante.
const curve = HOMEGROWN_PAY.wealthCurve;
assert.equal(wealthFactor(0), curve[0].factor);
assert.equal(wealthFactor(1e6), curve.at(-1)?.factor);
assert.ok(wealthFactor(150) > wealthFactor(100) && wealthFactor(600) > wealthFactor(300), "plus riche, plus cher");

// 2. Mentalité : l'ambitieux financier demande bien plus que le fidèle, dans un club pauvre comme dans un riche.
for (const team of [poor, rich]) {
  const money = homegrownDemand(homegrown(team, "money"), team).salary;
  const balanced = homegrownDemand(homegrown(team, "balanced"), team).salary;
  const loyal = homegrownDemand(homegrown(team, "loyal"), team).salary;
  assert.ok(money > balanced && balanced > loyal, `${team.id} : ${money} > ${balanced} > ${loyal}`);
}

// 3. Club pauvre de SSA : l'équilibré s'aligne sur ses finances, l'ambitieux financier exige plus que le prix du marché.
const poorMoney = homegrown(poor, "money");
assert.ok(homegrownDemand(poorMoney, poor).salary > market(poorMoney), "money-driven : au-dessus du prix du marché");
const poorBalanced = homegrown(poor, "balanced");
assert.ok(homegrownDemand(poorBalanced, poor).salary < market(poorBalanced), "équilibré : aligné sur un petit budget");
assert.ok(homegrownDemand(poorBalanced, poor).salary >= salaryFor(ovrOf(poorBalanced), "SSA"), "jamais sous le barème de sa région");

// 4. Club riche : l'équilibré demande plus que dans un club pauvre ; le fidèle accepte moins que le prix du marché aligné.
const richBalanced = homegrown(rich, "balanced");
assert.ok(homegrownBaseSalary(richBalanced, rich) > homegrownBaseSalary(poorBalanced, poor), "finances du club");
assert.ok(homegrownDemand(homegrown(rich, "loyal"), rich).salary < homegrownBaseSalary(richBalanced, rich), "le fidèle accepte moins");

// 5. Formé ailleurs : pas concerné. Mentalité affichée avant la promotion = celle d'après.
const other = homegrown(poor, "balanced");
assert.ok(!isHomegrownAt(other, rich) && isHomegrownAt(other, poor));
for (let i = 0; i < 20; i++) {
  const kid = /** @type {any} */ (createNormalRegen(Math.random, `kid-${i}`, "EU"));
  const shown = homegrownTraitOf(kid);
  markFirstClub(kid, rich.id, () => academyLoyalRoll(kid), PERSONALITY.academyLoyalChance, true);
  assert.equal(traitOf(kid), shown, "même mentalité avant et après la promotion");
}

console.log("homegrownPay OK");
