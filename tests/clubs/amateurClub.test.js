// @ts-check
// Toutes les équipes jouables (Gauthier 04/12/2026) : une équipe amateur des qualifs peut être prise à la création
// de carrière ; elle devient une vraie équipe sans org et joue les qualifs à la place de son fantôme.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { isOrg } from "../../src/domain/players/players.js";
import { amateurChoices, adoptAmateurTeam, adoptedRecord, restoreAdoptedAmateur, dropAdoptedAmateur } from "../../src/domain/clubs/amateurClub.js";
import { amateurTeam, amateurPlayer, isAmateurId } from "../../src/domain/competition/season/amateurs.js";
import { simulateSeason } from "../../src/domain/competition/season/simulateSeason.js";
import { orderedTeams } from "../../src/ui/club/teamPicker.js";
import { AMATEURS } from "../../src/domain/competition/season/config.js";
import { REAL_AMATEUR_NAMES } from "../../src/domain/competition/season/amateurNames.js";
import { REGIONS } from "../../src/domain/rules/constants.js";
import { NEW_ORGS } from "../../src/domain/rules/economy.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const baseCount = state.teams.length;

// 1. Choix : toutes les équipes de teams.json (pros et sans org) + les 48 amateurs de chaque région.
const choices = orderedTeams();
assert.equal(choices.length, baseCount + 7 * AMATEURS.perRegion, "toutes les équipes au choix");
assert.ok(state.teams.every((t) => choices.some((c) => c.id === t.id)), "toute équipe de teams.json est jouable");
const eu = amateurChoices("EU");
const floor = state.teams.filter((t) => t.region === "EU").map((t) => t.rating).sort((a, b) => b - a)[AMATEURS.prosPerRegion - 1];
assert.ok(eu.every((t) => !isOrg(t) && t.amateur && t.rating < floor), "amateurs : sans org, sous la 16e équipe de la région");

// 1 bis. Noms (Gauthier 04/12/2026) : tous les vrais noms de sa liste, inventés seulement pour compléter ;
// aucun doublon, ni avec une équipe du jeu ou une nouvelle org.
const key = (/** @type {string} */ n) => n.toLowerCase().replace(/[^a-z0-9]/g, "");
const taken = new Set([...state.teams.map((t) => t.name), ...NEW_ORGS.orgs.map((o) => o.name)].map(key));
const allNames = REGIONS.flatMap((r) => amateurChoices(r).map((t) => t.name));
assert.equal(new Set(allNames.map(key)).size, allNames.length, "aucun nom en double");
assert.ok(allNames.every((n) => !taken.has(key(n))), "aucun nom d'une équipe du jeu");
for (const r of REGIONS) {
  const names = amateurChoices(r).map((t) => t.name);
  assert.ok((REAL_AMATEUR_NAMES[r] ?? []).every((n) => names.includes(n)), `${r} : tous les vrais noms`);
}

// 2. Reprise : vraie équipe sans org, 3 vrais joueurs (pseudos des qualifs), sans coach ni budget.
const ghost = /** @type {any} */ (amateurTeam(eu[0].id));
const team = /** @type {any} */ (adoptAmateurTeam(eu[0].id, Math.random));
assert.ok(team && !isAmateurId(team.id) && team.fromAmateur === ghost.id && !isOrg(team) && !team.coachId);
assert.equal(state.teams.length, baseCount + 1);
assert.equal(team.playerIds.length, 3);
for (const [k, id] of team.playerIds.entries()) {
  const p = state.players[id];
  assert.ok(p && p.teamId === team.id && p.contract.salary === 0, "joueur de l'équipe, sans salaire");
  assert.equal(p.name, amateurPlayer(ghost.playerIds[k])?.name, "même pseudo que dans les qualifs");
}
assert.ok(Math.abs(team.rating - eu[0].rating) < 6, `note proche de l'estimation (${team.rating} / ${eu[0].rating})`);
assert.equal(adoptAmateurTeam(eu[0].id), team, "une seule fois");

// 3. Saison : elle joue les qualifs à la place de son fantôme (64 ou 72 équipes, sans doublon).
const result = simulateSeason(state.teams);
for (const split of result.splits) {
  for (const o of split.opens.filter((/** @type {any} */ x) => x.region === "EU")) {
    assert.equal(o.qualifier?.size, /Open [14] /.test(o.name) ? 64 : 72, `${o.name} : nombre d'équipes`);
    assert.equal(new Set([...o.ranking, ...o.qualifier.eliminated]).size, o.qualifier.size, `${o.name} : sans doublon`);
  }
  assert.ok(team.id in split.splitPoints, "elle a ses points d'Open comme une équipe du circuit");
}

// 4. Sauvegarde : recréée au chargement (teams.json ne la connaît pas), annulée si la carrière est refusée.
const career = { adoptedAmateur: adoptedRecord(team) };
state.teams = state.teams.filter((t) => t.id !== team.id);
restoreAdoptedAmateur(career);
assert.ok(state.teams.some((t) => t.id === team.id && /** @type {any} */ (t).fromAmateur === ghost.id), "recréée au chargement");
restoreAdoptedAmateur(career);
assert.equal(state.teams.filter((t) => t.id === team.id).length, 1, "pas de doublon");
dropAdoptedAmateur(team);
assert.ok(!state.teams.some((t) => t.id === team.id) && !state.players[team.playerIds[0]], "annulée");

console.log("amateurClub OK");
