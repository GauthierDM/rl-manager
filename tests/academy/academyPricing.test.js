// @ts-check
// Prix des académies selon la force de la région (02/12/2026) : fondation et entretien moins chers dans les 3 régions
// les plus faibles, de plus en plus chers à mesure qu'elles rattrapent le haut, entretien majoré en Europe.
// Vaut pour l'utilisateur et les orgs IA. Réglages : ACADEMY.regionPricing (src/domain/rules/economy.js).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { REGIONS } from "../../src/domain/rules/constants.js";
import { isOrg } from "../../src/domain/players/players.js";
import { regionStrength, academyPriceFactors, foundingCostIn, upkeepIn } from "../../src/domain/academy/academyPricing.js";
import { foundAcademy, canFoundAcademy, academyCost, academyPrices, academyFoundingCost, academyUpkeep, cheapestFoundingCost } from "../../src/domain/academy/academy.js";
import { aiAcademiesOffseason } from "../../src/domain/academy/aiAcademies.js";

const P = ACADEMY.regionPricing;
const close = (/** @type {number} */ a, /** @type {number} */ b, /** @type {string} */ msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg} : ${a} au lieu de ${b}`);

// 1. Facteurs : les 3 plus faibles ont une remise, proportionnelle à leur écart avec la 1re région au plein tarif (SAM).
const strength = { EU: 0.3, NA: 0.25, SAM: 0.12, OCE: 0.08, APAC: 0.06, MENA: 0.15, SSA: 0.04 };
const f = academyPriceFactors(strength);
for (const r of ["EU", "NA", "SAM", "MENA"]) assert.equal(f[r].founding, 1, `${r} paie plein tarif`);
close(f.OCE.founding, P.minFactor + (1 - P.minFactor) * (0.08 / 0.12), "OCE");
close(f.SSA.founding, P.minFactor + (1 - P.minFactor) * (0.04 / 0.12), "SSA");
assert.ok(f.SSA.founding < f.APAC.founding && f.APAC.founding < f.OCE.founding && f.OCE.founding < 1, "la plus faible paie le moins");
close(f.EU.upkeep, P.upkeepPremium.EU, "entretien majoré en Europe");
close(f.NA.upkeep, 1, "pas de majoration ailleurs");
close(f.SSA.upkeep, f.SSA.founding, "entretien d'une région faible : même remise");

// 2. Une région faible qui remonte paie de plus en plus, sans saut quand elle sort des 3 plus faibles.
const rising = (/** @type {number} */ oce) => academyPriceFactors({ ...strength, OCE: oce }).OCE.founding;
assert.ok(rising(0.1) > rising(0.08) && rising(0.115) > rising(0.1), "le prix monte à mesure qu'OCE rattrape le haut");
assert.ok(rising(0.1199) > 0.99, "presque plein tarif juste sous SAM");
const passed = academyPriceFactors({ ...strength, OCE: 0.13 });
assert.equal(passed.OCE.founding, 1, "OCE devant SAM : plein tarif");
assert.ok(passed.SAM.founding < 1 && passed.SAM.founding > 0.9, "SAM passe dans les 3 plus faibles, remise presque nulle");

// 3. Force dynamique : des résultats internationaux font remonter une région.
/** @type {Record<string, number>} */
const ratings = { EU: 80, NA: 76, SAM: 72, MENA: 72, OCE: 70, APAC: 68, SSA: 67 };
const teams = REGIONS.flatMap((r) => [1, 2, 3, 4].map((i) => ({ id: `${r}-${i}`, region: r, rating: ratings[r] })));
const quiet = regionStrength({ teams, history: [], regions: REGIONS });
close(Object.values(quiet).reduce((s, x) => s + x, 0), 1, "forces en parts (somme 1)");
assert.ok(quiet.EU > quiet.SSA, "sans résultat, le niveau des rosters seul compte");
const champion = regionStrength({ teams, history: [{ majorPoints: { "SSA-1": 32 }, worlds: { ranking: ["SSA-1"] } }], regions: REGIONS });
assert.ok(champion.SSA > quiet.SSA, "un titre fait monter la force de SSA");
assert.ok(academyPriceFactors(champion).SSA.founding > academyPriceFactors(quiet).SSA.founding, "et son prix");

// 4. Prix arrondis en $K ; région inconnue ou prix absents : prix de base.
assert.equal(foundingCostIn("SSA", f), Math.round(ACADEMY.foundingCost * f.SSA.founding));
assert.equal(upkeepIn("EU", f), Math.round(ACADEMY.upkeep * P.upkeepPremium.EU));
assert.equal(foundingCostIn("XX", f), ACADEMY.foundingCost);
assert.equal(upkeepIn("EU", undefined), ACADEMY.upkeep);

// 5. Carrière (données réelles) : l'Europe paie plein tarif, une org d'une région faible fonde et fait tourner moins cher.
const readJson = (/** @type {string} */ name) => JSON.parse(readFileSync(new URL(`../../data/${name}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const prices = () => /** @type {any} */ (state.career).academyPrices;
function newCareer(/** @type {string} */ userTeamId) {
  state.career = /** @type {any} */ ({
    season: 1, userTeamId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
    worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
  });
  snapshotWorld(state.career);
}
newCareer("karmine-corp");
const weakest = [...REGIONS].sort((a, b) => academyPrices()[a].founding - academyPrices()[b].founding)[0];
assert.equal(academyFoundingCost("EU"), ACADEMY.foundingCost, "Europe : 500 000");
assert.equal(academyUpkeep("EU"), Math.round(ACADEMY.upkeep * P.upkeepPremium.EU), "Europe : entretien majoré");
const discounted = REGIONS.filter((r) => academyFoundingCost(r) < ACADEMY.foundingCost);
assert.equal(discounted.length, P.weakRegions, `3 régions moins chères : ${discounted.join(", ")}`);
assert.ok(!discounted.includes("EU") && !discounted.includes("NA"), "ni l'Europe ni l'Amérique du Nord");
assert.equal(cheapestFoundingCost(), academyFoundingCost(weakest));
assert.equal(prices().season, 1, "prix gardés pour la saison");

