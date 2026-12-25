// @ts-check
// Maillots des portraits (ui/components/teamKit.js, face.js) : chaque club a ses couleurs, et le joueur change de maillot
// dès qu'il change de club. Lancer : node tests/clubs/teamKit.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { faceHTML } from "../../src/ui/components/face.js";
import { kitOf } from "../../src/ui/components/teamKit.js";
import { LOGO_IDS } from "../../src/ui/components/logoManifest.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
state.career = /** @type {any} */ ({ season: 1, userTeamId: state.teams[0].id });

const kits = new Set();
for (const team of state.teams) {
  const { primary, secondary } = kitOf(team);
  assert.match(primary, /^#[0-9a-f]{6}$/i, team.id);
  assert.match(secondary, /^#[0-9a-f]{6}$/i, team.id);
  kits.add(`${primary} ${secondary}`);
}
assert.ok(kits.size > 60, `maillots variés (${kits.size})`);
const source = readFileSync(new URL("../../src/ui/components/teamKit.js", import.meta.url), "utf8");
for (const id of LOGO_IDS) assert.ok(new RegExp(`(?:"${id}"|\\b${id}): \\["#`).test(source), `club avec un vrai logo, sans maillot : ${id}`);

// Transfert : le maillot suit l'effectif, puis redevient neutre pour un joueur libre.
const kitIn = (/** @type {string} */ id) => /data-kit="([^"]*)"/.exec(faceHTML(state.players[id]))?.[1];
const shirt = (/** @type {any} */ team) => { const k = kitOf(team); return `${k.primary} ${k.secondary}`; };
const from = /** @type {any} */ (state.teams.find((t) => t.id === "karmine-corp")), to = /** @type {any} */ (state.teams.find((t) => t.id === "faze-clan"));
const id = from.playerIds[0], p = /** @type {any} */ (state.players[id]);
assert.equal(kitIn(id), shirt(from), "maillot du club de départ");
from.playerIds = from.playerIds.filter((/** @type {string} */ x) => x !== id);
to.playerIds.push(id);
p.teamId = to.id;
assert.equal(kitIn(id), shirt(to), "maillot du nouveau club");
assert.notEqual(shirt(from), shirt(to));
to.playerIds.pop();
p.teamId = null;
assert.equal(kitIn(id), "", "joueur libre : maillot neutre");

// Org en retrait : couleurs de son logo provisoire.
assert.notEqual(shirt({ ...to, withdrawn: true, name: "Provisoire" }), shirt(to));
console.log(`OK : maillots de ${state.teams.length} équipes, ${kits.size} jeux de couleurs.`);
