// @ts-check
// Équipes devenues des orgs le 29/12/2026 (Team Vision, id « not », ROUNDS, Team Abyssal, Midwest Mafia) : indemnité à payer,
// aussi dans une carrière commencée quand elles étaient sans org.
// Lancer : node tests/infra/lateOrgs.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld, LATE_ORGS } from "../../src/infra/persistence/careerStore.js";
import { isOrg, startingTreasury } from "../../src/domain/players/players.js";
import { askingPrice } from "../../src/domain/market/transfers.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const load = () => buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const teamOf = (/** @type {string} */ id) => /** @type {any} */ (state.teams.find((t) => t.id === id));
const price = (/** @type {string} */ id, /** @type {any} */ budgets) => askingPrice(/** @type {any} */ ({ players: state.players, teams: state.teams }), state.players[teamOf(id).playerIds[0]], null, budgets).total;
const staff = (/** @type {any} */ career, /** @type {string} */ id) => [...career.rosters[id], career.coaches[id]].filter(Boolean);
const copy = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));

/** Carrière d'avant : ni salaires ni caisse. */
function oldCareer(/** @type {string} */ userTeamId) {
  load();
  const career = /** @type {any} */ ({ season: 2, userTeamId, budgets: Object.fromEntries(LATE_ORGS.map((id) => [id, 0])), prospects: [], retired: {}, coachPool: [], clubs: {}, history: [] });
  snapshotWorld(career);
  for (const id of LATE_ORGS.flatMap((team) => staff(career, team))) career.players[id].contract.salary = 0;
  return copy(career);
}
function reload(/** @type {any} */ career) {
  load();
  state.career = career;
  restoreWorld(career);
  return career;
}
/** Enregistre puis rouvre. */
function again(/** @type {any} */ career) {
  snapshotWorld(career);
  return reload(copy(career));
}

assert.deepEqual([...LATE_ORGS].sort(), ["midwest-mafia", "not", "rounds", "team-abyssal"]);
for (const id of LATE_ORGS) {
  load();
  assert.ok(isOrg(teamOf(id)) && teamOf(id).budget > 0, `${id} : nouvelle carrière, une org avec une caisse`);
  assert.ok(price(id, { [id]: teamOf(id).budget }) > 0, `${id} : ses joueurs ne sont pas gratuits`);

  let career = reload(oldCareer("team-falcons"));
  assert.ok(isOrg(teamOf(id)), `${id} : carrière en cours, une org`);
  assert.equal(career.budgets[id], startingTreasury(teamOf(id)), `${id} : la caisse arrive`);
  assert.ok(staff(career, id).every((p) => state.players[p].contract.salary > 0), `${id} : joueurs et coach payés`);
  assert.ok(price(id, career.budgets) > 0, `${id} : indemnité à payer`);
  career.budgets[id] = 7;
  career = again(career);
  assert.equal(career.budgets[id], 7, `${id} : la caisse n'est donnée qu'une fois`);
  // En pause ensuite (salaires à zéro) : pas de deuxième caisse au retour.
  for (const p of teamOf(id).playerIds) state.players[p].contract.salary = 0;
  career.clubs[id] = { pausedSeason: career.season };
  career = again(career);
  assert.ok(!isOrg(teamOf(id)) && career.budgets[id] === 7, `${id} : en pause, rien ne change`);
  career.season++;
  career = again(career);
  assert.ok(isOrg(teamOf(id)) && career.budgets[id] === 7, `${id} : revenue de pause, sans nouvelle caisse`);

  // Dirigée par l'utilisateur quand elle était sans org : son passage pro continue, même après un nouveau chargement,
  // et même s'il la quitte ensuite.
  let mine = reload(oldCareer(id));
  assert.ok(!isOrg(teamOf(id)) && mine.budgets[id] === 0, `${id} : l'équipe de l'utilisateur ne change pas`);
  mine = again(mine);
  assert.ok(!isOrg(teamOf(id)), `${id} : toujours sans org`);
  mine.userTeamId = "team-falcons";
  mine = again(mine);
  assert.ok(!isOrg(teamOf(id)) && mine.budgets[id] === 0, `${id} : quittée, toujours sans org`);
  // Passée pro avant ce changement : elle garde son argent.
  const pro = oldCareer(id);
  pro.userOrg = { teamId: id };
  pro.budgets[id] = 3;
  reload(pro);
  assert.ok(isOrg(teamOf(id)) && pro.budgets[id] === 3, `${id} : org de l'utilisateur gardée`);

  // Dirigée par l'utilisateur en vraie org, puis en pause : elle n'est pas reclassée sans org.
  let boss = oldCareer(id);
  boss.lateOrgs = [...LATE_ORGS];
  boss = again(reload(boss));
  assert.ok(isOrg(teamOf(id)), `${id} : l'org de l'utilisateur le reste`);

  // Reprise par une nouvelle structure : c'est elle qui reste, avec son argent.
  const taken = oldCareer("team-falcons");
  taken.newOrgs = { [id]: { id: "solary-x", name: "Solary", key: "solary", season: 2 } };
  taken.rosters["solary-x"] = taken.rosters[id];
  taken.coaches["solary-x"] = taken.coaches[id];
  delete taken.rosters[id];
  delete taken.coaches[id];
  taken.budgets["solary-x"] = 50;
  reload(taken);
  assert.ok(!teamOf(id) && isOrg(teamOf("solary-x")) && taken.budgets["solary-x"] === 50 && taken.budgets[id] === 0, `${id} : reprise par une autre org`);
}

// Marque écrite par la première version, pour Team Vision seule.
const first = oldCareer("team-falcons");
first.visionWithoutOrg = true;
reload(first);
assert.ok(!isOrg(teamOf("not")) && isOrg(teamOf("rounds")));
console.log("OK : équipes devenues des orgs.");
