// @ts-check
// Mode My Team (Gauthier 04/12/2026) : l'utilisateur remplace un roster par 3 joueurs de ranked, sans org ni argent ;
// tant qu'il n'est pas pro, il ne recrute que des joueurs de ranked. Joueurs de ranked : 1 % de pépites (13-16 ans, 92-99).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { isOrg, ovrOf, regionLevel } from "../../src/domain/players/players.js";
import { createRankedPool, createRankedPlayer } from "../../src/domain/players/regens.js";
import { RANKED_POOL } from "../../src/domain/rules/playerRules.js";
import { startMyTeam, isRankedTeam, isRankedPlayer, proProgress, turnPro, lowSalaryPayroll, lowSalary, goAmateur, leaveAmateur, stayChance, amateurDepartures } from "../../src/domain/clubs/myTeam.js";
import { managerReputation, recordManagedPlayers } from "../../src/domain/clubs/reputation.js";
import { MY_TEAM_PRO, AMATEUR_TEAM, REPUTATION } from "../../src/domain/rules/economy.js";
import { clubRevenue } from "../../src/domain/clubs/clubs.js";
import { startCareer } from "../../src/app/career.js";
import { searchTargets, placeBid, offerContract } from "../../src/domain/market/userBids.js";
import { amateurDemand } from "../../src/domain/clubs/amateurTalks.js";
import { expiredContracts, refreshCandidates, marketIsBlocking } from "../../src/domain/market/transfers.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));

// 1. Joueurs de ranked : sous le niveau de la région ; pépites rares, jeunes et à très gros potentiel.
let seq = 0;
const nextId = () => `rk-${++seq}`;
const many = Array.from({ length: 20000 }, () => createRankedPlayer(Math.random, nextId(), "EU"));
const gems = many.filter((p) => p.pepite);
assert.ok(gems.length > 120 && gems.length < 290, `environ 1 % de pépites (${gems.length} sur 20 000)`);
for (const p of gems) {
  assert.ok(p.age >= 13 && p.age <= 16 && p.potential >= 92 && p.potential <= 99, `pépite : ${p.age} ans, potentiel ${p.potential}`);
}
for (const p of many.filter((x) => !x.pepite).slice(0, 200)) {
  assert.ok(ovrOf(p) <= regionLevel("EU") - RANKED_POOL.ovrGap[0] + 1 && p.age >= 16 && p.age <= 20 && p.ranked, "joueur de ranked ordinaire");
}

// 2. Nouvelle carrière My Team (comme main.js) : 3 joueurs de ranked de la région remplacent le roster.
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const team = /** @type {any} */ (state.teams.find((t) => t.region === "EU" && isOrg(t) && t.coachId));
const formerPlayers = [...team.playerIds];
const formerCoach = team.coachId;
const pool = createRankedPool(Math.random, ["EU", "NA"], RANKED_POOL.startPerRegion, nextId);
state.career = /** @type {any} */ ({
  season: 1, userTeamId: team.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [...pool], retired: {}, manager: "Gotye",
});
const eu = pool.filter((p) => p.region === "EU").slice(0, 3).map((p) => p.id);
const na = pool.find((p) => p.region === "NA")?.id ?? "";
assert.match(String(startMyTeam(team, { name: "Gotye Squad", playerIds: eu.slice(0, 2) }).error), /Pick 3/, "il faut 3 joueurs");
assert.match(String(startMyTeam(team, { name: "Gotye Squad", playerIds: [...eu.slice(0, 2), na] }).error), /Pick 3/, "de la région");
assert.match(String(startMyTeam(team, { name: state.teams[1].name, playerIds: eu }).error), /already/, "nom déjà pris");
assert.deepEqual(team.playerIds, formerPlayers, "un refus ne change rien");
assert.deepEqual(startMyTeam(team, { name: "Gotye Squad", playerIds: eu }), {});
assert.deepEqual(team.playerIds, eu, "roster remplacé");
assert.equal(team.name, "Gotye Squad");
assert.ok(!isOrg(team) && state.career?.budgets[team.id] === 0 && !team.coachId, "sans org, sans argent, sans coach");
assert.ok(eu.every((id) => state.players[id]?.teamId === team.id && state.players[id].contract.salary === 0), "joueurs sans salaire");
assert.ok(formerPlayers.every((id) => !state.players[id] && state.career?.prospects.some((p) => p.id === id)), "anciens joueurs libres");
assert.ok(state.career?.coachPool?.some((c) => c.id === formerCoach), "ancien coach libre");
assert.ok(isRankedTeam(team.id));

// 3. Mercato : seulement des joueurs de ranked.
startCareer();
const market = state.career?.market;
const world = { players: state.players, teams: state.teams, prospects: state.career?.prospects ?? [], coachPool: state.career?.coachPool ?? [], retired: {} };
const targets = searchTargets(/** @type {any} */ (world), market);
assert.ok(targets.length > 0 && targets.every((x) => isRankedPlayer(x.player)), "recherche : joueurs de ranked seulement");
const pro = state.teams.find((t) => t.id !== team.id)?.playerIds[0] ?? "";
assert.match(String(/** @type {any} */ (placeBid(/** @type {any} */ (world), market, pro, 0, state.career?.budgets ?? {})).error), /ranked team/, "un pro est refusé");
const exPro = formerPlayers.find((id) => state.career?.prospects.some((p) => p.id === id));
if (exPro) assert.match(String(/** @type {any} */ (placeBid(/** @type {any} */ (world), market, exPro, 0, state.career?.budgets ?? {})).error), /ranked team/, "un ancien pro libre aussi");

