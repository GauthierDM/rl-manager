// @ts-check
// Choix de l'utilisateur pendant une série : règles pures, puis événement rejoué sans changer ce qui a été vu.
// Lancer : node tests/competition/tactics.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { startCareer, finishUserWindow, refuseTransfer } from "../../src/app/career.js";
import {
  playNext, liveRun, liveView, nextSeries, viewDone, startSeries, decideBetweenGames, markSeriesSeen, skipStep, userTactics, availableSubs, lineupNow, timeoutUsed, playedLines,
} from "../../src/app/liveSeason.js";
import { styleEdge, styleFit, favouriteStyle, momentum, rolesBonus, gameBonus, newPlan, defaultTactics, lineupAt } from "../../src/domain/competition/match/tactics.js";
import { TACTICS } from "../../src/domain/rules/matchRules.js";
import { ensureSeason } from "../../src/app/liveSeason.js";

// 1. Règles pures.
const mk = (/** @type {string} */ id, /** @type {Record<string, number>} */ over = {}) => ({ id, stats: { attack: 80, mechanics: 80, defense: 80, gameSpeed: 80, mental: 80, goalkeeping: 80, ...over } });
assert.equal(styleEdge("aggressive", "boostControl"), TACTICS.edge);
assert.equal(styleEdge("boostControl", "aggressive"), -TACTICS.edge);
assert.equal(styleEdge("balanced", "aggressive"), 0);
const attackers = [mk("a", { attack: 95, mechanics: 95 }), mk("b", { attack: 92, mechanics: 90 }), mk("c")];
assert.equal(favouriteStyle(attackers), "aggressive");
assert.equal(styleFit("aggressive", attackers), TACTICS.fitMax);
assert.ok(styleFit("counter", attackers) < 0);
const wins = (/** @type {string} */ s) => [...s].map((x) => ({ aWins: x === "A" }));
assert.equal(momentum([], 0), 0);
assert.equal(momentum(wins("BA"), 0), TACTICS.momentum.win);
assert.equal(momentum(wins("AAAA"), 0), TACTICS.momentum.max);
assert.equal(momentum(wins("AAAA"), 1), 0);
const keeper = [mk("k", { defense: 95, goalkeeping: 95 }), mk("x", { defense: 70, goalkeeping: 70 }), mk("y")];
assert.ok(rolesBonus({ ...defaultTactics(), lastMan: "k" }, keeper) > 0 && rolesBonus({ ...defaultTactics(), lastMan: "x" }, keeper) < 0);
const ctx = { side: /** @type {0} */ (0), mine: attackers, theirs: attackers, theirStyle: /** @type {const} */ ("balanced"), rng: () => 0.9 };
const losing = wins("BB");
const plain = gameBonus({ ...ctx, plan: newPlan(defaultTactics()), games: losing });
const calm = gameBonus({ ...ctx, plan: { ...newPlan(defaultTactics()), timeout: { kind: "calm", beforeGame: 2 } }, games: losing });
assert.ok(calm.theirs < plain.theirs && calm.mine > plain.mine, "le temps mort casse l'élan adverse");
assert.deepEqual(lineupAt(["a", "b", "c"], { ...newPlan(defaultTactics()), subs: [{ beforeGame: 2, outId: "c", inId: "d" }] }, 2), ["a", "b", "d"]);

