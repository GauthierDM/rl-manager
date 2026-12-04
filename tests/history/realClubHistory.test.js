// @ts-check
// Historique réel des équipes avant la carrière (data/teamHistory.json, Liquipedia) : format, cohérence, lecture.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setRealClubHistory, realClubHistoryOf } from "../../src/domain/history/realClubHistory.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const data = readJson("teamHistory.json");
const teams = readJson("teams.json");
const playerIds = new Set(teams.flatMap((/** @type {any} */ t) => t.players.map((/** @type {any} */ p) => p.id)));

// 1. Chaque clé est un joueur de teams.json, chaque ligne est bien formée (début ≤ fin).
const month = /^\d{4}-\d{2}$/;
for (const [id, spells] of Object.entries(data)) {
  assert.ok(playerIds.has(id), `${id} est un joueur de teams.json`);
  assert.ok(Array.isArray(spells) && spells.length > 0, `${id} a au moins une équipe`);
  for (const [team, from, to, tag] of spells) {
    assert.ok(typeof team === "string" && team.length > 0, `${id} : nom d'équipe`);
    assert.match(from, month, `${id} : début`);
    if (to !== null) assert.ok(month.test(to) && to >= from, `${id} : fin après le début`);
    assert.ok(tag === undefined || tag === "sub" || tag === "loan", `${id} : étiquette`);
  }
}
assert.ok(Object.keys(data).length > 250, "la plupart des joueurs ont un historique");

// 2. Un cas connu : Atow (Team Liquid, Karmine Corp, puis Gentle Mates).
setRealClubHistory(data);
const atow = realClubHistoryOf("eu-atow").map((s) => s.team);
assert.deepEqual(atow.slice(0, 3), ["Gentle Mates", "Karmine Corp", "Team Liquid"], "plus récente d'abord");
assert.equal(realClubHistoryOf("eu-atow")[0].to, null, "équipe actuelle encore ouverte");
assert.equal(realClubHistoryOf("eu-atow").find((s) => s.team === "Esport BERG")?.sub, true, "remplaçant noté");

// 3. Un régen ou un joueur inconnu n'a rien.
assert.deepEqual(realClubHistoryOf("regen-123"), []);
setRealClubHistory(null);
assert.deepEqual(realClubHistoryOf("eu-atow"), [], "vide tant que rien n'est chargé");

console.log("realClubHistory OK");
