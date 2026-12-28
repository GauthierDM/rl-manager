// @ts-check
// Âges d'or par pays (docs/design.md, section 24). Lancer : node --import ./tests/seed.js tests/regions/goldenAges.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { seededRng } from "../../src/shared/random.js";
import { ovrOf, isOrg } from "../../src/domain/players/players.js";
import { createNormalRegen } from "../../src/domain/players/regens.js";
import { teamRating } from "../../src/domain/clubs/lineup.js";
import { clubRevenue } from "../../src/domain/clubs/clubs.js";
import { placeBid } from "../../src/domain/market/transfers.js";
import { GOLDEN, SPARKS, AMBASSADOR } from "../../src/domain/rules/regionRules.js";
import { activeSparks, addSpark, countryStrength, regionBase } from "../../src/domain/regions/countries.js";
import { countryChances, goldenOffseason, isGolden, refusesAbroad, regionChances, runningWaves } from "../../src/domain/regions/goldenAges.js";
import { sendAmbassador } from "../../src/domain/regions/ambassador.js";

// 1. Socle : le 1er pays en entier, le 2e pour moitié, le 3e pour un quart...
assert.ok(Math.abs(regionBase("OCE") - (37 + 14 / 2)) < 1.1, "OCE : Australie, moitié de la Nouvelle-Zélande, des miettes");
assert.ok(regionBase("NA") > regionBase("EU") && regionBase("EU") > regionBase("MENA") && regionBase("APAC") > regionBase("SSA"));

// 2. Déclics : 3 ans, en points ; ils aident plus un petit pays.
const small = /** @type {any} */ ({});
addSpark(small, { season: 4, country: "ke", kind: "major" });
assert.equal(countryStrength("ke", activeSparks(small, 6)), 5 + SPARKS.points.major);
assert.equal(activeSparks(small, 7).length, 0);

// 3. Région : jamais deux fois de suite, l'attente compte, une région qui gagne tout est freinée, aucune aide à part.
const past = /** @type {any} */ ({ goldenAges: { since: 0, waves: [{ region: "SAM", country: "br", spark: 2 }, { region: "EU", country: "fr", spark: 6 }] } });
const chances = regionChances(past, ["EU", "NA", "SAM", "SSA"], 10, ["NA", "SAM", "NA", "EU", "EU"]);
assert.equal(chances.EU, 0);
assert.ok(Math.abs(chances.NA - regionBase("NA") * (1 + 10 / 4) * GOLDEN.dominant.factor) < 1e-9);
assert.ok(Math.abs(chances.SAM - regionBase("SAM") * (1 + 8 / 4)) < 1e-9);
assert.ok(Math.abs(chances.SSA - regionBase("SSA") * (1 + 10 / 4)) < 1e-9);
const inEurope = countryChances(past, "EU", 10);
assert.ok(!("fr" in inEurope) && inEurope["gb-eng"] === 51 && !("li" in inEurope), "pas deux fois la France, ni un tout petit pays sans déclic");

// 4. Une vague complète, sur les vraies équipes.
const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const rng = seededRng(5);
const user = /** @type {any} */ (state.teams.filter((t) => t.region === "OCE" && isOrg(t)).sort((a, b) => /** @type {any} */ (b).budget - /** @type {any} */ (a).budget)[0]);
const career = state.career = /** @type {any} */ ({ season: 1, userTeamId: user.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 500])), history: [], prospects: [], retired: {}, coachPool: [], clubs: {} });
snapshotWorld(career);
const world = /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] });
const mine = [...user.playerIds];
career.goldenAges = { waves: [{ id: "avant", region: "EU", country: "fr", spark: 0, start: 0, end: 0, cause: { kind: "title", params: {} }, playerIds: [], clubs: [] }], since: 0, nextAt: 2, stars: [] };
const pull = (/** @type {number} */ x) => { let first = true; return () => (first ? ((first = false), x) : rng()); };
// Le hasard tombe sur l'Océanie : on cherche la valeur du premier tirage qui y mène.
const byRegion = regionChances(career, [...new Set(state.teams.map((t) => t.region))], 2, []);
const keys = Object.keys(byRegion).filter((r) => byRegion[r] > 0), sum = keys.reduce((s, r) => s + byRegion[r], 0);
const before = keys.slice(0, keys.indexOf("OCE")).reduce((s, r) => s + byRegion[r], 0);
const [spark] = goldenOffseason(world, career, { championIds: [], championRegions: [] }, pull((before + 1) / sum));
const wave = runningWaves(career, 2)[0];
assert.equal(wave.region, "OCE");
assert.ok(["golden_streamer", "golden_celebrity"].includes(spark.kind) && spark.params?.name, "sans déclic réel, la cause est inventée");
const kids = () => wave.playerIds.map((id) => world.players[id] ?? world.prospects.find((/** @type {any} */ p) => p.id === id));
assert.ok(wave.playerIds.length === 9 && kids().every((p) => p.nationality === wave.country && p.age <= 16 && ovrOf(p) < 79 && !p.teamId));
assert.ok(wave.start - wave.spark >= 2 && wave.start - wave.spark <= 3 && wave.end - wave.start === 5);
career.goldenAges.nextAt = 99; // une seule vague pour ce test
const regens = Array.from({ length: 400 }, (_, i) => createNormalRegen(rng, `r${i}`, "OCE").nationality);
assert.ok(regens.filter((n) => n === wave.country).length > 400 * GOLDEN.regenShare, "les nouveaux joueurs viennent plus souvent du pays");

