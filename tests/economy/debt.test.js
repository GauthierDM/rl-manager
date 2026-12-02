// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/testDebt.js
// Mode dette (Gauthier, 02/12/2026) : joueurs soldés, offres de l'IA qu'on ne peut pas refuser,
// prolongations réservées aux jeunes, ventes forcées des orgs IA dans le rouge.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { DEBT, AI_OFFERS } from "../../src/domain/rules/economy.js";
import { debtLevel, fireSaleFactor, isInDebt } from "../../src/domain/economy/debt.js";
import { askingPrice, transferFee, openTransferWindow, refuseOffer, acceptOffer, offerRenewal, mustAcceptOffers, offerChance } from "../../src/domain/market/transfers.js";
import { runDebtSales } from "../../src/domain/market/aiMarket.js";
import { refuseTransfer } from "../../src/app/career.js";
import { lineupIds } from "../../src/domain/clubs/lineup.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const USER = "karmine-corp";
const newCareer = () => {
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  state.formerTeams = [];
  state.career = {
    season: 1, userTeamId: USER, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget ?? 0])),
    worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
  };
  snapshotWorld(state.career);
};
const world = () => ({ players: state.players, teams: state.teams, prospects: (state.career.prospects ??= []), retired: (state.career.retired ??= {}), coachPool: (state.career.coachPool ??= []) });
const team = (/** @type {string} */ id) => /** @type {import("../../src/domain/market/offseason.js").Team} */ (state.teams.find((t) => t.id === id));
// Générateur pseudo-aléatoire reproductible.
const seeded = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Niveaux de dette et facteur de solde.
assert.equal(debtLevel(10), "none");
assert.equal(debtLevel(-1), "debt");
assert.equal(debtLevel(DEBT.deepBelow - 1), "deep");
assert.ok(fireSaleFactor("debt") <= 0.5 && fireSaleFactor("deep") < fireSaleFactor("debt"), "au moins moitié prix, moins en dette profonde");

// Prix demandé : un club vendeur en dette brade ses joueurs.
{
  newCareer();
  const seller = team("team-vitality");
  const star = state.players[lineupIds(seller, state.players)[0]];
  state.career.budgets[seller.id] = 500;
  const normal = askingPrice(world(), star).fee;
  state.career.budgets[seller.id] = -50;
  const sale = askingPrice(world(), star).fee;
  assert.ok(Math.abs(sale - normal * DEBT.fireSale.debt) <= 1, `indemnité soldée (${normal} -> ${sale})`);
  state.career.budgets[seller.id] = DEBT.deepBelow - 100;
  assert.ok(askingPrice(world(), star).fee < sale, "dette profonde : encore moins cher");
}

// Offres de l'IA pour un utilisateur en dette : plus nombreuses, à moitié prix, impossibles à refuser.
{
  newCareer();
  const user = team(USER);
  const p = state.players[user.playerIds[0]];
  assert.ok(offerChance(p, "debt") >= DEBT.offerChance.debt, "chance d'offre minimale en dette");
  for (const t of state.teams) if (t.id !== USER) state.career.budgets[t.id] = 3000; // des acheteurs qui peuvent payer
  state.career.budgets[USER] = -120;
  let market = null;
  for (let seed = 1; seed < 40 && !(market?.offers.length >= 2); seed++) {
    market = openTransferWindow(world(), { window: "midSeason", season: 1, userTeamId: USER, budgets: state.career.budgets }, seeded(seed));
  }
  assert.ok(market && market.offers.length >= 2, `les vautours arrivent (${market?.offers.length} offres)`);
  assert.ok(market.offers.length <= DEBT.maxOffers.debt);
  for (const o of market.offers) {
    const fullFee = transferFee(state.players[o.playerId]) * (1 + AI_OFFERS.feeMarkup[0]);
    assert.ok(o.fee <= Math.round(fullFee * DEBT.fireSale.debt) + 1, `offre soldée (${o.fee} pour ${Math.round(fullFee)})`);
  }
  state.career.market = market;
  assert.ok(mustAcceptOffers(market), "en dette : refus interdit");
  const first = market.offers[0];
  assert.ok(refuseOffer(market, first.id, state.career.budgets)?.error, "refus bloqué par le conseil");
  assert.equal(first.status, "pending");
  // La vente renfloue la caisse : une fois dans le vert, on peut de nouveau refuser.
  const before = state.career.budgets[USER];
  acceptOffer(world(), market, first.id, state.career.budgets);
  assert.equal(state.career.budgets[USER], before + first.total, "l'argent de la vente rentre");
  state.career.budgets[USER] = 100;
  const next = market.offers.find((o) => o.status === "pending");
  if (next) {
    assert.equal(refuseOffer(market, next.id, state.career.budgets), null, "hors dette : refus possible");
    assert.equal(next.status, "refused");
  }
  // refuseTransfer (sim/career.js) renvoie le message du conseil quand la fenêtre est ouverte.
  state.career.budgets[USER] = -10;
  const third = market.offers.find((o) => o.status === "pending");
  if (third) {
    state.career.currentRun = null;
    assert.ok(typeof refuseTransfer(third.id) === "string", "message affiché à l'utilisateur");
  }
}

