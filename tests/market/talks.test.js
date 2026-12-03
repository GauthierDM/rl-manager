// @ts-check
// Négociations (Gauthier 03/12/2026) : pas de liste des transferts pendant la négociation d'un contrat,
// et une négociation ratée garde sa raison pour la pop-up « Pas d'accord ».
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { toggleTransferList, inContractTalks, isListed } from "../../src/domain/players/morale.js";
import { recordTalksFailure, pendingTalksFailures, clearTalksFailures } from "../../src/domain/market/deals.js";
import { reasonText } from "../../src/ui/market/talksFailedModal.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const user = /** @type {any} */ (state.teams.find((t) => t.id === "karmine-corp"));
const world = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: [] });
const [a, b] = user.playerIds;

// 1. Prolongation en cours : liste des transferts refusée ; sans négociation (ou fenêtre fermée), possible.
const market = { renewals: [{ playerId: a, status: "pending" }, { playerId: b, status: "renewed" }] };
assert.ok(inContractTalks(market, a) && !inContractTalks(market, b) && !inContractTalks(null, a));
assert.match(String(toggleTransferList(world, user.id, a, market)?.error), /negotiating/);
assert.ok(!isListed(state.players[a]), "pas listé pendant la négociation");
assert.equal(toggleTransferList(world, user.id, b, market), null, "négociation finie : listable");
assert.ok(isListed(state.players[b]));
assert.equal(toggleTransferList(world, user.id, b, market), null, "on peut toujours le retirer de la liste");
market.renewals[0].status = "renewed";
assert.equal(toggleTransferList(world, user.id, a, market), null, "prolongé : listable");

// 2. Négociation ratée : gardée pour la pop-up, une par joueur, avec une raison lisible.
const career = /** @type {any} */ ({});
const base = { kind: /** @type {const} */ ("transfer"), playerId: "x", name: "X", isCoach: false, offer: 50, demand: 100, message: "", season: 1 };
recordTalksFailure(career, { ...base, status: "tooLow" });
recordTalksFailure(career, { ...base, status: "walkedAway", offer: 40 });
assert.equal(pendingTalksFailures(career).length, 1, "la dernière réponse du joueur remplace la précédente");
const [f] = pendingTalksFailures(career);
assert.match(reasonText(f), /\$40K.*70 %.*\$100K.*ended the talks/);
assert.match(reasonText({ ...f, status: "countered", offer: 90 }), /asks for \$100K/);
assert.match(reasonText({ ...f, kind: "renewal", demand: 0 }), /transfer request/);
assert.equal(reasonText({ ...f, status: "error", message: "Not enough salary room." }), "Not enough salary room.");
clearTalksFailures(career);
assert.equal(pendingTalksFailures(career).length, 0);

console.log("talks OK");
