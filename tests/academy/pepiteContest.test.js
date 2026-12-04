// @ts-check
// Pépites de ranked (Gauthier 04/12/2026) : disputées par les académies et les équipes amateurs, jamais prises
// directement par une org IA ; pseudos réservés (STAR_PSEUDOS).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { isOrg, ovrOf } from "../../src/domain/players/players.js";
import { createRankedPlayer, isContestedPepite } from "../../src/domain/players/regens.js";
import { fillRoster } from "../../src/domain/market/offseason.js";
import { contestPepites } from "../../src/domain/academy/pepiteContest.js";
import { fitsAcademy } from "../../src/domain/academy/academyShared.js";
import { STAR_PSEUDOS, RANKED_POOL } from "../../src/domain/rules/playerRules.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));

// 1. Pseudos réservés : une pépite d'EU prend un pseudo réservé d'EU (avec sa nationalité), chacun une seule fois.
const always = () => 0; // rng 0 : toujours une pépite (chance 1 %), plus bas des intervalles
let seq = 0;
const euStars = STAR_PSEUDOS.names.filter((s) => s.region === "EU");
const gems = Array.from({ length: euStars.length + 2 }, () => createRankedPlayer(always, `gem-${++seq}`, "EU"));
assert.ok(gems.every((p) => p.pepite), "rng 0 : pépites");
const named = gems.filter((p) => euStars.some((s) => s.name === p.name));
assert.equal(named.length, euStars.length, "les pseudos réservés d'EU servent tous, une seule fois");
for (const p of named) assert.equal(p.nationality, euStars.find((s) => s.name === p.name)?.nationality);
assert.ok(gems.slice(euStars.length).every((p) => !STAR_PSEUDOS.names.some((s) => s.name === p.name)), "plus de pseudo réservé : pseudo normal");
const apac = createRankedPlayer(always, `gem-${++seq}`, "APAC");
assert.ok(!STAR_PSEUDOS.names.some((s) => s.name === apac.name), "pas de pseudo réservé hors de sa région");

// 2. Une pépite libre est disputée : elle entre en académie malgré son OVR, mais une org ne la prend pas pour compléter son roster.
const gem = gems[0];
assert.ok(isContestedPepite(gem) && fitsAcademy(gem) && ovrOf(gem) >= RANKED_POOL.pepite.ovr[0] - 1);
const org = /** @type {any} */ (state.teams.find((t) => t.region === "EU" && isOrg(t)));
const world = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: [gem], coachPool: [], retired: {} });
org.playerIds = org.playerIds.slice(0, 2);
fillRoster(world, org, () => `rep-${++seq}`, Math.random);
assert.ok(!org.playerIds.includes(gem.id) && world.prospects.includes(gem), "l'org complète son roster sans la pépite");

// 3. Fin de fenêtre : une académie IA de sa région ou une équipe amateur IA (sans org) la signe.
const academies = { [org.id]: { founded: 1, region: "EU", players: [], coach: null, left: [] } };
const moves = contestPepites(world, /** @type {any} */ (academies), { season: 1, userTeamId: "nobody" }, () => 0);
assert.equal(moves.length, 1);
assert.ok(!world.prospects.includes(gem), "elle n'est plus libre");
if (moves[0].reason === "pepiteAcademy") {
  assert.ok(academies[org.id].players.includes(/** @type {never} */ (gem)) && gem.academyJoin, "signée à l'académie");
} else {
  const amateur = state.teams.find((t) => t.id === moves[0].toTeamId);
  assert.ok(amateur && !isOrg(amateur) && amateur.playerIds.includes(gem.id) && gem.contract.salary === 0, "signée chez un amateur, sans salaire");
}
assert.ok(!isContestedPepite(gem), "plus disputée une fois signée");

// 4. Sans académie ni amateur qui la veut dans sa région : elle reste libre.
const lonely = createRankedPlayer(always, `gem-${++seq}`, "EU");
const empty = /** @type {any} */ ({ players: state.players, teams: [], prospects: [lonely] });
assert.equal(contestPepites(empty, {}, { season: 1, userTeamId: "x" }, () => 0).length, 0);
assert.ok(empty.prospects.includes(lonely));

console.log("pepiteContest OK");
