// @ts-check
// Une carrière en 2043, sauvegardée avant les régions qui montent et qui descendent, se charge puis joue 20 saisons de plus :
// aucun joueur en double, aucun effectif vide, aucun joueur supprimé encore dans une équipe, et l'équipe de l'utilisateur intacte.
// Lancer : node --import ./tests/seed.js tests/regions/longCareer.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { packCareer, unpackCareer } from "../../src/infra/persistence/historyPack.js";
import { startingProspects } from "../../src/domain/players/regens.js";
import { worldIssues } from "../../src/domain/career/worldCheck.js";
import { seasonYear } from "../../src/domain/history/honours.js";
import * as game from "../../src/app/career.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const load = () => buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const userId = "frites-esports-club";
load();
state.career = {
  season: 1, userTeamId: userId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, /** @type {any} */ (t).budget])), worlds: {}, history: [], seenSeason: true,
  settings: { sacking: false }, retired: {}, prospects: startingProspects(Math.random, state.teams),
};
snapshotWorld(state.career);
game.startCareer();

/** Réponses de l'utilisateur : il refuse les offres, laisse partir les fins de contrat et complète son effectif. */
function settle() {
  const m = state.career.market;
  for (const o of m.offers.filter((/** @type {any} */ x) => x.status === "pending")) game.refuseTransfer(o.id);
  for (const r of (m.renewals ?? []).filter((/** @type {any} */ x) => x.status === "pending")) game.letGo(r.playerId);
  for (let i = 0; i < 8 && m.candidates.length; i++) game.signRecruit(m.candidates[0].id);
}
const rosterOf = (/** @type {string} */ id) => [...(state.teams.find((t) => t.id === id)?.playerIds ?? [])];

function playSeason() {
  settle();
  game.finishUserWindow();
  const before = rosterOf(userId), { season } = state.career;
  game.applySeason(game.runSeason(season));
  const last = state.career.history.at(-1);
  const amateur = state.teams.find((t) => t.id === userId)?.org === false;
  const kept = before.filter((id) => !last.offseason.retired.includes(id));
  if (!amateur) assert.deepEqual(rosterOf(userId), kept, `saison ${season} : seules les retraites touchent l'équipe de l'utilisateur`);
  assert.deepEqual(worldIssues({ teams: state.teams, players: state.players, career: state.career }), [], `saison ${season}`);
  for (const t of state.teams) if (t.id !== userId) assert.ok(t.playerIds.length >= 3, `saison ${season} : ${t.name} n'a que ${t.playerIds.length} joueurs`);
  const free = state.career.prospects.map((/** @type {any} */ p) => p.id);
  assert.equal(new Set(free).size, free.length, `saison ${season} : joueur libre en double`);
}

// 1. Deux saisons, puis la sauvegarde redevient celle d'une version d'avant, en 2043.
playSeason();
playSeason();
const old = await packCareer(state.career);
const NEW_FIELDS = ["goldenAges", "sparks", "nationalityPull", "majorCities", "extraNationalities", "ambassador", "regionAppeal", "goldenRetirement"];
for (const key of NEW_FIELDS) delete old[key];
for (const p of [...Object.values(old.players), ...old.prospects]) for (const key of ["golden", "farewell"]) delete p[key];
const shift = 2043 - seasonYear(old.season);
const saved = await unpackCareer(JSON.parse(JSON.stringify(old)));
saved.season += shift;
saved.market.season += shift;
for (const h of saved.history) {
  h.season += shift;
  h.clubEvents = (h.clubEvents ?? []).filter((/** @type {any} */ e) => !/^golden|majorCities|farewell/.test(e.kind));
}
const roster = rosterOf(userId);
load();
state.career = saved;
restoreWorld(saved);
assert.equal(seasonYear(state.career.season), 2043);
assert.deepEqual(rosterOf(userId), roster, "chargement : l'équipe est la même");
assert.ok(saved.majorCities[saved.season] && saved.majorCities[saved.season + 1] && saved.regionAppeal.EU > 0, "la vieille carrière reçoit ses villes et son attractivité");
const cities = structuredClone(saved.majorCities);
const again = JSON.parse(JSON.stringify(await unpackCareer(JSON.parse(JSON.stringify(old)))));
again.season += shift;
load();
restoreWorld(again);
assert.deepEqual(again.majorCities, cities, "les mêmes villes à chaque chargement");
load();
state.career = saved;
restoreWorld(saved);

// 2. Vingt saisons de plus.
for (let i = 0; i < 20; i++) playSeason();
const { waves } = state.career.goldenAges;
assert.ok(waves.length >= 5 && waves.length <= 11, `${waves.length} vagues en 20 saisons`);
for (let i = 1; i < waves.length; i++) assert.notEqual(waves[i].region, waves[i - 1].region, "jamais deux fois de suite la même région");
// La sauvegarde d'aujourd'hui se recharge telle quelle.
const now = JSON.parse(JSON.stringify(await unpackCareer(JSON.parse(JSON.stringify(await packCareer(state.career))))));
load();
state.career = now;
restoreWorld(now);
assert.deepEqual(worldIssues({ teams: state.teams, players: state.players, career: now }), []);
console.log(`OK : une carrière de 2043 se charge et tient 20 saisons (${waves.map((/** @type {any} */ w) => w.country).join(", ")}).`);
