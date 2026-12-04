// @ts-check
// Mode My Team (Gauthier 04/12/2026) : l'utilisateur remplace un roster par 3 joueurs de ranked, sans org ni argent ;
// tant qu'il n'est pas pro, il ne recrute que des joueurs de ranked. Joueurs de ranked : 1 % de pépites (13-16 ans, 92-99).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { isOrg, ovrOf, regionLevel } from "../../src/domain/players/players.js";
import { createRankedPool, createRankedPlayer } from "../../src/domain/players/regens.js";
import { RANKED_POOL } from "../../src/domain/rules/playerRules.js";
import { startMyTeam, isRankedTeam, isRankedPlayer, proProgress, turnPro, proPayroll } from "../../src/domain/clubs/myTeam.js";
import { MY_TEAM_PRO } from "../../src/domain/rules/economy.js";
import { clubRevenue } from "../../src/domain/clubs/clubs.js";
import { startCareer } from "../../src/app/career.js";
import { searchTargets, placeBid } from "../../src/domain/market/userBids.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));

// 1. Joueurs de ranked : sous le niveau de la région ; pépites rares, jeunes et à très gros potentiel.
let seq = 0;
const nextId = () => `rk-${++seq}`;
const many = Array.from({ length: 20000 }, () => createRankedPlayer(Math.random, nextId(), "EU"));
const gems = many.filter((p) => p.pepite);
assert.ok(gems.length > 120 && gems.length < 290, `environ 1 % de pépites (${gems.length} sur 20 000)`);
for (const p of gems) {
  assert.ok(p.age >= 13 && p.age <= 16 && p.potential >= 92 && p.potential <= 99, `pépite : ${p.age} ans, potentiel ${p.potential}`);
}
for (const p of many.filter((x) => !x.pepite).slice(0, 200)) {
  assert.ok(ovrOf(p) <= regionLevel("EU") - RANKED_POOL.ovrGap[0] + 1 && p.age >= 16 && p.age <= 20 && p.ranked, "joueur de ranked ordinaire");
}

// 2. Nouvelle carrière My Team (comme main.js) : 3 joueurs de ranked de la région remplacent le roster.
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const team = /** @type {any} */ (state.teams.find((t) => t.region === "EU" && isOrg(t) && t.coachId));
const formerPlayers = [...team.playerIds];
const formerCoach = team.coachId;
const pool = createRankedPool(Math.random, ["EU", "NA"], RANKED_POOL.startPerRegion, nextId);
state.career = /** @type {any} */ ({
  season: 1, userTeamId: team.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [...pool], retired: {}, manager: "Gotye",
});
const eu = pool.filter((p) => p.region === "EU").slice(0, 3).map((p) => p.id);
const na = pool.find((p) => p.region === "NA")?.id ?? "";
assert.match(String(startMyTeam(team, { name: "Gotye Squad", playerIds: eu.slice(0, 2) }).error), /Pick 3/, "il faut 3 joueurs");
assert.match(String(startMyTeam(team, { name: "Gotye Squad", playerIds: [...eu.slice(0, 2), na] }).error), /Pick 3/, "de la région");
assert.match(String(startMyTeam(team, { name: state.teams[1].name, playerIds: eu }).error), /already/, "nom déjà pris");
assert.deepEqual(team.playerIds, formerPlayers, "un refus ne change rien");
assert.deepEqual(startMyTeam(team, { name: "Gotye Squad", playerIds: eu }), {});
assert.deepEqual(team.playerIds, eu, "roster remplacé");
assert.equal(team.name, "Gotye Squad");
assert.ok(!isOrg(team) && state.career?.budgets[team.id] === 0 && !team.coachId, "sans org, sans argent, sans coach");
assert.ok(eu.every((id) => state.players[id]?.teamId === team.id && state.players[id].contract.salary === 0), "joueurs sans salaire");
assert.ok(formerPlayers.every((id) => !state.players[id] && state.career?.prospects.some((p) => p.id === id)), "anciens joueurs libres");
assert.ok(state.career?.coachPool?.some((c) => c.id === formerCoach), "ancien coach libre");
assert.ok(isRankedTeam(team.id));

