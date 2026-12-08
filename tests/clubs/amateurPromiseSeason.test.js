// @ts-check
// Objectif promis à un joueur de ranked (Gauthier 08/12/2026, domain/clubs/amateurTalks.js) sur une vraie saison :
// raté, il quitte l'équipe amateur à l'intersaison et la nouvelle « Promesse non tenue » est dans les événements du club.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { isOrg } from "../../src/domain/players/players.js";
import { createRankedPool } from "../../src/domain/players/regens.js";
import { startMyTeam } from "../../src/domain/clubs/myTeam.js";
import { startCareer, runSeason, applySeason } from "../../src/app/career.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
let seq = 0;
const team = /** @type {any} */ (state.teams.find((t) => t.region === "EU" && isOrg(t)));
const pool = createRankedPool(Math.random, ["EU"], 12, () => `rk-${++seq}`);
state.career = /** @type {any} */ ({
  season: 1, userTeamId: team.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [...pool], retired: {}, manager: "Gotye",
});
assert.deepEqual(startMyTeam(team, { name: "Gotye Squad", playerIds: pool.filter((p) => !p.pepite).slice(0, 3).map((p) => p.id) }), {});
startCareer();
const [a, b] = team.playerIds.map((/** @type {string} */ id) => state.players[id]);
/** @type {any} */ (a.contract).promise = { goal: "openWin", season: 1 }; // une équipe de ranked gagne rarement un Open
/** @type {any} */ (b.contract).promise = { goal: "openGroups", season: 2 };
const career = /** @type {any} */ (state.career);
career.market = null;
const result = runSeason(1);
const qualified = result.splits.some((/** @type {any} */ sp) => sp.opens.some((/** @type {any} */ o) => o.ranking?.[0] === team.id));
applySeason(result);
if (!qualified) {
  // Libre, il peut déjà avoir signé ailleurs au mercato d'après-Worlds.
  const gone = career.prospects.find((/** @type {any} */ p) => p.id === a.id) ?? state.players[a.id] ?? career.retired?.[a.id];
  assert.ok(!team.playerIds.includes(a.id) && gone && (career.retired?.[a.id] || gone.teamId !== team.id), "objectif raté : il est parti");
  const event = career.history.at(-1).clubEvents.find((/** @type {any} */ e) => e.kind === "promiseBroken");
  assert.ok(event && event.teamId === team.id && event.params.name === a.name && event.params.goal === "Win an Open");
}
// Un jeune joueur de ranked faible peut prendre sa retraite à l'intersaison (RETIREMENT, lowOvrPenalty) : rien à vérifier alors.
if (!career.retired?.[b.id]) assert.ok(team.playerIds.includes(b.id) && /** @type {any} */ (state.players[b.id].contract).promise?.season === 2, "promesse de la saison suivante : toujours là");
console.log("amateurPromiseSeason OK");
