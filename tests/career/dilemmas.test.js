// @ts-check
// Choix entre deux tournois : tirage, effets de chaque choix, et saison qui attend la réponse aux joueurs.
import assert from "node:assert/strict";
import { answerDilemma, bonusFor, dilemmaChoices, drawDilemma } from "../../src/domain/career/dilemmas.js";
import { waitingPlayers } from "../../src/domain/career/inbox.js";
import { FR } from "../../src/shared/i18n/locales/fr.js";

const man = (/** @type {string} */ id, /** @type {number} */ v) => ({ id, name: id.toUpperCase(), age: 20, role: "player", nationality: "fr", stats: { attack: v, defense: v, goalkeeping: v, mechanics: v, gameSpeed: v, reactivity: v, mental: v, pressure: v }, potential: 90, morale: 50, contract: { seasonsLeft: 2, salary: 200, teamId: "me" } });
const make = () => {
  const players = /** @type {Record<string, any>} */ ({ a: man("a", 80), b: man("b", 85), c: man("c", 75), k: { ...man("k", 60), role: "coach", stats: { coaching: 90, mental: 50, pressure: 50 } } });
  const team = { id: "me", name: "Me", org: true, region: "EU", rating: 80, playerIds: ["a", "b", "c"], coachId: "k" };
  const teams = [team, { id: "rich", name: "Rich", org: true, region: "EU", rating: 90, playerIds: [] }];
  return { players, team, teams, career: /** @type {any} */ ({ season: 1, budgets: { me: 500 }, inbox: [] }) };
};
/** Tirage forcé d'un sujet. */
const force = (/** @type {string} */ kind) => {
  for (let i = 0; i < 200; i++) {
    const w = make();
    let n = 0;
    const rng = () => (n++ ? Math.random() : 0);
    if (drawDilemma(w.career, w.team, w, "Open 1", rng) && w.career.inbox[0].dilemma === kind) return { ...w, m: w.career.inbox[0] };
  }
  throw new Error(`jamais tiré : ${kind}`);
};

{
  const w = make();
  assert.equal(drawDilemma(w.career, w.team, w, "Open 1", () => 0.99), false, "pas à chaque événement");
}
for (const kind of ["clash", "wrist", "courted"]) {
  const keys = dilemmaChoices(force(kind).m, make().team, make().players).map((c) => c.key);
  for (const key of keys) for (const luck of [0.01, 0.99]) {
    const w = force(kind);
    assert.ok(/** @type {any} */ (FR)[w.m.key], w.m.key);
    assert.equal(waitingPlayers(w.career, w.team).length, 1, "la saison attend");
    assert.equal(answerDilemma(w.career, w.m.id, key, w, () => luck), null);
    assert.equal(waitingPlayers(w.career, w.team).length, 0, "la saison peut reprendre");
    assert.ok(/** @type {any} */ (FR)[w.m.outcome.text], w.m.outcome.text);
    assert.ok(answerDilemma(w.career, w.m.id, key, w), "un seul choix");
  }
  for (const c of dilemmaChoices(force(kind).m, make().team, make().players)) assert.ok(/** @type {any} */ (FR)[c.label] && /** @type {any} */ (FR)[c.help], c.label);
}
{
  const w = force("clash"), [won, lost] = [w.players[w.m.playerId], w.players[w.m.otherId]];
  answerDilemma(w.career, w.m.id, "first", w);
  assert.ok(won.morale > 50 && lost.morale < 50);
}
{
  const w = force("wrist");
  answerDilemma(w.career, w.m.id, "rest", w);
  assert.equal(w.players[w.m.playerId].injury.eventsLeft, 1);
}
{
  const w = force("courted");
  assert.equal(w.m.playerId, "b", "la star");
  w.career.budgets.me = 0;
  assert.ok(answerDilemma(w.career, w.m.id, "bonus", w), "pas d'argent, pas de prime");
  assert.equal(bonusFor(w.players.b), 20);
  w.team.playerIds = ["a", "c"];
  assert.equal(waitingPlayers(w.career, w.team).length, 0, "parti du club, il n'attend plus rien");
}
console.log("OK : choix entre deux tournois");
