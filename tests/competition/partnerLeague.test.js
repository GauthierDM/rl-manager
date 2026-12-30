// @ts-check
// Ligue des partenaires (docs/design.md, section 26) : points, cachets, barrages, licences, et reprise d'une ancienne sauvegarde à chaque étape.
// Lancer : node --import ./tests/seed.js tests/competition/partnerLeague.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { restoreWorld, snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { archiveSeason } from "../../src/infra/persistence/historyArchive.js";
import { LEAGUE } from "../../src/domain/rules/leagueRules.js";
import { CHALLENGERS, REGION_REVIEW } from "../../src/domain/competition/season/config.js";
import { fillLicences, fixedFee, leagueFees, leaguePoints, rankingFee, regionTable } from "../../src/domain/competition/season/partnerLeague.js";
import { SEASON_STEPS } from "../../src/domain/competition/season/seasonRunner.js";
import { leagueOf, leagueOrgs } from "../../src/app/league.js";
import { ensureSeason, finishSeason, finishTransferWindow, liveRun, liveView, markSeriesSeen, nextStep, playNext, seasonFinished, skipStep, startSeries } from "../../src/app/liveSeason.js";
import * as game from "../../src/app/career.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const licenceCount = Object.values(LEAGUE.licences).reduce((a, b) => a + b, 0);

// 1. Points : Opens et Majors, Worlds, et un tiers de l'Utopia Cup.
const season = { totals: { a: 40, b: 10 }, worlds: { ranking: ["a"] }, challengers: { ranking: ["b"] } };
assert.deepEqual([leaguePoints(season, "a"), leaguePoints(season, "b"), leaguePoints(season, "x")], [40 + REGION_REVIEW.worldsPoints[0], 10 + CHALLENGERS.points[0] / 3, 0]);

// 2. Barrages : la meilleure sans licence contre le partenaire le plus faible, puis la suivante contre le suivant, tant qu'elle a plus de points.
const clubs = (/** @type {string} */ region, /** @type {string} */ ids) => ids.split("").map((id) => ({ id, region }));
const totals = { a: 50, b: 20, c: 10, d: 30, e: 15, f: 5 };
const europe = regionTable({ totals }, "EU", clubs("EU", "abcdef"), ["a", "b", "c"]);
assert.deepEqual(europe.ties, [{ region: "EU", partner: "c", challenger: "d" }], "e a moins de points que b : pas de second barrage");
const many = regionTable({ totals: { a: 30, b: 20, c: 10, d: 60, e: 50, f: 40 } }, "SSA", clubs("SSA", "abcdef"), ["a", "b", "c"]);
assert.deepEqual(many.ties.map((x) => [x.partner, x.challenger]), [["c", "d"], ["b", "e"], ["a", "f"]], "plus de limite par région : un barrage par licence dépassée");
assert.deepEqual(regionTable({ totals: { a: 5, b: 5 } }, "SSA", clubs("SSA", "ab"), ["a"]).ties, [], "à égalité, le partenaire garde sa licence");

// 3. Cachets : le milieu touche plus que le bas, et le bas plus que le haut, qui vit de ses résultats ; pas de part fixe pour un club riche ; moins dans une petite région.
assert.deepEqual([0, 5, 9].map((i) => rankingFee("EU", i, 10)), [8, 40, 20]);
assert.deepEqual([200, 500, 900].map((r) => fixedFee("EU", r)), [70, 20, 0]);
assert.deepEqual([100, 200, 900].map((r) => fixedFee("SSA", r)), [60, 17, 0]);
const paid = leagueFees({ totals: { a: 50, b: 4 } }, clubs("EU", "abc"), { partners: ["a", "c"], parachute: { b: 40, c: 40 }, revenueOf: () => 100 });
assert.deepEqual(paid, { a: { fixed: 70, ranking: 40, aid: 0, total: 110 }, b: { fixed: 0, ranking: 0, aid: 40, total: 40 }, c: { fixed: 70, ranking: 0, aid: 0, total: 70 } }, "moins de 5 points : pas classé");

// 4. Licences : l'héritière d'une org les garde, sinon le meilleur club sans licence de la région ; le compte reste bon.
const orgs = [...clubs("SSA", "ab"), { id: "new", region: "SSA", formerTeamId: "old" }];
assert.deepEqual([fillLicences(["old"], { totals }, orgs), fillLicences(["gone"], { totals }, orgs)], [["new"], ["a"]]);

/** Carrière prête à jouer. */
function career(/** @type {string} */ userTeamId) {
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  state.career = /** @type {any} */ ({ season: 1, userTeamId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 500])), worlds: {}, history: [], seenSeason: true, settings: { sacking: false }, retired: {}, prospects: [] });
  snapshotWorld(state.career);
  game.startCareer();
  closeMarket();
}
function closeMarket() {
  const { market } = state.career;
  for (const o of market.offers.filter((/** @type {any} */ x) => x.status === "pending")) game.refuseTransfer(o.id);
  for (let i = 0; i < 8 && market.candidates?.length; i++) game.signRecruit(market.candidates[0].id);
  finishTransferWindow();
}
function playStep() {
  playNext();
  skipStep();
  closeMarket();
}
const save = () => {
  snapshotWorld(state.career);
  return JSON.stringify(state.career);
};
function load(/** @type {string} */ text, old = false) {
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  state.career = JSON.parse(text);
  if (old) { // écrite avant la ligue
    delete state.career.league;
    const run = state.career.currentRun?.run;
    if (run) {
      for (const key of ["partners", "promotion"]) delete run[key];
      run.stepIndex = Math.min(run.stepIndex, SEASON_STEPS.length - 1); // les Worlds étaient la dernière étape
    }
  }
  restoreWorld(state.career);
}

