// @ts-check
// Salaires de prolongation (Gauthier 27/12/2026) : plafonnés face au prix du marché, et jamais plus chers que laisser
// partir le joueur puis le reprendre. Lancer : node tests/market/renewalSalary.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { contractDemand, letContractExpire, releasePlayer, renewalDemand } from "../../src/domain/market/transfers.js";
import { ovrOf, salaryFor } from "../../src/domain/players/players.js";
import { positionOf } from "../../src/domain/players/positions.js";
import { AGENTS } from "../../src/domain/rules/dealRules.js";
import { agentOf } from "../../src/domain/market/dealTerms.js";
import { CONTRACT_TALKS } from "../../src/domain/rules/playerRules.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const TRAITS = ["balanced", "loyal", "money", "trophies"];

/** Club de l'utilisateur avec `titles` titres mondiaux récents, et son premier joueur en fin de contrat, monté à 90 ou plus. */
function champion(/** @type {number} */ titles, /** @type {string} */ trait, homegrown = false) {
  buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
  const user = /** @type {any} */ (state.teams.find((t) => t.id === "gentle-mates"));
  state.career = /** @type {any} */ ({
    season: 6, userTeamId: user.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 5000])),
    history: Array.from({ length: titles }, () => ({ champion: user.id })),
  });
  const p = /** @type {any} */ (state.players[user.playerIds[0]]);
  for (const k of Object.keys(p.stats)) p.stats[k] = 92;
  Object.assign(p, { age: 22, potential: 93, region: "EU", trait }, homegrown ? { academyJoin: { season: 1 }, homeClubId: user.id } : {});
  p.contract = { ...p.contract, seasonsLeft: 0 };
  const world = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] });
  const market = /** @type {any} */ ({
    window: "postWorlds", season: 6, userTeamId: user.id, offers: [], candidates: [], seq: 0, bids: [], coachCandidates: [],
    renewals: [{ playerId: p.id, status: "pending" }],
  });
  return { user, p, world, market, terms: { seasons: 2, salary: 0, position: positionOf(p) } };
}

for (const homegrown of [false, true]) {
  for (const trait of TRAITS) {
    for (const titles of [0, 1, 3, 5]) {
      const { user, p, world, market, terms } = champion(titles, trait, homegrown);
      const price = salaryFor(ovrOf(p), "EU");
      const renewal = renewalDemand(world, p, user, terms);
      assert.ok(renewal <= Math.round(price * CONTRACT_TALKS.maxRenewalFactor), `${trait}, ${titles} titres : ${renewal} pour un marché à ${price}`);
      // Parti libre puis rappelé, tout de suite ou la saison suivante : pas moins cher.
      assert.equal(letContractExpire(world, market, p.id, () => 0.5), null);
      const free = world.prospects.find((/** @type {any} */ x) => x.id === p.id);
      const back = contractDemand(world, free, user, terms);
      assert.ok(back >= renewal, `${trait}, ${titles} titres : ${back} au retour, ${renewal} pour prolonger`);
      /** @type {any} */ (state.career).season = 7;
      assert.ok(contractDemand(world, free, user, terms) >= renewal);
      if (titles === 3) console.log(`${homegrown ? "formé au club" : "recruté"}, ${trait}, agent ${agentOf(p)} (×${AGENTS[agentOf(p)].demand}), 3 titres : prolonger ${renewal} K, reprendre ${back} K`);
    }
  }
}

// Un autre club n'est pas concerné, et les conditions choisies jouent encore au-dessus du plafond.
{
  const { user, p, world, market, terms } = champion(5, "balanced", true);
  const other = /** @type {any} */ (state.teams.find((t) => t.id === "karmine-corp"));
  const full = renewalDemand(world, p, user, terms);
  assert.ok(renewalDemand(world, p, user, { ...terms, bench: true }) < full && renewalDemand(world, p, user, { ...terms, position: positionOf(p) === "first" ? "third" : "first" }) > full);
  letContractExpire(world, market, p.id, () => 0.5);
  const free = world.prospects.find((/** @type {any} */ x) => x.id === p.id);
  const elsewhere = contractDemand(world, free, other, terms);
  delete free.leftClub;
  assert.equal(contractDemand(world, free, other, terms), elsewhere);
}

// Libéré sous contrat puis rappelé : même règle.
{
  const { user, p, world, market, terms } = champion(3, "balanced");
  const renewal = renewalDemand(world, p, user, terms);
  assert.equal(releasePlayer(world, market, p.id, /** @type {any} */ (state.career).budgets), null);
  assert.ok(contractDemand(world, world.prospects.find((/** @type {any} */ x) => x.id === p.id), user, terms) >= renewal);
}
console.log("OK : salaires de prolongation.");