const weakOrg = /** @type {any} */ (state.teams.find((t) => t.region === weakest && isOrg(t)));
assert.ok(weakOrg, `une org en ${weakest}`);
newCareer(weakOrg.id);
const cost = academyFoundingCost();
assert.ok(cost < ACADEMY.foundingCost, `fondation moins chère en ${weakest} : ${cost}`);
state.career.budgets[weakOrg.id] = cost - 1;
assert.ok(!canFoundAcademy(weakest) && foundAcademy().error, "il faut quand même payer la fondation");
state.career.budgets[weakOrg.id] = cost + 10;
assert.ok(canFoundAcademy(weakest));
assert.deepEqual(foundAcademy(), {});
assert.equal(state.career.budgets[weakOrg.id], 10, "prix réduit payé");
assert.equal(academyCost(), academyUpkeep(), "entretien réduit, sans jeune ni coach");
assert.ok(academyCost() < ACADEMY.upkeep);
// Fonder dans une autre région : prix de cette région.
newCareer(weakOrg.id);
state.career.budgets[weakOrg.id] = 10_000;
assert.deepEqual(foundAcademy("EU"), {});
assert.equal(state.career.budgets[weakOrg.id], 10_000 - ACADEMY.foundingCost, "académie en Europe : plein tarif");

// 6. Orgs IA : seuils de fondation et prix réduits dans une région faible ; entretien selon la région.
const world = () => ({ players: state.players, teams: state.teams, prospects: [], coachPool: [] });
const cheap = { [weakest]: { founding: 0.4, upkeep: 0.4 } }; // seuils : 480 K (projet jeune : 240 K)
const ctx = (/** @type {any} */ extra) => ({ season: 1, userTeamId: "karmine-corp", revenueOf: (/** @type {any} */ t) => (t.id === weakOrg.id ? 10_000 : 0), ...extra });
/** @type {Record<string, number>} */ let budgets = { [weakOrg.id]: 590 };
/** @type {Record<string, any>} */ let academies = {};
aiAcademiesOffseason(/** @type {any} */ (world()), academies, budgets, ctx({}), () => 0);
assert.ok(!academies[weakOrg.id], "prix de base : 590 K sous le seuil de trésorerie (600 K au moins)");
budgets = { [weakOrg.id]: 590 };
aiAcademiesOffseason(/** @type {any} */ (world()), academies, budgets, ctx({ prices: cheap }), () => 0);
assert.ok(academies[weakOrg.id], "région faible : seuil réduit, l'org IA fonde");
assert.equal(budgets[weakOrg.id], 590 - ACADEMY.foundingCost * 0.4, "et paie 40 % du prix");
const before = budgets[weakOrg.id];
aiAcademiesOffseason(/** @type {any} */ (world()), academies, budgets, ctx({ season: 2, prices: cheap }), () => 0.99);
const salaries = academies[weakOrg.id].players.reduce((/** @type {number} */ s, /** @type {any} */ p) => s + (p.contract?.salary ?? 0), 0)
  + (academies[weakOrg.id].coach?.contract.salary ?? 0);
assert.ok(before - budgets[weakOrg.id] <= ACADEMY.upkeep * 0.4 + salaries + 1e-9, "entretien IA réduit");

console.log("academyPricing : OK");
