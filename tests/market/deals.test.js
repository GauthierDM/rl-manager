// @ts-check
// Accords trouvés (sim/deals.js, ui/dealModal.js) : file, cartes et branchements (mercato pro, prolongation, académie).
// Lancer depuis la racine du projet : node sim/testDeals.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { startCareer, proposeContract, renewContract, windowIsOpen } from "../../src/app/career.js";
import { foundAcademy, bidForYoung, rivalFor, aiAcademies } from "../../src/domain/academy/academy.js";
import { rivalMaxBid } from "../../src/domain/academy/academyShared.js";
import { recordDeal, dealFor, pendingDeals, clearDeals } from "../../src/domain/market/deals.js";
import { cardHTML, storyText } from "../../src/ui/market/dealModal.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const hole = /undefined|NaN|\[object|null/;

// 1. Règles pures : accord construit depuis le joueur, file limitée, une carte sans trou pour chaque cas.
const base = { id: "x", name: "Zen", nationality: "fr", region: "EU", age: 19, potential: 95 };
const transfer = dealFor(base, { kind: "transfer", ovr: 90.6, teamId: "karmine-corp", teamName: "Karmine Corp", fromName: "Vitality", fee: 800, salary: 300.4, seasons: 3, position: "first", season: 2 });
assert.deepEqual([transfer.ovr, transfer.salary, transfer.fee, transfer.isCoach, transfer.position], [91, 300, 800, false, "first"]);
const coach = dealFor({ ...base, role: "coach" }, { kind: "coach", ovr: 80, teamId: "karmine-corp", teamName: "Karmine Corp", salary: 90, seasons: 2, position: "second", season: 2 });
assert.equal(coach.position, null, "un coach n'a pas de poste");
const cases = [
  transfer,
  { ...transfer, fromName: null, fee: 0 },
  coach,
  { ...coach, fromName: "Vitality", fee: 120 },
  { ...transfer, kind: /** @type {const} */ ("renewal"), fromName: null, fee: 0, bench: true },
  { ...coach, kind: /** @type {const} */ ("renewal") },
  { ...transfer, kind: /** @type {const} */ ("academy"), fromName: null, fee: 0, seasons: 0, position: null, age: 11 },
  { ...transfer, kind: /** @type {const} */ ("academy"), fromName: "Gentle Mates", fee: 0, seasons: 0, position: null, age: 11 },
];
const fake = /** @type {any} */ ({});
for (const c of cases) recordDeal(fake, c);
for (const [i, d] of pendingDeals(fake).entries()) {
  const card = cardHTML(d, i, cases.length);
  assert.ok(!hole.test(card), `carte sans trou (${d.kind}) : ${card.match(hole)?.[0]}`);
  assert.ok(card.includes("dl-stamp") && card.includes("Deal agreed!"));
  assert.ok(storyText(d).includes(d.name));
}
assert.ok(cardHTML({ id: "d", ...cases[0] }, 0, 1).includes("$800K"), "indemnité affichée");
assert.ok(cardHTML({ id: "d", ...cases[1] }, 0, 1).includes("Free agent"), "agent libre sans indemnité");
assert.ok(cardHTML({ id: "d", ...cases[4] }, 0, 1).includes("Bench clause"), "clause Remplaçant affichée");
assert.ok(storyText(cases[7]).includes("Gentle Mates"), "académie rivale battue nommée");
for (let i = 0; i < 20; i++) recordDeal(fake, { ...transfer, playerId: `p${i}` });
assert.equal(pendingDeals(fake).length, 12, "file limitée");
assert.equal(pendingDeals(fake)[0].playerId, "p8", "les plus anciens sautent");
clearDeals(fake);
assert.equal(pendingDeals(fake).length, 0);

