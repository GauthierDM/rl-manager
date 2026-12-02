// @ts-check
// Org retirée pour un an (pause financière ou décès du dirigeant) : son logo part avec elle (logo généré en attendant) et revient à son retour,
// y compris après rechargement de la sauvegarde. Lancer depuis la racine du projet : node sim/testWithdrawnLogo.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { rollCeoDeaths, returnWithdrawnOrgs } from "../../src/domain/economy/clubEvents.js";
import { logoHTML, hasLogoImage } from "../../src/ui/components/logo.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const load = () => buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
load();
const target = /** @type {any} */ (state.teams.find((t) => t.org !== false && hasLogoImage(t.id)));
assert.ok(target, "une org avec un vrai logo");
// Vrai logo = image logos/<id>.png ; sinon logo généré (lib/logoGenerator).
const realLogo = (/** @type {string} */ html) => html.includes('src="assets/logos/');
assert.ok(realLogo(logoHTML(target)), "logo affiché avant le retrait");

state.career = /** @type {any} */ ({
  season: 1, userTeamId: state.teams.find((t) => t !== target)?.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {}, clubs: {}, withdrawnOrgs: {},
});
snapshotWorld(state.career);

// 1. Décès du dirigeant de cette org seulement (tirage forcé à 0 pour elle).
const world = { players: state.players, teams: [target], coachPool: [] };
let calls = 0;
rollCeoDeaths(/** @type {any} */ (world), state.career.budgets, { season: 1, userTeamId: state.career.userTeamId, withdrawn: state.career.withdrawnOrgs }, () => (calls++ === 0 ? 0 : 0.5));
assert.ok(target.withdrawn && target.org === false, "org retirée");
assert.ok(!realLogo(logoHTML(target)) && logoHTML(target).includes("logo--generated"), "logo généré pendant le retrait");

// 2. Rechargement : l'équipe reste sans org et sans logo.
state.career.season = 2;
state.career.teamNames = { [target.id]: target.name };
snapshotWorld(state.career);
const career = state.career;
load();
state.career = career;
restoreWorld(career);
const reloaded = /** @type {any} */ (state.teams.find((t) => t.id === target.id));
assert.ok(reloaded.withdrawn && reloaded.org === false, "retrait gardé après rechargement");
assert.ok(!realLogo(logoHTML(reloaded)), "toujours sans vrai logo après rechargement");

// 3. Retour de l'org (Major gagné) : le logo revient.
const back = { players: state.players, teams: state.teams, coachPool: [] };
returnWithdrawnOrgs(/** @type {any} */ (back), career.budgets, { result: { worlds: { ranking: [reloaded.id] } }, withdrawn: career.withdrawnOrgs, userTeamId: career.userTeamId });
assert.ok(!reloaded.withdrawn && reloaded.org !== false, "org revenue");
assert.ok(realLogo(logoHTML(reloaded)), "logo revenu avec l'org");
console.log("testWithdrawnLogo OK");
