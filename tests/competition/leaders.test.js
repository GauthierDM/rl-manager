// @ts-check
// Panneau des leaders (sim/leaders.js) : saison en cours, joueurs en activité seulement.
// Lancer depuis la racine du projet : node sim/testLeaders.js
import assert from "node:assert/strict";
import { seasonLeaders, LEADERS } from "../../src/domain/competition/match/leaders.js";
import { state } from "../../src/app/state.js";
import { leadersHTML } from "../../src/ui/club/homeView.js";

const line = (games, score, extra = {}) => ({ games, score, goals: 0, saves: 0, points: 0, ...extra });
const players = {
  active: { id: "active", teamId: "t1" },
  bench: { id: "bench", teamId: "t1" },
  free: { id: "free", teamId: null }, // libéré : parti dans les prospects
  coach: { id: "coach", teamId: "t2", role: "coach" },
  // "retired" absent de players : retraité, comme Pookie
};
const stats = {
  active: line(10, 75, { goals: 8, points: 900 }),
  bench: line(1, 9.5, { goals: 1, points: 200 }), // une seule manche, très bien notée
  free: line(10, 80, { goals: 12, points: 1200 }),
  retired: line(10, 95, { goals: 20, points: 2000 }),
  coach: line(0, 0),
};

const leaders = seasonLeaders(stats, players);
const ids = (/** @type {{ id: string }[]} */ rows) => rows.map((r) => r.id);

// Retraité et libéré exclus de tous les classements, même avec les meilleures stats.
for (const key of /** @type {const} */ (["note", "points", "goals", "saves"])) {
  assert.ok(!ids(leaders[key]).includes("retired"), `${key} : retraité exclu`);
  assert.ok(!ids(leaders[key]).includes("free"), `${key} : libéré exclu`);
  assert.ok(!ids(leaders[key]).includes("coach"), `${key} : coach exclu`);
}
// Note : le remplaçant à une manche ne passe pas devant le titulaire.
assert.deepEqual(ids(leaders.note), ["active"]);
assert.equal(leaders.note[0].note, 7.5);
// Les cumuls gardent tout joueur actif qui a joué.
assert.deepEqual(ids(leaders.goals), ["active", "bench"]);
// Pas plus de LEADERS.size lignes par classement.
const many = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`p${i}`, line(5, 30 + i)]));
const manyPlayers = Object.fromEntries(Object.keys(many).map((id) => [id, { id, teamId: "t" }]));
assert.equal(seasonLeaders(many, manyPlayers).note.length, LEADERS.size);
assert.equal(seasonLeaders(many, manyPlayers).note[0].id, "p8");
// Saison pas commencée : classements vides.
assert.deepEqual(seasonLeaders({}, players), { note: [], points: [], goals: [], saves: [] });

// Panneau affiché : un joueur qui ne joue plus (Pookie) n'apparaît plus.
state.players = /** @type {any} */ ({ a: { id: "a", name: "Alpha", teamId: "t" } });
state.career = /** @type {any} */ ({ retired: { pookie: { name: "Pookie" } } });
const html = leadersHTML({ a: line(3, 21, { goals: 2 }), pookie: line(3, 30, { goals: 9 }) });
assert.ok(html.includes("Alpha") && !html.includes("Pookie"));

console.log("testLeaders OK");
