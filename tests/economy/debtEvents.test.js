// @ts-check
// Plus de malus pour un club dans le rouge (Gauthier, 02/12/2026) : en dette, un club (utilisateur ou IA) ne tire plus
// que les bonnes nouvelles (sponsors) ; seule une org IA très endettée peut encore faire banqueroute.
// Lancer depuis la racine du projet : node tests/economy/debtEvents.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { rollClubEvents, GOOD_NEWS } from "../../src/domain/economy/clubEvents.js";
import { CLUB_EVENTS, OTHER_GAMES, PRIVATE_LEAGUES, ACADEMY } from "../../src/domain/rules/economy.js";
import { newCircuit, playCircuitStep } from "../../src/domain/academy/academyCircuit.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const orgs = /** @type {any[]} */ (state.teams.filter((t) => t.org !== false));
// Une org présente sur LoL ou Valorant : elle peut tirer tous les événements (slot de ligue, transfert, bootcamp).
const exposed = orgs.find((t) => (/** @type {Record<string, string[]>} */ (OTHER_GAMES)[t.id] ?? []).some((g) => g in PRIVATE_LEAGUES)) ?? orgs[0];
const other = orgs.find((t) => t !== exposed);
const draws = Array.from({ length: 100 }, (_, i) => (i + 0.5) / 100); // tirages répartis sur [0, 1[

/**
 * Tire les événements d'une seule org avec un tirage constant r, sur un monde neuf.
 * @param {any} team @param {number} budget @param {boolean} isUser @param {number} r
 */
function roll(team, budget, isUser, r) {
  state.career = /** @type {any} */ ({ season: 3, userTeamId: isUser ? team.id : other.id, budgets: {}, clubs: {}, history: [] });
  const world = /** @type {any} */ ({ players: structuredClone(state.players), teams: [structuredClone(team)], prospects: [], retired: {}, coachPool: [] });
  const budgets = { [team.id]: budget };
  const events = rollClubEvents(world, budgets, { season: 3, userTeamId: state.career.userTeamId }, () => r);
  return { events, budget: budgets[team.id], club: state.career.clubs[team.id] };
}

// 1. Club de l'utilisateur en dette (légère ou profonde) : jamais de malus, ni d'argent ni de moral, ni de banqueroute.
for (const budget of [-1, -100, CLUB_EVENTS.debtBelow - 1, -5000]) {
  const kinds = new Set();
  for (const r of draws) {
    const { events, budget: after, club } = roll(exposed, budget, true, r);
    for (const e of events) {
      kinds.add(e.kind);
      assert.ok(GOOD_NEWS.has(e.kind), `utilisateur à ${budget} K$ : ${e.kind} ne doit pas tomber`);
    }
    assert.ok(after >= budget, `utilisateur à ${budget} K$ : le budget ne baisse pas (${after})`);
    assert.ok(!club?.morale, "utilisateur en dette : pas de malus de moral");
  }
  assert.ok(kinds.has("sponsor") && kinds.has("investor"), `utilisateur à ${budget} K$ : sponsor et investisseur restent possibles`);
}

// 2. Org IA légèrement dans le rouge : mêmes règles, et pas de retrait d'un an.
for (const r of draws) {
  const { events, budget } = roll(exposed, -50, false, r);
  for (const e of events) assert.ok(GOOD_NEWS.has(e.kind), `IA à −50 K$ : ${e.kind} ne doit pas tomber`);
  assert.ok(budget >= -50, "IA en dette : le budget ne baisse pas");
}

// 3. Org IA très endettée : banqueroute (ou pause) possible, qui remet la dette à zéro ; jamais de retards de salaires.
{
  const kinds = new Set();
  for (const r of draws) {
    const { events, club } = roll(exposed, -1000, false, r);
    for (const e of events) kinds.add(e.kind);
    assert.ok(!club?.morale, "IA très endettée : plus de retards de salaires");
  }
  assert.ok(kinds.has("bankruptcy"), "IA très endettée : banqueroute encore possible");
  assert.ok([...kinds].every((k) => k === "bankruptcy" || k === "pause" || GOOD_NEWS.has(k)), [...kinds].join(", "));
  assert.ok(kinds.has("sponsor"), "IA très endettée sans banqueroute : un sponsor reste possible");
}

// 4. Hors dette, rien ne change : les malus restent tirés.
{
  const kinds = new Set(draws.flatMap((r) => roll(exposed, 500, true, r).events.map((e) => e.kind)));
  assert.ok(kinds.has("bootcampCancelled"), "hors dette : bootcamp annulé possible");
  assert.ok(kinds.has("leagueSlot") || exposed === orgs[0], "hors dette : slot de ligue possible");
}

// 5. Plus de bonnes nouvelles : sponsor + investisseur pèsent autant que les malus d'une org présente sur d'autres jeux.
{
  const good = CLUB_EVENTS.sponsor.chance + CLUB_EVENTS.investor.chance;
  const bad = CLUB_EVENTS.leagueSlot.chance + CLUB_EVENTS.otherGameTransfer.chance + CLUB_EVENTS.bootcampCancelled.chance;
  assert.ok(good >= bad - 0.015, `bonnes nouvelles ${good} contre malus ${bad}`);
}

// 6. Worlds académiques : le vainqueur reçoit une petite prime (versée au budget par academy.js).
{
  const kids = Object.values(state.players).filter((p) => p.role !== "coach").slice(0, 6);
  const squads = [
    { id: exposed.id, name: exposed.name, players: kids.slice(0, 3) },
    { id: other.id, name: other.name, players: kids.slice(3, 6) },
  ];
  const circuit = newCircuit(3);
  const [open] = playCircuitStep(circuit, { id: "o1", kind: "open", split: 1, title: "Open" }, squads, () => 0.5);
  assert.ok(!open?.prize, "pas de prime pour un Open");
  const [worlds] = playCircuitStep(circuit, { id: "w", kind: "worlds", split: 2, title: "Worlds" }, squads, () => 0.5);
  assert.deepEqual(worlds?.prize, { teamId: worlds?.ranking[0], amount: ACADEMY.circuit.worldsPrize }, "prime au vainqueur des Worlds académiques");
  assert.ok(ACADEMY.circuit.worldsPrize > 0 && ACADEMY.circuit.worldsPrize <= 200, "petite prime");
}

console.log("testDebtEvents OK");
