// @ts-check
// Retraites (sim/retirements.js, ui/retirementModal.js, ui/retirementBoard.js) : le rapport d'intersaison liste joueurs,
// coachs en poste et coachs libres qui arrêtent ; ce que devient chaque retraité suit l'état du monde ; les pop-ups
// s'affichent sans valeur manquante et chaque texte a sa traduction.
// Lancer depuis la racine du projet : node sim/testRetirements.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { runSeason, applySeason, startCareer } from "../../src/app/career.js";
import { retirementRecap, playerFate, userRetirements } from "../../src/domain/players/retirements.js";
import { lastRetirementRecap, boardHTML } from "../../src/ui/players/retirementBoard.js";
import { cardHTML } from "../../src/ui/players/retirementModal.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));

// 1. Ce que devient un retraité (cas isolés).
const entry = /** @type {any} */ ({ name: "X", age: 25, teamName: "T", teamId: "t", region: "EU", season: 1 });
const coach = /** @type {any} */ ({ id: "x", role: "coach", teamId: "club" });
assert.equal(playerFate("x", entry, { becameCoach: false, players: {}, coachPool: [] }).fate, "retired");
assert.equal(playerFate("x", entry, { becameCoach: true, players: {}, coachPool: [{ ...coach, teamId: null }] }).fate, "coachFree");
assert.deepEqual(playerFate("x", entry, { becameCoach: true, players: { x: coach }, coachPool: [] }), { fate: "coachHired", fateTeamId: "club" });
assert.equal(playerFate("x", entry, { becameCoach: true, players: {}, coachPool: [] }).fate, "coach");
// Ancienne sauvegarde : rapport sans newCoaches ni coachs libres.
const old = retirementRecap({ season: 1, offseason: { retired: ["x"] }, retired: { x: entry }, players: {}, coachPool: [], userTeamId: "t" });
assert.equal(old.players.length, 1);
assert.ok(old.players[0].mine && old.coaches.length === 0);

