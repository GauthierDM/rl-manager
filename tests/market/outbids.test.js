// @ts-check
// Surenchères (sim/outbids.js, ui/outbidModal.js) et colonne du circuit dans l'onglet Académie (ui/academyView.js).
// Lancer depuis la racine du projet : node sim/testOutbids.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { runSeason, applySeason, startCareer, finishUserWindow } from "../../src/app/career.js";
import { foundAcademy, bidForYoung, rivalFor, aiAcademies } from "../../src/domain/academy/academy.js";
import { rivalMaxBid } from "../../src/domain/academy/academyShared.js";
import { outbidsFromReactions, recordOutbid, pendingOutbids, clearOutbids, OPEN_BID_STATUSES } from "../../src/domain/market/outbids.js";
import { cardHTML, offerWidths } from "../../src/ui/market/outbidModal.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const hole = /undefined|NaN|\[object/;

// 1. Règle pure : seule une offre encore en discussion (pas signée, pas refusée) devient une surenchère.
const bid = (/** @type {string} */ playerId, /** @type {any} */ status) => /** @type {any} */ ({ id: `b-${playerId}`, kind: "player", playerId, fromTeamId: "x", fee: 300, asking: 400, status });
const move = (/** @type {string} */ playerId) => /** @type {any} */ ({ kind: "player", playerId, fromTeamId: "x", toTeamId: "rival", fee: 450, total: 600, phase: 3 });
const people = /** @type {Record<string, any>} */ ({
  a: { name: "A", age: 20, potential: 85, stats: {} }, b: { name: "B", age: 21, potential: 80, stats: {} }, c: { name: "C", age: 22, potential: 78, stats: {} },
});
const found = outbidsFromReactions([bid("a", "countered"), bid("b", "signed"), bid("c", "refused")], [move("a"), move("b"), move("c"), { ...move("a"), kind: "loan" }], {
  season: 2, playerOf: (id) => people[id], ovrOf: () => 77.4, teamName: () => "Rival FC",
});
assert.equal(found.length, 1, "une seule offre encore ouverte");
assert.deepEqual([found[0].playerId, found[0].yourOffer, found[0].theirOffer, found[0].ovr, found[0].rivalName], ["a", 300, 450, 77, "Rival FC"]);
assert.ok(OPEN_BID_STATUSES.includes("agreed") && OPEN_BID_STATUSES.includes("pitch"));
const fake = /** @type {any} */ ({});
for (let i = 0; i < 20; i++) recordOutbid(fake, { ...found[0], playerId: `p${i}` });
assert.equal(pendingOutbids(fake).length, 12, "file limitée");
assert.equal(pendingOutbids(fake)[0].playerId, "p8", "les plus anciennes sautent");
clearOutbids(fake);
assert.equal(pendingOutbids(fake).length, 0);
assert.deepEqual(offerWidths({ id: "o", ...found[0], yourOffer: 300, theirOffer: 600 }), { yours: 50, theirs: 100 });
assert.equal(offerWidths({ id: "o", ...found[0], theirOffer: null }).theirs, 100, "offre secrète : barre pleine");

