// @ts-check
// Prime par titre dans les contrats de l'utilisateur (Gauthier 08/12/2026, domain/market/contractBonus.js) : elle fait
// baisser le salaire demandé (curseur de signature), s'inscrit au contrat et se paie à chaque titre.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { offerRenewal, renewalDemand } from "../../src/domain/market/transfers.js";
import { CONTRACT_BONUS } from "../../src/domain/rules/economy.js";
import { titleBonusOf, withTitleBonus, salaryDemandWithBonus } from "../../src/domain/market/contractBonus.js";
import { contractHTML } from "../../src/ui/market/contractModal.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const user = /** @type {any} */ (state.teams.find((t) => t.id === "karmine-corp"));
state.career = /** @type {any} */ ({ season: 1, userTeamId: user.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 1e6])), history: [] });
const world = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: [], coachPool: [], retired: {} });
const [id] = user.playerIds;
const market = /** @type {any} */ ({ window: "postWorlds", season: 1, userTeamId: user.id, seq: 0, bids: [], candidates: [], offers: [], renewals: [{ playerId: id, status: "pending" }] });

// 1. Contrat : prime inscrite seulement si positive.
assert.deepEqual(withTitleBonus({ salary: 10, titleBonus: 5 }, 0), { salary: 10 });
assert.equal(titleBonusOf(/** @type {any} */ ({ contract: withTitleBonus({ salary: 10 }, 12.4) })), 12);

// 2. Prolongation : sans prime, une offre à 75 % de sa demande ne passe pas (tirage raté) ; avec une prime qui couvre l'écart, il signe.
const terms = { seasons: 2, salary: 0, position: undefined, bench: false };
const demand = renewalDemand(world, state.players[id], user, terms);
const salary = Math.round(demand * 0.75);
const bonus = Math.ceil((demand - salary) / CONTRACT_BONUS.salaryWeight);
assert.ok(salaryDemandWithBonus(demand, bonus) <= salary, "la prime couvre l'écart (moins de 30 % de sa demande)");
const low = /** @type {any} */ (offerRenewal(world, market, id, { ...terms, salary }, () => 0.999));
assert.equal(low.status, "countered", "sans prime : contre-offre");
const signed = /** @type {any} */ (offerRenewal(world, market, id, { ...terms, salary, titleBonus: bonus }, () => 0.999));
assert.equal(signed.status, "signed", "avec la prime : il signe");
assert.equal(state.players[id].contract.salary, salary);
assert.equal(titleBonusOf(state.players[id]), bonus, "prime au contrat");

// 3. Pop-up : champ de prime pour une recrue ou une prolongation.
assert.ok(contractHTML(state.players[id], "renew").includes('data-rn="titleBonus"'));
console.log("contractBonus OK");
