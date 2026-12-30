// @ts-check
// Équipes devenues des orgs le 29/12/2026 (Team Vision, id « not », ROUNDS, Team Abyssal, Midwest Mafia) : indemnité à payer,
// aussi dans une carrière commencée quand elles étaient sans org.
// Lancer : node tests/infra/lateOrgs.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld, LATE_ORGS } from "../../src/infra/persistence/careerStore.js";
import { isOrg, startingTreasury } from "../../src/domain/players/players.js";
import { orglessName, rollClubEvents, rollNewOrgs, rollOrgSales, resumePausedClubs, returnWithdrawnOrgs } from "../../src/domain/economy/clubEvents.js";
import { renameTeam } from "../../src/domain/clubs/clubs.js";
import { foundUserOrg } from "../../src/domain/clubs/userOrg.js";
import { takeJob } from "../../src/domain/clubs/managerJobs.js";
import { goAmateur, leaveAmateur } from "../../src/domain/clubs/myTeam.js";
import { worldIssues } from "../../src/domain/career/worldCheck.js";
import { askingPrice } from "../../src/domain/market/transfers.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const load = () => buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const teamOf = (/** @type {string} */ id) => /** @type {any} */ (state.teams.find((t) => t.id === id));
const price = (/** @type {string} */ id, /** @type {any} */ budgets) => askingPrice(/** @type {any} */ ({ players: state.players, teams: state.teams }), state.players[teamOf(id).playerIds[0]], null, budgets).total;
const staff = (/** @type {any} */ career, /** @type {string} */ id) => [...career.rosters[id], career.coaches[id]].filter(Boolean);
const copy = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));

/** Carrière d'avant : ni salaires ni caisse. */
function oldCareer(/** @type {string} */ userTeamId) {
  load();
  const career = /** @type {any} */ ({ season: 2, userTeamId, budgets: Object.fromEntries(LATE_ORGS.map((id) => [id, 0])), prospects: [], retired: {}, coachPool: [], clubs: {}, history: [] });
  snapshotWorld(career);
  for (const id of LATE_ORGS.flatMap((team) => staff(career, team))) career.players[id].contract.salary = 0;
  return copy(career);
}
function reload(/** @type {any} */ career) {
  load();
  state.career = career;
  restoreWorld(career);
  return career;
}
/** Enregistre puis rouvre. */
function again(/** @type {any} */ career) {
  snapshotWorld(career);
  return reload(copy(career));
}

assert.deepEqual([...LATE_ORGS].sort(), ["midwest-mafia", "not", "rounds", "team-abyssal"]);
for (const id of LATE_ORGS) {
  load();
  assert.ok(isOrg(teamOf(id)) && teamOf(id).budget > 0, `${id} : nouvelle carrière, une org avec une caisse`);
  assert.ok(price(id, { [id]: teamOf(id).budget }) > 0, `${id} : ses joueurs ne sont pas gratuits`);

  let career = reload(oldCareer("team-falcons"));
  assert.ok(isOrg(teamOf(id)), `${id} : carrière en cours, une org`);
  assert.equal(career.budgets[id], startingTreasury(teamOf(id)), `${id} : la caisse arrive`);
  assert.ok(staff(career, id).every((p) => state.players[p].contract.salary > 0), `${id} : joueurs et coach payés`);
  assert.ok(price(id, career.budgets) > 0, `${id} : indemnité à payer`);
  career.budgets[id] = 7;
  career = again(career);
  assert.equal(career.budgets[id], 7, `${id} : la caisse n'est donnée qu'une fois`);
  // En pause ensuite (salaires à zéro) : pas de deuxième caisse au retour.
  for (const p of teamOf(id).playerIds) state.players[p].contract.salary = 0;
  career.clubs[id] = { pausedSeason: career.season };
  career = again(career);
  assert.ok(!isOrg(teamOf(id)) && career.budgets[id] === 7, `${id} : en pause, rien ne change`);
  career.season++;
  career = again(career);
  assert.ok(isOrg(teamOf(id)) && career.budgets[id] === 7, `${id} : revenue de pause, sans nouvelle caisse`);

  // Dirigée par l'utilisateur quand elle était sans org : son passage pro continue, même après un nouveau chargement,
  // et même s'il la quitte ensuite.
  let mine = reload(oldCareer(id));
  assert.ok(!isOrg(teamOf(id)) && mine.budgets[id] === 0, `${id} : l'équipe de l'utilisateur ne change pas`);
  mine = again(mine);
  assert.ok(!isOrg(teamOf(id)), `${id} : toujours sans org`);
  mine.userTeamId = "team-falcons";
  mine = again(mine);
  assert.ok(!isOrg(teamOf(id)) && mine.budgets[id] === 0, `${id} : quittée, toujours sans org`);
  // Passée pro avant ce changement : elle garde son argent.
  const pro = oldCareer(id);
  pro.userOrg = { teamId: id };
  pro.budgets[id] = 3;
  reload(pro);
  assert.ok(isOrg(teamOf(id)) && pro.budgets[id] === 3, `${id} : org de l'utilisateur gardée`);

  // Dirigée par l'utilisateur en vraie org, puis en pause : elle n'est pas reclassée sans org.
  let boss = oldCareer(id);
  boss.lateOrgs = [...LATE_ORGS];
  boss = again(reload(boss));
  assert.ok(isOrg(teamOf(id)), `${id} : l'org de l'utilisateur le reste`);

  // Reprise par une nouvelle structure : c'est elle qui reste, avec son argent.
  const taken = oldCareer("team-falcons");
  taken.newOrgs = { [id]: { id: "solary-x", name: "Solary", key: "solary", season: 2 } };
  taken.rosters["solary-x"] = taken.rosters[id];
  taken.coaches["solary-x"] = taken.coaches[id];
  delete taken.rosters[id];
  delete taken.coaches[id];
  taken.budgets["solary-x"] = 50;
  reload(taken);
  assert.ok(!teamOf(id) && isOrg(teamOf("solary-x")) && taken.budgets["solary-x"] === 50 && taken.budgets[id] === 0, `${id} : reprise par une autre org`);
}