// 3. Mercato : seulement des joueurs de ranked.
startCareer();
const market = state.career?.market;
const world = { players: state.players, teams: state.teams, prospects: state.career?.prospects ?? [], coachPool: state.career?.coachPool ?? [], retired: {} };
const targets = searchTargets(/** @type {any} */ (world), market);
assert.ok(targets.length > 0 && targets.every((x) => isRankedPlayer(x.player)), "recherche : joueurs de ranked seulement");
const pro = state.teams.find((t) => t.id !== team.id)?.playerIds[0] ?? "";
assert.match(String(/** @type {any} */ (placeBid(/** @type {any} */ (world), market, pro, 0, state.career?.budgets ?? {})).error), /ranked team/, "un pro est refusé");
const exPro = formerPlayers.find((id) => state.career?.prospects.some((p) => p.id === id));
if (exPro) assert.match(String(/** @type {any} */ (placeBid(/** @type {any} */ (world), market, exPro, 0, state.career?.budgets ?? {})).error), /ranked team/, "un ancien pro libre aussi");

// 4. Rechargement : nom, sans org, logo à ses initiales.
snapshotWorld(state.career);
buildBaseData(readJson("teams.json"), readJson("stats.json"));
restoreWorld(state.career);
const again = /** @type {any} */ (state.teams.find((t) => t.id === team.id));
assert.equal(again.name, "Gotye Squad");
assert.ok(!isOrg(again), "toujours sans org après rechargement");
assert.equal(again.logo, `user-org-${team.id}`);
assert.deepEqual(again.playerIds, eu);

// 5. Passage pro : 3 Top 8 d'Open et un quart de saison de salaires pro en caisse.
const career = /** @type {any} */ (state.career);
const openWith = (/** @type {number} */ place) => ({ ranking: Array.from({ length: 16 }, (_, i) => (i === place - 1 ? team.id : `x${i}`)) });
career.history = [{ season: 1, splits: [{ opens: [openWith(3), openWith(12), openWith(8)] }, { opens: [openWith(16)] }] }];
let progress = /** @type {any} */ (proProgress());
assert.equal(progress.playoffs, 2, "seuls les Top 8 comptent");
assert.equal(progress.cashNeeded, Math.ceil(proPayroll(again) * MY_TEAM_PRO.salaryCover));
assert.match(String(turnPro().error), /playoffs/);
career.history[0].splits[1].opens.push(openWith(1));
career.budgets[team.id] = progress.cashNeeded - 1;
assert.match(String(turnPro().error), /money/);
career.budgets[team.id] = progress.cashNeeded;
assert.ok(/** @type {any} */ (proProgress()).ready);
assert.deepEqual(turnPro(), {});
assert.ok(isOrg(again) && !isRankedTeam(team.id), "équipe pro");
assert.equal(career.budgets[team.id], progress.cashNeeded + clubRevenue(again), "sponsors : une saison de revenus en plus");
assert.ok(again.playerIds.every((/** @type {string} */ id) => state.players[id].contract.salary > 0), "salaires au barème");
assert.equal(proProgress(), null);
const proTargets = searchTargets(/** @type {any} */ ({ ...world, players: state.players, teams: state.teams }), market);
assert.ok(proTargets.some((x) => !isRankedPlayer(x.player)), "mercato ouvert aux pros");
snapshotWorld(state.career);
buildBaseData(readJson("teams.json"), readJson("stats.json"));
restoreWorld(state.career);
assert.ok(isOrg(/** @type {any} */ (state.teams.find((t) => t.id === team.id))), "toujours pro après rechargement");

console.log("myTeam OK");
