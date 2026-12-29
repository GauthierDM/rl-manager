// @ts-check
// Antenne obligatoire des clubs trop riches (academy/richOutposts.js) : ouverture, part locale, durée, fermeture, utilisateur épargné.
// Lancer : node tests/academy/richOutposts.test.js
import assert from "node:assert/strict";
import { runRichOutposts } from "../../src/domain/academy/richOutposts.js";
import { RICH_OUTPOST } from "../../src/domain/rules/economy.js";

const { above, foundingCost, upkeep, seasons, localShare, helpBelow } = RICH_OUTPOST;
const team = (/** @type {string} */ id, /** @type {string} */ region, org = true) => /** @type {any} */ ({ id, region, org, name: id, playerIds: [] });
const world = () => ({
  teams: [team("rich", "EU"), team("user", "OCE"), team("small", "OCE"), team("comfy", "OCE"), team("amateur", "OCE", false), team("poorEu", "EU")],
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
assert.deepEqual(runRichOutposts(quiet), { openings: [], userHelp: 0 });
const home = { ...world(), weakRegions: ["EU"] };
assert.deepEqual(runRichOutposts(home).openings, []);
assert.equal(home.budgets.rich, above + 1000);

// Plus de quoi payer, ou club repris par l'utilisateur : l'antenne ferme sans rien coûter.
for (const change of [{ budget: upkeep - 1, userTeamId: "user" }, { budget: 900, userTeamId: "rich" }]) {
  const shut = { ...world(), outposts: { rich: { region: "OCE", seasonsLeft: 2 } }, userTeamId: change.userTeamId };
  shut.budgets.rich = change.budget;
  runRichOutposts(shut);
  assert.deepEqual(shut.outposts, {});
  assert.equal(shut.budgets.rich, change.budget);
}
console.log("OK : antenne obligatoire des clubs trop riches.");