// 4. Rechargement : nom, sans org, logo à ses initiales.
snapshotWorld(state.career);
buildBaseData(readJson("teams.json"), readJson("stats.json"));
restoreWorld(state.career);
const again = /** @type {any} */ (state.teams.find((t) => t.id === team.id));
assert.equal(again.name, "Gotye Squad");
assert.ok(!isOrg(again), "toujours sans org après rechargement");
assert.equal(again.logo, `user-org-${team.id}`);
assert.deepEqual(again.playerIds, eu);

// 5. Passage pro : amateur, semi-pro, puis org. Les objectifs eux-mêmes : tests/clubs/proPath.test.js.
const career = /** @type {any} */ (state.career);
const openWith = (/** @type {number} */ place) => ({ ranking: Array.from({ length: 16 }, (_, i) => (i === place - 1 ? team.id : `x${i}`)) });
assert.equal(lowSalary("EU"), 40);
const cashNeeded = Math.ceil(lowSalaryPayroll(again) * MY_TEAM_PRO.salarySeasons);
assert.equal(cashNeeded, 3 * 3 * 40, "3 joueurs, 3 saisons à 40K");
assert.equal(proProgress()?.stage, "amateur");
career.budgets[team.id] = cashNeeded;
assert.match(String(turnPro().error), /every goal/, "l'argent seul ne suffit pas");
career.myTeam.path = { stage: "semiPro", semiSince: 1, done: { openTop4: 1, majorPlayed: 1, growth: 1 }, from: {} };
career.history = [{ season: 1, userTeamId: team.id, splits: [{ opens: [openWith(3), openWith(12), openWith(8), openWith(1)] }] }];
career.budgets[team.id] = cashNeeded - 1;
assert.match(String(turnPro().error), /every goal/, "il manque 1K");
career.budgets[team.id] = cashNeeded;
assert.ok(proProgress()?.ready);
assert.deepEqual(turnPro({ orgName: "Nova Test" }), {});
assert.equal(again.name, "Nova Test", "l'org porte le nom choisi");
assert.ok(isOrg(again) && !isRankedTeam(team.id), "équipe pro");
assert.equal(career.budgets[team.id], cashNeeded + clubRevenue(again), "sponsors : une saison de revenus en plus");
assert.ok(again.playerIds.every((/** @type {string} */ id) => state.players[id].contract.salary > 0), "salaires au barème");
assert.equal(proProgress(), null);
const proTargets = searchTargets(/** @type {any} */ ({ ...world, players: state.players, teams: state.teams }), market);
assert.ok(proTargets.some((x) => !isRankedPlayer(x.player)), "mercato ouvert aux pros");
snapshotWorld(state.career);
buildBaseData(readJson("teams.json"), readJson("stats.json"));
restoreWorld(state.career);
assert.ok(isOrg(/** @type {any} */ (state.teams.find((t) => t.id === team.id))), "toujours pro après rechargement");

// 6. Réputation du manager : palmarès de son équipe et joueurs passés sous ses ordres.
const world6 = { players: state.players, teams: state.teams, prospects: state.career?.prospects ?? [] };
career.managed = {};
career.history = [];
career.currentRun = null;
assert.equal(managerReputation().total, 0, "rien gagné, personne formé");
recordManagedPlayers(career, world6);
assert.ok(again.playerIds.every((/** @type {string} */ id) => career.managed[id]?.seasons === 1), "une saison sous ses ordres");
career.managed.star = { seasons: 2, best: 90 };
career.history = [{ season: 1, splits: [{ opens: [openWith(1)], major: { ranking: [team.id] } }], worlds: { ranking: ["x", team.id] } }];
const rep = managerReputation();
assert.equal(rep.titles, REPUTATION.titles.open + REPUTATION.titles.major + REPUTATION.titles.bigTop4);
assert.ok(rep.players >= 6 && rep.developed >= 1 && rep.total === rep.titles + rep.players);
career.currentRun = { run: career.history[0] };
assert.equal(managerReputation().titles, rep.titles, "la saison qui vient d'être archivée ne compte qu'une fois");
career.currentRun = null;
const sample = state.players[again.playerIds[0]];
assert.ok(stayChance(sample, 80) > stayChance(sample, 10), "la réputation retient les joueurs");
assert.ok(stayChance(sample, 100) <= AMATEUR_TEAM.maxStay && stayChance(sample, 0) >= AMATEUR_TEAM.minStay);

