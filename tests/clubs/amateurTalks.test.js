// @ts-check
// Négociation d'un joueur de ranked avec l'équipe amateur de l'utilisateur (Gauthier 08/12/2026, domain/clubs/amateurTalks.js) :
// il exige un objectif de saison pour rester dans le roster ; promesse en dessous : chance cachée, contre-offre ou fin des
// discussions ; objectif raté en fin de saison : il quitte le roster.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { isOrg, ovrOf, regionLevel } from "../../src/domain/players/players.js";
import { createRankedPool } from "../../src/domain/players/regens.js";
import { AMATEUR_TALKS } from "../../src/domain/rules/economy.js";
import { startMyTeam } from "../../src/domain/clubs/myTeam.js";
import {
  AMATEUR_GOALS, amateurDemand, promiseAcceptChance, judgePromise, promiseSeason, checkPromises, goalRank,
} from "../../src/domain/clubs/amateurTalks.js";
import { placeBid, offerContract } from "../../src/domain/market/userBids.js";
import { reasonText } from "../../src/ui/market/talksFailedModal.js";
import { contractHTML, promiseVerdict } from "../../src/ui/market/contractModal.js";
import { clubEventParams } from "../../src/ui/market/clubEventText.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));

// 1. Règles pures : chance cachée et réponse selon les crans manquants.
assert.deepEqual(AMATEUR_GOALS, ["notLast", "openTop8", "major", "regionTop4", "worlds"]);
assert.equal(promiseAcceptChance("major", "major"), 1);
assert.equal(promiseAcceptChance("worlds", "major"), 1, "promettre plus : il signe");
assert.equal(promiseAcceptChance("openTop8", "major"), AMATEUR_TALKS.chanceBelow[1]);
assert.equal(promiseAcceptChance("notLast", "major"), AMATEUR_TALKS.chanceBelow[2]);
assert.equal(promiseAcceptChance("notLast", "worlds"), 0, "beaucoup trop bas : aucune chance");
assert.equal(judgePromise("openTop8", "major", () => 0), "signed", "tirage réussi sous sa demande");
assert.equal(judgePromise("openTop8", "major", () => 0.99), "countered", "1 cran : il redit son exigence");
assert.equal(judgePromise("notLast", "major", () => 0.99), "walkedAway", "2 crans : fin des discussions");
assert.equal(promiseSeason({ window: "preseason", season: 3 }), 3);
assert.equal(promiseSeason({ window: "postWorlds", season: 3 }), 3, "après les Worlds, le mercato est déjà sur la saison suivante");
assert.equal(promiseSeason({ window: "worlds", season: 3 }), 4, "pendant les Worlds : la saison d'après");
assert.equal(promiseVerdict("major", "major").key, "signs");
assert.equal(promiseVerdict("openTop8", "major").key, "counter");
assert.equal(promiseVerdict("notLast", "major").key, "walk");

// 2. Carrière My Team en EU.
let seq = 0;
const team = /** @type {any} */ (state.teams.find((t) => t.region === "EU" && isOrg(t)));
const pool = createRankedPool(Math.random, ["EU"], 40, () => `rk-${++seq}`);
state.career = /** @type {any} */ ({
  season: 2, userTeamId: team.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [...pool], retired: {}, manager: "Gotye", coachPool: [],
});
assert.deepEqual(startMyTeam(team, { name: "Gotye Squad", playerIds: pool.filter((p) => !p.pepite).slice(0, 3).map((p) => p.id) }), {});
const career = /** @type {any} */ (state.career);
const world = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: career.prospects, coachPool: [], retired: {} });
const market = /** @type {any} */ ({ window: "preseason", season: 2, userTeamId: team.id, seq: 0, bids: [], candidates: [], offers: [], renewals: [] });
const free = () => world.prospects.filter((/** @type {any} */ p) => p.region === "EU" && !p.pepite && !p.teamId);

// 3. Exigence : plus fort que la région, plus exigeant ; chasseur de trophées +1 cran, fidèle −1.
const p = /** @type {any} */ (free()[0]);
p.trait = "balanced";
const base = goalRank(amateurDemand(world, p, team));
p.stats = Object.fromEntries(Object.keys(p.stats).map((k) => [k, 99]));
assert.ok(ovrOf(p) > regionLevel("EU") + 5 && amateurDemand(world, p, team) === "worlds", "un très bon joueur exige les Worlds");
p.trait = "loyal";
assert.equal(amateurDemand(world, p, team), "regionTop4", "fidèle : un cran plus bas");
const weak = /** @type {any} */ (free()[1]);
weak.trait = "trophies";
weak.stats = Object.fromEntries(Object.keys(weak.stats).map((k) => [k, 1]));
assert.equal(amateurDemand(world, weak, team), "notLast", "très faible et remplaçant : objectif minimal, même en chasseur de trophées");
assert.ok(base >= 0 && base < AMATEUR_GOALS.length);

