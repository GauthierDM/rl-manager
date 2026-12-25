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
import { AMATEUR_TALKS, CONTRACT_BONUS } from "../../src/domain/rules/economy.js";
import { startMyTeam } from "../../src/domain/clubs/myTeam.js";
import {
  AMATEUR_GOALS, amateurDemand, promiseAcceptChance, judgePromise, promiseSeason, checkPromises, goalRank,
  bonusStepValue, bonusSteps, amateurGoalMet,
} from "../../src/domain/clubs/amateurTalks.js";
import { salaryDemandWithBonus, payTitleBonuses } from "../../src/domain/market/contractBonus.js";
import { lowSalary } from "../../src/domain/clubs/myTeam.js";
import { teamRating } from "../../src/domain/clubs/lineup.js";
import { placeBid, offerContract } from "../../src/domain/market/userBids.js";
import { reasonText } from "../../src/ui/market/talksFailedModal.js";
import { contractHTML, promiseVerdict } from "../../src/ui/market/contractModal.js";
import { clubEventParams } from "../../src/ui/market/clubEventText.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));

// 1. Règles pures : échelle d'objectifs, chance cachée et réponse selon les crans manquants (prime comprise).
assert.deepEqual(AMATEUR_GOALS, ["openGroups", "openTop8", "openTop4", "openTop2", "openWin"], "seulement des objectifs d'Open");
assert.equal(promiseAcceptChance("openTop4", "openTop4"), 1);
assert.equal(promiseAcceptChance("openWin", "openTop4"), 1, "promettre plus : il signe");
assert.equal(promiseAcceptChance("openTop8", "openTop4"), AMATEUR_TALKS.chanceBelow[1]);
assert.equal(promiseAcceptChance("openGroups", "openTop4"), AMATEUR_TALKS.chanceBelow[2]);
assert.equal(promiseAcceptChance("openGroups", "openWin"), 0, "beaucoup trop bas : aucune chance");
assert.equal(promiseAcceptChance("openGroups", "openWin", 2), AMATEUR_TALKS.chanceBelow[2], "la prime fait gagner des crans");
assert.equal(judgePromise("openTop8", "openTop4", () => 0), "signed", "tirage réussi sous sa demande");
assert.equal(judgePromise("openTop8", "openTop4", () => 0.99), "countered", "1 cran : il redit son exigence");
assert.equal(judgePromise("openGroups", "openTop4", () => 0.99), "walkedAway", "2 crans : fin des discussions");
assert.equal(judgePromise("openGroups", "openTop4", () => 0.99, 2), "signed", "2 crans de prime : il signe");
assert.equal(promiseSeason({ window: "preseason", season: 3 }), 3);
assert.equal(promiseSeason({ window: "postWorlds", season: 3 }), 3, "après les Worlds, le mercato est déjà sur la saison suivante");
assert.equal(promiseSeason({ window: "worlds", season: 3 }), 4, "pendant les Worlds : la saison d'après");
assert.equal(promiseVerdict("openTop4", "openTop4").key, "signs");
assert.equal(promiseVerdict("openTop8", "openTop4").key, "counter");
assert.equal(promiseVerdict("openGroups", "openTop4").key, "walk");
assert.equal(bonusStepValue("EU"), Math.round(lowSalary("EU") * AMATEUR_TALKS.bonusStepShare));
assert.equal(bonusSteps(bonusStepValue("EU") * 5, "EU"), AMATEUR_TALKS.maxBonusSteps, "au plus 2 crans");
assert.equal(bonusSteps(bonusStepValue("EU") - 1, "EU"), 0);
// Prime par titre d'un contrat pro : elle baisse le salaire demandé, d'au plus 30 %.
assert.equal(salaryDemandWithBonus(100, 20), 100 - 20 * CONTRACT_BONUS.salaryWeight);
assert.equal(salaryDemandWithBonus(100, 1000), Math.round(100 * (1 - CONTRACT_BONUS.maxShare)));
// Objectifs d'Open : meilleure place sur les Opens de la saison (16 équipes après les qualifs).
const res = (/** @type {number} */ place) => /** @type {any} */ ({ splits: [{ opens: [{ ranking: [...Array(place - 1).fill("x"), "me"] }], major: null }], totals: {}, worlds: null });
const me = /** @type {any} */ ({ id: "me", region: "EU" });
assert.ok(amateurGoalMet("openGroups", me, res(16), []) && !amateurGoalMet("openTop8", me, res(9), []));
assert.ok(amateurGoalMet("openTop4", me, res(3), []) && !amateurGoalMet("openTop2", me, res(3), []));
assert.ok(amateurGoalMet("openWin", me, res(1), []) && !amateurGoalMet("openGroups", me, /** @type {any} */ ({ splits: [], totals: {} }), []));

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

