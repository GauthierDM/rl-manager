// @ts-check
// Part de chaque club dans la saison d'un joueur transféré : le Panthéon ne compte que ses matchs au club.
import assert from "node:assert/strict";
import { clubStats, estimateClubParts, noteClub } from "../../src/domain/clubs/seasonClubs.js";
import { clubRecords } from "../../src/domain/history/clubRecords.js";
import { clubLegends } from "../../src/domain/history/clubLegends.js";

/** Joue n manches pour un club : 1 but, 2 arrêts et la note donnée à chaque manche. */
const play = (/** @type {any} */ s, /** @type {string} */ club, /** @type {number} */ n, note = 7) => {
  for (let i = 0; i < n; i++) {
    noteClub(s, club);
    s.games++; s.goals++; s.saves += 2; s.score += note;
  }
  return s;
};
const fresh = () => ({ games: 0, goals: 0, saves: 0, score: 0 });

// Vendu à la mi-saison : 60 manches ici, 90 ailleurs. L'autre joueur est resté.
const sold = play(play(fresh(), "me", 60), "other", 90, 9);
const stayed = play(fresh(), "me", 150);
assert.deepEqual(clubStats(sold, "me"), { games: 60, goals: 60, saves: 120, assists: 0, score: 420 });
assert.equal(clubStats(sold, "other")?.games, 90);
assert.equal(clubStats(sold, "third"), null);
// Parti puis revenu : les deux passages comptent.
assert.equal(clubStats(play(play(play(fresh(), "me", 10), "other", 20), "me", 5), "me")?.games, 15);

const career = { history: [{ season: 1, players: { sold, stayed }, splits: [], awards: [] }] };
const { total, season } = clubRecords(career, "me");
assert.deepEqual(total.games, [{ id: "stayed", value: 150 }, { id: "sold", value: 60 }]);
assert.deepEqual([total.goals[1].value, total.saves[1].value], [60, 120]);
assert.equal(season.note?.value, 7, "sa note ailleurs ne fait pas un record du club");
// Saison en cours : celui qui reste prend de l'avance tout de suite, sans attendre la fin de saison ni dévoiler le tournoi en cours.
const live = { ...career, currentRun: { seasonStats: { stayed: play(fresh(), "me", 40), sold: play(fresh(), "other", 40) } } };
assert.deepEqual(clubRecords(live, "me").total.games, [{ id: "stayed", value: 190 }, { id: "sold", value: 60 }]);
const during = { ...live, currentRun: { ...live.currentRun, pending: { before: { seasonStats: { stayed: play(fresh(), "me", 10) } } } } };
assert.equal(clubRecords(during, "me").total.games[0].value, 160);
assert.equal(clubRecords(live, "me").season.goals?.value, 150, "record de saison : à la fin seulement");
assert.deepEqual(clubLegends(career, "me"), []);

// Ancienne sauvegarde : pas de repère. Estimé d'après les manches des deux équipes, sinon à parts égales.
const old = { ...sold, marks: undefined };
assert.equal(clubStats(old, "me")?.games, 75);
const open = (/** @type {string} */ club, /** @type {number} */ n, detail = true) => ({ qualifier: detail ? { bracket: Array.from({ length: n }, (_, i) => [`u1-${i}`, club, "x", 3, 1]) } : { size: 64 }, groups: [], playoffRounds: [] });
const known = { splits: [{ opens: [open("me", 15)] }, { opens: [open("other", 20)] }] };
estimateClubParts(known, { old });
assert.equal(clubStats(old, "me")?.games, Math.round((150 * 60) / 140));
estimateClubParts({ splits: [{ opens: [open("me", 1)] }, { opens: [open("other", 99)] }] }, { old });
assert.equal(clubStats(old, "me")?.games, Math.round((150 * 60) / 140), "une seule fois");
const abroad = { ...sold, marks: undefined };
estimateClubParts({ splits: [{ opens: [open("me", 15)] }, { opens: [open("other", 20, false)] }] }, { abroad });
assert.equal(clubStats(abroad, "me")?.games, 60, "parti dans une autre région : les manches du club suffisent");
console.log("OK : part de chaque club.");
