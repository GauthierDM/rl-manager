// @ts-check
// Nom d'une équipe qui devient une org : changer un vrai nom de club déçoit les joueurs, un nom pour rire presque pas.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { foundUserOrg, lostOrgName, restoreOrgName } from "../../src/domain/clubs/userOrg.js";
import { moraleOf } from "../../src/domain/players/morale.js";
import { boardFires, officeOf } from "../../src/domain/clubs/clubOffice.js";
import { isClubName, RENAME } from "../../src/domain/rules/orgNames.js";

for (const name of ["Radosin Corp", "Ikkaku", "Frites Esports Club"]) assert.ok(isClubName(name), name);
for (const name of ["1", "Club Sandwich", "you not a champ. you a clown.", "Zen Esport"]) assert.ok(!isClubName(name), name);

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const moraleIn = (/** @type {any} */ team) => team.playerIds.map((/** @type {string} */ id) => moraleOf(state.players[id]));
/** Fonde l'org de cette équipe sous ce nom ; moral des joueurs et messages reçus. */
function found(/** @type {string} */ from, /** @type {string | null} */ orgName) {
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  const team = /** @type {any} */ (state.teams.find((t) => t.name === from));
  state.career = /** @type {any} */ ({ season: 1, userTeamId: team.id, budgets: {}, history: [], prospects: [] });
  assert.deepEqual(foundUserOrg(team, { orgName }), {});
  return { team, morale: moraleIn(team), inbox: /** @type {any} */ (state.career).inbox ?? [] };
}
const all = (/** @type {number[]} */ list, /** @type {number} */ value) => list.length >= 3 && list.every((x) => x === value);

const proud = found("Radosin Corp", "Nova Test");
assert.ok(all(proud.morale, 50 - RENAME.morale));
assert.equal(proud.inbox.length, 1, "un joueur le dit");
assert.equal(proud.inbox[0].params.team, "Radosin Corp");

// Reprendre le vrai nom : payant, le moral revient avec un bonus, le logo d'avant aussi.
const career = /** @type {any} */ (state.career), offer = /** @type {any} */ (lostOrgName(career));
assert.equal(offer.name, "Radosin Corp");
career.budgets[proud.team.id] = offer.cost - 1;
assert.match(String(restoreOrgName(career)?.error), /budget/);
career.budgets[proud.team.id] = offer.cost + 10;
const newcomer = proud.team.playerIds.pop();
proud.team.playerIds.push("new");
state.players.new = /** @type {any} */ ({ ...state.players[newcomer], id: "new", morale: 50 });
assert.equal(restoreOrgName(career), null);
assert.deepEqual([proud.team.name, career.teamNames[proud.team.id], career.budgets[proud.team.id], career.userOrg.renamed], ["Radosin Corp", "Radosin Corp", 10, false]);
assert.notEqual(proud.team.logo, `user-org-${proud.team.id}`);
assert.deepEqual(moraleIn(proud.team), [50 + RENAME.trust, 50 + RENAME.trust, 50], "un joueur arrivé après n'avait rien perdu");
assert.equal(lostOrgName(career), null, "une seule fois");
assert.ok(restoreOrgName(career)?.error);
// Son propre club : jamais remercié.
officeOf(career).confidence = 0;
assert.ok(!boardFires(career, proud.team));

const joke = found("1", "Nova Test");
assert.ok(all(joke.morale, 50) && !joke.inbox.length, "un nom pour rire ne manque à personne");
assert.equal(lostOrgName(state.career), null);
const kept = found("Radosin Corp", null);
assert.ok(all(kept.morale, 50) && !kept.inbox.length, "nom gardé : personne n'est déçu");

console.log("orgNames OK");
