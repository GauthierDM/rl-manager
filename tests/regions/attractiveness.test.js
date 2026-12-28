// @ts-check
// Attractivité des régions et retraite dorée (docs/design.md, section 24).
// Lancer : node --import ./tests/seed.js tests/regions/attractiveness.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { isOrg, ovrOf, shiftOvr } from "../../src/domain/players/players.js";
import { placeBid, offerContract, contractDemand, renewalDemand, clubShare, generateOffers } from "../../src/domain/market/transfers.js";
import { salaryIn } from "../../src/domain/market/aiMarket.js";
import { runOffseason } from "../../src/domain/market/offseason.js";
import { APPEAL, GOLDEN_RETIREMENT, SPARKS } from "../../src/domain/rules/regionRules.js";
import { computeAppeal, moveAnswer, regionPremium, wantsFarewell } from "../../src/domain/regions/attractiveness.js";
import { isFarewell, rollGoldenRetirement } from "../../src/domain/regions/goldenRetirement.js";
import { activeSparks, countryStrength } from "../../src/domain/regions/countries.js";
import { contractHTML } from "../../src/ui/market/contractModal.js";

// 1. Attractivité : départ sans résultat, puis elle suit les cinq dernières saisons.
const regionOf = { eu: "EU", oce: "OCE" };
assert.deepEqual(computeAppeal([], regionOf), APPEAL.start);
const golden = Array.from({ length: 7 }, () => ({ majorPoints: { oce: 60, eu: 15 } }));
const after = computeAppeal(golden, regionOf);
assert.deepEqual([after.OCE, after.EU, after.NA], [100, 50, 0], "cinq saisons océaniennes : la hiérarchie change");
assert.equal(computeAppeal(golden.slice(0, 1), regionOf).OCE, Math.round((100 + 4 * APPEAL.start.OCE) / 5));

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const user = /** @type {any} */ (state.teams.find((t) => t.region === "OCE" && isOrg(t)));
const career = state.career = /** @type {any} */ ({ season: 1, userTeamId: user.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 20000])), history: [{ season: 0, clubEvents: [] }], prospects: [], retired: {}, coachPool: [], clubs: {} });
snapshotWorld(career);
const world = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] });
const zen = /** @type {any} */ (state.players["eu-zen"]);

// 2. Une star refuse une région bien moins attractive, sauf la sienne ; un petit écart se paie ; un joueur moyen s'en moque.
assert.equal(moveAnswer(zen, "OCE"), "no");
const good = structuredClone(zen);
shiftOvr(good, APPEAL.star.minOvr - 2 - ovrOf(good));
assert.equal(moveAnswer(good, "MENA"), "money");
const answers = Array.from({ length: 40 }, (_, i) => moveAnswer({ ...zen, id: `star-${i}` }, "MENA"));
assert.ok(answers.includes("no") && answers.includes("money"), "une très grande star peut refuser, même surpayée");
assert.equal(moveAnswer(zen, "MENA"), moveAnswer(zen, "MENA"), "sa réponse ne change pas dans la saison");
assert.equal(moveAnswer({ ...zen, region: "OCE" }, "OCE"), "yes", "retour dans sa région d'origine");
const average = structuredClone(zen);
shiftOvr(average, APPEAL.minOvr - 1 - ovrOf(average));
assert.equal(moveAnswer(average, "OCE"), "yes");
// Surcoût : selon l'écart d'attractivité, même règle partout, rien dans sa région ni dans une région plus attractive, et il reste au renouvellement.
const dune = { ...good, region: "MENA" };
assert.ok(Math.abs(regionPremium(good, "MENA") - 0.5) < 0.03 && regionPremium(good, "NA") < regionPremium(good, "MENA") && regionPremium(good, "SSA") === APPEAL.premium.max);
assert.deepEqual([regionPremium(good, "EU"), regionPremium(dune, "MENA"), regionPremium(dune, "EU"), regionPremium({ ...good, role: "coach" }, "MENA")], [0, 0, 0, 0]);
assert.equal(salaryIn(good, "MENA"), Math.round(salaryIn(good, "EU") * (1 + regionPremium(good, "MENA"))), "club IA");
const falcons = /** @type {any} */ (state.teams.find((t) => t.id === "team-falcons")), mates = /** @type {any} */ (state.teams.find((t) => t.id === "gentle-mates"));
const terms = /** @type {any} */ ({ seasons: 2, salary: 0 });
const asks = (/** @type {typeof renewalDemand} */ demandOf, /** @type {any} */ p) => demandOf(world, p, falcons, terms) / demandOf(world, p, mates, terms);
assert.ok(asks(contractDemand, { ...good, teamId: null }) > 1.45 && asks(renewalDemand, good) > 1.45, "utilisateur : à la signature et au renouvellement");
assert.ok(Math.abs(asks(renewalDemand, dune) - 1) < 0.01, "un joueur de la région n'en demande pas");
career.regionAppeal = { ...APPEAL.start, MENA: 100 };
assert.equal(regionPremium(good, "MENA"), 0, "la région devient attractive : plus de surcoût");
delete career.regionAppeal;
career.userTeamId = falcons.id;
assert.match(contractHTML(good, "recruit", { fee: 0, buyout: 0 }), /\+51 %: MENA attracts him less than EU/, "la négociation l'explique");
career.userTeamId = user.id;
const market = () => /** @type {any} */ ({ window: "postWorlds", season: career.season, userTeamId: user.id, seq: 0, bids: [], offers: [], candidates: [], worldsField: [] });
const refused = /** @type {any} */ (placeBid(world, market(), zen.id, 9999, career.budgets));
assert.match(refused.error, /refuses to leave EU for OCE/, "message clair, avant toute dépense");

