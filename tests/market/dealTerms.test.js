// @ts-check
// Recruteurs, joueurs suivis, montages d'offre, clauses, essais et dernier jour. Lancer : node tests/market/dealTerms.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { DEALS, SCOUTING, DEADLINE, TRIAL } from "../../src/domain/rules/dealRules.js";
import { startCareer, bidForPlayer, proposeContract, watchPlayer, observePlayer, trialPlayer, nextDeadlineHour, refuseTransfer } from "../../src/app/career.js";
import { officeOf } from "../../src/domain/clubs/clubOffice.js";
import { ovrOf, isOrg } from "../../src/domain/players/players.js";
import { knownPotential, watchNews, drawRumours } from "../../src/domain/market/scouting.js";
import {
  askingWith, offerValue, upfront, swapValue, paySellOn, settleDues, duesTotal, projectBudget, askingPrice, contractDemand, clauseAmount, generateOffers, refuseOffer, acceptOffer,
} from "../../src/domain/market/transfers.js";

// 1. Règles pures.
assert.equal(askingWith(100, { split: true }), 110);
assert.equal(askingWith(100, { sellOn: true }), 90);
assert.equal(upfront(101, { split: true }), 51);
assert.equal(offerValue(50, { bonus: 40 }, undefined), 70);
assert.equal(projectBudget({ budget: 100, revenue: 200, payroll: 150, academy: 10, office: -20, dues: 5 }, { upfront: 40, salary: 30 }), 45);
const money = { a: 100, b: 0, c: 0 };
const sold = /** @type {any} */ ({ id: "p", sellOn: { teamId: "c", share: 0.2 } });
assert.equal(paySellOn(sold, 50, "a", money), 10);
assert.deepEqual([money.a, money.c, sold.sellOn], [90, 10, undefined]);

// 2. Carrière.
const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const user = /** @type {any} */ (state.teams.find((t) => t.id === "team-vitality"));
state.career = /** @type {any} */ ({ season: 1, userTeamId: user.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 5000])), worlds: {}, history: [], seenSeason: true, prospects: [], retired: {} });
const career = state.career;
startCareer();
const world = () => /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: career.prospects, retired: career.retired, coachPool: career.coachPool });
const others = () => state.teams.filter((t) => t.id !== user.id && isOrg(t)).flatMap((t) => t.playerIds.map((id) => /** @type {any} */ (state.players[id])));

// Potentiel : exact pour les siens, fourchette qui contient la vraie valeur pour les autres, plus étroite après observation.
for (const id of user.playerIds) assert.ok(knownPotential(career, state.players[id]).exact);
const young = others().filter((p) => p.age <= 18 && !knownPotential(career, p, "EU").exact);
assert.ok(young.length > 5);
for (const p of others()) {
  const r = knownPotential(career, p, "EU");
  assert.ok(r.lo <= Math.round(p.potential) && r.hi >= Math.round(p.potential), `${p.name} : ${JSON.stringify(r)} contient ${p.potential}`);
  assert.deepEqual(knownPotential(career, p, "EU"), r, "stable");
}
const width = (/** @type {any} */ p) => knownPotential(career, p, "EU").hi - knownPotential(career, p, "EU").lo;
const seen = young.sort((a, b) => width(b) - width(a))[0];
officeOf(career).staff = []; // un grand club en a un d'office
assert.ok(observePlayer(seen.id), "il faut un recruteur");
const wide = width(seen);
officeOf(career).staff.push("scout");
assert.equal(observePlayer(seen.id), null);
assert.ok(width(seen) < wide);
career.settings = { difficulty: "easy" };
assert.ok(knownPotential(career, young[1], "EU").exact);
delete career.settings;

// Joueurs suivis.
watchPlayer(seen.id);
assert.equal(watchNews(career, (id) => state.players[id])[0].fresh.length, 0);
seen.wantsOut = true;
assert.deepEqual(watchNews(career, (id) => state.players[id], true)[0].fresh, ["wantsOut"]);
assert.equal(watchNews(career, (id) => state.players[id])[0].fresh.length, 0, "lu");
watchPlayer(seen.id);
assert.equal(career.watchlist.length, 0);

