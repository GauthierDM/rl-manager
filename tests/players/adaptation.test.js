// @ts-check
// Adaptation à une nouvelle région (sim/adaptation.js) et stabilité du lineup (sim/lineup.js), 01/12/2026.
// Lancer depuis la racine du projet : node sim/testAdaptation.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { ADAPTATION } from "../../src/domain/players/languages.js";
import { LINEUP_STABILITY } from "../../src/domain/rules/playerRules.js";
import { ovrOf, shiftOvr } from "../../src/domain/players/players.js";
import { adaptationMalus, advanceAdaptation, adaptEveryoneInPlace, isAdapted } from "../../src/domain/players/adaptation.js";
import { squadOf, rememberStarters, recordSigningFee, teamRating } from "../../src/domain/clubs/lineup.js";
import { runSeason, applySeason, startCareer } from "../../src/app/career.js";
import { playerSheetHTML } from "../../src/ui/players/playerSheet.js";
import { FR } from "../../src/shared/i18n/locales/fr.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));

// ---------- Malus selon la langue ----------
const base = { stats: {}, potential: 80, age: 20 };
const saudi = /** @type {any} */ ({ ...base, id: "t-sa", region: "MENA", nationality: "sa" });
const brazilian = /** @type {any} */ ({ ...base, id: "t-br", region: "SAM", nationality: "br" });
const french = /** @type {any} */ ({ ...base, id: "t-fr", region: "EU", nationality: "fr" });
assert.equal(adaptationMalus(french, "EU"), 0, "chez lui : aucun malus");
assert.equal(adaptationMalus(saudi, "MENA"), 0);
assert.equal(adaptationMalus(saudi, "EU"), ADAPTATION.fullMalus, "Saoudien en Europe : malus plein");
assert.equal(adaptationMalus(brazilian, "EU"), ADAPTATION.sharedLanguageMalus, "Brésilien en Europe : une langue commune");
assert.equal(adaptationMalus(french, "SAM"), ADAPTATION.fullMalus);
assert.equal(adaptationMalus({ ...saudi, role: "coach" }, "EU"), 0, "un coach n'a pas de malus de match");

// ---------- Le malus s'efface avec le temps : adapté en une saison ----------
const players = { [saudi.id]: saudi };
const team = { id: "t-eu", region: "EU", playerIds: [saudi.id] };
let last = adaptationMalus(saudi, "EU");
for (let e = 0; e < ADAPTATION.eventsPerSeason; e++) {
  advanceAdaptation([team], players, ADAPTATION.gainPerEvent);
  const now = adaptationMalus(saudi, "EU");
  assert.ok(now < last, "le malus baisse après chaque événement");
  last = now;
}
assert.ok(last > 0, "pas encore adapté avant l'intersaison");
assert.deepEqual(advanceAdaptation([team], players, ADAPTATION.gainPerOffseason), [saudi.id], "adapté après une saison complète");
assert.ok(isAdapted(saudi, "EU") && !saudi.adaptation);
assert.equal(adaptationMalus(saudi, "MENA"), 0, "toujours chez lui dans sa région d'origine");

// Un départ vers une 3e région repart de zéro ; un retour en Europe ne coûte plus rien.
advanceAdaptation([{ id: "t-na", region: "NA", playerIds: [saudi.id] }], players, 0.5);
assert.equal(saudi.adaptation.region, "NA");
assert.equal(adaptationMalus(saudi, "EU"), 0);

// Ancienne sauvegarde : tout le monde est adapté là où il joue.
const exile = /** @type {any} */ ({ ...base, id: "t-ex", region: "MENA", nationality: "sa" });
adaptEveryoneInPlace([{ id: "t-eu", region: "EU", playerIds: [exile.id] }], { [exile.id]: exile });
assert.equal(adaptationMalus(exile, "EU"), 0);
assert.deepEqual(exile.adaptedRegions, ["MENA", "EU"]);

// ---------- Note d'équipe : le malus compte ----------
const eu = state.teams.find((t) => t.region === "EU");
assert.ok(eu);
const before = teamRating(eu, state.players);
const starter = state.players[squadOf(eu, state.players).starters[0]];
const saved = { region: starter.region, nationality: starter.nationality };
Object.assign(starter, { region: "MENA", nationality: "sa" });
assert.ok(Math.abs(before - teamRating(eu, state.players) - ADAPTATION.fullMalus / 3) < 1e-9, "malus réparti sur les 3 titulaires");
Object.assign(starter, saved);

