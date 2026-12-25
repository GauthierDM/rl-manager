// @ts-check
// Mesure l'équilibre du jeu sur de longues carrières simulées (docs/design.md, section 4 « Équilibre à long terme »).
// Usage : node tools/measureBalance.js [saisons] [graines]   ex. : node tools/measureBalance.js 25 6
// Chaque graine tourne dans son propre processus, plusieurs à la fois. Affiche les champions du monde par club,
// l'argent en jeu, le niveau moyen des titulaires et la taille de la sauvegarde.
import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import os from "node:os";
import { fileURLToPath } from "node:url";

const SEASONS = Number(process.argv[2] ?? 25);
const SEEDS = Number(process.argv[3] ?? 6);
const seedModule = new URL("../tests/seed.js", import.meta.url).href;

/** Une carrière : l'utilisateur dirige un petit club, refuse les offres, prolonge et complète son roster. */
async function measureOne() {
  const { state } = await import("../src/app/state.js");
  const { buildBaseData } = await import("../src/infra/persistence/loader.js");
  const { snapshotWorld } = await import("../src/infra/persistence/careerStore.js");
  const { packCareer } = await import("../src/infra/persistence/historyPack.js");
  const { ovrOf } = await import("../src/domain/players/players.js");
  const { lineupIds } = await import("../src/domain/clubs/lineup.js");
  const { startingProspects, createRankedPool } = await import("../src/domain/players/regens.js");
  const { renewalDemand } = await import("../src/domain/market/transfers.js");
  const { REGIONS } = await import("../src/domain/rules/constants.js");
  const { RANKED_POOL } = await import("../src/domain/rules/playerRules.js");
  const C = await import("../src/app/career.js");
  const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
  buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
  let seq = 0;
  state.career = {
    season: 1, userTeamId: "frites-esports-club", budgets: Object.fromEntries(state.teams.map((t) => [t.id, /** @type {any} */ (t).budget])),
    worlds: {}, history: [], seenSeason: true, settings: { sacking: false }, retired: {},
    prospects: [...startingProspects(Math.random, state.teams), ...createRankedPool(Math.random, REGIONS, RANKED_POOL.startPerRegion, () => `ranked-start-${++seq}`)],
  };
  snapshotWorld(state.career);
  C.startCareer();
  const out = { champions: /** @type {string[]} */ ([]), total: /** @type {number[]} */ ([]), richest: /** @type {number[]} */ ([]), level: /** @type {number[]} */ ([]), debt: /** @type {number[]} */ ([]), saveKb: 0 };
  for (let s = 0; s < SEASONS; s++) {
    settle();
    C.finishUserWindow();
    const result = C.runSeason(state.career.season);
    for (let e = 0; e < 8; e++) C.progressDuringSeason(e % 4 === 3 ? "major" : "open");
    C.applySeason(result);
    const name = state.teams.find((t) => t.id === result.worlds.ranking[0])?.name ?? result.worlds.ranking[0];
    out.champions.push(name);
    // Le club de l'utilisateur, joué sans soin, ne compte pas.
    const budgets = state.teams.filter((t) => t.id !== state.career.userTeamId).map((t) => state.career.budgets[t.id] ?? 0);
    out.total.push(Math.round(budgets.reduce((a, b) => a + b, 0)));
    out.richest.push(Math.round(Math.max(...budgets)));
    out.debt.push(budgets.filter((b) => b < 0).length);
    const starters = state.teams.flatMap((t) => lineupIds(t, state.players).map((id) => ovrOf(state.players[id])));
    out.level.push(+(starters.reduce((a, b) => a + b, 0) / starters.length).toFixed(1));
  }
  out.saveKb = Math.round(JSON.stringify(await packCareer(state.career)).length / 1024);
  console.log(JSON.stringify(out));

  function settle() {
    const m = state.career.market;
    if (!m) return;
    for (const o of m.offers.filter((/** @type {any} */ x) => x.status === "pending")) C.refuseTransfer(o.id);
    for (const r of (m.renewals ?? []).filter((/** @type {any} */ x) => x.status === "pending")) {
      const p = state.players[r.playerId];
      const team = state.teams.find((t) => t.id === state.career.userTeamId);
      const terms = /** @type {any} */ ({ seasons: 2, salary: 0 });
      if (p && team) C.renewContract(r.playerId, { ...terms, salary: renewalDemand(/** @type {any} */ ({ players: state.players, teams: state.teams }), p, team, terms) });
      if (r.status === "pending") C.letGo(r.playerId);
    }
    for (let i = 0; i < 8 && m.candidates.length; i++) C.signRecruit(m.candidates[0].id);
  }
}

