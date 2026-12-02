// @ts-check
// Performances (01/12/2026) : archivage des anciennes saisons, file de sauvegarde, blessé tombé malade.
// Lancer depuis la racine du projet : node sim/testPerf.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../src/app/state.js";
import { buildBaseData } from "../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../src/infra/persistence/careerStore.js";
import { archiveSeason, archiveOldSeasons } from "../src/infra/persistence/historyArchive.js";
import { championHistory, championOrgs } from "../src/domain/history/honours.js";
import { createSaveQueue } from "../src/infra/supabase/saveQueue.js";
import { runSeason, applySeason, startCareer, lastSeason } from "../src/app/career.js";
import { advanceInjuries, isInjured } from "../src/domain/players/injuries.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));

// ---------- Blessures : un malade sans blessure ne fait plus planter la fin d'étape ----------
{
  const id = state.teams[0].playerIds[0];
  const p = /** @type {any} */ (state.players[id]);
  p.illness = { eventsLeft: 2, ovrLoss: 1 };
  assert.ok(isInjured(p), "un malade est indisponible");
  assert.doesNotThrow(() => advanceInjuries(state.teams, state.players, { rollNew: true }, () => 0), "malade sans blessure");
  assert.equal(p.injury, undefined, "un malade n'est pas blessé en plus");
  p.injury = { eventsLeft: 1 };
  advanceInjuries(state.teams, state.players, { rollNew: false });
  assert.equal(p.injury, undefined, "la blessure d'un malade avance quand même");
  delete p.illness;
}

// ---------- Archivage des saisons ----------
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
state.career = /** @type {any} */ ({
  season: 1, userTeamId: state.teams[0].id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
startCareer();
/** @type {any[]} */
const full = [];
for (let s = 0; s < 3; s++) {
  state.career.market = null; // fenêtres de l'utilisateur ignorées : seul l'historique est testé
  applySeason(runSeason(state.career.season));
  full.push(structuredClone(state.career.history.at(-1)));
}
const history = state.career.history;
// Le détail des saisons 1 et 2 a été archivé au fil des saisons ; la dernière est complète.
assert.ok(history[0].archived && history[1].archived, "anciennes saisons archivées");
assert.ok(!history[2].archived, "dernière saison complète");
assert.equal(lastSeason(), history[2], "le récapitulatif lit la saison complète");
assert.ok(history[2].splits[0].opens[0].swissMatches, "détail des matchs gardé pour la dernière saison");
assert.equal(history[0].splits[0].opens[0].swissMatches, undefined, "détail des matchs retiré des archives");

// Ce que le jeu relit est identique avant et après archivage : palmarès, rankings, stats, points de Major.
const name = (/** @type {string} */ id) => id;
const label = (/** @type {number} */ n) => String(n);
const archived = full.map(archiveSeason);
assert.deepEqual(championHistory(archived, name, name, label), championHistory(full, name, name, label), "historique des champions");
assert.deepEqual(championOrgs(archived, name, label), championOrgs(full, name, label), "orgs les plus titrées");
archived.forEach((a, i) => {
  assert.deepEqual(a.worlds.ranking, full[i].worlds.ranking, "classement des Worlds");
  assert.deepEqual(a.majorPoints, full[i].majorPoints, "points de Major (bilan des régions)");
  assert.deepEqual(a.offseason, full[i].offseason, "intersaison gardée");
  a.splits.forEach((/** @type {any} */ s, k) => {
    assert.deepEqual(s.opens.map((/** @type {any} */ o) => [o.name, o.region, o.ranking]), full[i].splits[k].opens.map((/** @type {any} */ o) => [o.name, o.region, o.ranking]), "Opens");
    assert.deepEqual(s.major.ranking, full[i].splits[k].major.ranking, "Major");
  });
  for (const [id, st] of Object.entries(full[i].players)) {
    const kept = a.players[id];
    assert.equal(kept.games, /** @type {any} */ (st).games, "matchs joués");
    assert.ok(Math.abs(kept.score - /** @type {any} */ (st).score) < 0.01, "score arrondi au centième");
  }
});
assert.equal(archiveSeason(archived[0]), archived[0], "archivage idempotent");
const size = (/** @type {any} */ x) => JSON.stringify(x).length;
assert.ok(size(archived[0]) < size(full[0]) / 3, `saison archivée au moins 3x plus légère (${size(archived[0])} contre ${size(full[0])})`);

// Ancienne sauvegarde (toutes les saisons complètes) : allégée au chargement.
state.career.history = structuredClone(full);
restoreWorld(state.career);
assert.ok(state.career.history[0].archived && state.career.history[1].archived && !state.career.history[2].archived, "ancienne sauvegarde allégée au chargement");
assert.equal(archiveOldSeasons([]), false);

// ---------- File de sauvegarde ----------
{
  /** @type {number[]} */
  const sent = [];
  let value = 0;
  /** @type {(() => void)[]} */
  const releases = [];
  const queue = createSaveQueue(() => {
    sent.push(value);
    return new Promise((r) => releases.push(r));
  });
  value = 1;
  queue.request(); // part tout de suite
  value = 2;
  queue.request();
  value = 3;
  queue.request(); // regroupée avec la précédente
  assert.deepEqual(sent, [1], "un seul envoi à la fois");
  assert.ok(queue.busy());
  releases.shift()?.();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(sent, [1, 3], "les demandes faites pendant l'envoi partent en une fois, avec l'état le plus récent");
  releases.shift()?.();
  await queue.flush();
  assert.ok(!queue.busy(), "file vide");
  assert.deepEqual(sent, [1, 3]);

  // Une erreur réseau n'arrête pas la file.
  /** @type {unknown[]} */
  const errors = [];
  let calls = 0;
  const failing = createSaveQueue(async () => {
    if (calls++ === 0) throw new Error("réseau");
  }, { onError: (e) => errors.push(e) });
  failing.request();
  await failing.flush();
  failing.request();
  await failing.flush();
  assert.equal(errors.length, 1);
  assert.equal(calls, 2, "la sauvegarde suivante repart après une erreur");
}

console.log("OK performances (archivage, file de sauvegarde, malades)");
