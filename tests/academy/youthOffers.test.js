// @ts-check
// Gros chèques pour un jeune d'académie, dans les deux sens (Gauthier, 28/12/2026). Lancer : node tests/academy/youthOffers.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { statsForOvr } from "../../src/domain/players/players.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import {
  academyOf, acceptYouthOffer, bidForAcademyKid, drawYouthOffer, foundAcademy, pendingYouthOffer, raiseYouthOffer, refuseYouthOffer, youthBidRefusal, youthBidsFor,
} from "../../src/domain/academy/academy.js";
import { academyContract, markJoined } from "../../src/domain/academy/academyShared.js";
import { crackPrice } from "../../src/domain/academy/youthOffers.js";
import { youngChoiceHTML } from "../../src/ui/academy/youngExitModal.js";
import { allAcademiesHTML } from "../../src/ui/academy/allAcademiesModal.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const userId = "karmine-corp", richId = "team-falcons";
assert.ok(state.teams.some((t) => t.id === richId));
state.career = /** @type {any} */ ({
  season: 2, userTeamId: userId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 900])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {}, market: null, seasonGrowth: 0.4,
});
const { career } = state;
const open = () => (career.market = /** @type {any} */ ({ window: "postWorlds", season: 2, phase: 2, candidates: [], offers: [] }));
open();
snapshotWorld(career);
assert.deepEqual(foundAcademy(), {});
let seq = 0;
const kid = (/** @type {number} */ potential, age = 15, ovr = 60) => {
  const p = /** @type {any} */ (createNormalRegen(Math.random, `yo-${++seq}`, "EU"));
  Object.assign(p, { age, stats: statsForOvr(Math.random, ovr, age), potential, contract: academyContract(10) });
  markJoined(p, 2, 10);
  return p;
};
const mine = /** @type {any} */ (academyOf());
const theirs = /** @type {any} */ ({ founded: 1, region: "MENA", players: [], coach: null });
career.aiAcademies = { [richId]: theirs };
const always = () => 0, never = () => 0.999;

// 1. Pas d'offre : jeune trop petit, potentiel trop bas, déjà diplômé, acheteur sans argent ou sans place, ou pas de chance.
career.budgets[richId] = 6000;
mine.players = [kid(95, 12), kid(84), kid(95, 17, 77)];
drawYouthOffer(always);
assert.equal(pendingYouthOffer(), null);
const star = kid(93);
mine.players = [star];
drawYouthOffer(never);
assert.equal(pendingYouthOffer(), null);
career.budgets[richId] = 500;
drawYouthOffer(always);
assert.equal(pendingYouthOffer(), null, "pas assez riche");
career.budgets[richId] = 6000;
theirs.players = Array.from({ length: ACADEMY.ai.maxPlayers }, () => kid(70));
drawYouthOffer(always);
assert.equal(pendingYouthOffer(), null, "académie pleine");
theirs.players = [];

// 2. Une offre entre 1,5 et 3 fois son prix ; on demande plus une seule fois ; refusée, elle ne revient pas.
drawYouthOffer(always);
const offer = /** @type {any} */ (pendingYouthOffer());
assert.equal(offer.fee, Math.round(crackPrice(star) * 1.5));
assert.ok(youngChoiceHTML(star, true).includes('value="offerMore"'));
assert.deepEqual(raiseYouthOffer(always), {});
assert.equal(pendingYouthOffer()?.fee, Math.round(offer.fee * ACADEMY.youthOffers.raise));
assert.ok("error" in raiseYouthOffer(always) && !youngChoiceHTML(star, true).includes('value="offerMore"'));
assert.ok(!/undefined|NaN|\{\w+\}/.test(youngChoiceHTML(star, true)));
refuseYouthOffer();
assert.equal(pendingYouthOffer(), null);
assert.ok("error" in acceptYouthOffer() && mine.players.includes(star));

// 3. Acceptée : il change d'académie, l'argent suit, son départ est noté.
open();
drawYouthOffer(always);
const total = career.budgets[userId] + career.budgets[richId], fee = /** @type {any} */ (pendingYouthOffer()).fee, before = career.budgets[userId];
assert.deepEqual(acceptYouthOffer(), {});
assert.equal(career.budgets[userId], before + fee);
assert.equal(career.budgets[userId] + career.budgets[richId], total);
assert.ok(!mine.players.includes(star) && theirs.players.includes(star));
assert.ok(mine.alumni.some((/** @type {any} */ a) => a.id === star.id));
assert.equal(star.academyJoin.season, 2);

// 4. Dans l'autre sens : une offre par mercato, le club peut dire non, et la chance dépend de sa caisse.
open();
assert.equal(youthBidRefusal(), null);
career.budgets[userId] = 5000;
const [low, , high] = youthBidsFor(star, richId);
assert.ok(high.fee > low.fee && high.chance > low.chance);
career.budgets[richId] = 100;
assert.ok(youthBidsFor(star, richId)[0].chance > low.chance, "un club sans argent vend plus facilement");
assert.deepEqual(youthBidsFor(kid(80), richId), []);
assert.ok(allAcademiesHTML("potential").includes(`data-academy-ask="${star.id}"`));
assert.deepEqual(bidForAcademyKid(star.id, 0, never), { signed: false });
assert.ok("error" in bidForAcademyKid(star.id, 2, always), "une seule offre par mercato");
assert.ok(theirs.players.includes(star) && career.budgets[userId] === 5000);
open();
assert.deepEqual(bidForAcademyKid(star.id, 2, always), { signed: true });
assert.ok(mine.players.includes(star) && !theirs.players.includes(star));
assert.equal(career.budgets[userId], 5000 - high.fee);
assert.equal(career.budgets[richId], 100 + high.fee);
console.log("Gros chèques pour les jeunes d'académie : OK");