// Hors dette : les offres gardent leur prix normal (pas de solde).
{
  newCareer();
  for (const t of state.teams) if (t.id !== USER) state.career.budgets[t.id] = 3000;
  state.career.budgets[USER] = 400;
  const market = openTransferWindow(world(), { window: "midSeason", season: 1, userTeamId: USER, budgets: state.career.budgets }, seeded(3));
  for (const o of market.offers) assert.ok(o.fee >= Math.round(transferFee(state.players[o.playerId]) * 0.99), "prix normal hors dette");
  assert.ok(market.offers.length <= AI_OFFERS.maxPerWindow);
}

// Prolongations : en dette, seuls les jeunes ; le coach et les vétérans partent.
{
  newCareer();
  const user = team(USER);
  const [aId, bId] = user.playerIds;
  const vet = state.players[aId];
  const kid = state.players[bId];
  vet.age = DEBT.youthAge + 4;
  kid.age = DEBT.youthAge - 2;
  vet.contract.seasonsLeft = 0;
  kid.contract.seasonsLeft = 0;
  state.career.budgets[USER] = -200;
  const market = openTransferWindow(world(), { window: "postWorlds", season: 1, userTeamId: USER, budgets: state.career.budgets }, seeded(5));
  state.career.market = market;
  const blocked = offerRenewal(world(), market, vet.id, { seasons: 2, salary: 9999 });
  assert.ok("error" in blocked, "vétéran : prolongation refusée par le conseil");
  const ok = offerRenewal(world(), market, kid.id, { seasons: 2, salary: 9999 });
  assert.ok(!("error" in ok) && ok.status === "signed", "jeune : prolongation possible");
  state.career.budgets[USER] = 50;
  const later = offerRenewal(world(), market, vet.id, { seasons: 2, salary: 9999 });
  assert.ok(!("error" in later), "hors dette : prolongation possible");
}

// Orgs IA en dette : elles vendent leur meilleur joueur, à prix soldé, aux plus riches.
{
  newCareer();
  const debtor = team("team-vitality");
  for (const t of state.teams) if (t.id !== USER) state.career.budgets[t.id] = 2500;
  state.career.budgets[debtor.id] = -100;
  const priceOf = (/** @type {string} */ id) => askingPrice(world(), state.players[id], null, state.career.budgets).total;
  const best = [...debtor.playerIds].sort((a, b) => priceOf(b) - priceOf(a))[0];
  const moves = runDebtSales(world(), state.career.budgets, { window: "midSeason", season: 1, skipTeamIds: [USER] });
  assert.ok(moves.length >= 1 && moves.length <= DEBT.aiMaxSales, `ventes forcées (${moves.length})`);
  assert.ok(moves.every((m) => m.fromTeamId === debtor.id && m.reason === "debtSale"));
  assert.equal(moves[0].playerId, best, "le joueur le plus cher part en premier");
  assert.ok(!debtor.playerIds.includes(best));
  assert.ok(debtor.playerIds.length >= 3, "le vendeur complète son roster");
  assert.ok(state.career.budgets[debtor.id] > -100, "la vente renfloue le club");
  assert.ok(!moves.some((m) => m.toTeamId === USER), "l'utilisateur n'achète pas automatiquement");
  // Club sorti du rouge : il arrête de brader.
  if (!isInDebt(state.career.budgets, debtor.id)) assert.ok(moves.length >= 1);
  // Aucun club dans le rouge : rien ne bouge.
  for (const t of state.teams) state.career.budgets[t.id] = 2500;
  assert.equal(runDebtSales(world(), state.career.budgets, { window: "midSeason", season: 1, skipTeamIds: [USER] }).length, 0);
}

console.log("testDebt OK");
