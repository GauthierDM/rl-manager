// @ts-check
// Manches à jouer pour être classé par note. Lancer : node tests/competition/leaders.test.js
import assert from "node:assert/strict";
import { minGamesForNote, NOTE_MIN_SHARE } from "../../src/domain/competition/match/leaders.js";

assert.equal(minGamesForNote({}), 0);
assert.equal(minGamesForNote({ starter: { games: 100 }, sub: { games: 1 } }), 100 * NOTE_MIN_SHARE);
console.log("OK : seuil de manches du classement par note.");
