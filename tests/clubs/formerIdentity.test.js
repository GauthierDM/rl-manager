// @ts-check
// Une org quitte une équipe : celle-ci reprend son ancien nom et son ancien logo ; la Radosin Corp devient la Kaydop Corp
// (Gauthier, 30/12/2026). Aussi dans une carrière où l'équipe jouait déjà sous un nom provisoire (« Yanis Esport »).
// Lancer : node --import ./tests/seed.js tests/clubs/formerIdentity.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld, LATE_ORGS } from "../../src/infra/persistence/careerStore.js";
import { orglessName, rollClubEvents, rollNewOrgs, rollOrgSales, resumePausedClubs, returnWithdrawnOrgs } from "../../src/domain/economy/clubEvents.js";
import { renameTeam } from "../../src/domain/clubs/clubs.js";
import { isOrg } from "../../src/domain/players/players.js";
import { worldIssues } from "../../src/domain/career/worldCheck.js";
import { logoFileOf, logoHTML } from "../../src/ui/components/logo.js";
import { kitOf } from "../../src/ui/components/teamKit.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const load = () => buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const teamOf = (/** @type {string} */ id) => /** @type {any} */ (state.teams.find((t) => t.id === id));
const world = () => /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: state.career.prospects, coachPool: state.career.coachPool, retired: state.career.retired });
const USER = "karmine-corp", RADOSIN = "radosin-corp", IKKAKU = "ikkaku";

function start() {
  load();
  state.career = /** @type {any} */ ({
    season: 4, userTeamId: USER, budgets: Object.fromEntries(state.teams.map((t) => [t.id, /** @type {any} */ (t).budget])), worlds: {}, history: [], settings: {},
    prospects: [], retired: {}, coachPool: [], clubs: {}, withdrawnOrgs: {}, newOrgs: {}, teamNames: {}, decemberRosters: true, lateOrgs: [...LATE_ORGS],
  });
}
/** Enregistre puis rouvre. */
function reload() {
  snapshotWorld(state.career);
  const career = JSON.parse(JSON.stringify(state.career));
  load();
  state.career = career;
  restoreWorld(career);
  assert.deepEqual(worldIssues({ teams: state.teams, players: state.players, career }), []);
}
/** Une nouvelle structure reprend cette équipe. */
function takeOver(/** @type {string} */ id) {
  const index = state.teams.findIndex((t) => t.id === id), teams = [state.teams[index]], { career } = state;
  rollNewOrgs({ ...world(), teams }, career.budgets, { season: career.season, userTeamId: USER, arrived: career.newOrgs, formerTeams: /** @type {any} */ (state.formerTeams) }, () => 0);
  state.teams[index] = /** @type {any} */ (teams[0]);
  return teams[0].id;
}
function sell(/** @type {string} */ id) {
  const orgs = state.teams.filter((t) => isOrg(t));
  let i = 0;
  return rollOrgSales(world(), state.career.budgets, { season: state.career.season, userTeamId: USER, withdrawn: state.career.withdrawnOrgs }, () => (orgs[i++].id === id ? 0 : 0.99));
}
function pause(/** @type {string} */ id) {
  const draws = [0.99, 0];
  rollClubEvents({ ...world(), teams: [teamOf(id)] }, state.career.budgets, { season: state.career.season, userTeamId: USER }, () => draws.shift() ?? 0.99);
  state.career.season++;
}
/** Une org de la région revient d'un an de pause et rachète le roster de cette équipe sans org. */
function buyRosterOf(/** @type {string} */ id) {
  const region = state.teams.filter((t) => t.region === teamOf(id).region);
  const back = /** @type {any} */ (region.find((t) => isOrg(t) && t.id !== USER));
  pause(back.id);
  const level = (/** @type {string[]} */ ids, /** @type {number} */ value) => {
    for (const p of ids) for (const stat of Object.keys(state.players[p].stats)) /** @type {any} */ (state.players[p].stats)[stat] = value;
  };
  level(back.playerIds, 30);
  level(teamOf(id).playerIds, 75);
  const rivals = region.filter((t) => isOrg(t) || t === back || t.id === id || t.rating < 74);
  const [event] = resumePausedClubs({ ...world(), teams: rivals }, state.career.budgets, state.career.season, USER);
  assert.equal(event.kind, "comebackRoster");
  state.career.season++;
}
function wears(/** @type {string} */ id, /** @type {string} */ name, /** @type {string | null} */ logo, /** @type {string} */ label) {
  const team = teamOf(id);
  assert.deepEqual([team.name, logoFileOf(team)], [name, logo], label);
  assert.ok([...team.playerIds, team.coachId].filter(Boolean).every((p) => state.players[p].teamName === name), `${label} : fiches des joueurs`);
}
/** Tout de suite, puis après deux chargements. */
function always(/** @type {string} */ id, /** @type {string} */ name, /** @type {string | null} */ logo, /** @type {string} */ label) {
  wears(id, name, logo, label);
  for (let i = 1; i <= 2; i++) {
    reload();
    wears(id, name, logo, `${label}, chargement ${i}`);
  }
}

