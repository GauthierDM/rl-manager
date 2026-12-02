// @ts-check
// Promotions des académies IA (02/12/2026) : titulaire, réserve, dernière chance à 18 ans, bilan des anciennes sauvegardes.
// Lancer depuis la racine du projet : node sim/testAiPromotions.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { ovrOf, regionLevel } from "../../src/domain/players/players.js";
import { ACADEMY, LOANS } from "../../src/domain/rules/economy.js";
import { rosterTarget } from "../../src/domain/clubs/lineup.js";
import { promoteReady } from "../../src/domain/academy/aiAcademies.js";
import { backfillAiPromotions } from "../../src/domain/academy/academyRecords.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const world = /** @type {any} */ ({ teams: state.teams, players: state.players, prospects: [] });
const rng = () => 0.5;

const team = /** @type {any} */ (state.teams.find((t) => t.id === "gentle-mates"));
const base = state.players[team.playerIds[0]];
/** Jeune d'académie au niveau voulu (toutes les stats à la même valeur). */
const kid = (/** @type {string} */ id, /** @type {number} */ age, /** @type {number} */ level) => /** @type {any} */ ({
  ...structuredClone(base), id, name: id, age, potential: 95, teamId: null, teamName: "", homeClubId: undefined,
  stats: Object.fromEntries(Object.keys(base.stats).map((k) => [k, level])), contract: { teamId: null, salary: 15, seasonsLeft: 0 },
});
const weakestOvr = () => Math.min(...team.playerIds.map((/** @type {string} */ id) => ovrOf(state.players[id])));
const ready = regionLevel(team.region) - 18;

// Roster plein, place de réserve libre : un jeune prêt mais loin du niveau reste à l'académie…
team.playerIds = team.playerIds.slice(0, rosterTarget(team));
const far = kid("far", 16, ready + 1);
const academy = /** @type {any} */ ({ founded: 1, region: team.region, players: [far], coach: null, left: [] });
assert.ok(ovrOf(far) < weakestOvr() - ACADEMY.ai.reserveGap, "jeune loin du niveau");
assert.deepEqual(promoteReady(world, team, academy, rng), [], "loin du niveau : pas de promotion");
// … sauf à 18 ans (dernière chance avant de partir libre) : il entre en réserve.
far.age = ACADEMY.maxAge;
assert.deepEqual(promoteReady(world, team, academy, rng, { lastChance: true }), ["far"], "dernière chance : promu en réserve");
assert.equal(team.playerIds.length, rosterTarget(team) + LOANS.aiReserveMax, "en réserve, personne n'est libéré");
assert.equal(far.teamId, team.id);
assert.equal(far.homeClubId, team.id, "club formateur noté");

// Réserve pleine : un jeune meilleur que le moins bon joueur (+ promoteMargin) le remplace.
const star = kid("star", 17, Math.ceil(weakestOvr() + ACADEMY.ai.promoteMargin + 1));
academy.players = [star, kid("young", 12, 90)];
const size = team.playerIds.length;
assert.deepEqual(promoteReady(world, team, academy, rng), ["star"], "un 12 ans n'est jamais promu");
assert.equal(team.playerIds.length, size, "le moins bon joueur est libéré");
assert.equal(world.prospects.length, 1);

// Au plus promotionsPerSeason par intersaison.
team.playerIds = team.playerIds.slice(0, 1);
academy.players = ["a", "b", "c"].map((id) => kid(id, 16, ready + 5));
assert.equal(promoteReady(world, team, academy, rng).length, ACADEMY.ai.promotionsPerSeason);

// Ancienne sauvegarde : promotions IA retrouvées depuis les joueurs (academyJoin + club formateur), une seule fois.
const career = /** @type {any} */ ({ season: 10, userTeamId: "mibr", academyRecords: {} });
const promoted = { id: "p1", name: "P1", age: 19, proYears: 2, homeClubId: "gentle-mates", academyJoin: { season: 3 } };
const user = { id: "p2", name: "P2", age: 18, proYears: 1, homeClubId: "mibr", academyJoin: { season: 5 } };
const bought = { id: "p3", name: "P3", age: 22, proYears: 4, homeClubId: "gentle-mates" }; // jamais passé par une académie
backfillAiPromotions(career, [promoted, user, bought], { "gentle-mates": {} });
assert.deepEqual(career.academyRecords["gentle-mates"].promoted, [{ id: "p1", name: "P1", season: 8, age: 17 }]);
assert.equal(career.academyRecords.mibr, undefined, "l'académie de l'utilisateur garde ses propres données");
backfillAiPromotions(career, [{ ...promoted, id: "p4" }], { "gentle-mates": {} });
assert.equal(career.academyRecords["gentle-mates"].promoted.length, 1, "rattrapage fait une seule fois");

console.log("testAiPromotions OK");
