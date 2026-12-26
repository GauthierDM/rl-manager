// @ts-check
// Ancienne sauvegarde : les joueurs aux pseudos réservés quittent la partie, leurs pseudos peuvent de nouveau sortir.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { worldIssues } from "../../src/domain/career/worldCheck.js";
import { ovrOf, regionLevel } from "../../src/domain/players/players.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { newStarPseudo } from "../../src/domain/players/pseudos.js";
import { STAR_PSEUDOS } from "../../src/domain/rules/playerRules.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const load = () => buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
load();
const ag = /** @type {any} */ (state.teams.find((t) => t.id === "all-gamers-global"));
const [pat, sam] = ag.playerIds;
const youth = (/** @type {string} */ id, /** @type {string} */ name) => ({ ...createNormalRegen(Math.random, id, "EU"), name, potential: 97 });
const career = /** @type {any} */ ({
  season: 4, userTeamId: state.teams[0].id, budgets: {}, coachPool: [], clubs: {},
  prospects: [{ ...youth("free", "Kyotaro54"), pepite: true }, youth("other", "Zorblax")],
  aiAcademies: { [ag.id]: { founded: 1, region: ag.region, players: [youth("kid", "agent_flemme")], coach: null, left: [] } },
  retired: { old: { name: "Samousam", age: 27, teamName: ag.name, teamId: ag.id, region: "EU", season: 2 } },
  watchlist: [{ id: "free", name: "Kyotaro54", teamId: null, tags: [] }],
});
snapshotWorld(career);
Object.assign(career.players[pat], { name: "Pat", potential: 98 });
Object.assign(career.players[sam], { name: "SamDaSeal", potential: 99 });
const names = STAR_PSEUDOS.names.map((s) => s.name);

/** Recharge une sauvegarde et vérifie que les porteurs sont partis. */
function check(/** @type {any} */ saved) {
  load();
  state.career = saved;
  restoreWorld(saved);
  const text = JSON.stringify({ ...saved, starNamesFreed: null }) + JSON.stringify(state.players);
  for (const n of names) assert.ok(!text.includes(`"${n}"`), `${n} n'est plus nulle part`);
  for (const id of [pat, sam]) {
    const p = state.players[id];
    assert.ok(p.potential <= 84 || p.potential === Math.round(ovrOf(p)), "remplacé par un joueur ordinaire");
    assert.ok(ovrOf(p) <= regionLevel(p.region) + 1);
  }
  assert.ok(ag.playerIds.length === state.teams.find((t) => t.id === ag.id)?.playerIds.length, "effectif complet");
  assert.deepEqual(saved.prospects.map((/** @type {any} */ p) => p.id), ["other"], "le joueur libre a disparu");
  assert.equal(saved.watchlist.length, 0);
  assert.ok(saved.aiAcademies[ag.id].players[0].potential <= 84);
  assert.deepEqual(worldIssues(state), []);
}

const saved = JSON.parse(JSON.stringify(career));
check(saved);

// Sauvegarde déjà passée par la première version (noms changés, joueurs gardés) : les mêmes joueurs partent.
const half = JSON.parse(JSON.stringify(career).replaceAll('"Pat"', '"Mirvok"').replaceAll('"SamDaSeal"', '"Dralto"').replaceAll('"Kyotaro54"', '"Quenzi"').replaceAll('"agent_flemme"', '"Vuldar"'));
Object.assign(half, { starNamesReset: true, starNamesFreed: { Pat: "Mirvok", SamDaSeal: "Dralto", Kyotaro54: "Quenzi", agent_flemme: "Vuldar" } });
half.retired = {};
check(half);
for (const n of ["Mirvok", "Dralto", "Vuldar"]) assert.ok(!JSON.stringify({ ...half, starNamesFreed: null }).includes(`"${n}"`));

// Les pseudos peuvent ressortir, et une pépite arrivée ensuite n'est pas retirée.
const again = Array.from({ length: 4 }, () => newStarPseudo(() => 0, "EU")?.name);
assert.deepEqual(again.sort(), ["Kyotaro54", "Pat", "Samousam", "agent_flemme"]);
saved.prospects.push({ ...youth("new", "Pat"), pepite: true });
restoreWorld(saved);
assert.ok(saved.prospects.some((/** @type {any} */ p) => p.name === "Pat"));

console.log("starNames OK");
