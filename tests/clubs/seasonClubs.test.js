// @ts-check
// Club de chaque saison (sim/seasonClubs.js) : enregistré à chaque manche, conservé par l'archivage,
// affiché dans l'historique de la fiche joueur, et reconstitué pour les anciennes sauvegardes.
// Lancer depuis la racine du projet : node sim/testSeasonClubs.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state, teamById } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { runSeason, applySeason, startCareer } from "../../src/app/career.js";
import { noteClub, clubsOf, backfillSeasonClubs } from "../../src/domain/clubs/seasonClubs.js";
import { playerSheetHTML } from "../../src/ui/players/playerSheet.js";

// noteClub : un club n'est ajouté que s'il change.
const s = /** @type {any} */ ({});
noteClub(s, "a"); noteClub(s, "a"); noteClub(s, "b"); noteClub(s, undefined);
assert.deepEqual(clubsOf(s), ["a", "b"]);

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
state.career = /** @type {any} */ ({
  season: 1, userTeamId: state.teams[0].id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
startCareer();
for (let i = 0; i < 2; i++) {
  if (state.career.market) state.career.market = null; // fenêtres de l'utilisateur ignorées
  applySeason(runSeason(state.career.season));
}

// Chaque joueur qui a joué a un club connu, y compris dans la saison archivée.
const history = /** @type {any[]} */ (state.career.history);
assert.ok(history[0].archived, "première saison archivée");
for (const season of history) {
  for (const [id, stats] of Object.entries(season.players)) {
    const clubs = clubsOf(/** @type {any} */ (stats));
    assert.ok(clubs.length >= 1, `saison ${season.season}, ${id} : club manquant`);
    for (const teamId of clubs) assert.ok(teamById(teamId), `saison ${season.season}, ${id} : club inconnu ${teamId}`);
    assert.ok(!(/** @type {any} */ (stats).clubGuess), "club enregistré, pas estimé");
  }
}
// Le champion du monde de la saison 1 a joué pour le champion.
for (const id of history[0].championSquad?.starters ?? []) assert.ok(clubsOf(history[0].players[id]).includes(history[0].champion), `champion ${id}`);

// Fiche joueur : colonne Club avec le logo et le lien vers la fiche équipe.
const someone = Object.keys(history[0].players).find((id) => state.players[id]);
assert.ok(someone);
const html = playerSheetHTML(someone);
assert.match(html, /<th>Club<\/th>/);
assert.match(html, /class="ps-club"><span class="logo/);
assert.doesNotMatch(html, /undefined|NaN/);

// Ancienne sauvegarde : clubs retirés, reconstitués au chargement (sûrs pour les champions, estimés sinon).
const old = structuredClone(state.career);
for (const season of old.history) for (const stats of Object.values(season.players)) delete (/** @type {any} */ (stats)).teamIds;
restoreWorld(old);
let guessed = 0, found = 0, total = 0;
for (const season of old.history) {
  for (const stats of Object.values(season.players)) {
    const st = /** @type {any} */ (stats);
    // Un agent libre sans club aujourd'hui peut rester sans club (affiché « - »).
    assert.ok(clubsOf(st).length <= 1);
    total++;
    if (clubsOf(st).length) found++;
    if (st.clubGuess) guessed++;
  }
  for (const id of season.championRoster ?? []) {
    if (!season.players[id]) continue;
    assert.equal(clubsOf(season.players[id])[0], season.champion, "champion : club sûr");
    assert.ok(!season.players[id].clubGuess);
  }
}
assert.ok(guessed > 0, "les autres clubs sont marqués estimés");
assert.ok(found / total > 0.9, `clubs reconstitués : ${found}/${total}`);
// Idempotent : un second passage ne change rien. Le test donnait avant un club « x » à tout joueur sans club :
// un agent libre resté sans club (cas permis ci-dessus) le recevait, d'où un échec aléatoire selon les saisons simulées.
const filled = JSON.stringify(old.history.map((/** @type {any} */ h) => h.players));
assert.equal(backfillSeasonClubs(old.history, () => null), false, "idempotent");
assert.equal(JSON.stringify(old.history.map((/** @type {any} */ h) => h.players)), filled, "rien de changé");
// Un club déjà reconstitué n'est jamais remplacé, même si le club actuel a changé.
const copy = structuredClone(old.history);
backfillSeasonClubs(copy, () => "x");
for (const [i, h] of copy.entries()) {
  for (const [id, st] of Object.entries(h.players)) {
    const before = clubsOf(old.history[i].players[id]);
    if (before.length) assert.deepEqual(clubsOf(/** @type {any} */ (st)), before, "club reconstitué gardé");
  }
}
state.career = old;
const guessedId = Object.entries(old.history[0].players).find(([id, st]) => state.players[id] && /** @type {any} */ (st).clubGuess)?.[0];
assert.ok(guessedId);
assert.match(playerSheetHTML(guessedId), /class="ps-guess"/);

// Traduction de la colonne et de la mention « estimé ».
const fr = readFileSync(new URL("../../src/shared/i18n/locales/fr.js", import.meta.url), "utf8");
assert.ok(fr.includes('"Estimated club: this season was played before clubs were recorded.":'), "traduction de l'estimation");

console.log("testSeasonClubs : OK");