// Clubs de la vague : les 3 moins forts des 5 orgs les plus riches de la région, celle de l'utilisateur à part.
const richest = () => state.teams.filter((t) => t.region === "OCE" && isOrg(t) && t.id !== user.id).sort((a, b) => career.budgets[b.id] + clubRevenue(b) - career.budgets[a.id] - clubRevenue(a)).slice(0, GOLDEN.richest);
const weakest = () => richest().sort((a, b) => teamRating(a, world.players) - teamRating(b, world.players)).slice(0, GOLDEN.clubs).map((t) => t.id);
/** @type {string[]} */ let expected = [];
let last = kids().map(ovrOf);
/** @type {string[]} */ const news = [];
for (career.season = 2; career.season < wave.end + GOLDEN.fade.seasons + 1; career.season++) {
  for (const p of kids()) p.age++;
  if (career.season + 1 === wave.start) expected = weakest();
  news.push(...goldenOffseason(world, career, { championIds: [], championRegions: [] }, rng).map((e) => e.kind));
  const now = kids().map(ovrOf), season = career.season + 1;
  assert.ok(now.every((x, i) => x - last[i] <= GOLDEN.maxGain + 0.01), "pas de saut d'OVR");
  last = now;
  if (season >= wave.start && season < wave.end) {
    const ratings = wave.clubs.map((id) => teamRating(world.teams.find((/** @type {any} */ t) => t.id === id), world.players));
    const wanted = GOLDEN.curve[season - wave.start];
    ratings.forEach((r, i) => assert.ok(Math.abs(r - (wanted - GOLDEN.clubGap[i])) < 2.2, `année ${season - wave.start + 1}, club ${i + 1} : ${r.toFixed(1)}`));
    assert.ok(!wave.clubs.includes(user.id), "jamais imposé au club de l'utilisateur");
    assert.ok(kids().every((p) => refusesAbroad(p, "EU", season) && !refusesAbroad(p, "OCE", season)));
  }
}
assert.deepEqual(news, ["goldenStart", "goldenEnd"]);
assert.deepEqual(wave.clubs, expected, "les moins forts des clubs riches");
assert.equal(expected.length, 3);
assert.ok(Math.max(...last) < 90 && kids().every((p) => !isGolden(p, career.season)), "la génération est retombée");
assert.deepEqual(user.playerIds, mine, "l'équipe de l'utilisateur est intacte");
const seen = [...world.teams.flatMap((/** @type {any} */ t) => t.playerIds), ...world.prospects.map((/** @type {any} */ p) => p.id)];
assert.equal(new Set(seen).size, seen.length, "aucun joueur en double");

// 5. Un club d'une autre région ne peut pas recruter la génération ; un club de la région, si.
career.season = wave.start;
const target = kids()[0];
target.golden = { wave: wave.id, rank: 0, until: wave.end };
const market = (/** @type {string} */ userTeamId) => /** @type {any} */ ({ window: "postWorlds", season: career.season, userTeamId, seq: 0, bids: [], offers: [], candidates: [], worldsField: [] });
career.budgets = Object.fromEntries(state.teams.map((t) => [t.id, 1e5]));
const abroad = /** @type {any} */ (placeBid(world, market("karmine-corp"), target.id, 9000, career.budgets));
assert.match(abroad.error, /golden generation/);
assert.ok(!("error" in placeBid(world, market(user.id), target.id, 9000, career.budgets)));

// 6. Ambassadeur : payé une fois par saison, il aide le pays 3 ans à partir de l'intersaison.
career.sparks = [];
career.budgets[user.id] = AMBASSADOR.cost;
assert.deepEqual(sendAmbassador(career, user, "nz"), {});
assert.equal(career.budgets[user.id], 0);
assert.equal(countryStrength("nz", activeSparks(career, career.season + 1)), 14 + SPARKS.points.ambassador);
assert.ok(sendAmbassador(career, user, "au").error, "un seul par saison");
career.season++;
assert.ok(sendAmbassador(career, user, "au").error, "plus d'argent");
console.log("OK : un âge d'or naît, domine et retombe.");
