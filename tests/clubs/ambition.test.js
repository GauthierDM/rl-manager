// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/testAmbition.js
// Ambition et objectifs qui suivent le niveau réel des équipes (sim/ambition.js, sim/objectives.js).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { ovrOf, shiftOvr } from "../../src/domain/players/players.js";
import { lineupIds } from "../../src/domain/clubs/lineup.js";
import { clubOf } from "../../src/domain/clubs/clubs.js";
import { standingOf, reviewAmbitions } from "../../src/domain/clubs/ambition.js";
import { goalFor, seasonGoals } from "../../src/domain/clubs/objectives.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));

/** @param {any} [extra] */
const newCareer = (extra = {}) => {
  state.career = /** @type {any} */ ({ season: 3, userTeamId: "", budgets: {}, history: [], clubs: {}, ...extra });
  return /** @type {any} */ (state.career);
};

// Une petite org d'EU, poussée au sommet de sa région (titulaires à 94/89/87, comme le MIBR de Gauthier).
const eu = state.teams.filter((t) => t.region === "EU" && t.org !== false);
let career = newCareer();
const small = eu.find((t) => clubOf(t).style === "underdog");
assert.ok(small, "une org underdog en EU");
const starters = lineupIds(small, state.players).map((id) => state.players[id]);
const saved = starters.map((p) => ({ ...p.stats }));
[94, 89, 87].forEach((target, i) => shiftOvr(starters[i], target - ovrOf(starters[i])));

let standing = standingOf(small, state.teams, state.players, career.history);
assert.ok(standing.rank <= 2, "dans le top 2 de la région");
assert.equal(standing.tier, "elite");
assert.equal(goalFor(small, state.teams, state.players), "title", "niveau elite : un titre, même avant la revue");

let changes = reviewAmbitions(career, state.teams, state.players);
assert.deepEqual(changes[small.id], { from: "underdog", to: "superTeam" }, "underdog au sommet : super team");
assert.deepEqual(clubOf(small).earned, { base: "underdog", style: "superTeam" });
assert.equal(career.ambitionSeason, 3);

// Le niveau retombe : retour à la mentalité d'origine.
starters.forEach((p, i) => (p.stats = { ...saved[i] }));
shiftOvr(starters[0], -10);
changes = reviewAmbitions(career, state.teams, state.players);
assert.equal(clubOf(small).style, "underdog", "niveau perdu : mentalité d'origine");
assert.equal(clubOf(small).earned, null);
starters.forEach((p, i) => (p.stats = { ...saved[i] }));

// Titre récent : une équipe du top 4 de sa région reste au plus haut niveau ; un titre trop ancien ne compte plus.
career = newCareer();
const fourth = eu
  .map((t) => ({ t, rank: standingOf(t, state.teams, state.players).rank }))
  .find((x) => x.rank === 4)?.t;
assert.ok(fourth);
const won = { season: 2, champion: fourth.id, splits: [{ major: { ranking: [] } }], worlds: { field: [fourth.id], ranking: [fourth.id] } };
const empty = { season: 0, champion: "x", splits: [{ major: { ranking: [] } }], worlds: { field: [], ranking: [] } };
assert.equal(standingOf(fourth, state.teams, state.players, [won]).tier, "elite", "champion du monde récent du top 4 : elite");
assert.equal(standingOf(fourth, state.teams, state.players, [won, empty, empty, empty]).recentTitles, 0, "titre vieux de 4 saisons : oublié");
assert.equal(goalFor(fourth, state.teams, state.players, [won]), "title");

// Mentalité abaissée par un événement financier (slot de ligue) : pas touchée pendant l'effet.
career = newCareer();
const capped = eu.find((t) => standingOf(t, state.teams, state.players).tier !== "normal");
assert.ok(capped);
clubOf(capped).style = "underdog";
clubOf(capped).styleRestore = { style: "contender", until: 5 };
reviewAmbitions(career, state.teams, state.players);
assert.equal(clubOf(capped).style, "underdog", "styleRestore actif : mentalité gelée");

// Mentalité changée par un événement après une promotion : devient la nouvelle base.
career = newCareer();
const promoted = eu.find((t) => standingOf(t, state.teams, state.players).tier === "strong");
if (promoted) {
  clubOf(promoted).style = "underdog";
  reviewAmbitions(career, state.teams, state.players);
  assert.equal(clubOf(promoted).style, "contender", "top 4 : au moins contender");
  clubOf(promoted).style = "youthProject"; // banqueroute
  reviewAmbitions(career, state.teams, state.players);
  assert.deepEqual(clubOf(promoted).earned, { base: "youthProject", style: "contender" });
}

// Ancienne sauvegarde : mentalités revues et objectifs de la saison recalculés une fois.
career = newCareer({ goals: { season: 3, byTeam: { [small.id]: "notLast" } } });
delete career.ambitionSeason;
const goals = seasonGoals(career, state.teams, state.players);
assert.equal(career.ambitionSeason, 3);
assert.ok(goals[small.id], "objectifs recalculés");
career.goals.byTeam[small.id] = "openTop8";
assert.equal(seasonGoals(career, state.teams, state.players)[small.id], "openTop8", "pas recalculés une deuxième fois");

console.log("OK");