// Marque écrite par la première version, pour Team Vision seule.
const first = oldCareer("team-falcons");
first.visionWithoutOrg = true;
reload(first);
assert.ok(!isOrg(teamOf("not")) && isOrg(teamOf("rounds")));

// ---------- Cas rares d'une carrière commencée avant : ventes, retraits, rachats, nouveaux noms ----------
// Les états viennent des vraies fonctions du jeu, sur les équipes d'avant (sans org).

const OTHER = "team-falcons";
/** Nouvelle carrière dans le jeu d'avant : les quatre équipes n'ont pas d'org. */
function startBefore(/** @type {string} */ userTeamId) {
  buildBaseData(readJson("teams.json").map((/** @type {any} */ t) => (LATE_ORGS.includes(t.id) ? { ...t, org: false } : t)), readJson("stats.json"), readJson("careers.json"));
  state.career = /** @type {any} */ ({
    season: 4, userTeamId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, /** @type {any} */ (t).budget])), worlds: {}, history: [], settings: {},
    prospects: [], retired: {}, coachPool: [], clubs: {}, withdrawnOrgs: {}, newOrgs: {}, teamNames: {}, decemberRosters: true,
  });
  return state.career;
}
const world = () => /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: state.career.prospects, coachPool: state.career.coachPool, retired: state.career.retired });
/** Le manager professionnalise l'équipe, puis part dans un autre club : une org IA. */
function foundAndLeave(/** @type {string} */ id, orgName = "") {
  const career = startBefore(id);
  assert.deepEqual(foundUserOrg(teamOf(id), { orgName }), {});
  leave(career, OTHER);
}
function leave(/** @type {any} */ career, /** @type {string} */ to) {
  career.jobOffers = [to];
  const w = world();
  assert.equal(takeJob(career, w, to), null);
  Object.assign(career, { prospects: w.prospects, coachPool: w.coachPool, retired: w.retired }); // comme keepLists dans le jeu
}
/** L'org de cette équipe est vendue et quitte l'esport. */
function sell(/** @type {string} */ id) {
  const { career } = state, orgs = state.teams.filter((t) => isOrg(t));
  let i = 0;
  const events = rollOrgSales(world(), career.budgets, { season: career.season, userTeamId: career.userTeamId, withdrawn: career.withdrawnOrgs }, () => (orgs[i++].id === id ? 0 : 0.99));
  assert.deepEqual(events.map((e) => [e.teamId, e.kind]), [[id, "orgSold"]]);
}
/** L'org de cette équipe se retire un an. */
function pause(/** @type {string} */ id) {
  const { career } = state, draws = [0.99, 0];
  const events = rollClubEvents({ ...world(), teams: [teamOf(id)] }, career.budgets, { season: career.season, userTeamId: career.userTeamId }, () => draws.shift() ?? 0.99);
  assert.deepEqual(events.map((e) => [e.teamId, e.kind]), [[id, "withdrawal"]]);
}
/** Une nouvelle structure reprend cette équipe. */
function takeOver(/** @type {string} */ id) {
  const { career } = state, index = state.teams.findIndex((t) => t.id === id), teams = [state.teams[index]];
  const events = rollNewOrgs({ ...world(), teams }, career.budgets, { season: career.season, userTeamId: career.userTeamId, arrived: career.newOrgs, formerTeams: /** @type {any} */ (state.formerTeams) }, () => 0);
  assert.equal(events.length, 1);
  state.teams[index] = /** @type {any} */ (teams[0]);
  return teams[0].id;
}
/** Un titre mondial fait revenir l'org vendue. */
const comeBack = (/** @type {string} */ id) => returnWithdrawnOrgs(world(), state.career.budgets, { result: { worlds: { ranking: [id] } }, withdrawn: state.career.withdrawnOrgs, userTeamId: state.career.userTeamId });