// 2. Événement rejoué : ce qui a été vu ne bouge pas, les stats restent justes, rien n'est compté deux fois.
const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const user = /** @type {any} */ (state.teams.find((t) => t.id === "karmine-corp"));
state.career = /** @type {any} */ ({ season: 1, userTeamId: user.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])), worlds: {}, history: [], seenSeason: true, prospects: [], retired: {} });
startCareer();
for (const o of state.career.market.offers) refuseTransfer(o.id);
finishUserWindow();
ensureSeason();
playNext();
assert.ok(liveRun().pending && !viewDone(), "l'étape attend l'utilisateur");
const ageBefore = JSON.stringify(state.players[user.playerIds[0]].stats);
const sum = (/** @type {string} */ k) => Object.values(state.seasonStats).reduce((s, x) => s + x[k], 0);
const seenGames = (/** @type {any} */ s, /** @type {number} */ n) => JSON.stringify(s.games.slice(0, n).map((/** @type {any} */ g) => [g.scoreA, g.scoreB, g.mvpId, g.events.length]));
userTactics().style = "aggressive";
let decisions = 0;
let guard = 0;
while (!viewDone() && guard++ < 30) {
  const played = JSON.stringify(playedLines());
  startSeries();
  assert.equal(JSON.stringify(playedLines()), played, "résultats déjà montrés inchangés");
  for (let seen = 1; seen < nextSeries().games.length; seen++) {
    const before = seenGames(nextSeries(), seen);
    const index = nextSeries().logIndex;
    const [out] = lineupNow(seen);
    const inId = availableSubs(seen)[0];
    /** @type {any[]} */
    const choices = [{ type: "style", style: "counter" }, timeoutUsed(seen) ? null : { type: "calm" }, inId && seen === 1 ? { type: "sub", outId: out, inId } : null].filter(Boolean);
    for (const choice of choices) {
      const res = decideBetweenGames(seen, choice);
      assert.ok(!("error" in res), JSON.stringify(res));
      decisions++;
      assert.equal(seenGames(nextSeries(), seen), before, "manches vues inchangées");
      assert.equal(nextSeries().logIndex, index);
      if (choice.type === "sub") assert.ok(!nextSeries().games[seen]?.lines[out] && nextSeries().games[seen]?.lines[inId], "le remplaçant joue la suite");
    }
  }
  const s = nextSeries();
  const need = Math.floor(s.bestOf / 2) + 1;
  assert.equal(Math.max(s.scoreA, s.scoreB), need);
  assert.equal(s.games.length, s.scoreA + s.scoreB);
  // Copie de sauvegarde : l'étape en attente se recharge.
  state.career.currentRun = JSON.parse(JSON.stringify(state.career.currentRun));
  ensureSeason();
  markSeriesSeen();
}
assert.ok(decisions > 0);
assert.ok(!liveRun().pending, "étape close après le dernier match");
assert.notEqual(JSON.stringify(state.players[user.playerIds[0]].stats) === ageBefore && state.career.seasonGrowth === 0, true, "progression appliquée une fois, à la fin");
const mine = liveView().series.reduce((/** @type {number} */ n, /** @type {any} */ s) => n + s.games.length, 0);
const max = Math.max(...user.playerIds.map((/** @type {string} */ id) => state.seasonStats[id]?.games ?? 0));
assert.ok(max <= mine, `${max} manches comptées pour ${mine} jouées`);
assert.equal([...user.playerIds, user.coachId].reduce((n, id) => n + (state.seasonStats[id]?.games ?? 0), 0), 3 * mine, "chaque manche comptée une fois");
assert.ok(sum("goals") > 0);
playNext(); // Kick-Off
skipStep();
assert.equal(liveRun().run.kickoff.ranking.length, 8);
playNext();
skipStep();
assert.ok(!liveRun().pending && viewDone());
assert.equal(liveRun().run.stepIndex, 3, "Open 1, Kick-Off, Open 2");
assert.equal(liveRun().run.splits[0].opens.length, 2 * liveRun().run.regions.length);
console.log(`OK : tactiques (${decisions} choix).`);

// 3. Statistiques d'après-match : totaux cohérents avec les manches.
const { seriesStats } = await import("../../src/domain/competition/match/seriesStats.js");
playNext();
startSeries();
const played = nextSeries();
const stats = /** @type {any} */ (seriesStats(played.games));
assert.equal(stats.sides[0].goals, played.games.reduce((/** @type {number} */ n, /** @type {any} */ g) => n + g.scoreA, 0));
assert.equal(stats.sides[0].possession + stats.sides[1].possession, 100);
assert.equal(stats.shots.length, stats.sides[0].shots + stats.sides[1].shots);
assert.ok(stats.shots.every((/** @type {any} */ s) => s.x >= 0 && s.x <= 1 && s.xg > 0 && s.xg < 1));
assert.equal(seriesStats([{ ...played.games[0], ball: null }]), null);
console.log("OK : statistiques de match.");
