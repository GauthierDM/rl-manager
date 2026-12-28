// @ts-check
// Une sauvegarde d'avant le 23/12/2026 (décès, dirigeant décédé, maladies longues) reste lisible, sans texte morbide.
// Lancer : node tests/infra/oldSaves.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { isIll, injuryEventsLeft } from "../../src/domain/players/injuries.js";
import { retirementRecap } from "../../src/domain/players/retirements.js";
import { isOrg } from "../../src/domain/players/players.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const load = () => buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
load();
const [mine, gone] = state.teams.filter(isOrg);
const [ill, both] = mine.playerIds;
const career = /** @type {any} */ ({ season: 4, userTeamId: mine.id, budgets: {}, prospects: [], retired: {}, coachPool: [], clubs: {} });
snapshotWorld(career);
career.players[ill].illness = { eventsLeft: 7, ovrLoss: 12 };
career.players[both].illness = { eventsLeft: 5, ovrLoss: 12 };
career.players[both].injury = { eventsLeft: 1 };
career.retired.old = { name: "Old", age: 25, teamName: gone.name, teamId: gone.id, region: "EU", season: 1, diedSeason: 3, deathAge: 27 };
career.withdrawnOrgs = { [gone.id]: { season: 3, name: gone.name, cause: "car", user: false } };
career.myTeam = { teamId: mine.id, season: 3, formerName: mine.name, status: "ranked", cause: "ceoDeath" };
career.dramas = [{ key: "k", kind: "illness", teamId: mine.id, params: {}, seen: false }];
career.history = [{ season: 3, clubEvents: [
  { teamId: gone.id, kind: "ceoDeath", params: { cause: "car", user: 0 } }, { teamId: mine.id, kind: "deathPlayer", params: {} }, { teamId: mine.id, kind: "sponsor", params: { pct: 25 } },
] }];

const saved = JSON.parse(JSON.stringify(career));
load();
state.career = saved;
restoreWorld(saved);

const players = /** @type {any} */ (state.players);
assert.ok(isIll(players[ill]) && injuryEventsLeft(players[ill]) === 3 && !players[ill].illness, "maladie longue : absence de la durée d'une blessure");
assert.deepEqual(players[both].injury, { eventsLeft: 1 }, "la blessure en cours est gardée");
assert.deepEqual(saved.history[0].clubEvents.map((/** @type {any} */ e) => e.kind), ["orgSold", "sponsor"]);
assert.equal(saved.myTeam.cause, "orgSold");
assert.equal(saved.dramas, undefined);
assert.equal(state.teams.find((t) => t.id === gone.id)?.org, false, "l'org retirée l'est toujours, jusqu'à un grand titre");
const recap = retirementRecap(/** @type {any} */ ({ season: 1, offseason: { retired: ["old"] }, retired: saved.retired, players, coachPool: [], userTeamId: mine.id }));
assert.equal(recap.players[0].fate, "retired");

// Équipes renommées le 28/12/2026 : l'ancien nom et l'ancien logo dans une carrière d'avant, les nouveaux ensuite.
const nokar = () => /** @type {any} */ (state.teams.find((t) => t.id === "nokar-esports"));
assert.deepEqual([nokar().name, nokar().logo], ["NOKAR Esports", undefined], "carrière d'avant : rien ne change");
const recent = JSON.parse(JSON.stringify({ ...saved, decemberRosters: true }));
load();
state.career = recent;
restoreWorld(recent);
assert.deepEqual([nokar().name, nokar().logo], ["For Fun Esports", "for-fun-esports"], "nouvelle carrière : l'équipe de décembre");
console.log("OK : anciennes sauvegardes lisibles.");
