// @ts-check
// Antenne obligatoire des clubs trop riches (academy/richOutposts.js) : ouverture, part locale, durée, fermeture, utilisateur épargné,
// puis ses 3 jeunes : recrutement, circuit, départs, sauvegarde.
// Lancer : node tests/academy/richOutposts.test.js
import assert from "node:assert/strict";
import { playCircuitStep, newCircuit, ACADEMY_STARTERS } from "../../src/domain/academy/academyCircuit.js";
import { academyClubId } from "../../src/domain/academy/academyShared.js";
import { closeRichOutpost, richOutpostId, runRichOutposts, trainRichOutposts } from "../../src/domain/academy/richOutposts.js";
import { ovrOf, statsForOvr } from "../../src/domain/players/players.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { RICH_OUTPOST } from "../../src/domain/rules/economy.js";

const { above, foundingCost, upkeep, seasons, localShare, helpBelow } = RICH_OUTPOST;
const team = (/** @type {string} */ id, /** @type {string} */ region, org = true) => /** @type {any} */ ({ id, region, org, name: id, playerIds: [] });
const world = () => ({
  season: 1, world: /** @type {any} */ ({ players: {}, prospects: [], coachPool: [], teams: [team("rich", "EU"), team("user", "OCE"), team("small", "OCE"), team("comfy", "OCE"), team("amateur", "OCE", false), team("poorEu", "EU")] }),
  budgets: /** @type {Record<string, number>} */ ({ rich: above + 1000, user: 100, small: 0, comfy: helpBelow, amateur: 0, poorEu: 10 }),
  outposts: /** @type {any} */ ({}), weakRegions: ["OCE"], userTeamId: "user",
});

// Ouverture : le club paie, la moitié va aux deux orgs modestes de la région, utilisateur compris.
const w = world(), share = (foundingCost * localShare) / 2;
const first = runRichOutposts(w, () => 0);
assert.deepEqual(first.openings, [{ teamId: "rich", region: "OCE", helped: 2, share }]);
assert.equal(first.userHelp, share);
assert.deepEqual(w.budgets, { rich: above + 1000 - foundingCost, user: 100 + share, small: share, comfy: helpBelow, amateur: 0, poorEu: 10 });

// Puis l'entretien pendant `seasons` saisons, sans nouvelle ouverture, et l'antenne ferme.
for (let s = 1; s <= seasons; s++) {
  const before = w.budgets.rich;
  assert.deepEqual(runRichOutposts(w, () => 0).openings, []);
  assert.equal(w.budgets.rich, before - upkeep, `entretien, saison ${s}`);
}
assert.deepEqual(w.outposts, {});

// Sous le seuil, pour l'utilisateur ou sans région à développer ailleurs que chez lui : rien.
const quiet = world();
quiet.budgets.rich = above;
quiet.budgets.user = above * 3;
assert.deepEqual(runRichOutposts(quiet), { openings: [], closed: [], userHelp: 0 });
const home = { ...world(), weakRegions: ["EU"] };
assert.deepEqual(runRichOutposts(home).openings, []);
assert.equal(home.budgets.rich, above + 1000);

// Plus de quoi payer, ou club repris par l'utilisateur : l'antenne ferme sans rien coûter.
for (const change of [{ budget: upkeep - 1, userTeamId: "user" }, { budget: 900, userTeamId: "rich" }]) {
  const shut = { ...world(), outposts: /** @type {any} */ ({ rich: { region: "OCE", seasonsLeft: 2 } }), userTeamId: change.userTeamId };
  shut.budgets.rich = change.budget;
  runRichOutposts(shut);
  assert.deepEqual(shut.outposts, {});
  assert.equal(shut.budgets.rich, change.budget);
}

// Trois jeunes pile, de la région, les plus prometteurs. Pas plus la saison suivante.
const id = richOutpostId("rich", "OCE"), y = world();
const kid = (/** @type {string} */ name, /** @type {string} */ region, /** @type {number} */ potential, ovr = 50, age = 14) =>
  ({ ...createNormalRegen(() => 0.5, name, region), id: name, name, region, potential, age, stats: statsForOvr(() => 0.5, ovr, age), pepite: undefined });
y.world.prospects.push(...[70, 80, 75, 85, 72].map((potential, i) => kid(`oce${i}`, "OCE", potential)), kid("eu", "EU", 99));
runRichOutposts(y, () => 0);
assert.deepEqual(trainRichOutposts(y.world, y.outposts, 1, () => 0.5), []);
const names = () => y.outposts.rich.players.map((/** @type {any} */ p) => p.id).sort();
assert.deepEqual(names(), ["oce1", "oce2", "oce3"]);
assert.ok(y.outposts.rich.coach && y.world.prospects.length === 3);
trainRichOutposts(y.world, y.outposts, 2, () => 0.5);
assert.equal(names().length, ACADEMY_STARTERS);

// Elle joue le circuit sous son propre id. Au Major, un club ne garde qu'une place par zone.
assert.equal(academyClubId(id), "rich");
const squad = (/** @type {string} */ squadId, /** @type {number} */ ovr) => ({ id: squadId, name: squadId, region: "OCE", players: [0, 1, 2].map((i) => kid(`${squadId}-${i}`, "OCE", 90, ovr)) });
const circuit = newCircuit(1), squads = [{ id, name: id, region: "OCE", players: y.outposts.rich.players }, squad("rich", 74), squad("other", 60)];
const opens = playCircuitStep(circuit, { id: "open1", kind: "open", split: 1, title: "Open 1" }, squads, () => 0.5);
assert.ok(opens.find((e) => e.zone === "AP")?.ranking.includes(id), "inscrite à l'Open de sa zone");
circuit.splitPoints[1] = { rich: 30, [id]: 20, other: 10 };
const [major] = playCircuitStep(circuit, { id: "major1", kind: "major", split: 1, title: "Major 1" }, squads, () => 0.5);
assert.ok(major.ranking.includes("rich") && major.ranking.includes("other") && !major.ranking.includes(id));

// Un jeune devenu fort part libre et sa place est reprise ; à la fermeture, tous sont libres.
const strong = y.outposts.rich.players[0];
strong.stats = statsForOvr(() => 0.5, 78, 15);
assert.ok(ovrOf(strong) >= 75);
assert.deepEqual(trainRichOutposts(y.world, y.outposts, 3, () => 0.5).map((x) => [x.id, x.p.id, x.kind]), [[id, strong.id, "released"]]);
assert.ok(y.world.prospects.some((/** @type {any} */ p) => p.id === strong.id) && names().length === 3 && !names().includes(strong.id));
const last = names();
assert.deepEqual(closeRichOutpost(y.world, y.outposts, "rich").map((x) => x.p.id).sort(), last);
assert.ok(last.every((/** @type {string} */ k) => y.world.prospects.filter((/** @type {any} */ p) => p.id === k).length === 1) && y.world.coachPool.length > 0);
// Antenne d'une sauvegarde d'avant ses jeunes : elle se remplit, ou ferme sans erreur.
const old = /** @type {any} */ ({ rich: { region: "OCE", seasonsLeft: 1 } });
assert.deepEqual(closeRichOutpost(y.world, structuredClone(old), "rich"), []);
trainRichOutposts(y.world, old, 4, () => 0.5);
assert.equal(old.rich.players.length, 3);
console.log("OK : antenne obligatoire des clubs trop riches.");