// 3. Exigence réaliste selon le niveau de l'équipe à son arrivée (note face au niveau de la région) ;
// +1 cran s'il est bien meilleur que l'équipe ou chasse les trophées ; −1 s'il est fidèle ou accepte le banc.
const levelRank = () => AMATEUR_TALKS.levelSteps.filter((s) => teamRating(team, state.players) - regionLevel("EU") >= s).length;
const p = /** @type {any} */ (free()[0]);
p.trait = "balanced";
p.stats = Object.fromEntries(Object.keys(p.stats).map((k) => [k, 1]));
assert.ok(ovrOf(p) < teamRating(team, state.players), "joueur plus faible que l'équipe");
assert.equal(goalRank(amateurDemand(world, p, team)), Math.min(4, levelRank()), "objectif selon le niveau de l'équipe");
assert.ok(teamRating(team, state.players) < regionLevel("EU") - 3 && amateurDemand(world, p, team) === "openGroups", "équipe de ranked faible : phase de groupes");
p.trait = "trophies";
assert.equal(amateurDemand(world, p, team), "openTop8", "chasseur de trophées : un cran plus haut");
assert.equal(amateurDemand(world, p, team, { bench: true }), "openGroups", "banc : un cran plus bas");
p.trait = "balanced";
const star = /** @type {any} */ (free()[1]);
star.trait = "balanced";
star.stats = Object.fromEntries(Object.keys(star.stats).map((k) => [k, 99]));
assert.equal(goalRank(amateurDemand(world, star, team)), Math.min(4, levelRank() + 1), "bien meilleur que l'équipe : un cran plus haut");
// Équipe plus forte (ex. en EU, 72 : une équipe à 70 vise les playoffs d'un Open).
const saved = team.playerIds.map((/** @type {string} */ id) => state.players[id].stats);
for (const id of team.playerIds) state.players[id].stats = Object.fromEntries(Object.keys(state.players[id].stats).map((k) => [k, 99]));
assert.ok(goalRank(amateurDemand(world, p, team)) > 0, "équipe forte : objectif plus haut");
team.playerIds.forEach((/** @type {string} */ id, /** @type {number} */ i) => (state.players[id].stats = saved[i]));

// 4. Discuter ne l'engage plus tout de suite : il pose ses conditions.
const target = /** @type {any} */ (free()[2]);
target.trait = "balanced";
target.stats = Object.fromEntries(Object.keys(target.stats).map((k) => [k, 99]));
const talks = /** @type {any} */ (placeBid(world, market, target.id, 0, career.budgets));
assert.ok(talks.status === "agreed" && talks.amateur && !team.playerIds.includes(target.id), "négociation ouverte, pas encore signé");
assert.match(String(/** @type {any} */ (placeBid(world, market, target.id, 0, career.budgets)).error), /Negotiate/, "déjà en négociation");
const demand = amateurDemand(world, target, team);
assert.equal(demand, "openTop8", "équipe faible, mais il est bien meilleur qu'elle");
const html = contractHTML(target, "amateur", { counterGoal: null });
assert.ok(html.includes('data-rn="goal"') && !html.includes('data-rn="salary"') && !/undefined|NaN/.test(html), "pop-up : objectif, pas de salaire");
assert.ok(contractHTML(target, "amateur", { counterGoal: "openWin" }).includes("data-rn-accept"), "il insiste : bouton pour lui promettre ce qu'il demande");