/** Ce qui ne doit pas bouger : statut, nom, caisse et contrats. */
function picture(/** @type {string} */ id) {
  const t = teamOf(id);
  return copy({ org: isOrg(t), withdrawn: Boolean(t.withdrawn), name: t.name, budget: state.career.budgets[id], roster: t.playerIds, coach: t.coachId ?? null, contracts: [...t.playerIds, t.coachId].filter(Boolean).map((p) => state.players[p].contract) });
}
function healthy(/** @type {string} */ label) {
  assert.deepEqual(worldIssues({ teams: state.teams, players: state.players, career: state.career }), [], label);
  for (const list of [state.teams.map((t) => t.id), state.teams.map((t) => t.name)]) assert.equal(new Set(list).size, list.length, `${label} : pas d'équipe en double`);
  for (const t of state.teams) for (const p of [...t.playerIds, t.coachId].filter(Boolean)) {
    const { salary, seasonsLeft } = state.players[p ?? ""].contract;
    assert.ok(Number.isFinite(salary) && Number.isFinite(seasonsLeft) && state.players[p ?? ""].teamName === t.name, `${label} : contrat et équipe de ${p}`);
  }
  assert.ok(Object.values(state.career.budgets).every(Number.isFinite), `${label} : caisses lisibles`);
}
const paid = (/** @type {string} */ id) => picture(id).contracts.every((/** @type {any} */ c) => c.salary > 0);
/** Enregistre et rouvre deux fois. L'état attendu est celui d'avant l'enregistrement, sauf s'il est donné. */
function twice(/** @type {string} */ id, /** @type {string} */ label, /** @type {any} */ expected = picture(id)) {
  assert.ok(label.startsWith("retour") || !state.career.lateOrgs, `${label} : carrière d'avant`);
  for (const time of ["premier", "deuxième"]) {
    again(state.career);
    healthy(`${id}, ${label}, ${time} chargement`);
    assert.deepEqual(picture(id), expected, `${id}, ${label}, ${time} chargement`);
  }
}

