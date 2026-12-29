// @ts-check
// Vie de l'équipe : entraînement, fatigue, entente, capitaine, discussions, promesses, et branchement sur la saison.
// Lancer : node tests/clubs/teamLife.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { startCareer, finishUserWindow, refuseTransfer, changeTraining, chooseCaptain, talkToPlayer } from "../../src/app/career.js";
import { playNext, skipStep, liveView } from "../../src/app/liveSeason.js";
import { TEAM_LIFE } from "../../src/domain/rules/teamLifeRules.js";
import { afterEvent, chemistryBonus, chemistryEvents, captainBonus, fatigueMalus, fatigueOf, setTraining, talkTo, teamLifeOf, teamLifeBonus, affinity, needsCaptain } from "../../src/domain/clubs/teamLife.js";

const mk = (/** @type {string} */ id, over = {}) => /** @type {any} */ ({
  id, name: id, region: "EU", nationality: "fr", potential: 95, age: 18, contract: { seasonsLeft: 2 },
  stats: { mechanics: 80, gameSpeed: 80, attack: 80, defense: 80, goalkeeping: 80, mental: 80, pressure: 60, reactivity: 80 }, ...over,
});
/** @type {Record<string, any>} */
const players = { a: mk("a"), b: mk("b"), c: mk("c"), d: mk("d"), z: mk("z", { fatigue: 50 }) };
const world = { teams: [{ id: "me", playerIds: ["a", "b", "c", "d"] }, { id: "ai", playerIds: ["z"] }], players };
const career = /** @type {any} */ ({ season: 1, userTeamId: "me" });
const event = (over = {}) => ({ kind: "open", field: null, games: { a: 20, b: 20, c: 20 }, lineup: ["a", "b", "c"], ...over });

// Entraînement et fatigue.
assert.equal(setTraining(players.a, { load: "hard", focus: "attack" }), null);
assert.ok(setTraining(players.a, { load: "x" }));
const r1 = afterEvent(career, world, event(), { rng: () => 0.01 });
assert.deepEqual(r1.gains, [{ playerId: "a", stat: "attack" }]);
assert.equal(players.a.stats.attack, 81);
assert.ok(fatigueOf(players.a) > fatigueOf(players.b) && fatigueOf(players.d) === 0);
assert.equal(players.z.fatigue, undefined, "fatigue effacée hors du club");
players.b.fatigue = 100;
assert.equal(fatigueMalus(players.b), TEAM_LIFE.fatigue.maxMalus);
const r2 = afterEvent(career, world, event(), { rng: () => 0.01 });
assert.deepEqual(r2.burnouts, ["b"]);
assert.ok(players.b.injury.burnout && players.b.injury.eventsLeft === TEAM_LIFE.fatigue.burnoutEvents);
delete players.b.injury;
players.c.potential = 0;
players.c.training = { load: "hard", focus: "attack" };
assert.equal(afterEvent(career, world, event(), { rng: () => 0.01 }).gains.some((g) => g.playerId === "c"), false, "jamais au-dessus du potentiel");
players.a.fatigue = 80;
afterEvent(career, world, event({ kind: "window" }));
assert.equal(players.a.fatigue, 80 - TEAM_LIFE.fatigue.window);

// Entente : elle monte ensemble, un changement en fait perdre.
const life = teamLifeOf(career);
const together = chemistryEvents(life, ["a", "b", "c"]);
assert.equal(together, TEAM_LIFE.chemistry.start + 3);
assert.ok(chemistryEvents(life, ["a", "b", "d"]) < together);
assert.ok(chemistryBonus(life, [players.a, players.b, players.c]) > chemistryBonus(life, [players.a, players.b, players.d]) - 0.7);
assert.equal(affinity(players.a, players.b), affinity(players.b, players.a));

// Capitaine : plus fort sous pression, seulement s'il joue.
players.a.stats.mental = 95;
assert.ok(captainBonus(players.a, 2) > captainBonus(players.a, 0) && captainBonus(players.a, 0) > 0);
life.captainId = "a";
const trio = [players.a, players.b, players.c];
const withCaptain = teamLifeBonus(career, "me", trio, 0);
life.captainId = "d";
assert.ok(withCaptain > teamLifeBonus(career, "me", trio, 0));
assert.equal(teamLifeBonus(career, "ai", trio, 0), 0);

// Discussions et promesses.
players.d.morale = 40;
assert.equal(/** @type {any} */ (talkTo(career, players.d, "promiseStarter")).delta, TEAM_LIFE.promises.made);
assert.ok("error" in talkTo(career, players.d, "reassure"), "une discussion par événement");
const morale = players.d.morale;
afterEvent(career, world, event());
assert.ok(players.d.morale === morale, "un événement raté est toléré");
const broken = afterEvent(career, world, event());
assert.deepEqual(broken.promises, [{ playerId: "d", kind: "starter", kept: false }]);
assert.ok(players.d.morale < morale && teamLifeOf(career).promises.length === 0);
talkTo(career, players.a, "promiseMajor");
assert.equal(afterEvent(career, world, event({ kind: "major", field: ["me"] })).promises[0].kept, true);

// Branchement : une saison en direct garde la forme et l'entente, et se recharge.
const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const user = /** @type {any} */ (state.teams.find((t) => t.id === "karmine-corp"));
state.career = /** @type {any} */ ({ season: 1, userTeamId: user.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])), worlds: {}, history: [], seenSeason: true, prospects: [], retired: {} });
startCareer();
for (const o of state.career.market.offers) refuseTransfer(o.id);
finishUserWindow();
const [p1] = user.playerIds;
assert.equal(changeTraining(p1, { load: "hard" }), null);
assert.ok(changeTraining("nobody", { load: "hard" }));
assert.equal(chooseCaptain(p1), null);
assert.ok("result" in talkToPlayer(p1, "reassure"));
playNext();
skipStep();
assert.ok(liveView().life && fatigueOf(state.players[p1]) >= 0);
assert.ok(/** @type {any} */ (state.players[p1]).recent.length === 1);
assert.equal(JSON.parse(JSON.stringify(state.career)).teamLife.chemistry.events, TEAM_LIFE.chemistry.start + 1);
// Capitaine obligatoire : seulement pour les carrières créées avec la règle, et de nouveau s'il quitte le club.
const club = { playerIds: [p1] };
assert.equal(needsCaptain({}, club), false);
assert.equal(needsCaptain({ captainRequired: true }, club), true);
assert.equal(needsCaptain({ captainRequired: true, teamLife: { captainId: p1 } }, club), false);
assert.equal(needsCaptain({ captainRequired: true, teamLife: { captainId: "gone" } }, club), true);
console.log("OK : vie de l'équipe.");