// Un cran en dessous, tirage raté : il redit son exigence ; la promesse à sa hauteur le fait signer.
const counter = /** @type {any} */ (offerContract(world, market, talks.id, { seasons: 0, salary: 0, goal: "openGroups" }, career.budgets, () => 0.99));
assert.ok(counter.status === "countered" && counter.goal === "openTop8" && talks.demandGoal === "openTop8" && talks.status === "agreed");
// Il serait titulaire : il refuse le banc.
assert.equal(/** @type {any} */ (offerContract(world, market, talks.id, { seasons: 0, salary: 0, goal: "openTop8", bench: true }, career.budgets, () => 0.99)).status, "refusesBench");
// Une prime d'un cran : la phase de groupes lui suffit, et la prime est inscrite au contrat.
const step = bonusStepValue("EU");
const signed = /** @type {any} */ (offerContract(world, market, talks.id, { seasons: 0, salary: 0, goal: "openGroups", position: "second", titleBonus: step }, career.budgets, () => 0.99));
assert.equal(signed.status, "signed");
const joined = /** @type {any} */ (state.players[target.id]);
assert.ok(team.playerIds.includes(target.id) && joined.contract.amateur && joined.contract.salary === 0, "dans le roster, sans salaire");
assert.deepEqual(joined.contract.promise, { goal: "openGroups", season: 2 });
assert.equal(joined.contract.titleBonus, step, "prime par titre au contrat");
// Titre : la prime est versée sur la caisse (× 2 pour un Major).
const before = career.budgets[team.id];
assert.equal(payTitleBonuses("major", [target.id, team.playerIds[0]], state.players, career.budgets, team.id), step * CONTRACT_BONUS.major);
assert.equal(career.budgets[team.id], before - step * CONTRACT_BONUS.major);
assert.equal(joined.contract.position, "second");
assert.ok(!world.prospects.some((/** @type {any} */ x) => x.id === target.id), "plus libre");

// Deux crans en dessous, tirage raté : fin des discussions pour la fenêtre.
const other = /** @type {any} */ (free()[3]);
other.trait = "trophies"; // exige les demies
other.stats = Object.fromEntries(Object.keys(other.stats).map((k) => [k, 99]));
const talks2 = /** @type {any} */ (placeBid(world, market, other.id, 0, career.budgets));
const walked = /** @type {any} */ (offerContract(world, market, talks2.id, { seasons: 0, salary: 0, goal: "openGroups" }, career.budgets, () => 0.99));
assert.ok(walked.status === "walkedAway" && talks2.status === "walkedAway" && !team.playerIds.includes(other.id));
assert.match(String(/** @type {any} */ (placeBid(world, market, other.id, 0, career.budgets)).error), /does not want/);
assert.match(reasonText(/** @type {any} */ ({ status: "walkedAway", kind: "transfer", offer: 0, demand: 0, promise: { offered: "openTop8", demand: "openWin" } })), /objective he demanded/);

// Un coach libre vient toujours sans négociation.
career.coachPool = world.coachPool = [{ ...state.players[state.teams.find((t) => t.coachId && t.id !== team.id)?.coachId ?? ""], id: "free-coach", teamId: null }];
assert.equal(/** @type {any} */ (placeBid(world, market, "free-coach", 0, career.budgets)).status, "signed", "coach : sans négociation");

// 5. Fin de saison : objectif atteint, la condition tombe ; raté, il quitte le roster et redevient libre (plus lié au roster).
const kept = /** @type {any} */ (state.players[team.playerIds[0]]);
kept.contract.promise = { goal: "openTop8", season: 2 };
joined.tiedTo = team.id;
joined.contract.promise = { goal: "openWin", season: 2 };
const future = /** @type {any} */ (state.players[team.playerIds[1]]);
future.contract.promise = { goal: "openWin", season: 3 };
const result = /** @type {any} */ ({
  splits: [{ opens: [{ ranking: ["a", "b", "c", "d", team.id] }], major: null }], // 5e d'un Open
  totals: {}, worlds: { field: [], ranking: [] },
});
const { kept: ok, broken } = checkPromises(world, team, result, state.teams, 2);
assert.deepEqual(ok.map((x) => x.playerId), [kept.id], "Top 8 d'Open atteint");
assert.ok(!kept.contract.promise && team.playerIds.includes(kept.id), "il reste, sans condition");
assert.deepEqual(broken.map((x) => x.playerId), [target.id], "Open pas gagné : il part");
assert.ok(!team.playerIds.includes(target.id) && !state.players[target.id], "plus dans le roster");
const gone = /** @type {any} */ (world.prospects.find((/** @type {any} */ x) => x.id === target.id));
assert.ok(gone && !gone.teamId && !gone.tiedTo && !gone.contract.promise, "libre, plus lié au roster");
assert.ok(future.contract.promise && team.playerIds.includes(future.id), "promesse d'une autre saison : rien ne change");
const params = clubEventParams({ kind: "promiseBroken", teamId: team.id, params: { name: target.name, goal: "Qualify for the Worlds", user: 1 } });
assert.equal(params.goal, "Qualify for the Worlds");

console.log("amateurTalks OK");
