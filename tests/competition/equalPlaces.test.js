// @ts-check
// Places des régions, même règle pour toutes (docs/design.md, section 24) : un titre ne prend aucune place, et une carrière
// d'avant le calcul par équipe a un seul bilan en plus, à sa première fin de saison, même si elle en a déjà eu un avec l'ancien calcul.
// Lancer : node --import ./tests/seed.js tests/competition/equalPlaces.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, restoreWorld } from "../../src/infra/persistence/careerStore.js";
import { packCareer, unpackCareer } from "../../src/infra/persistence/historyPack.js";
import { clubEventKey, clubEventParams } from "../../src/ui/market/clubEventText.js";
import { regionReviewHTML } from "../../src/ui/season/regionReviewView.js";
import * as game from "../../src/app/career.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
state.career = /** @type {any} */ ({
  season: 1, userTeamId: "frites-esports-club", budgets: Object.fromEntries(state.teams.map((t) => [t.id, /** @type {any} */ (t).budget])),
  worlds: {}, history: [], seenSeason: true, settings: { sacking: false }, retired: {}, prospects: [],
});
snapshotWorld(state.career);
game.startCareer();

const total = (/** @type {Record<string, number>} */ o) => Object.values(o).reduce((a, b) => a + b, 0);
const last = () => state.career.history.at(-1);
function playSeason() {
  const m = state.career.market;
  for (const o of m.offers.filter((/** @type {any} */ x) => x.status === "pending")) game.refuseTransfer(o.id);
  for (const r of (m.renewals ?? []).filter((/** @type {any} */ x) => x.status === "pending")) game.letGo(r.playerId);
  for (let i = 0; i < 8 && m.candidates.length; i++) game.signRecruit(m.candidates[0].id);
  game.finishUserWindow();
  const places = structuredClone(state.career.regionSlots);
  const result = game.runSeason(state.career.season);
  assert.deepEqual(state.career.regionSlots, places, "les places ne bougent pas pendant la saison");
  // Champion d'une région à une place : le cas où l'ancienne règle déplaçait une place.
  const ssa = state.teams.find((t) => t.region === "SSA");
  result.worlds.ranking = [ssa?.id, ...result.worlds.ranking.filter((/** @type {string} */ id) => id !== ssa?.id)].slice(0, 20);
  game.applySeason(result);
  assert.ok(!last().placeMove && !last().clubEvents.some((/** @type {any} */ e) => e.kind === "worldsPlace"), "un titre ne prend aucune place");
}

// 1. Nouvelle carrière : pas de bilan en plus, aucune place prise, mais l'élan de la petite région championne reste.
playSeason();
assert.ok(!last().regionReview && !state.career.regionSlots, "nouvelle carrière : pas de bilan après la saison 1");
assert.ok(last().clubEvents.some((/** @type {any} */ e) => e.kind === "regionBoost"), "l'élan de la région reste");
assert.doesNotMatch(regionReviewHTML(), /The rules have changed/);

// 2. La sauvegarde redevient celle d'avant : saison 7 finie, places de l'ancienne règle, dernière place prise par SSA à EU.
const old = await packCareer(state.career);
delete old.earnedPlaces;
old.equalPlaces = true; // bilan en plus de l'ancien calcul (moyenne par équipe) déjà fait après la saison 6
const move = { to: "SSA", from: "EU", last: "Karmine Corp" };
const before = { major: { EU: 5, NA: 4, MENA: 2, SAM: 2, OCE: 1, APAC: 1, SSA: 1 }, worlds: { EU: 3, NA: 4, MENA: 2, SAM: 2, OCE: 1, APAC: 1, SSA: 2 } };
const season = old.history.at(-1);
old.history = Array.from({ length: 7 }, (_, i) => ({ ...structuredClone(season), season: i + 1 }));
old.history.at(-2).regionReview = { once: true, before, after: before, regions: Object.fromEntries(Object.keys(before.major).map((r) => [r, { perTeam: 12.3, power: 45.6 }])) };
old.history.at(-1).placeMove = move;
old.history.at(-1).clubEvents.push({ teamId: season.champion, kind: "worldsPlace", params: move });
old.season = 8;
old.regionSlots = before;
const saved = await unpackCareer(JSON.parse(JSON.stringify(old)));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
state.career = saved;
restoreWorld(saved);
assert.deepEqual(state.career.regionSlots, before, "rien ne bouge au chargement");
const html = regionReviewHTML();
assert.match(html, /The world champions gave SSA a Worlds place/, "l'ancien déplacement s'affiche encore");
assert.match(html, /The rules have changed/, "le bilan en plus est annoncé");
assert.ok(!/45\.6|12\.3|undefined|NaN/.test(html), "les chiffres de l'ancien calcul ne s'affichent plus");
const event = last().clubEvents.at(-1);
assert.ok(clubEventKey(event) && clubEventParams(event), "l'ancienne annonce a encore son texte");

// 3. Première fin de saison (8, pas une année de bilan) : un bilan en plus, au même total. La suivante : rien. La 10e : le bilan normal.
playSeason();
const review = last().regionReview;
assert.ok(review?.once, "bilan en plus");
assert.deepEqual(state.career.regionSlots, review.after);
for (const kind of /** @type {const} */ (["major", "worlds"])) assert.equal(total(review.after[kind]), total(before[kind]), "total constant");
assert.match(regionReviewHTML(), /only this once/);
assert.match(regionReviewHTML(), /Next team/, "chiffres du nouveau calcul");
playSeason();
assert.ok(!last().regionReview, "une seule fois");
assert.deepEqual(state.career.regionSlots, review.after);
playSeason();
assert.ok(last().season === 10 && last().regionReview && !last().regionReview.once, "puis le rythme de 5 ans");
console.log("OK : même règle de places pour toutes les régions.");
