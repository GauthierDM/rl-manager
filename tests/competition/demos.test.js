// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" tests/competition/demos.test.js
// Démos du moteur de match : moyennes par niveau (replays : pros 9,2 par manche, C3 / GC1 7,6), variance réaliste,
// prolongation au prorata, quelques démolisseurs plutôt qu'une répartition uniforme.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { rateTeam } from "../../src/domain/clubs/rating.js";
import { simulateGame, DEMOS_PER_TEAM, REGULATION_SEC } from "../../src/domain/competition/match/matchEngine.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));

/** Générateur à graine (mulberry32). */
function seeded(/** @type {number} */ seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const teams = [...state.teams].sort((a, b) => b.rating - a.rating).slice(0, 8);
const engineTeam = (/** @type {any} */ team) => {
  const rate = rateTeam(team, 0);
  return { rate, team: { id: team.id, players: rate.ratings.map(({ id, r }) => ({ id, name: state.players[id].name, stats: state.players[id].stats, r })) } };
};

const rng = seeded(42);
const N = 6000;
for (const level of /** @type {("pro" | "academie" | "amateur")[]} */ (["pro", "academie", "amateur"])) {
  let total = 0;
  let perMinute = 0;
  let squares = 0;
  let zero = 0;
  /** @type {Record<string, number>} */
  const byPlayer = {};
  /** @type {Record<string, number>} */
  const games = {};
  for (let k = 0; k < N; k++) {
    const a = engineTeam(teams[k % 8]);
    const b = engineTeam(teams[(k + 3) % 8]);
    const g = simulateGame({ teams: [a.team, b.team], aWins: rng() < 0.5, avgA: a.rate.avg, avgB: b.rate.avg, level }, rng);
    const demos = g.events.filter((e) => e.type === "demo");
    total += demos.length;
    squares += demos.length ** 2;
    perMinute += demos.length / (g.duration / 60);
    if (demos.length === 0) zero++;
    assert.equal(demos.reduce((s) => s + 1, 0), Object.values(g.lines).reduce((s, l) => s + l.demos, 0), "une ligne de stats par démo");
    for (const d of demos) {
      assert.notEqual(g.rosters[d.side].includes(d.victimId ?? ""), true, "la victime est adverse");
      byPlayer[d.playerId ?? ""] = (byPlayer[d.playerId ?? ""] ?? 0) + 1;
    }
    for (const id of [...g.rosters[0], ...g.rosters[1]]) games[id] = (games[id] ?? 0) + 1;
  }
  const mean = total / N;
  const sd = Math.sqrt(squares / N - mean ** 2);
  const expected = 2 * DEMOS_PER_TEAM[level];
  // Moyenne par 5 minutes de jeu (prolongations au prorata) au niveau attendu.
  assert.ok(Math.abs((perMinute / N) * (REGULATION_SEC / 60) - expected) < 0.2, `${level} : ${((perMinute / N) * 5).toFixed(2)} démos par 5 min, attendu ${expected}`);
  // Moyenne par manche un peu au-dessus (les prolongations rallongent).
  assert.ok(mean > expected - 0.1 && mean < expected + 0.6, `${level} : ${mean.toFixed(2)} démos par manche`);
  // Variance plus large qu'une loi de Poisson, mais pas de manches folles.
  assert.ok(sd > Math.sqrt(expected) && sd < expected, `${level} : écart type ${sd.toFixed(2)}`);
  assert.ok(zero / N < 0.03, `${level} : ${((100 * zero) / N).toFixed(1)} % de manches sans démo`);
  // Quelques démolisseurs : les meilleurs font nettement plus que la moyenne.
  const rates = Object.keys(games).map((id) => (byPlayer[id] ?? 0) / games[id]).sort((x, y) => y - x);
  const avgRate = rates.reduce((s, r) => s + r, 0) / rates.length;
  assert.ok(rates[0] > 1.8 * avgRate, `${level} : meilleur démolisseur ${rates[0].toFixed(2)} contre ${avgRate.toFixed(2)} en moyenne`);
  assert.ok(rates[rates.length - 1] < 0.6 * avgRate, `${level} : joueur le plus discret ${rates[rates.length - 1].toFixed(2)}`);
  console.log(`${level} : ${mean.toFixed(2)} démos par manche (écart type ${sd.toFixed(2)}), ${(mean / 6).toFixed(2)} par joueur ; par joueur de ${rates[rates.length - 1].toFixed(2)} à ${rates[0].toFixed(2)}`);
}
console.log("demos OK");