// 2. Académie : un jeune signé (sans rival, puis enchère sous pli gagnée) -> accord en file.
state.career = /** @type {any} */ ({
  season: 1, userTeamId: "karmine-corp", budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
const user = /** @type {any} */ (state.teams.find((t) => t.id === state.career.userTeamId));
state.career.budgets[user.id] = 5000;
assert.deepEqual(foundAcademy(user.region), {});
const solo = createNormalRegen(Math.random, "deal-solo", user.region);
solo.age = 12;
state.career.prospects.push(solo);
if (!rivalFor(solo)) {
  assert.deepEqual(bidForYoung(solo.id, ACADEMY.bids[0]), {});
  const [d] = pendingDeals(state.career);
  assert.deepEqual([d.kind, d.playerId, d.salary, d.fromName, d.teamId], ["academy", solo.id, ACADEMY.bids[0], null, user.id]);
}
clearDeals(state.career);
aiAcademies()["gentle-mates"] = { founded: 1, region: user.region, players: [], coach: null, left: [] };
let academyWins = 0;
for (let i = 0; i < 30 && !academyWins; i++) {
  const p = createNormalRegen(Math.random, `deal-${i}`, user.region);
  p.age = 12;
  p.potential = 92;
  state.career.prospects.push(p);
  const rival = rivalFor(p);
  const winning = rival ? ACADEMY.bids.find((b) => b > rivalMaxBid(p, rival.treasury)) : undefined;
  if (!rival || !winning) continue;
  assert.deepEqual(bidForYoung(p.id, winning), {});
  const [d] = pendingDeals(state.career);
  assert.equal(d.playerId, p.id);
  assert.equal(d.fromName, rival.name, "académie rivale battue");
  academyWins++;
}
assert.equal(academyWins, 1, "une enchère d'académie gagnée");

// 3. Mercato pro : contrat signé avec un joueur d'une IA, puis prolongation d'un joueur de l'utilisateur.
state.career = /** @type {any} */ ({
  season: 1, userTeamId: state.teams[0].id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
startCareer();
assert.ok(windowIsOpen(), "fenêtre de pré-saison ouverte");
const market = state.career.market;
const me = /** @type {any} */ (state.teams.find((t) => t.id === state.career.userTeamId));
state.career.budgets[me.id] = 1e6;
const seller = /** @type {any} */ (state.teams.find((t) => t.id !== me.id && t.playerIds.length >= 3));
const target = state.players[seller.playerIds[0]];
market.bids = [{ id: "deal-bid", kind: "player", playerId: target.id, fromTeamId: seller.id, fee: 150, asking: 150, status: "agreed" }];
clearDeals(state.career);
assert.equal(proposeContract("deal-bid", { seasons: 2, salary: 9999, position: "second" }), "Contract signed. Welcome to the team!");
const [signed] = pendingDeals(state.career);
assert.deepEqual([signed.kind, signed.playerId, signed.fromName, signed.fee, signed.salary, signed.seasons, signed.position], ["transfer", target.id, seller.name, 150, 9999, 2, "second"]);
assert.equal(state.players[target.id].teamId, me.id, "le joueur est bien chez l'utilisateur");
const mine = state.players[me.playerIds[0]];
market.renewals = [{ playerId: mine.id, status: "pending" }];
delete (/** @type {any} */ (mine)).wantsOut;
assert.equal(renewContract(mine.id, { seasons: 3, salary: 9999 }), "Contract extended.");
const renewal = pendingDeals(state.career).at(-1);
assert.deepEqual([renewal?.kind, renewal?.playerId, renewal?.seasons, renewal?.fromName], ["renewal", mine.id, 3, null]);
assert.ok(!hole.test(cardHTML(signed, 0, 2)) && !hole.test(cardHTML(/** @type {any} */ (renewal), 1, 2)));

// 4. Traductions : chaque texte de la pop-up a sa ligne dans core/locales/fr.js.
const fr = readFileSync(new URL("../../src/shared/i18n/locales/fr.js", import.meta.url), "utf8");
const modal = readFileSync(new URL("../../src/ui/market/dealModal.js", import.meta.url), "utf8");
for (const [, key] of modal.matchAll(/\bt\("([^"]+)"/g)) assert.ok(fr.includes(`"${key}":`), `traduction manquante : ${key}`);

console.log(`OK accords trouvés (8 cartes, académie ${academyWins}, mercato pro, prolongation)`);