// ---------- Stabilité du lineup ----------
const pick = state.teams.find((t) => t.playerIds.length >= 4 && t.id !== eu.id);
assert.ok(pick);
const squad = { id: pick.id, region: pick.region, playerIds: pick.playerIds.slice(0, 4), coachId: null };
const ids = squad.playerIds;
for (const id of ids) {
  const p = /** @type {any} */ (state.players[id]);
  delete p.contract.role; delete p.starterOf; delete p.signedFor; delete p.loan;
}
// Trois titulaires à 80, un remplaçant à 79 : on retient les titulaires.
ids.forEach((id, i) => shiftOvr(state.players[id], (i < 3 ? 80 : 79) - ovrOf(state.players[id])));
rememberStarters([squad], state.players);
const [a, b, c, sub] = ids;
assert.deepEqual(new Set(squadOf(squad, state.players).starters), new Set([a, b, c]));
// Le remplaçant gagne 1 point de plus que le titulaire c : c garde sa place.
shiftOvr(state.players[sub], 81 - ovrOf(state.players[sub]));
assert.ok(!squadOf(squad, state.players).starters.includes(sub), "1 point d'OVR ne suffit pas à mettre un titulaire au banc");
// Avec une marge nette, il prend la place.
shiftOvr(state.players[sub], 80 + LINEUP_STABILITY.incumbentBonus + 0.6 - ovrOf(state.players[sub]));
assert.ok(squadOf(squad, state.players).starters.includes(sub), "un joueur nettement meilleur devient titulaire");
// Recrue payée cher et titulaire : elle garde sa place face à un remplaçant 2 points au-dessus d'elle.
for (const id of ids) delete (/** @type {any} */ (state.players[id])).starterOf;
ids.forEach((id, i) => shiftOvr(state.players[id], (i < 3 ? 80 : 79) - ovrOf(state.players[id])));
const recruit = /** @type {any} */ (state.players[a]);
recordSigningFee(recruit, squad.id, 330);
assert.equal(recruit.signedFor.fee, 330);
rememberStarters([squad], state.players);
shiftOvr(recruit, 78 - ovrOf(recruit));
shiftOvr(state.players[sub], 80 - ovrOf(state.players[sub]));
assert.ok(squadOf(squad, state.players).starters.includes(a), "une recrue chère n'est pas mise au banc pour 2 points");
// Sans indemnité, le même écart de 2 points la sort.
delete recruit.signedFor;
assert.ok(!squadOf(squad, state.players).starters.includes(a));
// Rôle choisi par l'utilisateur : toujours prioritaire.
/** @type {any} */ (state.players[a]).contract.role = "starter";
assert.ok(squadOf(squad, state.players).starters.includes(a), "rôle Titulaire choisi : il joue");
delete (/** @type {any} */ (state.players[a])).contract.role;

// ---------- Carrière : sauvegarde, saison complète, fiche ----------
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
state.career = /** @type {any} */ ({
  season: 1, userTeamId: state.teams[0].id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
startCareer();
assert.equal(state.career.adaptationSince, 1);
// Au départ, chacun est adapté à la région de son équipe.
for (const t of state.teams) for (const id of t.playerIds) assert.equal(adaptationMalus(state.players[id], t.region), 0, `${id} adapté au départ`);
// Un joueur d'une autre région arrive : malus et ligne « Adaptation » sur sa fiche.
const host = state.teams.find((t) => t.region === "EU");
const mover = state.players[state.teams.find((t) => t.region === "MENA").playerIds[0]];
assert.ok(host && mover);
host.playerIds.push(mover.id);
const sheet = playerSheetHTML(mover.id);
mover.teamId = host.id;
assert.match(playerSheetHTML(mover.id), /Adaptation \(EU\)/);
assert.ok(!/undefined|NaN/.test(playerSheetHTML(mover.id)));
assert.ok(sheet.length > 0);
for (const key of ["Adaptation ({region})", "Adapted", "Speaks a local language", "Language barrier", "{percent}% adapted, −{malus} rating in matches"]) {
  assert.ok(FR[key], `traduction manquante : ${key}`);
}
assert.ok(adaptationMalus(mover, "EU") > 0);
// Saison simulée d'un coup : à l'intersaison, le rattrapage des événements l'adapte (s'il est resté en Europe).
applySeason(runSeason(state.career.season));
const stillThere = state.teams.find((t) => t.playerIds.includes(mover.id));
if (stillThere?.region === "EU") assert.equal(adaptationMalus(mover, "EU"), 0, "adapté après une saison");
assert.equal(state.career.adaptationEvents, 0);
// Ancienne sauvegarde sans adaptation : chargée sans malus.
const old = structuredClone(state.career);
delete old.adaptationSince;
for (const p of Object.values(old.players)) { delete (/** @type {any} */ (p)).adaptedRegions; delete (/** @type {any} */ (p)).adaptation; }
restoreWorld(old);
for (const t of state.teams) for (const id of t.playerIds) assert.equal(adaptationMalus(state.players[id], t.region), 0);
assert.equal(old.adaptationSince, state.career.season);

console.log("testAdaptation OK");
