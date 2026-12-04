// @ts-check
// Roster sans org pris par l'utilisateur (Gauthier 04/12/2026) : il devient CEO et GM, le club passe pro (org, salaires,
// budget), sous son nom ou un nouveau nom ; l'org est réappliquée au rechargement de la carrière.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { isOrg } from "../../src/domain/players/players.js";
import { clubRevenue } from "../../src/domain/clubs/clubs.js";
import { foundUserOrg, orgNameRefusal, cleanName } from "../../src/domain/clubs/userOrg.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const teamsJson = readJson("teams.json");
const statsJson = readJson("stats.json");

/** Nouvelle carrière avec un roster sans org (comme main.js, bouton « Commencer »). */
function newCareerWith(/** @type {(t: any) => boolean} */ pick) {
  buildBaseData(teamsJson, statsJson);
  const team = /** @type {any} */ (state.teams.find(pick));
  state.career = /** @type {any} */ ({
    season: 1, userTeamId: team.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
    worlds: {}, history: [], seenSeason: true, prospects: [], retired: {}, manager: "Gotye",
  });
  return team;
}

// 1. Nom saisi : nettoyé, unique.
assert.equal(cleanName("  Les   Bleus  "), "Les Bleus");
const orgless = newCareerWith((t) => !isOrg(t));
assert.ok(orgless, "il existe au moins un roster sans org");
const other = state.teams.find((t) => t.id !== orgless.id);
assert.match(String(orgNameRefusal(orgless, other?.name ?? "")), /already/, "nom déjà pris refusé");
assert.match(String(orgNameRefusal(orgless, "   ")), /Choose/, "nom vide refusé");
assert.equal(orgNameRefusal(orgless, orgless.name), null, "garder son nom est permis");

// 2. Nouveau nom : org, salaires, budget d'une saison de revenus.
assert.equal(state.career?.budgets[orgless.id], 0, "un roster sans org n'a pas de trésorerie");
assert.deepEqual(foundUserOrg(orgless, { orgName: "Gotye Esports" }), {});
assert.ok(isOrg(orgless), "le club est passé pro");
assert.equal(orgless.name, "Gotye Esports", "nouveau nom");
assert.equal(/** @type {any} */ (state.career).userOrg.formerName !== "Gotye Esports", true, "ancien nom gardé en mémoire");
assert.ok(clubRevenue(orgless) > 0, "revenus de structure");
assert.equal(state.career?.budgets[orgless.id], clubRevenue(orgless), "budget de départ : une saison de revenus");
for (const id of orgless.playerIds) assert.ok(state.players[id].contract.salary > 0 && state.players[id].contract.seasonsLeft >= 1, "joueurs payés");
assert.match(String(foundUserOrg(orgless).error), /already/, "une seule fois");

// 3. Rechargement : l'org et le nom sont réappliqués sur les équipes de base (teams.json).
snapshotWorld(state.career);
const saved = structuredClone(state.career);
buildBaseData(teamsJson, statsJson);
assert.ok(!isOrg(/** @type {any} */ (state.teams.find((t) => t.id === orgless.id))), "données de base : sans org");
state.career = saved;
restoreWorld(state.career);
const reloaded = /** @type {any} */ (state.teams.find((t) => t.id === orgless.id));
assert.ok(isOrg(reloaded), "org réappliquée au chargement");
assert.equal(reloaded.name, "Gotye Esports", "nom réappliqué au chargement");
assert.ok(reloaded.logo, "logo généré pour une org renommée");

// 4. Garder le nom actuel.
const kept = newCareerWith((t) => !isOrg(t));
const name = kept.name;
assert.deepEqual(foundUserOrg(kept, { orgName: null }), {});
assert.equal(kept.name, name, "nom gardé");
assert.ok(isOrg(kept) && !kept.logo?.startsWith("user-org-"), "logo d'origine gardé");

console.log("userOrg OK");
