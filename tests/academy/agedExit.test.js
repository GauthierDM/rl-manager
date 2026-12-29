// @ts-check
// Jeune à l'âge limite de l'académie (Gauthier 04/12/2026) : il ne part plus seul, l'utilisateur le signe ou valide
// sa sortie pendant le mercato.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { statsForOvr } from "../../src/domain/players/players.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import {
  foundAcademy, academyOf, academyLeavers, agedOutKids, promoteFromAcademy, releaseFromAcademy, resolveAgedOut,
} from "../../src/domain/academy/academy.js";
import { markJoined, academyContract, trainAcademy } from "../../src/domain/academy/academyShared.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const userId = "karmine-corp";
state.career = /** @type {any} */ ({
  season: 1, userTeamId: userId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 5000])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
assert.deepEqual(foundAcademy(), {});
const academy = /** @type {any} */ (academyOf());
let seq = 0;
/** Jeune de l'académie à l'âge voulu, avec ses matchs du circuit de la saison 1. */
const kid = (/** @type {number} */ age, /** @type {number} */ games) => {
  const p = /** @type {any} */ (createNormalRegen(Math.random, `aged-${++seq}`, "EU"));
  p.age = age;
  p.stats = statsForOvr(Math.random, 60, age);
  p.potential = 80;
  p.contract = academyContract(ACADEMY.bids[0]);
  markJoined(p, 1, ACADEMY.bids[0]);
  p.academyLog = [{ season: 1, teamId: userId, age, ovr: 60, potential: 80, boosts: 0, of: 8, opens: Array(games).fill(1), majors: [], worlds: null }];
  academy.players.push(p);
  return p;
};

// 1. À l'intersaison, le jeune qui passe l'âge limite reste à l'académie (plus de départ automatique).
const starter = kid(ACADEMY.maxAge, 6);
const benched = kid(ACADEMY.maxAge, 0);
const young = kid(15, 6);
assert.deepEqual(trainAcademy(academy, null, 1, Math.random, { keepAged: true }), [], "personne ne part seul");
assert.deepEqual(agedOutKids().map((p) => p.id).sort(), [starter.id, benched.id].sort(), "les deux jeunes de 19 ans attendent un choix");
assert.ok(!agedOutKids().includes(young), "un jeune de 16 ans n'est pas concerné");
// Sur le point de partir : les trop âgés et les trop forts, pas un jeune encore sous les deux limites.
const strong = kid(16, 6);
strong.stats = statsForOvr(Math.random, ACADEMY.graduateOvr + 3, 16);
assert.deepEqual(academyLeavers().map((p) => p.id).sort(), [starter.id, benched.id, strong.id].sort(), "une décision attendue pour chacun");
assert.deepEqual(releaseFromAcademy(strong.id), {});
assert.ok(!academyLeavers().includes(strong), "décidé : plus rien à demander pour lui");
// Une académie IA garde l'ancien fonctionnement : départ automatique.
assert.equal(trainAcademy({ founded: 1, players: [/** @type {any} */ ({ ...starter, age: ACADEMY.maxAge })] }, null, 1, Math.random).length, 1);

// 2. Il signe toujours, même s'il a peu joué (Gauthier, 28/12/2026 : plus de refus à cause du temps de jeu).
for (const p of [benched, starter]) {
  assert.deepEqual(promoteFromAcademy(p.id, () => 0), {});
  assert.ok(state.teams.find((t) => t.id === userId)?.playerIds.includes(p.id), "signé dans le roster");
}

// 3. Valider sa sortie, ou fin du mercato sans choix : il part.
const exitNow = kid(ACADEMY.maxAge + 1, 2);
assert.deepEqual(releaseFromAcademy(exitNow.id), {});
assert.equal(academy.alumni[0].kind, "aged");
const forgotten = kid(ACADEMY.maxAge + 1, 2);
assert.deepEqual(resolveAgedOut(), [forgotten.name], "fin du mercato : il quitte l'académie");
assert.equal(agedOutKids().length, 0);

console.log("agedExit OK");