// 7. L'org se retire (décès du dirigeant) : l'équipe repasse amateur, remplaçant et réserve libres mais liés au roster.
const org = /** @type {any} */ (state.teams.find((t) => t.id !== team.id && t.region === "EU" && isOrg(t) && t.playerIds.length >= 3));
state.career.userTeamId = org.id;
delete career.myTeam;
const extra = [...state.career.prospects].filter((p) => p.region === "EU" && !p.pepite).slice(0, 2);
for (const p of extra) {
  state.career.prospects = state.career.prospects.filter((x) => x !== p);
  p.teamId = org.id;
  p.contract = { teamId: org.id, salary: 40, seasonsLeft: 1 };
  state.players[p.id] = p;
  org.playerIds.push(p.id);
}
const before = org.playerIds.length;
org.org = false;
const world7 = { players: state.players, teams: state.teams, prospects: state.career.prospects };
const released = goAmateur(world7, org, 2);
assert.equal(org.playerIds.length, 3, "les 3 titulaires restent");
assert.equal(released.length, before - 3, "remplaçant et réserve libérés");
assert.ok(isRankedTeam(org.id) && career.myTeam.cause === "orgSold", "équipe amateur");
const tied = /** @type {any} */ (world7.prospects.find((p) => p.id === released[0]));
assert.ok(tied?.tiedTo === org.id && !tied.teamId && isRankedPlayer(tied), "lié au roster : il peut revenir");
assert.ok(!isRankedPlayer(/** @type {any} */ ({ ...tied, tiedTo: "other" })) || !(tied.proYears > 0), "lié à une autre équipe : non");

// 8. Fenêtre : un joueur qu'une org veut part si sa réputation ne le retient pas (rng haut), reste sinon (rng bas).
const target = state.players[org.playerIds[0]];
target.stats = Object.fromEntries(Object.keys(target.stats).map((k) => [k, 99]));
const budgets = Object.fromEntries(state.teams.map((t) => [t.id, 5000]));
const kept = amateurDepartures(/** @type {any} */ (world7), budgets, () => 0);
assert.equal(kept.length, 0, "retenu par la réputation");
const moves = amateurDepartures(/** @type {any} */ (world7), budgets, () => 0.999);
assert.ok(moves.some((m) => m.playerId === target.id && m.reason === "amateurLeave"), "parti pour un salaire");
assert.ok(target.teamId !== org.id && target.contract.salary > 0 && !org.playerIds.includes(target.id));

// 9. L'org revient : l'équipe n'est plus amateur.
(career.withdrawnOrgs ??= {})[org.id] = { season: 2, name: org.name, user: true };
leaveAmateur(org);
assert.ok(isOrg(org) && !career.myTeam && !career.withdrawnOrgs[org.id] && !isRankedTeam(org.id));

// 10. Équipe amateur : pas de contrat. Un joueur de ranked ou un coach libre la rejoint sans salaire ni durée, rien à
// renouveler ; un coach sous contrat ailleurs ne peut pas venir. Ni coach ni remplaçant obligatoire : 3 joueurs suffisent.
career.myTeam = { teamId: org.id, season: 2, formerName: org.name, status: "ranked", cause: "orgSold" };
org.org = false;
org.coachId = null;
const world10 = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: state.career.prospects, coachPool: state.career.coachPool ?? [], retired: {} });
const market10 = /** @type {any} */ ({ window: "postWorlds", season: 2, userTeamId: org.id, seq: 0, bids: [], candidates: [], offers: [], renewals: [] });
org.playerIds = [];
const recruits = world10.prospects.filter((/** @type {any} */ p) => p.region === "EU" && isRankedPlayer(p) && p.age >= 13 && !p.pepite).slice(0, 3);
// Gauthier 08/12/2026 : il pose d'abord ses conditions (objectif promis, clubs/amateurTalks.js), puis signe sans salaire.
for (const r of recruits) {
  const talks = /** @type {any} */ (placeBid(world10, market10, r.id, 0, career.budgets));
  assert.ok(talks.status === "agreed" && talks.amateur, "négociation de ses conditions");
  const goal = amateurDemand(world10, r, org);
  const res = /** @type {any} */ (offerContract(world10, market10, talks.id, { seasons: 0, salary: 0, goal }, career.budgets, () => 0.999));
  assert.equal(res.status, "signed", "promesse à sa hauteur : il signe");
}
const recruit = recruits[2];
assert.equal(org.playerIds.length, 3);
assert.ok(org.playerIds.includes(recruit.id) && state.players[recruit.id].contract.amateur && state.players[recruit.id].contract.salary === 0, "sans contrat");
assert.equal(/** @type {any} */ (state.players[recruit.id].contract).promise?.season, 2, "objectif promis pour la saison en cours");
assert.deepEqual(expiredContracts(world10, org.id), [], "rien à renouveler");
refreshCandidates(world10, market10, Math.random);
assert.equal(market10.candidates.length, 0, "3 joueurs sans coach : rien ne bloque");
assert.ok(!marketIsBlocking({ market: market10 }), "la saison peut continuer");
const hired = /** @type {any} */ (state.teams.find((t) => t.coachId && t.id !== org.id));
assert.match(String(/** @type {any} */ (placeBid(world10, market10, hired.coachId, 0, career.budgets)).error), /not pro/, "pas de coach sous contrat");

console.log("myTeam OK");