// 1. Roster racheté par une org de retour : le cas signalé (« Yanis Esport » avec le logo de la KDC).
for (const [id, name] of [[RADOSIN, "Kaydop Corp"], [IKKAKU, "Ikkaku"]]) {
  start();
  buyRosterOf(id);
  assert.ok(!isOrg(teamOf(id)));
  always(id, name, id, `${name}, roster racheté`);
  buyRosterOf(id);
  always(id, name, id, `${name}, racheté une deuxième fois`);
}

// 2. Une nouvelle org arrive, puis se retire ou est vendue : ancien nom, ancien logo. À son retour, elle retrouve les siens.
for (const [id, name] of [[RADOSIN, "Kaydop Corp"], [IKKAKU, "Ikkaku"]]) {
  for (const leave of [sell, pause]) {
    start();
    const org = takeOver(id), orgName = teamOf(org).name, orgLogo = logoFileOf(teamOf(org));
    leave(org);
    assert.ok(!isOrg(teamOf(org)) && teamOf(org).withdrawn);
    always(org, name, id, `${name}, ${orgName} partie (${leave.name})`);
    if (leave === sell) returnWithdrawnOrgs(world(), state.career.budgets, { result: { worlds: { ranking: [org] } }, withdrawn: state.career.withdrawnOrgs, userTeamId: USER });
    else {
      resumePausedClubs({ ...world(), teams: [teamOf(org)] }, state.career.budgets, state.career.season, USER);
      state.career.season++;
    }
    assert.ok(isOrg(teamOf(org)));
    always(org, orgName, orgLogo, `${orgName} de retour`);
  }
  // Une deuxième org arrive et part à son tour.
  start();
  const first = takeOver(id);
  sell(first);
  const second = takeOver(first);
  sell(second);
  always(second, name, id, `${name}, deux orgs parties`);
}
start();
const left = takeOver(RADOSIN);
sell(left);
assert.ok(logoHTML(teamOf(left)).includes("assets/logos/radosin-corp.png"), "logo de la KDC affiché");
assert.deepEqual(kitOf(teamOf(left)), kitOf({ id: RADOSIN }), "maillot de la KDC");

// 3. Une org là depuis le début n'a pas d'ancien nom : nom provisoire et logo généré, comme avant.
start();
sell("team-vitality");
const temporary = teamOf("team-vitality").name;
assert.ok(temporary.endsWith(" Esport"));
always("team-vitality", temporary, null, "org de départ vendue");

// 4. Carrière d'avant : le nom provisoire est déjà enregistré.
for (const [id, name] of [[RADOSIN, "Kaydop Corp"], [IKKAKU, "Ikkaku"]]) {
  start();
  renameTeam(teamOf(id), orglessName(world(), teamOf(id)), state.players);
  assert.ok(teamOf(id).name.endsWith(" Esport"));
  reload();
  always(id, name, id, `${name}, ancienne sauvegarde`);
  start();
  const org = takeOver(id);
  sell(org);
  renameTeam(teamOf(org), orglessName(world(), teamOf(org)), state.players);
  reload();
  always(org, name, id, `${name}, org partie, ancienne sauvegarde`);
  // Le joueur qui donnait son nom à l'équipe a pris sa retraite.
  start();
  state.career.retired = { gone: { id: "gone", name: "Yanis" } };
  renameTeam(teamOf(id), "Yanis Esport", state.players);
  reload();
  wears(id, name, id, "nom d'un retraité");
}

// 5. Un nom choisi par l'utilisateur ne change pas.
start();
renameTeam(teamOf(RADOSIN), "Les Copains", state.players);
always(RADOSIN, "Les Copains", RADOSIN, "nom de l'éditeur");
buyRosterOf(RADOSIN);
always(RADOSIN, "Les Copains", RADOSIN, "nom de l'éditeur, roster racheté");
start();
renameTeam(teamOf(IKKAKU), "Les Copains", state.players);
const guest = takeOver(IKKAKU);
sell(guest);
always(guest, "Les Copains", IKKAKU, "nom de l'éditeur rendu");
console.log("OK : une équipe laissée par une org reprend son ancien nom.");
