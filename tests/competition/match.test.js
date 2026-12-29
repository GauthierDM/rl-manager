// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" match/test.js
// Vérifie le moteur de match et la saison étape par étape.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { rateTeam } from "../../src/domain/clubs/rating.js";
import { simulateGame, seriesTimeouts, REGULATION_SEC } from "../../src/domain/competition/match/matchEngine.js";
import { makeGameRecorder } from "../../src/domain/competition/match/gameRecorder.js";
import { createSeasonRun, isRunFinished, playNextStep, seasonResult, SEASON_STEPS } from "../../src/domain/competition/season/seasonRunner.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));

// Manches isolées : score cohérent avec le vainqueur, événements triés, ballon dans le terrain.
const mk = (/** @type {string} */ p, /** @type {number} */ r) => ({
  id: p,
  players: [1, 2, 3].map((i) => ({ id: `${p}${i}`, name: `${p}${i}`, r, stats: { attack: r, mechanics: r, gameSpeed: r, mental: r, goalkeeping: r, defense: r } })),
});
let ot = 0;
let goals = 0;
const N = 5000;
for (let k = 0; k < N; k++) {
  const aWins = Math.random() < 0.5;
  const g = simulateGame({ teams: [mk("A", 85), mk("B", 80)], aWins, avgA: 85, avgB: 80, withBall: k < 200 });
  assert.equal(g.scoreA > g.scoreB, aWins, "le vainqueur décidé a le meilleur score");
  const goalEvents = g.events.filter((e) => e.type === "goal");
  assert.equal(goalEvents.length, g.scoreA + g.scoreB, "un événement par but");
  assert.ok(g.events.every((e, i) => i === 0 || e.t >= g.events[i - 1].t), "événements triés");
  if (g.overtime) {
    ot++;
    assert.ok(g.duration > REGULATION_SEC, "la prolongation allonge la manche");
    const reg = goalEvents.filter((e) => e.t <= REGULATION_SEC);
    assert.equal(reg.filter((e) => e.side === 0).length, reg.filter((e) => e.side === 1).length, "égalité à la fin du temps réglementaire");
  } else assert.ok(goalEvents.every((e) => e.t < REGULATION_SEC), "buts dans le temps réglementaire");
  if (g.ball) assert.ok(g.ball.every((b) => Math.abs(b.x) <= 1.05 && Math.abs(b.y) <= 0.9), "ballon dans le terrain");
  goals += g.scoreA + g.scoreB;
}
console.log(`Buts par manche : ${(goals / N).toFixed(2)} | prolongations : ${((ot / N) * 100).toFixed(1)} %`);
assert.ok(goals / N > 3 && goals / N < 6, "entre 3 et 6 buts par manche en moyenne");

assert.deepEqual(seriesTimeouts([{ aWins: true }, { aWins: true }, { aWins: false }]), [{ beforeGame: 2, side: 1 }], "temps mort après 2 défaites");
assert.deepEqual(seriesTimeouts([{ aWins: true }, { aWins: false }, { aWins: true }]), [], "pas de temps mort sinon");

// Saison étape par étape avec le moteur de match : même structure qu'une saison complète.
state.seasonStats = {};
const run = createSeasonRun(state.teams, 1);
const user = state.teams[0].id;
let userSeries = 0;
let withBall = 0;
const onGame = makeGameRecorder({ withBall: (g) => g.a.id === user || g.b.id === user });
const onSeries = (/** @type {any} */ s) => {
  if (s.a.id !== user && s.b.id !== user) return;
  userSeries++;
  assert.ok(s.eventName, "chaque série connaît son événement");
  assert.equal(s.games.length, s.scoreA + s.scoreB, "un compte rendu par manche");
  withBall += s.games.filter((/** @type {any} */ g) => g.ball).length;
};
let steps = 0;
while (!isRunFinished(run)) {
  playNextStep(run, state.teams, { rate: rateTeam, onGame, onSeries });
  steps++;
  JSON.parse(JSON.stringify(run)); // l'état doit rester sérialisable
}
assert.equal(steps, SEASON_STEPS.length - 1, "sans licences, pas de barrages");
const result = seasonResult(run);
assert.equal(result.worlds.ranking.length, 20, "Worlds : 20 équipes classées");
assert.ok(withBall > 0 && userSeries > 0, "les matchs de l'utilisateur ont une trajectoire de ballon");
const top = Object.entries(state.seasonStats).sort((a, b) => b[1].goals - a[1].goals)[0];
console.log(`Séries de ${user} : ${userSeries} | meilleur buteur : ${state.players[top[0]].name} (${top[1].goals} buts en ${top[1].games} manches)`);
const notes = Object.values(state.seasonStats).filter((s) => s.games >= 10).map((s) => s.score / s.games);
console.log(`Note moyenne : ${(notes.reduce((a, b) => a + b, 0) / notes.length).toFixed(2)} (min ${Math.min(...notes).toFixed(2)}, max ${Math.max(...notes).toFixed(2)})`);
console.log("Match checks passed");
