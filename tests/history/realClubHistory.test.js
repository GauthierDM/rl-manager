// @ts-check
// Historique réel des équipes avant la carrière (data/teamHistory.json, Liquipedia) : format, cohérence, lecture.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REAL_MAJOR_CHAMPIONS } from "../../src/domain/history/majorChampions.js";
import { REAL_WORLD_CHAMPIONS } from "../../src/domain/history/worldChampions.js";
import { setRealClubHistory, realClubHistoryOf } from "../../src/domain/history/realClubHistory.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const data = readJson("teamHistory.json");
const teams = readJson("teams.json");
const playerIds = new Set(teams.flatMap((/** @type {any} */ t) => [...t.players.map((/** @type {any} */ p) => p.id), ...(t.coach ? [t.coach.id] : [])]));

// 1. Chaque clé est un joueur de teams.json, chaque ligne est bien formée (début ≤ fin).
const month = /^\d{4}-\d{2}$/;
for (const [id, spells] of Object.entries(data)) {
  assert.ok(playerIds.has(id), `${id} est un joueur ou un coach de teams.json`);
  assert.ok(Array.isArray(spells) && spells.length > 0, `${id} a au moins une équipe`);
  for (const [team, from, to, tag] of spells) {
    assert.ok(typeof team === "string" && team.length > 0, `${id} : nom d'équipe`);
    assert.match(from, month, `${id} : début`);
    if (to !== null) assert.ok(month.test(to) && to >= from, `${id} : fin après le début`);
    assert.ok(tag === undefined || tag === "sub" || tag === "loan" || tag === "coach", `${id} : étiquette`);
  }
}
assert.ok(Object.keys(data).length > 250, "la plupart des joueurs ont un historique");

// 2. Un cas connu : Atow (Team Liquid, Karmine Corp, puis Gentle Mates).
setRealClubHistory(data);
const atow = realClubHistoryOf("eu-atow").map((s) => s.team);
assert.deepEqual(atow.slice(0, 3), ["Gentle Mates", "Karmine Corp", "Team Liquid"], "plus récente d'abord");
assert.equal(realClubHistoryOf("eu-atow")[0].to, null, "équipe actuelle encore ouverte");
assert.equal(realClubHistoryOf("eu-atow").find((s) => s.team === "Esport BERG")?.sub, true, "remplaçant noté");

// 3. Un coach : ses équipes de coach (étiquetées) et ses équipes de joueur d'avant.
const ferra = realClubHistoryOf("eu-coach-ferra");
assert.ok(ferra[0].coach && ferra[0].team === "Gentle Mates", "Ferra coache Gentle Mates");
assert.ok(ferra.some((s) => !s.coach && s.team === "PSG eSports"), "ses années de joueur au PSG");
assert.ok(Object.keys(data).filter((id) => id.includes("-coach-")).length > 30, "la plupart des coachs connus ont un historique");

// 3 bis. Anciens pseudos (« Monkey Moon ») suivis, homonymes écartés (zen n'est pas l'Australien ZeN de 2016).
const monkey = realClubHistoryOf("eu-m0nkeym00n").find((s) => s.team === "Team BDS");
assert.deepEqual([monkey?.from, monkey?.to], ["2020-02", "2024-10"], "M0nkey M00n chez Team BDS");
assert.ok(realClubHistoryOf("eu-zen").every((s) => s.from >= "2020-01"), "zen : pas les équipes de son homonyme");
// Chaque champion réel encore dans le jeu était dans l'équipe de son titre cette année-là.
const words = (/** @type {string} */ name) => name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !["team", "esports", "gaming"].includes(w));
const people = teams.flatMap((/** @type {any} */ t) => [...t.players, ...(t.coach ? [t.coach] : [])]);
for (const c of [...REAL_WORLD_CHAMPIONS, ...REAL_MAJOR_CHAMPIONS]) {
  for (const p of people.filter((/** @type {any} */ x) => c.players.includes(x.name) && data[x.id])) {
    const there = realClubHistoryOf(p.id).filter((s) => s.from.slice(0, 4) <= String(c.year) && (s.to ?? "9999").slice(0, 4) >= String(c.year));
    assert.ok(there.some((s) => words(s.team).some((w) => [...words(c.team), ...words(c.org)].includes(w))), `${p.name}, champion ${c.season} avec ${c.team}`);
  }
}

// 3 ter. L'équipe de départ est celle de l'historique (Gauthier 28/12/2026 : Trook partait de NOT, avec Team Vision depuis décembre 2026).
// Exceptions : leur vraie équipe n'est pas dans le jeu, ils gardent la dernière qui y est (tools/alignTeamHistory.py les signale).
const TEAM_NOT_IN_GAME = ["sam-maathzudo", "apac-rigorous", "apac-hxll0", "ssa-renshiro", "ssa-twnzr"];
const apart = teams.flatMap((/** @type {any} */ t) => [...t.players, ...(t.coach ? [t.coach] : [])]
  .filter((/** @type {any} */ p) => realClubHistoryOf(p.id).some((s) => !s.to && s.team.toLowerCase() !== t.name.toLowerCase()))
  .map((/** @type {any} */ p) => p.id));
assert.deepEqual(apart.sort(), [...TEAM_NOT_IN_GAME].sort(), "une équipe en cours autre que celle du jeu");
assert.equal(realClubHistoryOf("mena-trook")[0].team, teams.find((/** @type {any} */ t) => t.players.some((/** @type {any} */ p) => p.id === "mena-trook")).name);

// 4. Un régen ou un joueur inconnu n'a rien.
assert.deepEqual(realClubHistoryOf("regen-123"), []);
setRealClubHistory(null);
assert.deepEqual(realClubHistoryOf("eu-atow"), [], "vide tant que rien n'est chargé");

console.log("realClubHistory OK");
