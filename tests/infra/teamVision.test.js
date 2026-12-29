// @ts-check
// Team Vision (id « not ») est une org : indemnité à payer, aussi dans une carrière commencée quand elle était sans org.
// Lancer : node tests/infra/teamVision.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { isOrg } from "../../src/domain/players/players.js";
import { askingPrice } from "../../src/domain/market/transfers.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const load = () => buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const vision = () => /** @type {any} */ (state.teams.find((t) => t.id === "not"));
const price = (/** @type {any} */ budgets) => askingPrice(/** @type {any} */ ({ players: state.players, teams: state.teams }), state.players[vision().playerIds[0]], null, budgets).total;

load();
assert.ok(isOrg(vision()) && vision().budget > 0, "nouvelle carrière : une org, avec une caisse");
assert.ok(price({ not: vision().budget }) > 0, "ses joueurs ne sont pas gratuits");

/** Carrière d'avant : ni salaires ni caisse. */
function oldCareer(/** @type {string} */ userTeamId) {
  load();
  const career = /** @type {any} */ ({ season: 2, userTeamId, budgets: { not: 0 }, prospects: [], retired: {}, coachPool: [], clubs: {}, history: [] });
  snapshotWorld(career);
  for (const id of career.rosters.not) career.players[id].contract.salary = 0;
  return JSON.parse(JSON.stringify(career));
}
function reload(/** @type {any} */ career) {
  load();
  state.career = career;
  restoreWorld(career);
}

const career = oldCareer("team-falcons");
reload(career);
assert.ok(isOrg(vision()) && career.budgets.not > 0, "carrière en cours : la caisse arrive");
assert.ok(vision().playerIds.every((/** @type {string} */ id) => state.players[id].contract.salary > 0), "joueurs payés");
assert.ok(price(career.budgets) > 0, "indemnité à payer");
career.budgets.not = 7;
snapshotWorld(career);
reload(JSON.parse(JSON.stringify(career)));
assert.equal(state.career.budgets.not, 7, "la caisse n'est donnée qu'une fois");

// Dirigée par l'utilisateur quand elle était sans org : son passage pro continue, même après un nouveau chargement.
const mine = oldCareer("not");
reload(mine);
assert.ok(!isOrg(vision()) && mine.budgets.not === 0, "l'équipe de l'utilisateur ne change pas");
snapshotWorld(mine);
reload(JSON.parse(JSON.stringify(mine)));
assert.ok(!isOrg(vision()));
console.log("OK : Team Vision est une org.");