// 2. Carrière simulée : 10 saisons.
state.career = /** @type {any} */ ({
  season: 1, userTeamId: state.teams[0].id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
startCareer();
let players = 0, coaches = 0, freeCoaches = 0, reconverted = 0, hired = 0, cards = 0;
for (let s = 0; s < 10; s++) {
  if (state.career.market) state.career.market = null; // fenêtres de l'utilisateur ignorées
  // Le club de l'utilisateur change chaque saison, pour voir des adieux de joueurs et de coachs.
  state.career.userTeamId = state.teams[s % state.teams.length].id;
  applySeason(runSeason(state.career.season));
  const off = state.career.history.at(-1).offseason;
  assert.ok(Array.isArray(off.retiredFreeCoaches), "rapport : coachs libres retraités");
  const recap = lastRetirementRecap();
  assert.ok(recap);
  assert.equal(recap.players.length, off.retired.length, "chaque joueur retraité est dans le récap");
  assert.equal(recap.coaches.length, off.retiredCoaches.length + off.retiredFreeCoaches.length, "chaque coach retraité est dans le récap");
  for (const r of recap.players) {
    assert.ok(r.name && r.age >= 13 && r.ovr != null && r.proYears != null, `joueur retraité incomplet : ${r.id}`);
    if (r.fate.startsWith("coach")) reconverted++;
    if (r.fate === "coachHired") {
      hired++;
      assert.equal(state.players[r.id]?.teamId, r.fateTeamId);
    }
    if (r.fate === "coachFree") assert.ok(state.career.coachPool.some((c) => c.id === r.id));
  }
  for (const r of recap.coaches) {
    assert.ok(r.age >= 50, `coach retraité avant 50 ans : ${r.name} (${r.age})`);
    assert.ok(!state.players[r.id] && !state.career.coachPool.some((c) => c.id === r.id), `coach retraité encore actif : ${r.name}`);
    assert.ok(r.coaching != null, `coaching du coach retraité : ${r.name}`);
  }
  players += recap.players.length;
  coaches += off.retiredCoaches.length;
  freeCoaches += off.retiredFreeCoaches.length;
  // Pop-ups : récap complet et cartes d'adieu du club de l'utilisateur, sans trou.
  const html = boardHTML(recap);
  assert.ok(!/undefined|NaN|\[object/.test(html), "récap : valeur manquante");
  for (const r of recap.players.filter((x) => x.region === state.teams.find((t) => t.id === state.career.userTeamId)?.region).slice(0, 3)) {
    assert.ok(html.includes(`data-player-id="${r.id}"`), `récap : ${r.name} absent`);
  }
  // Cartes d'adieu vues par le club d'un retraité de la saison, s'il y en a un.
  const club = recap.players.map((r) => state.career.retired[r.id]?.teamId).find(Boolean);
  if (club) state.career.userTeamId = club;
  const mine = userRetirements(/** @type {any} */ (lastRetirementRecap()));
  mine.forEach((r, i) => {
    const card = cardHTML(r, i, mine.length);
    assert.ok(!/undefined|NaN|\[object/.test(card), `carte d'adieu : valeur manquante (${r.name})`);
    cards++;
  });
}
// Coachs : la retraite n'arrive qu'à partir de 50 ans (data/playerRules.js, COACH_GROWTH) ; on vieillit le coach de
// l'utilisateur et un coach libre pour vérifier la carte d'adieu du coach et le récap.
/** @type {any} */
let offCoach = null;
let userCoachId = "";
// 60 % de retraite par saison à 90 ans : au plus 8 essais.
for (let tries = 0; tries < 8 && !offCoach; tries++) {
  if (state.career.market) state.career.market = null;
  const userTeam = /** @type {any} */ (state.teams.find((t) => t.coachId));
  state.career.userTeamId = userTeam.id;
  userCoachId = userTeam.coachId;
  state.players[userCoachId].age = 90;
  for (const c of state.career.coachPool) c.age = 90;
  applySeason(runSeason(state.career.season));
  const off = state.career.history.at(-1).offseason;
  coaches += off.retiredCoaches.length;
  freeCoaches += off.retiredFreeCoaches.length;
  if (off.retiredCoaches.includes(userCoachId)) offCoach = off;
}
assert.ok(offCoach, "le coach de 90 ans prend sa retraite");
assert.ok(freeCoaches > 0, "des coachs libres de 90 ans prennent leur retraite");
const coachRecap = /** @type {any} */ (lastRetirementRecap());
const coachCard = userRetirements(coachRecap).find((r) => r.id === userCoachId);
assert.ok(coachCard && coachCard.kind === "coach" && coachCard.mine, "carte d'adieu du coach de l'utilisateur");
assert.ok(!/undefined|NaN|\[object/.test(cardHTML(coachCard, 0, 1)), "carte du coach sans trou");
assert.ok(state.career.retired[userCoachId].coachRetired && state.career.retired[userCoachId].coaching != null);

assert.ok(players > 100, `retraites de joueurs sur 10 saisons : ${players}`);
assert.ok(reconverted > 5, `reconversions joueur → coach : ${reconverted}`);
assert.ok(cards > 0, "au moins une carte d'adieu");

// 3. Traductions : chaque texte des deux pop-ups a sa ligne dans core/locales/fr.js.
const fr = readFileSync(new URL("../../src/shared/i18n/locales/fr.js", import.meta.url), "utf8");
for (const file of ["../../src/ui/players/retirementBoard.js", "../../src/ui/players/retirementModal.js"]) {
  const src = readFileSync(new URL(file, import.meta.url), "utf8");
  const keys = [...src.matchAll(/\bt\("([^"]+)"/g), ...src.matchAll(/^\s+\w+: "([^"]+)",$/gm), ...src.matchAll(/\? "(\{name\}[^"]+)"/g), ...src.matchAll(/: r\.proYears \? "([^"]+)" : "([^"]+)"/g)]
    .flatMap((m) => m.slice(1));
  for (const k of new Set(keys)) assert.ok(fr.includes(JSON.stringify(k) + ":"), `traduction manquante : ${k}`);
}

console.log(`Retraites OK sur 10 saisons : ${players} joueurs (${reconverted} reconvertis coachs, ${hired} déjà engagés), ${coaches} coachs en poste, ${freeCoaches} coachs libres, ${cards} cartes d'adieu`);
