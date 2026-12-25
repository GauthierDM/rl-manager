// @ts-check
// Légendes du club désignées sur l'ensemble de leur passage. Lancer : node tests/history/clubLegends.test.js
import assert from "node:assert/strict";
import { clubLegends, hallOfFame, LEGEND_RULES } from "../../src/domain/history/clubLegends.js";
import { legendReason } from "../../src/ui/club/legendText.js";

const T = "me";
const stat = (/** @type {number} */ games, /** @type {number} */ note, over = {}) => ({ games, score: games * note, goals: games, saves: games, teamIds: [T], ...over });
/** @type {any[]} */
const history = [];
for (let s = 1; s <= 11; s++) {
  history.push({
    season: s, archived: true, champion: s === 6 ? T : "other", championSquad: { starters: s === 6 ? ["rexlo"] : [], subbedIn: [], bench: [] },
    splits: [{ opens: [], major: { ranking: ["other"] } }, { opens: [], major: null }], awards: [],
    players: {
      ...(s <= 10 ? { rexlo: stat(173, 6.3) } : {}), // 1 730 manches, un titre mondial
      ...(s === 8 ? { rekjami: stat(150, 7.9) } : {}), // meilleure note de saison du club
      ...(s <= 4 ? { ordinary: stat(160, 6) } : {}), // quatre saisons correctes, sans rien gagner
      passer: { ...stat(120, 9, { teamIds: ["other"] }) }, // jamais venu au club
      ...(s === 9 ? { sub: stat(12, 9.5) } : {}), // une poignée de manches : la note ne veut rien dire
      ...(s === 11 ? { newbie: stat(170, 6.2) } : {}),
    },
  });
}
const career = { history, retired: {} };
const legends = clubLegends(career, T);
assert.deepEqual(legends.map((l) => l.id).sort(), ["rekjami", "rexlo"]);
const rexlo = /** @type {any} */ (legends.find((l) => l.id === "rexlo"));
assert.equal(rexlo.games, 1730);
assert.match(legendReason(rexlo), /1730 games.*world title/);
const rekjami = /** @type {any} */ (legends.find((l) => l.id === "rekjami"));
assert.match(legendReason(rekjami), /best season rating.*7\.90/);
assert.equal(rekjami.since, 8);

// Une légende le reste quand son record tombe ; le nouveau record en fait une autre.
const later = { history: [...history, { season: 12, champion: "other", splits: [], awards: [], players: { star: stat(180, 8.2) } }] };
assert.deepEqual(clubLegends(later, T).map((l) => l.id).sort(), ["rekjami", "rexlo", "star"]);
const before = /** @type {any} */ (clubLegends(later, T).find((l) => l.id === "rekjami"));
assert.equal(before.since, 8);
assert.match(legendReason(before), /one of the best seasons/i);

// Le record n'a de sens qu'après quelques saisons ; rien sans historique.
assert.equal(clubLegends({ history: history.slice(0, LEGEND_RULES.recordAfter - 1) }, T).length, 0);
assert.deepEqual(clubLegends({}, T), []);
// Maillots retirés avec l'ancienne règle : gardés, sans doublon.
const hall = hallOfFame({ ...career, shirts: [{ id: "old", titles: 2, teamId: T, season: 3 }, { id: "rexlo", titles: 1, teamId: T, season: 10 }] }, T);
assert.deepEqual(hall.map((l) => l.id).sort(), ["old", "rekjami", "rexlo"]);
console.log("OK : légendes du club.");