// 5. Une carrière neuve part avec les vrais partenaires de 2027, tous présents dans le jeu.
career("pioneers");
assert.deepEqual([...leagueOf(state.career).partners].sort(), [...LEAGUE.founders].sort());

// 6. Ancienne sauvegarde, prise avant chaque étape de la saison : elle reprend à la même étape, finit la saison et entre dans la ligue.
const last = SEASON_STEPS.length - 1; // les barrages
/** @type {{ text: string, step: string | undefined, mid?: string }[]} */ const saves = [];
for (;;) {
  const shot = { text: save(), step: nextStep()?.id, mid: /** @type {string | undefined} */ (undefined) };
  saves.push(shot);
  if (seasonFinished() || nextStep()?.kind === "promotion") break;
  playNext();
  if (liveView().series.length > 1) { // en plein événement, un match déjà vu
    startSeries();
    markSeriesSeen();
    shot.mid = save();
  }
  skipStep();
  closeMarket();
}
assert.equal(saves.length, last + 1, "une sauvegarde avant chaque étape, et après les Worlds");
assert.ok(saves.some((s) => s.mid), "au moins une en plein événement");
for (const { text, step, mid } of saves) {
  if (mid) {
    load(mid, true);
    startSeries(); // un choix de l'utilisateur : l'événement se rejoue
    assert.equal(liveView().stepId, step, "même événement");
    skipStep();
    if (step === "worlds") assert.ok(seasonFinished(), "Worlds rejoués par un choix : toujours pas de barrages cette saison");
    assert.ok(seasonFinished() || nextStep()?.id !== step);
  }
  load(text, true);
  const played = step === undefined || step === "promotion";
  if (played) assert.ok(seasonFinished(), "Worlds déjà joués : la ligue attend la saison suivante");
  else if (liveRun()) assert.equal(nextStep()?.id, step);
  ensureSeason();
  assert.equal(liveRun().run.partners.length, licenceCount, `licences, avant ${step}`);
  while (!seasonFinished()) playStep();
  finishSeason();
  const { history, league } = state.career;
  assert.equal(new Set(league.partners).size, licenceCount);
  const orgIds = leagueOrgs().map((t) => t.id);
  assert.ok(league.partners.every((/** @type {string} */ id) => orgIds.includes(id)), "chaque licence à un club qui a une org");
  const { fees: sums, ties } = history.at(-1).league;
  assert.ok(Object.keys(sums).length > 20 && (!played || !ties.length));
  assert.deepEqual(Object.keys(archiveSeason(history.at(-1)).league), ["partners", "ties"], "archive légère");
}

// 7. Ancienne partie qui a déjà des saisons : les licences vont aux meilleurs clubs de la dernière, région par région.
load(save(), true);
const past = state.career.history.at(-1), partners = leagueOf(state.career).partners;
for (const [region, count] of Object.entries(LEAGUE.licences)) {
  const rows = regionTable(past, region, leagueOrgs(), partners);
  assert.equal(rows.partners.length, count, region);
  assert.ok(!rows.others.length || rows.partners.at(-1).points >= rows.others[0].points, region);
}

// 8. Barrage joué en direct : le club de l'utilisateur défend sa licence, la sauvegarde peut être reprise au milieu.
load(/** @type {{ text: string }} */ (saves.find((s) => s.step === "worlds")).text);
const rival = /** @type {any} */ (leagueOrgs().find((t) => t.region === "SSA" && t.id !== "pioneers"));
Object.assign(liveRun().run.totals, { pioneers: 0, [rival.id]: 500 });
playStep();
if (!liveRun().run.worlds.ranking.includes("pioneers")) assert.equal(nextStep()?.kind, "promotion");
Object.assign(liveRun().run.totals, { pioneers: 0, [rival.id]: 500 });
const stats = JSON.stringify(state.seasonStats), { worlds } = structuredClone(liveRun().run);
playNext();
assert.equal(liveView().series.length, 1);
assert.deepEqual([liveView().series[0].bestOf, liveView().series[0].a, liveView().series[0].b], [7, "pioneers", rival.id]);
startSeries();
load(save());
assert.equal(liveView().kind, "promotion");
startSeries();
skipStep();
assert.deepEqual(liveRun().run.worlds, worlds, "les Worlds ne bougent pas");
assert.equal(JSON.stringify(state.seasonStats), stats, "les stats de la saison non plus");
assert.ok(seasonFinished());
const tie = liveRun().run.promotion.ties.find((/** @type {any} */ x) => x.region === "SSA");
Object.assign(tie, { winnerId: rival.id }); // défaite, pour voir la relégation
const before = state.career.budgets[rival.id];
finishSeason();
assert.ok(Number.isFinite(before) && !state.career.league.partners.includes("pioneers"));
assert.ok(state.career.league.parachute.pioneers >= 0 && state.career.history.at(-1).league.partners.includes("pioneers"), "cachet payé avec les licences de la saison jouée");
assert.equal(state.career.office.accounts.at(-1).lines.league, state.career.history.at(-1).league.fees.pioneers.total, "ligne dans les comptes");
console.log("OK : la ligue des partenaires.");
