// @ts-check
// Corrections du mercato (23/12/2026) : offres devenues impossibles, prix de revente, offres de tous les pays,
// et équilibre à long terme (réserves, usure des champions). Lancer : node tests/market/marketFixes.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { acceptOffer, generateOffers, pendingRenewals } from "../../src/domain/market/transfers.js";
import { releasePlayer } from "../../src/domain/market/userBids.js";
import { loanOut } from "../../src/domain/market/squadRoles.js";
import { loanHosts } from "../../src/domain/market/transfers.js";
import { lineupIds } from "../../src/domain/clubs/lineup.js";
import { ovrOf, proSalaryFor, isOrg } from "../../src/domain/players/players.js";
import { recentWorldTitles, titleSalaryFactor, newChallengeChance, wearChampions, reinvested } from "../../src/domain/clubs/dynasty.js";
import { RESERVES, DYNASTY } from "../../src/domain/rules/economy.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
/** Monde neuf, avec un mercato d'après-Worlds sans offre. */
function fresh() {
  buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
  const user = /** @type {any} */ (state.teams.find((t) => t.id === "karmine-corp"));
  const budgets = Object.fromEntries(state.teams.map((t) => [t.id, 5000]));
  state.career = /** @type {any} */ ({ season: 2, userTeamId: user.id, budgets, worlds: {}, history: [], prospects: [], retired: {}, clubs: {}, coachPool: [] });
  snapshotWorld(state.career);
  const world = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] });
  const market = /** @type {any} */ ({ window: "postWorlds", season: 2, userTeamId: user.id, offers: [], candidates: [], seq: 0, bids: [], coachCandidates: [], released: [], renewals: [], loanOffers: [] });
  return { user, budgets, world, market, star: state.players[lineupIds(user, state.players)[0]] };
}
const offerOf = (/** @type {any} */ p, toTeamId = "team-vitality") => ({ id: "o1", playerId: p.id, toTeamId, fee: 500, salaryLeft: 100, total: 600, status: "pending" });
const total = (/** @type {Record<string, number>} */ b) => Object.values(b).reduce((s, x) => s + x, 0);

// Joueur libéré : son offre et son renouvellement tombent, plus rien à encaisser.
{
  const { world, market, budgets, star } = fresh();
  market.offers = [offerOf(star)];
  market.renewals = [{ playerId: star.id, status: "pending" }];
  assert.equal(releasePlayer(world, market, star.id, budgets), null);
  assert.equal(market.offers[0].status, "refused");
  assert.equal(pendingRenewals(market).length, 0);
  // Ancienne sauvegarde où l'offre serait restée ouverte : refusée sans rien payer.
  market.offers = [offerOf(star)];
  const before = total(budgets);
  assert.ok(acceptOffer(world, market, "o1", budgets)?.error);
  assert.equal(total(budgets), before);
}
// Joueur prêté : son offre de transfert tombe aussi.
{
  const { world, market, budgets, user } = fresh();
  const p = structuredClone(state.players[user.playerIds[0]]);
  Object.assign(p, { id: "reserve", name: "Reserve" });
  state.players[p.id] = p;
  user.playerIds.push(p.id);
  p.contract = { ...p.contract, seasonsLeft: 2, role: "reserve" };
  market.offers = [offerOf(p)];
  const host = loanHosts(world, market, p, budgets)[0];
  assert.ok(host, "un club d'accueil");
  assert.equal(loanOut(world, market, p.id, host.id, budgets), null);
  assert.equal(market.offers[0].status, "refused");
}
// Acheteur ruiné entre-temps : l'offre tombe, son budget ne passe pas sous zéro.
{
  const { world, market, budgets, star, user } = fresh();
  market.offers = [offerOf(star)];
  budgets["team-vitality"] = 10;
  assert.ok(acceptOffer(world, market, "o1", budgets)?.error);
  assert.equal(budgets["team-vitality"], 10);
  assert.ok(user.playerIds.includes(star.id));
}
// Salaire gonflé : remboursé au plus au prix du marché.
{
  const { world, budgets, star, user } = fresh();
  star.contract = { ...star.contract, salary: 9000, seasonsLeft: 2 };
  for (const t of world.teams) budgets[t.id] = 1e6;
  /** @type {any} */ (star).transferListed = true;
  let offer;
  for (let i = 0; i < 200 && !offer; i++) offer = generateOffers(world, /** @type {any} */ ({ userTeamId: user.id, budgets, season: 2, window: "postWorlds" }), Math.random).find((o) => o.playerId === star.id);
  assert.ok(offer, "une offre");
  assert.equal(offer.salaryLeft, 2 * proSalaryFor(star, user.region));
}
// Offres de tous les pays, avec une préférence pour la région ; à l'étranger, au moins le barème du club.
{
  const { world, market, budgets, user } = fresh();
  const regions = new Map();
  let abroad;
  for (let i = 0; i < 400; i++) {
    for (const o of generateOffers(world, /** @type {any} */ ({ userTeamId: user.id, budgets, season: 2, window: "postWorlds" }), Math.random)) {
      const buyer = /** @type {any} */ (world.teams.find((/** @type {any} */ t) => t.id === o.toTeamId));
      assert.ok(isOrg(buyer) && buyer.id !== user.id);
      regions.set(buyer.region, (regions.get(buyer.region) ?? 0) + 1);
      if (buyer.region !== user.region) abroad = { offer: o, buyer };
    }
  }
  console.log("Offres reçues par région d'acheteur :", Object.fromEntries(regions));
  assert.ok(regions.size >= 5, "des acheteurs de presque toutes les régions");
  assert.equal([...regions].sort((a, b) => b[1] - a[1])[0][0], user.region, "la région du club reste la première");
  assert.ok(abroad);
  const p = state.players[abroad.offer.playerId];
  market.offers = [abroad.offer];
  assert.equal(acceptOffer(world, market, abroad.offer.id, budgets), null);
  assert.ok(abroad.buyer.playerIds.includes(p.id) && p.contract.salary >= proSalaryFor(p, null));
}
// Réserves et usure des champions.
{
  const { world, user } = fresh();
  assert.equal(reinvested(RESERVES.above), 0);
  assert.equal(reinvested(-300), 0);
  assert.equal(reinvested(RESERVES.above + 1000), 1000 * RESERVES.share);
  const history = [{ champion: "team-vitality" }, { champion: user.id }, { champion: "team-vitality" }];
  assert.equal(recentWorldTitles(history, "team-vitality"), 2);
  assert.ok(titleSalaryFactor(2) > titleSalaryFactor(1) && titleSalaryFactor(9) === 1 + DYNASTY.maxRenewalRaise);
  const vit = /** @type {any} */ (world.teams.find((/** @type {any} */ t) => t.id === "team-vitality"));
  const p = state.players[lineupIds(vit, state.players)[0]];
  assert.equal(newChallengeChance(p, 0), 0);
  const [salary, ovr] = [p.contract.salary, ovrOf(p)];
  wearChampions(world, history, user.id, () => 0);
  assert.ok(p.contract.salary > salary && ovrOf(p) === ovr, "augmenté, mais aussi fort");
}
console.log("OK : corrections du mercato.");