for (const id of LATE_ORGS) {
  const real = readJson("teams.json").find((/** @type {any} */ t) => t.id === id).name;

  // Une équipe sans org ne peut être ni vendue ni mise en pause : il faut d'abord que le manager l'ait professionnalisée.
  let career = startBefore(OTHER);
  const alone = { ...world(), teams: [teamOf(id)] };
  assert.deepEqual(rollOrgSales(alone, career.budgets, { season: 4, userTeamId: OTHER, withdrawn: career.withdrawnOrgs }, () => 0), [], `${id} : pas de vente sans org`);
  assert.deepEqual(rollClubEvents(alone, career.budgets, { season: 4, userTeamId: OTHER }, () => 0), [], `${id} : pas de retrait sans org`);

  // 1. Vendue, puis revenue après la mise à jour.
  foundAndLeave(id);
  sell(id);
  assert.ok(!isOrg(teamOf(id)) && teamOf(id).name !== real);
  twice(id, "vendue");
  assert.equal(comeBack(id).length, 1);
  assert.ok(isOrg(teamOf(id)) && teamOf(id).name === real && state.career.budgets[id] > 0 && paid(id), `${id} : revenue après sa vente`);
  twice(id, "retour après la vente");

  // 1 bis. Vendue pendant que le manager la dirige : il continue en amateur, et l'org revient avec un titre.
  career = startBefore(id);
  foundUserOrg(teamOf(id));
  sell(id);
  goAmateur(world(), teamOf(id), career.season);
  twice(id, "vendue sous le manager");
  assert.equal(comeBack(id).length, 1);
  leaveAmateur(teamOf(id));
  assert.ok(isOrg(teamOf(id)) && state.career.budgets[id] > 0 && paid(id));
  twice(id, "retour sous le manager");

  // 2. En retrait d'un an, puis de retour la saison suivante.
  foundAndLeave(id);
  pause(id);
  state.career.season++;
  assert.ok(!isOrg(teamOf(id)) && state.career.clubs[id].withdrawal);
  twice(id, "en retrait");
  assert.deepEqual(resumePausedClubs(world(), state.career.budgets, state.career.season, OTHER).map((e) => e.teamId), [id]);
  state.career.season++;
  assert.ok(isOrg(teamOf(id)) && teamOf(id).name === real && state.career.budgets[id] > 0 && paid(id), `${id} : revenue de son retrait`);
  twice(id, "retour du retrait");

  // 3. Roster racheté par une org de retour : le trio jouait sous un nom provisoire, l'org reprend son vrai nom.
  career = startBefore(OTHER);
  const region = state.teams.filter((t) => t.region === teamOf(id).region);
  const back = /** @type {any} */ (region.find((t) => isOrg(t) && t.id !== OTHER));
  pause(back.id);
  for (const p of back.playerIds) for (const stat of Object.keys(state.players[p].stats)) /** @type {any} */ (state.players[p].stats)[stat] = 30;
  career.season++;
  const rivals = region.filter((t) => isOrg(t) || t === back || t.id === id || t.rating < teamOf(id).rating);
  const [comeback] = resumePausedClubs({ ...world(), teams: rivals }, career.budgets, career.season, OTHER);
  assert.deepEqual([comeback.kind, comeback.params?.roster], ["comebackRoster", real]);
  career.season++;
  assert.ok(teamOf(id).name === real && !isOrg(teamOf(id)) && !paid(id));
  renameTeam(teamOf(id), orglessName(world(), teamOf(id)), state.players); // comme avant le 30/12/2026
  again(career);
  const now = picture(id);
  assert.ok(now.org && now.name === real && paid(id) && now.budget === startingTreasury(teamOf(id)), `${id} : ${now.name}`);
  assert.equal(state.career.teamNames[id], undefined);
  healthy(`${id}, nom provisoire`);
  twice(id, "retour au vrai nom", now);

  // 3 bis. Nom choisi par le manager, dans l'éditeur ou pour son org : gardé, même s'il finit par « Esport ».
  startBefore(OTHER);
  renameTeam(teamOf(id), "Grand Large Esport", state.players);
  again(state.career);
  assert.ok(picture(id).org && picture(id).name === "Grand Large Esport" && paid(id));
  twice(id, "retour, nom choisi");
  foundAndLeave(id, "Grand Large Esport");
  twice(id, "org fondée puis quittée");

  // 4. Rachetée par une nouvelle structure ; celle-ci est vendue ; une autre la reprend.
  startBefore(OTHER);
  const first = takeOver(id);
  assert.ok(first !== id && paid(first));
  twice(first, "rachetée");
  startBefore(OTHER);
  sell(takeOver(id));
  twice(first, "rachetée puis vendue");
  assert.equal(comeBack(first).length, 1);
  twice(first, "retour de la nouvelle structure");
  startBefore(OTHER);
  sell(takeOver(id));
  const second = takeOver(first);
  assert.ok(second !== first && paid(second));
  twice(second, "rachetée deux fois");
  assert.ok(!teamOf(id) && !teamOf(first), `${id} : une seule équipe à la fin`);
  assert.deepEqual(state.formerTeams.map((t) => t.id).filter((x) => [id, first].includes(x)), [id, first]);

  // 5. Vendue puis revenue avant la mise à jour : une org comme une autre, sans deuxième caisse.
  foundAndLeave(id);
  sell(id);
  comeBack(id);
  state.career.budgets[id] = 4;
  twice(id, "revenue avant la mise à jour");

  // 6. Équipe amateur reprise par le manager puis quittée : elle reste sans org, même quand il en dirige une autre ensuite.
  career = startBefore(OTHER);
  leave(career, id);
  leave(career, OTHER);
  assert.ok(career.myTeam?.teamId === id && !isOrg(teamOf(id)));
  twice(id, "reprise puis quittée");
  delete state.career.myTeam;
  twice(id, "retour, une autre équipe amateur");
}

// 7. Marque de la première version : Team Vision, déjà payée, ne reçoit rien de plus ; les trois autres sont traitées.
startBefore(OTHER);
state.career.visionWithoutOrg = true;
again(state.career);
for (const time of ["premier", "deuxième"]) {
  healthy(`ancienne marque, ${time} chargement`);
  assert.ok(!isOrg(teamOf("not")) && state.career.budgets.not === 0 && !paid("not"), "Team Vision reste sans org");
  for (const id of LATE_ORGS.filter((x) => x !== "not")) assert.ok(isOrg(teamOf(id)) && state.career.budgets[id] === startingTreasury(teamOf(id)) && paid(id), id);
  assert.equal(state.career.visionWithoutOrg, undefined);
  again(state.career);
}
// Payée par la première version, sans la marque career.lateOrgs : sa caisse entamée reste comme elle est.
startBefore(OTHER);
again(state.career);
delete state.career.lateOrgs;
state.career.budgets.not = 9;
twice("not", "déjà payée");
console.log("OK : équipes devenues des orgs.");