// Montage : échange + deux fois + pourcentage à la revente. L'argent et les joueurs vont au bon endroit.
const target = others().filter((p) => p.contract.seasonsLeft >= 2 && ovrOf(p) < 82).sort((a, b) => ovrOf(b) - ovrOf(a))[0];
const seller = /** @type {any} */ (state.teams.find((t) => t.id === target.teamId));
const swapId = user.playerIds.at(-1);
state.players[swapId].contract.seasonsLeft = 2;
const price = askingPrice(world(), target, career.market, career.budgets);
const deal = { split: true, sellOn: true, bonus: 0, swapId };
const fee = Math.max(0, askingWith(price.fee, deal) - swapValue(state.players[swapId]));
const cash = career.budgets[user.id];
assert.match(String(bidForPlayer(target.id, { fee, deal })), /Deal agreed/);
const bid = career.market.bids.at(-1);
assert.match(String(proposeContract(bid.id, { seasons: 2, salary: 900, clause: true })), /Contract signed/);
const now = upfront(fee + price.salaryLeft, deal);
assert.equal(career.budgets[user.id], cash - now);
assert.equal(duesTotal(career), fee + price.salaryLeft - now);
assert.ok(seller.playerIds.includes(swapId) && !user.playerIds.includes(swapId) && state.players[swapId].teamId === seller.id);
const bought = /** @type {any} */ (state.players[target.id]);
assert.ok(bought.teamId === user.id && bought.contract.clause && bought.sellOn.teamId === seller.id);
const sellerCash = career.budgets[seller.id];
settleDues(career, true);
assert.equal(career.budgets[seller.id], sellerCash + fee + price.salaryLeft - now);
assert.equal(duesTotal(career), 0);
career.dues = [{ toTeamId: seller.id, amount: 30, season: 1, kind: "bonus", name: "x" }];
assert.equal(settleDues(career, false), 0, "prime perdue sans les Worlds");
assert.ok(bidForPlayer("nobody", { fee: 0, deal: { swapId: "nobody" } }));

// Clause de départ : salaire réduit, offre impossible à refuser, part de la revente versée.
const terms = { seasons: 2, salary: 0 };
assert.ok(contractDemand(world(), others()[0], user, { ...terms, clause: true }) < contractDemand(world(), others()[0], user, terms));
const offers = generateOffers(world(), { window: "midSeason", season: 1, userTeamId: user.id, budgets: career.budgets }, () => 0.001);
const paid = offers.find((o) => o.clause && o.playerId === bought.id);
if (paid) {
  assert.equal(paid.total, clauseAmount(bought));
  career.market.offers = [paid];
  assert.ok(refuseOffer(career.market, paid.id, career.budgets));
  const before = career.budgets[user.id];
  acceptOffer(world(), career.market, paid.id, career.budgets);
  assert.equal(career.budgets[user.id], before + paid.total - Math.round(paid.fee * DEALS.sellOn.share));
}

// Essai d'un joueur libre.
const free = { ...structuredClone(others()[3]), id: "free-1", teamId: null, contract: { teamId: null, salary: 0, seasonsLeft: 0 }, proYears: 0, age: 16, potential: 95 };
career.prospects.push(free);
const trial = /** @type {any} */ (trialPlayer("free-1"));
assert.ok(trial.note >= 3 && trial.note <= 9.5 && knownPotential(career, free, "EU").exact);
assert.ok("error" in trialPlayer("free-1") && "error" in trialPlayer(others()[0].id));
assert.equal(career.office.ledger.scouting, -TRIAL.cost);

// Dernier jour : six heures, bonnes affaires d'une heure, offres qui tombent.
career.market.window = "midSeason";
career.currentRun = { view: { kind: "window" } };
career.market.offers = [];
let bargains = 0;
for (let i = 0; i < DEADLINE.hours.length; i++) {
  assert.equal(nextDeadlineHour(), null);
  const { bargain } = career.market.deadline;
  if (bargain) {
    bargains++;
    const p = state.players[bargain.playerId];
    assert.ok(askingPrice(world(), p, career.market, career.budgets).fee < askingPrice(world(), p, null, career.budgets).fee || askingPrice(world(), p, null, career.budgets).fee === 0);
  }
  assert.ok(career.market.offers.filter((/** @type {any} */ o) => o.status === "pending").length <= 1, "une offre ne tient qu'une heure");
}
nextDeadlineHour();
assert.ok(career.market.offers.every((/** @type {any} */ o) => o.status !== "pending") && career.market.deadline.bargain === null);
assert.ok(career.market.deadline.news.length >= bargains);
for (const o of career.market.offers) refuseTransfer(o.id);
assert.ok(drawRumours(world()).every((r) => r.params.player && r.params.club));
assert.ok(SCOUTING.reportsPerEvent > 0);
console.log("OK : montages et recruteurs.");