// 3. Les clubs IA suivent la même règle pour les joueurs de l'utilisateur.
career.userTeamId = zen.teamId;
for (let i = 0; i < 60; i++) {
  for (const o of generateOffers(world, { window: "postWorlds", season: 1, userTeamId: zen.teamId, budgets: career.budgets }, Math.random)) {
    const p = state.players[o.playerId];
    if (ovrOf(p) >= APPEAL.minOvr) assert.ok(["yes", "money"].includes(moveAnswer(p, state.teams.find((t) => t.id === o.toTeamId)?.region ?? "")));
  }
}
career.userTeamId = user.id;

// 4. Retraite dorée proposée par l'utilisateur, avec la négociation existante.
zen.age = 26;
assert.ok(wantsFarewell(zen, user));
assert.ok(!wantsFarewell(zen, { ...user, org: false }), "sans org, personne ne vient");
const m = market();
const bid = /** @type {any} */ (placeBid(world, m, zen.id, 19000, career.budgets));
assert.equal(bid.status, "agreed");
const demand = contractDemand(world, zen, user, /** @type {any} */ ({ seasons: 1 }));
assert.ok(demand >= salaryIn(zen, "OCE") * GOLDEN_RETIREMENT.salaryFactor, "au moins deux fois le marché");
assert.equal(clubShare(zen, user, demand), Math.round(demand * (1 - GOLDEN_RETIREMENT.sponsorShare)));
assert.match(contractHTML(zen, "recruit", { fee: 0, buyout: 0 }), /Golden retirement/);
career.budgets[user.id] = 60000;
const answer = /** @type {any} */ (offerContract(world, m, bid.id, /** @type {any} */ ({ seasons: 3, salary: demand }), career.budgets));
assert.equal(answer.status, "signed");
const star = /** @type {any} */ (world.players[zen.id]);
assert.ok(isFarewell(star) && star.contract.seasonsLeft === 1 && star.teamId === user.id, "une seule saison, quoi qu'on propose");
assert.equal(career.history[0].clubEvents[0].kind, "farewell");
assert.equal(countryStrength("au", activeSparks(career, 1)), 37 + SPARKS.points.star, "déclic pour le pays du club");
const other = /** @type {any} */ (state.players["eu-vatira"]);
other.age = 26;
assert.equal(moveAnswer(other, "OCE"), "no", "une seule par saison dans le monde");

// 5. Sa saison finie, il s'arrête. Un joueur EU d'un club IA de MENA renouvelle avec son surcoût.
const abroad = /** @type {any} */ (world.players[falcons.playerIds[0]]);
Object.assign(abroad, { region: "EU", age: 20, contract: { ...abroad.contract, seasonsLeft: 1 } });
runOffseason(world, { season: 1, seasonStats: {}, worldsRanking: [], protectedTeamIds: [user.id] });
assert.ok(abroad.contract.salary >= 1.45 * salaryIn(abroad, "EU"), "renouvellement IA");
assert.ok(world.retired[zen.id] && !world.players[zen.id] && !user.playerIds.includes(zen.id));

// 6. Un club IA riche en tente une : jamais avec un joueur ou le club de l'utilisateur, une au plus par saison.
career.season = 5;
const mine = [...user.playerIds];
for (const p of /** @type {any[]} */ (Object.values(state.players))) if (p.role !== "coach" && ovrOf(p) >= GOLDEN_RETIREMENT.minOvr) p.age = 25;
let first = true;
const [event] = rollGoldenRetirement(world, career, () => (first ? ((first = false), 0) : Math.random()));
const { playerId, season } = career.goldenRetirement;
const moved = /** @type {any} */ (world.players[playerId]);
assert.ok(season === 6 && event.teamId === moved.teamId && event.teamId !== user.id);
assert.ok(moved.contract.salary >= 2 * salaryIn({ ...moved, teamId: null }, moved.region) && moved.contract.seasonsLeft === 1);
assert.deepEqual(rollGoldenRetirement(world, career, () => 0), [], "pas deux la même saison");
assert.deepEqual(user.playerIds, mine);
assert.ok(state.teams.every((t) => t.id === user.id || t.playerIds.length >= 3), "le club quitté complète son effectif");
console.log("OK : les stars choisissent leur région, et la retraite dorée reste rare.");