// 4. Discuter ne l'engage plus tout de suite : il pose ses conditions.
const target = /** @type {any} */ (free()[2]);
target.trait = "balanced";
target.stats = Object.fromEntries(Object.keys(target.stats).map((k) => [k, 99]));
const talks = /** @type {any} */ (placeBid(world, market, target.id, 0, career.budgets));
assert.ok(talks.status === "agreed" && talks.amateur && !team.playerIds.includes(target.id), "négociation ouverte, pas encore signé");
assert.match(String(/** @type {any} */ (placeBid(world, market, target.id, 0, career.budgets)).error), /Negotiate/, "déjà en négociation");
const demand = amateurDemand(world, target, team);
assert.equal(demand, "worlds");
const html = contractHTML(target, "amateur", { counterGoal: null });
assert.ok(html.includes('data-rn="goal"') && !html.includes('data-rn="salary"') && !/undefined|NaN/.test(html), "pop-up : objectif, pas de salaire");
assert.ok(contractHTML(target, "amateur", { counterGoal: "worlds" }).includes("data-rn-accept"), "il insiste : bouton pour lui promettre ce qu'il demande");

// Un cran en dessous, tirage raté : il redit son exigence ; la promesse à sa hauteur le fait signer.
const counter = /** @type {any} */ (offerContract(world, market, talks.id, { seasons: 0, salary: 0, goal: "regionTop4" }, career.budgets, () => 0.99));
assert.ok(counter.status === "countered" && counter.goal === "worlds" && talks.demandGoal === "worlds" && talks.status === "agreed");
const signed = /** @type {any} */ (offerContract(world, market, talks.id, { seasons: 0, salary: 0, goal: "worlds", position: "second" }, career.budgets, () => 0.99));
assert.equal(signed.status, "signed");
const joined = /** @type {any} */ (state.players[target.id]);
assert.ok(team.playerIds.includes(target.id) && joined.contract.amateur && joined.contract.salary === 0, "dans le roster, sans salaire");
assert.deepEqual(joined.contract.promise, { goal: "worlds", season: 2 });
assert.equal(joined.contract.position, "second");
assert.ok(!world.prospects.some((/** @type {any} */ x) => x.id === target.id), "plus libre");

// Deux crans en dessous, tirage raté : fin des discussions pour la fenêtre.
const other = /** @type {any} */ (free()[3]);
other.trait = "balanced";
other.stats = Object.fromEntries(Object.keys(other.stats).map((k) => [k, 99]));
const talks2 = /** @type {any} */ (placeBid(world, market, other.id, 0, career.budgets));
const walked = /** @type {any} */ (offerContract(world, market, talks2.id, { seasons: 0, salary: 0, goal: "openTop8" }, career.budgets, () => 0.99));
assert.ok(walked.status === "walkedAway" && talks2.status === "walkedAway" && !team.playerIds.includes(other.id));
assert.match(String(/** @type {any} */ (placeBid(world, market, other.id, 0, career.budgets)).error), /does not want/);
assert.match(reasonText(/** @type {any} */ ({ status: "walkedAway", kind: "transfer", offer: 0, demand: 0, promise: { offered: "openTop8", demand: "worlds" } })), /objective he demanded/);

// Un coach libre vient toujours sans négociation.
career.coachPool = world.coachPool = [{ ...state.players[state.teams.find((t) => t.coachId && t.id !== team.id)?.coachId ?? ""], id: "free-coach", teamId: null }];
assert.equal(/** @type {any} */ (placeBid(world, market, "free-coach", 0, career.budgets)).status, "signed", "coach : sans négociation");

// 5. Fin de saison : objectif atteint, la condition tombe ; raté, il quitte le roster et redevient libre (plus lié au roster).
const kept = /** @type {any} */ (state.players[team.playerIds[0]]);
kept.contract.promise = { goal: "openTop8", season: 2 };
joined.tiedTo = team.id;
const future = /** @type {any} */ (state.players[team.playerIds[1]]);
future.contract.promise = { goal: "worlds", season: 3 };
const result = /** @type {any} */ ({
  splits: [{ opens: [{ ranking: [team.id] }], major: null }],
  totals: {}, worlds: { field: [], ranking: [] },
});
const { kept: ok, broken } = checkPromises(world, team, result, state.teams, 2);
assert.deepEqual(ok.map((x) => x.playerId), [kept.id], "Top 8 d'Open atteint");
assert.ok(!kept.contract.promise && team.playerIds.includes(kept.id), "il reste, sans condition");
assert.deepEqual(broken.map((x) => x.playerId), [target.id], "Worlds ratés : il part");
assert.ok(!team.playerIds.includes(target.id) && !state.players[target.id], "plus dans le roster");
const gone = /** @type {any} */ (world.prospects.find((/** @type {any} */ x) => x.id === target.id));
assert.ok(gone && !gone.teamId && !gone.tiedTo && !gone.contract.promise, "libre, plus lié au roster");
assert.ok(future.contract.promise && team.playerIds.includes(future.id), "promesse d'une autre saison : rien ne change");
const params = clubEventParams({ kind: "promiseBroken", teamId: team.id, params: { name: target.name, goal: "Qualify for the Worlds", user: 1 } });
assert.equal(params.goal, "Qualify for the Worlds");

console.log("amateurTalks OK");
