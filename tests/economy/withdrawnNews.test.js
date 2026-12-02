// @ts-check
// Nouvelles d'un retrait d'org (pause d'un an ou décès du dirigeant) : le texte nomme l'org qui se retire (son ancien nom)
// et le nom sous lequel l'équipe joue désormais ; dans le jeu, l'équipe porte le nouveau nom.
// Lancer depuis la racine du projet : node sim/testWithdrawnNews.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { t } from "../../src/shared/i18n/i18n.js";
import { FR } from "../../src/shared/i18n/locales/fr.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { rollCeoDeaths, rollClubEvents } from "../../src/domain/economy/clubEvents.js";
import { CLUB_EVENT_TEXT, clubEventKey, clubEventParams } from "../../src/ui/market/clubEventText.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const orgs = state.teams.filter((t) => t.org !== false);
const [ceoTeam, pauseTeam] = /** @type {any[]} */ (orgs);
state.career = /** @type {any} */ ({
  season: 1, userTeamId: orgs[2].id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 5000])),
  history: [], clubs: {}, withdrawnOrgs: {}, teamNames: {},
});
const world = /** @type {any} */ ({ players: state.players, teams: state.teams, coachPool: [] });
const text = (/** @type {any} */ e) => t(CLUB_EVENT_TEXT[/** @type {keyof typeof CLUB_EVENT_TEXT} */ (clubEventKey(e))] ?? "", clubEventParams(e));

// 1. Décès du dirigeant : ancien nom dans la nouvelle, nouveau nom dans le jeu.
const ceoName = ceoTeam.name;
const [ceo] = rollCeoDeaths({ ...world, teams: [ceoTeam] }, state.career.budgets, { season: 1, userTeamId: state.career.userTeamId, withdrawn: state.career.withdrawnOrgs }, () => 0);
assert.equal(ceo.kind, "ceoDeath");
assert.notEqual(ceoTeam.name, ceoName, "l'équipe joue sous un nom généré");
assert.equal(ceo.params?.org, ceoName, "la nouvelle garde le nom de l'org");
assert.equal(ceo.params?.orgless, ceoTeam.name, "et le nom sous lequel l'équipe joue");
assert.ok(text(ceo).startsWith(`${ceoName}'s CEO`) && text(ceo).includes(ceoTeam.name), text(ceo));

// 2. Ancienne sauvegarde : décès enregistré sans les noms, retrouvés dans career.withdrawnOrgs.
const legacy = { teamId: ceoTeam.id, kind: "ceoDeath", params: { cause: "car", user: 0 } };
assert.ok(text(legacy).startsWith(`${ceoName}'s CEO`) && text(legacy).includes(ceoTeam.name), text(legacy));

// 3. Retrait d'un an (tirage forcé à 0) : même chose.
const pauseName = pauseTeam.name;
const events = rollClubEvents({ ...world, teams: [pauseTeam] }, state.career.budgets, { season: 1, userTeamId: state.career.userTeamId }, () => 0);
const pause = events.find((e) => e.kind === "withdrawal");
assert.ok(pause, "retrait tiré");
assert.notEqual(pauseTeam.name, pauseName);
assert.ok(text(pause).startsWith(pauseName) && text(pause).includes(pauseTeam.name), text(pause));

// 4. Traductions françaises des nouveaux textes.
for (const key of ["ceoDeath_car", "ceoDeath_heart"]) {
  const fr = /** @type {Record<string, string>} */ (FR)[/** @type {Record<string, string>} */ (CLUB_EVENT_TEXT)[key]];
  assert.ok(fr?.includes("{org}") && fr.includes("{orgless}"), `traduction FR de ${key}`);
}
console.log("testWithdrawnNews OK");