// 2. Académie : enchère sous pli perdue -> surenchère en file, carte sans trou.
state.career = /** @type {any} */ ({
  season: 1, userTeamId: "karmine-corp", budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
const user = /** @type {any} */ (state.teams.find((t) => t.id === state.career.userTeamId));
state.career.budgets[user.id] = 5000;
assert.deepEqual(foundAcademy(user.region), {});
aiAcademies()["gentle-mates"] = { founded: 1, region: user.region, players: [], coach: null, left: [] };
let academyOutbids = 0;
for (let i = 0; i < 30 && !academyOutbids; i++) {
  const p = createNormalRegen(Math.random, `ob-${i}`, user.region);
  p.age = 12;
  p.potential = 92;
  state.career.prospects.push(p);
  const rival = rivalFor(p);
  const losing = rival ? ACADEMY.bids.filter((b) => b <= rivalMaxBid(p, rival.treasury)).at(-1) : undefined;
  if (!losing) continue;
  assert.match(String(bidForYoung(p.id, losing).error), /Outbid/);
  const [o] = pendingOutbids(state.career);
  assert.equal(o.kind, "academy");
  assert.equal(o.playerId, p.id);
  assert.equal(o.yourOffer, losing);
  assert.ok(/** @type {number} */ (o.theirOffer) >= losing, "enchère perdue : l'offre du rival est révélée (04/12/2026)");
  assert.equal(o.rivalId, "gentle-mates");
  const card = cardHTML(o, 0, 1);
  assert.ok(!hole.test(card), "carte académie sans trou");
  assert.ok(!card.includes("is-sealed") && card.includes("ob-stamp"), "offre du rival affichée, plus de barre secrète");
  academyOutbids++;
}
assert.equal(academyOutbids, 1, "une enchère d'académie perdue");
clearOutbids(state.career);

// 3. Mercato pro : l'utilisateur négocie avec tous les joueurs des IA, puis la phase 3 se joue. Chaque joueur signé
//    par une IA en phase 3 et encore en discussion devient une surenchère, et rien d'autre.
state.career = /** @type {any} */ ({
  season: 1, userTeamId: state.teams[0].id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
startCareer();
let proOutbids = 0;
for (let s = 0; s < 4; s++) {
  applySeason(runSeason(state.career.season));
  const market = state.career.market;
  if (!market) continue;
  // Fenêtre débloquée : offres refusées, contrats laissés partir, plus de recrue à choisir.
  for (const o of market.offers) o.status = "refused";
  for (const r of market.renewals ?? []) r.status = "left";
  market.candidates = [];
  const statuses = /** @type {const} */ (["countered", "agreed", "pitch", "signed"]);
  market.bids = Object.values(state.players)
    .filter((p) => p.teamId && p.teamId !== state.career.userTeamId && p.role !== "coach")
    .map((p, i) => ({ id: `t-${i}`, kind: "player", playerId: p.id, fromTeamId: p.teamId, fee: 100, asking: 200, status: statuses[i % statuses.length] }));
  clearOutbids(state.career);
  assert.ok(finishUserWindow(), "phase 3 jouée");
  const reactions = (market.aiTransfers ?? []).filter((m) => m.phase === 3 && (m.kind ?? "player") === "player");
  const open = new Set(market.bids.filter((b) => b.status !== "signed").map((b) => b.playerId));
  // File plafonnée à 12 dans l'ordre des transferts (sim/outbids.js) : on garde les 12 derniers avant de trier.
  const expected = reactions.filter((m) => open.has(m.playerId)).map((m) => m.playerId).slice(-12).sort();
  const got = pendingOutbids(state.career).map((o) => o.playerId).sort();
  assert.deepEqual(got, expected, "surenchères = joueurs en discussion signés en phase 3");
  for (const o of pendingOutbids(state.career)) {
    assert.equal(o.kind, "pro");
    assert.equal(state.players[o.playerId]?.teamId, o.rivalId, "le joueur est bien chez le rival");
    assert.ok(!hole.test(cardHTML(o, 0, 2)), "carte mercato sans trou");
  }
  proOutbids += got.length;
}
assert.ok(proOutbids > 0, `surenchères au mercato pro sur 4 saisons : ${proOutbids}`);

// 4. Traductions : chaque texte de la pop-up a sa ligne dans core/locales/fr.js.
const fr = readFileSync(new URL("../../src/shared/i18n/locales/fr.js", import.meta.url), "utf8");
const modal = readFileSync(new URL("../../src/ui/market/outbidModal.js", import.meta.url), "utf8");
for (const [, key] of modal.matchAll(/\bt\("([^"]+)"/g)) assert.ok(fr.includes(`"${key}":`), `traduction manquante : ${key}`);

console.log(`OK surenchères (académie ${academyOutbids}, mercato pro ${proOutbids})`);