/** @returns {Promise<any>} */
const runSeed = (/** @type {number} */ seed) => new Promise((resolve, reject) => {
  execFile(process.execPath, ["--import", seedModule, fileURLToPath(import.meta.url), String(SEASONS)],
    { env: { ...process.env, TEST_SEED: String(seed), MEASURE_ONE: "1" }, maxBuffer: 1 << 26 },
    (error, stdout, stderr) => (error ? reject(new Error(`graine ${seed} : ${stderr || error.message}`)) : resolve(JSON.parse(stdout.trim().split("\n").at(-1) ?? ""))));
});

if (process.env.MEASURE_ONE) await measureOne();
else {
  const seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);
  /** @type {any[]} */ const runs = [];
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(os.cpus().length / 2)) }, async () => {
    for (let s = seeds.shift(); s; s = seeds.shift()) runs.push(await runSeed(s));
  }));
  const mean = (/** @type {number[]} */ l) => l.reduce((a, b) => a + b, 0) / l.length;
  const bySeason = (/** @type {string} */ key, digits = 0) => Array.from({ length: SEASONS }, (_, i) => mean(runs.map((r) => r[key][i])).toFixed(digits)).join(" ");
  /** @type {Record<string, number>} */ const wins = {};
  for (const r of runs) for (const c of r.champions) wins[c] = (wins[c] ?? 0) + 1;
  const sorted = Object.entries(wins).sort((a, b) => b[1] - a[1]);
  const all = SEASONS * SEEDS;
  console.log(`${SEEDS} carrières de ${SEASONS} saisons`);
  console.log("Worlds par club :", sorted.slice(0, 10).map(([n, w]) => `${n} ${w}`).join(", "), `(${sorted.length} clubs)`);
  console.log(`Part des deux premiers clubs, toutes carrières : ${Math.round((100 * (sorted[0][1] + (sorted[1]?.[1] ?? 0))) / all)} %`);
  const topOf = (/** @type {any} */ r, /** @type {number} */ n) => {
    /** @type {Record<string, number>} */ const w = {};
    for (const c of r.champions) w[c] = (w[c] ?? 0) + 1;
    return Object.values(w).sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0) / SEASONS;
  };
  console.log(`Dans une carrière : premier club ${Math.round(100 * mean(runs.map((r) => topOf(r, 1))))} %, deux premiers ${Math.round(100 * mean(runs.map((r) => topOf(r, 2))))} %`);
  const streak = (/** @type {string[]} */ c) => c.reduce((m, x, i) => ({ cur: x === c[i - 1] ? m.cur + 1 : 1, max: Math.max(m.max, x === c[i - 1] ? m.cur + 1 : 1) }), { cur: 0, max: 0 }).max;
  console.log(`Plus longue série de titres : ${runs.map((r) => streak(r.champions)).join(", ")}`);
  console.log("Argent total (K$) :", bySeason("total"));
  console.log("Club le plus riche (K$) :", bySeason("richest"));
  console.log("Clubs dans le rouge :", bySeason("debt", 1));
  console.log("Niveau moyen des titulaires :", bySeason("level", 1));
  console.log(`Sauvegarde : ${Math.round(mean(runs.map((r) => r.saveKb)))} Ko`);
}
