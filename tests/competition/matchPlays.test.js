// @ts-check
// Jeu à l'écran d'une manche : les passes et les déplacements racontent bien le compte rendu du moteur, sans le changer.
import assert from "node:assert/strict";
import { simulateGame } from "../../src/domain/competition/match/matchEngine.js";
import { buildPlays } from "../../src/domain/competition/match/matchPlays.js";
import { seededRng } from "../../src/shared/random.js";

const team = (/** @type {string} */ p, /** @type {number} */ r) => ({
  id: p,
  players: [1, 2, 3].map((i) => ({ id: `${p}${i}`, name: `${p}${i}`, r, stats: { attack: r, mechanics: r, gameSpeed: r, mental: r, goalkeeping: r, defense: r } })),
});
let shown = 0, total = 0, passes = 0, far = 0, touches = 0, ms = 0, duels = 0, beaten = 0, goals = 0;
const N = 150;
for (let seed = 1; seed <= N; seed++) {
  const report = simulateGame({ teams: [team("A", 85), team("B", 80)], aWins: seed % 2 === 0, avgA: 85, avgB: 80, withBall: true }, seededRng(seed));
  const before = JSON.stringify(report);
  const start = performance.now();
  const plays = buildPlays(report);
  ms += performance.now() - start;
  assert.equal(JSON.stringify(report), before, "le compte rendu n'est pas modifié");
  assert.ok(plays.moves.every((m, i) => m.t1 >= m.t0 && (i === 0 || m.t0 === plays.moves[i - 1].t1)), "les touches se suivent");
  for (const e of report.events.filter((x) => x.type === "goal")) {
    const chance = plays.chances.find((c) => c.event === e);
    assert.ok(chance, "chaque but est montré");
    const shot = plays.moves.find((m) => m.kind === "shot" && m.t1 === e.t);
    assert.equal(shot?.from, e.playerId, "le buteur tire");
    const pass = plays.moves.filter((m) => m.t1 <= (shot?.t0 ?? 0) && m.kind === "pass").at(-1);
    goals++;
    const rivals = plays.challenges.filter((c) => c.side !== e.side && c.t > (shot?.t0 ?? 0) - 0.3 && c.t <= e.t);
    if (rivals.length) beaten++;
    if (e.assistId) assert.deepEqual([pass?.from, pass?.to], [e.assistId, e.playerId], "la passe décisive vient du passeur");
    const b = plays.ballAt(e.t);
    assert.ok(Math.abs(b.x) > 1 && b.z < 0.31, "le ballon est dans la cage");
  }
  total += report.events.filter((e) => ["goal", "save", "shot"].includes(e.type)).length;
  shown += plays.chances.length;
  passes += plays.moves.filter((m) => m.kind === "pass").length;
  for (const m of plays.moves) {
    if (!m.from) continue;
    const p = plays.playerAt(m.from, m.t0);
    touches++;
    if (Math.hypot(p.x - m.a.x, p.y - m.a.y) > 0.15) far++;
  }
  for (let t = 0; t <= report.duration; t += 1.7) {
    for (const p of [...report.rosters.flat().map((id) => plays.playerAt(id, t)), plays.ballAt(t)]) {
      assert.ok(Number.isFinite(p.x + p.y + p.z) && Math.abs(p.x) <= 1.2 && Math.abs(p.y) <= 1 && p.z >= 0 && p.z <= 1.2, `position dans le terrain (${JSON.stringify(p)})`);
    }
  }
  duels += plays.challenges.length;
  for (const c of plays.challenges) {
    const p = plays.playerAt(/** @type {string} */ (c.id), c.t);
    assert.ok(p.z > 0.1, "un défenseur au duel est en l'air");
    assert.ok(!plays.moves.some((m) => m.from === c.id && Math.abs(m.t0 - c.t) < 0.1), "il ne touche pas le ballon à cet instant");
  }
  const again = buildPlays(report);
  assert.deepEqual(again.moves, plays.moves, "la même manche redonne les mêmes passes");
}
console.log(`Actions montrées : ${((shown / total) * 100).toFixed(1)} % | passes par manche : ${(passes / N).toFixed(0)} | touches loin du joueur : ${((far / touches) * 100).toFixed(1)} % | ${(ms / N).toFixed(1)} ms par manche`);
console.log(`Duels par manche : ${(duels / N).toFixed(0)} | buts défendus par un saut : ${((beaten / goals) * 100).toFixed(0)} %`);
assert.ok(beaten / goals > 0.85, "la défense saute sur presque tous les buts");
assert.ok(shown / total > 0.93, "presque toutes les actions sont montrées");
assert.ok(far / touches < 0.05, "le joueur est au ballon quand il le touche");
