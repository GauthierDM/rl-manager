// @ts-check
// Prix des cracks et clubs qui tiennent à leur star (docs/design.md, section 3).
import "../seed.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { startCareer } from "../../src/app/career.js";
import { askingPrice, placeBid, searchTargets, transferFee } from "../../src/domain/market/transfers.js";
import { ovrOf } from "../../src/domain/players/players.js";
import { TRANSFER_FEE_CAP } from "../../src/domain/rules/economy.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const career = /** @type {any} */ (state.career = /** @type {any} */ ({ season: 1, userTeamId: "karmine-corp", budgets: Object.fromEntries(state.teams.map((t) => [t.id, 5000])), worlds: {}, history: [], retired: {}, prospects: [] }));
snapshotWorld(career);
startCareer();
career.budgets["karmine-corp"] = 9000;
const world = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] });
const market = career.market;

// La courbe monte toujours, sans dépasser le plafond.
const fee = (/** @type {number} */ v) => transferFee(/** @type {any} */ ({ age: 25, potential: v, stats: Object.fromEntries(Object.keys(state.players["eu-zen"].stats).map((k) => [k, v])) }));
for (let v = 60; v < 99; v++) assert.ok(fee(v + 1) >= fee(v) && fee(v) <= TRANSFER_FEE_CAP, `prix à ${v}`);
assert.ok(fee(94) > 1.5 * fee(90), "un crack coûte bien plus cher qu'un très bon joueur");

const zen = /** @type {any} */ (state.players["eu-zen"]);
zen.contract.seasonsLeft = 3;
zen.age = 26; // sans bonus de jeunesse : sous le plafond
zen.potential = 91;
const price = askingPrice(world, zen, market, career.budgets);
assert.ok(price.hold && price.fee > price.hold.fee && price.fee <= TRANSFER_FEE_CAP, "son club tient à lui");
assert.ok(!askingPrice(world, zen, null, career.budgets).hold, "entre clubs IA, pas de prix fort");

// Contre un remplaçant assez fort, le club accepte le prix normal.
const user = /** @type {any} */ (state.teams.find((t) => t.id === "karmine-corp"));
const swap = /** @type {any} */ (user.playerIds.map((/** @type {string} */ id) => state.players[id]).sort((/** @type {any} */ a, /** @type {any} */ b) => ovrOf(b) - ovrOf(a))[0]);
swap.contract.seasonsLeft = 2;
const star = searchTargets(world, market, { kind: "player" }).find((r) => r.price.hold && ovrOf(swap) >= r.price.hold.minOvr);
assert.ok(star?.price.hold);
const bid = /** @type {any} */ (placeBid(world, market, star.player.id, star.price.hold.fee, career.budgets, { split: false, sellOn: false, bonus: 0, swapId: swap.id }));
assert.equal(bid.status, "agreed");

// Il veut partir, ou il lui reste une saison : plus de prix fort.
const other = searchTargets(world, market, { kind: "player" }).find((r) => r.price.hold && r.player.id !== star.player.id);
assert.ok(other);
const p = /** @type {any} */ (other.player);
p.wantsOut = true;
assert.equal(askingPrice(world, p, market, career.budgets).fee, other.price.hold?.fee);
delete p.wantsOut;
p.contract.seasonsLeft = 1;
assert.ok(askingPrice(world, p, market, career.budgets).fee < (other.price.hold?.fee ?? 0));

// Personne d'inachetable : au prix demandé, tous les clubs vendent.
for (const r of searchTargets(world, market, { kind: "player" }).filter((x) => x.player.id !== star.player.id && x.price.total > 0)) {
  const res = /** @type {any} */ (placeBid(world, market, r.player.id, askingPrice(world, r.player, market, career.budgets).fee, career.budgets));
  assert.ok(["agreed", "pitch"].includes(res.status), `${r.player.name} : ${res.status ?? res.error}`);
}
console.log("OK : prix des stars, clubs qui tiennent à leur joueur, remplaçant, personne d'inachetable");
