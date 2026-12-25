// @ts-check
// Coaching confié au coach : tactiques, banc et entraînement, chacun à part. Lancer : node tests/clubs/headCoach.test.js
import "../seed.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import * as C from "../../src/app/career.js";
import * as L from "../../src/app/liveSeason.js";
import { startingProspects } from "../../src/domain/players/regens.js";
import { coachBeforeGame, coachCalls, coachTactics, coachTraining, goodCallChance, undoCoachFrom } from "../../src/domain/clubs/headCoach.js";
import { defaultTactics, newPlan, styleEdge } from "../../src/domain/competition/match/tactics.js";
import { trainingOf } from "../../src/domain/clubs/teamLife.js";
import { seededRng } from "../../src/shared/random.js";

const read = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(read("teams.json"), read("stats.json"), read("careers.json"));
const T = "gentle-mates";
const team = () => /** @type {any} */ (state.teams.find((t) => t.id === T));
const coach = (/** @type {number} */ coaching, /** @type {string} */ trait) => /** @type {any} */ ({ id: "boss", trait, stats: { coaching, mental: coaching } });
const player = (/** @type {string} */ id, /** @type {number} */ v, over = {}) => /** @type {any} */ ({ id, potential: 99, stats: { mechanics: v, gameSpeed: v, attack: v, defense: v, goalkeeping: v, mental: v, pressure: v, reactivity: v }, ...over });

// ---------- Règles ----------
assert.ok(goodCallChance(coach(88, "loyal")) > goodCallChance(coach(50, "loyal")) + 0.3);
const trio = [player("a", 80), player("b", 80), player("c", 80)];
const edge = (/** @type {number} */ level) => {
  let sum = 0;
  for (let i = 0; i < 300; i++) sum += styleEdge(coachTactics(coach(level, "trophies"), { trio, theirStyle: "counter", rng: seededRng(i) }).style, "counter");
  return sum / 300;
};
assert.ok(edge(88) > edge(45) + 0.5, "un bon coach choisit plus souvent le style qui bat l'autre");

/** @returns {any} */
const situation = (over = {}) => ({
  games: [{ aWins: false }, { aWins: false }], side: 0, bestOf: 5, big: true, trio, bench: [player("d", 90)], level: (/** @type {any} */ p) => p.stats.attack,
  theirStyle: "aggressive", gap: () => 0, rng: () => 0, jobs: { tactics: true, bench: true }, ...over,
});
const types = (/** @type {any} */ over, trait = "loyal") => {
  const plan = newPlan(defaultTactics());
  coachBeforeGame(coach(90, trait), plan, situation(over));
  return coachCalls(plan).map((c) => c.type).sort();
};
assert.deepEqual(types({}), ["calm", "style", "sub"]);
assert.deepEqual(types({}, "trophies"), ["motivate", "style", "sub"], "le fonceur remotive");
assert.deepEqual(types({ jobs: { tactics: true, bench: false } }), ["style"]);
assert.deepEqual(types({ jobs: { tactics: false, bench: true } }), ["calm", "sub"]);
assert.deepEqual(types({ games: [{ aWins: true }] }), [], "rien à changer quand on gagne");

// Reprendre la main efface ses choix pas encore vus, jamais ceux de l'utilisateur ni les manches vues.
const plan = newPlan(defaultTactics());
plan.styleFrom.push({ game: 1, style: "counter" });
coachBeforeGame(coach(90, "loyal"), plan, situation());
undoCoachFrom(plan, 3);
assert.equal(coachCalls(plan).length, 2);
undoCoachFrom(plan, 2);
assert.equal(coachCalls(plan).length, 0);
assert.equal(plan.styleFrom.length, 1);

// Entraînement : repos des fatigués, jamais de surmenage, même avec un mauvais coach.
const tired = player("t", 70, { fatigue: 85 });
const fresh = player("f", 70, { fatigue: 5 });
coachTraining(coach(35, "trophies"), [tired], () => 0.99);
assert.equal(trainingOf(tired).load, "rest");
coachTraining(coach(90, "loyal"), [fresh], () => 0);
assert.equal(trainingOf(fresh).load, "hard");
assert.ok(trainingOf(fresh).focus);

// ---------- Dans la saison ----------
state.career = /** @type {any} */ ({ season: 1, userTeamId: T, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])), worlds: {}, history: [], seenSeason: true, settings: { sacking: false }, retired: {}, prospects: startingProspects(Math.random, state.teams) });
C.startCareer();
const settle = () => {
  const m = state.career.market;
  for (const o of m.offers) C.refuseTransfer(o.id);
  for (const x of m.renewals ?? []) if (x.status === "pending") C.letGo(x.playerId);
  for (let i = 0; i < 5 && m.candidates.length; i++) C.signRecruit(m.candidates[0].id);
  C.finishUserWindow();
};
settle();
const scores = () => JSON.stringify(L.nextSeries()?.games.map((/** @type {any} */ g) => [g.scoreA, g.scoreB]));
const mine = { ...L.userTactics(), style: /** @type {const} */ ("aggressive") };
state.career.tactics = { ...mine };
if (!team().coachId) throw new Error("équipe de test sans coach");
L.playNext();
assert.equal(L.tacticsNow().style, "aggressive");
const alone = scores();

// Un seul travail confié : les deux autres restent à l'utilisateur.
assert.equal(L.handOverCoaching("bench", true), null);
assert.ok(L.bossOf("bench") && !L.bossOf("tactics") && !L.bossOf("training"));
assert.equal(L.tacticsNow().style, "aggressive");
assert.equal(L.handOverCoaching("bench", false), null);
assert.equal(scores(), alone, "reprendre la main redonne la même suite");

assert.equal(L.handOverCoaching("all", true), null);
assert.ok(L.bossOf("tactics") && L.bossOf("bench") && L.bossOf("training"));
assert.ok(L.tacticsNow().kickoff && L.tacticsNow().lastMan, "le coach donne ses consignes");
assert.ok(team().playerIds.every((/** @type {string} */ id) => trainingOf(state.players[id]).focus));
L.startSeries();
// Manche vue, puis main reprise : le passé ne bouge pas, même après une sauvegarde relue.
L.markGameSeen(1);
const first = JSON.stringify(L.nextSeries().games[0].events);
state.career = JSON.parse(JSON.stringify(state.career));
L.handOverCoaching("tactics", false);
L.handOverCoaching("tactics", true);
L.handOverCoaching("all", false);
assert.equal(JSON.stringify(L.nextSeries().games[0].events), first);
assert.deepEqual(L.nextSeries().coachCalls.filter((/** @type {any} */ c) => c.game >= 1), []);
assert.equal(state.career.tactics.style, "aggressive", "les réglages de l'utilisateur sont gardés");

// Une saison entière avec le coach : il fait des choix, rien ne casse, personne ne finit épuisé par sa faute.
L.handOverCoaching("all", true);
let calls = 0;
for (let i = 0; i < 12 && !L.seasonFinished(); i++) {
  while (!L.viewDone()) {
    L.startSeries();
    calls += L.nextSeries().coachCalls.length;
    L.markSeriesSeen();
  }
  L.playNext();
  if (state.career.market.phase !== 3) settle();
}
assert.ok(calls > 0, "le coach a agi pendant la saison");
const had = team().coachId;
team().coachId = null;
assert.equal(L.bossOf("tactics"), null, "plus de coach : l'utilisateur a la main");
assert.equal(L.handOverCoaching("all", true), "Your team has no coach.");
team().coachId = had;
console.log(`OK : coaching confié au coach (${calls} choix en une saison).`);
