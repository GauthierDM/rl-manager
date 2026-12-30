// @ts-check
// Utopia Cup (docs/design.md, section 12) : 32 équipes non qualifiées, juste avant les Worlds.
// Lancer : node --import ./tests/seed.js tests/competition/challengers.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { createSeasonRun, playNextStep, SEASON_STEPS, seasonResult, upgradeCalendar } from "../../src/domain/competition/season/seasonRunner.js";
import { challengersField } from "../../src/domain/competition/season/challengers.js";
import { CHALLENGERS, REGION_REVIEW } from "../../src/domain/competition/season/config.js";
import { computeRegionReview } from "../../src/domain/competition/season/regionReview.js";
import { championOrgs } from "../../src/domain/history/honours.js";
import { isOrg } from "../../src/domain/players/players.js";
import { managerReputation } from "../../src/domain/clubs/reputation.js";
import { CUP_NAME, renameCup } from "../../src/domain/rules/cupName.js";
import { FR } from "../../src/shared/i18n/locales/fr.js";
import { placeRange } from "../../src/domain/competition/placeRange.js";
import { cupIncome, cupShare, drawCupSponsor } from "../../src/domain/competition/season/cupMoney.js";
import { CUP_MONEY, EVENT_PRIZES, ORG_PRIZE_SHARE, REPUTATION, RESULTS_SPONSORING } from "../../src/domain/rules/economy.js";
import { archiveSeason } from "../../src/infra/persistence/historyArchive.js";
import { liveRun, liveView, playNext, skipStep, seasonFinished, finishTransferWindow, finishSeason } from "../../src/app/liveSeason.js";
import * as game from "../../src/app/career.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const CUP = SEASON_STEPS.findIndex((s) => s.kind === "challengers"), sum = (/** @type {number[]} */ l) => l.reduce((a, b) => a + b, 0);
assert.deepEqual([SEASON_STEPS[CUP - 1].kind, SEASON_STEPS[CUP + 1].kind], ["lcq", "worlds"], "entre le LCQ et les Worlds");

// 1. Liste avant le LCQ, puis la vraie : toujours 32 équipes différentes, aucune qualifiée, 2 par région au moins, le plafond au plus.
const run = createSeasonRun(state.teams);
while (run.stepIndex < CUP - 1) playNextStep(run, state.teams);
const early = challengersField(run, state.teams);
playNextStep(run, state.teams);
const places = challengersField(run, state.teams), ids = places.map((x) => x.team.id);
const regions = [...new Set(state.teams.map((t) => t.region))];
for (const list of [early, places]) {
  assert.equal(new Set(list.map((x) => x.team.id)).size, 32);
  for (const r of regions) {
    assert.ok(list.filter((x) => x.team.region === r && !x.invited).length === CHALLENGERS.perRegion, `${r} : 2 garanties`);
    assert.ok(list.filter((x) => x.team.region === r).length <= CHALLENGERS.maxPerRegion, `${r} : plafond`);
  }
}
const going = new Set([...run.worldsPrep.qualifiedIds, ...run.worldsPrep.lcqWinners]);
assert.ok(ids.every((id) => !going.has(id)), "aucune équipe des Worlds");
// Au mérite : hors plafond de sa région, aucune équipe laissée dehors n'a plus de points qu'une invitée.
const pts = (/** @type {string} */ id) => run.totals[id] ?? 0;
const worst = Math.min(...places.filter((x) => x.invited).map((x) => pts(x.team.id)));
const full = new Set(regions.filter((r) => places.filter((x) => x.team.region === r).length >= CHALLENGERS.maxPerRegion));
assert.deepEqual(state.teams.filter((t) => !going.has(t.id) && !ids.includes(t.id) && !full.has(t.region) && pts(t.id) > worst).map((t) => t.id), [], "invitations aux points");
const total = structuredClone(run.totals);
playNextStep(run, state.teams);
const cup = run.challengers;
assert.deepEqual([...cup.field].sort(), [...ids].sort());
assert.ok(new Set(cup.ranking).size === 32 && cup.ranking.length === 32);
assert.deepEqual(run.totals, total, "ses points ne comptent pas pour les Worlds");
const swiss = cup.stage.swiss.matches;
assert.equal(swiss.length, 80, "5 rondes de 16 matchs");
for (let round = 1; round <= 5; round++) assert.equal(new Set(swiss.filter((/** @type {any} */ m) => m.round === round).flatMap((/** @type {any} */ m) => [m.teamA, m.teamB])).size, 32, `tout le monde joue la ronde ${round}`);
const regionOf = Object.fromEntries(places.map((x) => [x.team.id, x.team.region]));
assert.ok(swiss.filter((/** @type {any} */ m) => m.round === 1 && regionOf[m.teamA] === regionOf[m.teamB]).length <= 1, "régions séparées en ronde 1");
assert.equal(cup.stage.playoffs.matches.length, 7);
playNextStep(run, state.teams);
assert.ok(run.worlds.field.every((/** @type {string} */ id) => !cup.field.includes(id)));

// 2. Vainqueur de LCQ déjà dans la liste : sa place descend dans sa région, la liste reste complète.
const base = { ...run, worlds: null, challengers: null };
const withWinners = (/** @type {string[]} */ lcqWinners) => challengersField({ ...base, worldsPrep: { ...run.worldsPrep, lcqWinners } }, state.teams);
const before = withWinners([]), sure = before.filter((x) => x.team.region === "SSA" && !x.invited);
const after = withWinners([sure[0].team.id]), now = after.filter((x) => x.team.region === "SSA" && !x.invited).map((x) => x.team.id);
assert.ok(after.length === 32 && !after.some((x) => x.team.id === sure[0].team.id) && now.length === 2 && now.includes(sure[1].team.id), "place garantie : à la suivante de la région");
const guest = before.find((x) => x.invited && x.team.region === "EU");
assert.ok(guest);
const swapped = withWinners([guest.team.id]);
assert.ok(swapped.length === 32 && !swapped.some((x) => x.team.id === guest.team.id));
assert.equal(new Set([...swapped, ...before].map((x) => x.team.id)).size, 33, "invitation : une seule équipe de plus");
assert.equal(withWinners(before.slice(0, 4).map((x) => x.team.id)).length, 32);

// 3. Argent : 5 % des Worlds pour les gains sportifs. Le dernier de la Coupe, même avec un gros sponsor, touche moins que le dernier des Worlds,
// qui touche moins que le vainqueur de la Coupe sans sponsor, lui-même sous un quart de finale aux Worlds.
const lastOfWorlds = (RESULTS_SPONSORING.worlds.at(-1)?.bonus ?? 0) + ORG_PRIZE_SHARE * EVENT_PRIZES.worlds.at(-1);
const cupWinner = CUP_MONEY.tv + CUP_MONEY.results[0] + ORG_PRIZE_SHARE * EVENT_PRIZES.challengers[0];
assert.ok(CUP_MONEY.tv + CUP_MONEY.sponsor.amount[1] < lastOfWorlds && lastOfWorlds < cupWinner);
assert.ok(cupWinner + CUP_MONEY.sponsor.amount[1] < (RESULTS_SPONSORING.worlds.find((r) => r.maxPlace >= 8)?.bonus ?? 0) + ORG_PRIZE_SHARE * EVENT_PRIZES.worlds[7]);
const sponsored = /** @type {any} */ ({}), [news] = drawCupSponsor(sponsored, 4, () => 0);
assert.ok(news.kind === "cupSponsor" && news.params?.total === cupShare(sponsored, 4) && cupShare(sponsored, 4) > CUP_MONEY.tv && cupShare(sponsored, 5) === CUP_MONEY.tv);
assert.deepEqual(drawCupSponsor(sponsored, 5, () => 0.99), []);
assert.equal(cupShare(sponsored, 5), CUP_MONEY.tv, "une édition sans sponsor : droits télé seulement");
assert.ok(Math.abs(sum(EVENT_PRIZES.challengers) - 0.05 * sum(EVENT_PRIZES.worlds)) < 1e-6);

// 4. Places des régions : la 3e équipe de SSA, jamais vue ailleurs, est mesurée par la coupe. Le vainqueur ne dépasse pas un finaliste des Worlds.
assert.ok(CHALLENGERS.points[0] <= REGION_REVIEW.worldsPoints[1] && CHALLENGERS.points.every((x, i, l) => !i || x <= l[i - 1]) && CHALLENGERS.points.length === 32);
const season = { majorPoints: { a: 40 }, worlds: { ranking: ["a"] }, challengers: { ranking: ["x", "b", "y", "c"] } };
const review = computeRegionReview({ history: [season, season], current: { major: { SSA: 3, EU: 1 }, worlds: { SSA: 3, EU: 1 } }, regionOfTeam: { a: "SSA", b: "SSA", c: "SSA", x: "EU", y: "EU" } });
assert.deepEqual([review.after.major, review.regions.SSA], [{ SSA: 2, EU: 2 }, { last: CHALLENGERS.points[1], next: CHALLENGERS.points[3] }]);

// 5. Palmarès : compté dans le total, départagé après les Opens. Gardé dans l'archive.
const won = (/** @type {string} */ id) => ({ ranking: [id, "z"] });
const orgs = championOrgs([{ season: 1, splits: [{ opens: [won("o")] }], challengers: won("c") }, { season: 2, splits: [], challengers: won("c") }], (id) => id, String, null, false);
assert.deepEqual(orgs.map((o) => [o.org, o.total, o.challengers]), [["o", 1, 0], ["c", 2, 2]], "un Open passe devant deux Coupes");
assert.ok(REPUTATION.titles.challengers < REPUTATION.titles.open);
const archived = archiveSeason({ ...seasonResult({ ...run, stepIndex: SEASON_STEPS.length }), season: 1 });
assert.ok(archived.challengers.ranking.length === 32 && !archived.challengers.stage);

// 6. Vieille sauvegarde : la coupe se joue si les Worlds n'ont pas commencé ; sinon elle attend la saison suivante.
const oldRun = (/** @type {number} */ stepIndex) => ({ run: { ...createSeasonRun(state.teams), calendar: 2, stepIndex, challengers: undefined }, pending: { before: { stepIndex: stepIndex - 1 } } });
for (const [at, then] of [[10, 10], [11, 12], [12, 14]]) {
  const saved = /** @type {any} */ (oldRun(at));
  upgradeCalendar(saved);
  assert.deepEqual([saved.run.stepIndex, saved.pending.before.stepIndex], [then, then - 1], `étape ${at}`);
}

// 7. En direct, avec le club de l'utilisateur dedans puis dehors : même saison jouée pas à pas.
function career(/** @type {string} */ userTeamId) {
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  state.career = /** @type {any} */ ({ season: 1, userTeamId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 500])), worlds: {}, history: [], seenSeason: true, settings: { sacking: false }, retired: {}, prospects: [] });
  snapshotWorld(state.career);
  game.startCareer();
  const { market } = state.career;
  for (let i = 0; i < 8 && market.candidates.length; i++) game.signRecruit(market.candidates[0].id);
  finishTransferWindow();
  while (!liveRun() || liveRun().run.stepIndex < CUP) {
    playNext();
    skipStep();
    for (const o of state.career.market.offers.filter((/** @type {any} */ x) => x.status === "pending")) game.refuseTransfer(o.id);
    finishTransferWindow();
  }
}
/** @type {Record<string, boolean>} */ const seen = {};
const always = ["pioneers", "team-x", "team-heretics", "gentle-mates"];
// Ces quatre clubs, puis d'autres si le hasard les a tous mis du même côté.
for (const id of new Set([...always, ...state.teams.filter(isOrg).map((t) => t.id)])) {
  if (!always.includes(id) && seen.true && seen.false) break;
  career(id);
  const fresh = () => state.teams.flatMap((t) => t.playerIds).map((p) => [state.players[p].injury, /** @type {any} */ (state.players[p]).fatigue]);
  const body = structuredClone(fresh()), money = structuredClone(state.career.budgets);
  playNext();
  assert.equal(liveView().kind, "challengers");
  const inside = liveRun().run.challengers.field.includes(id);
  seen[String(inside)] = true;
  assert.equal(liveView().series.length > 0, inside, "le club y joue, ou la regarde");
  if (inside) assert.ok(liveView().series.length >= 5);
  skipStep();
  const { challengers } = liveRun().run; // refaite à chaque choix de l'utilisateur
  assert.deepEqual(fresh(), body, "ni fatigue ni blessure");
  assert.ok(challengers.prizePaid && liveRun().preWorldsStats);
  const champion = challengers.ranking[0], share = cupShare(state.career, 1), prize = EVENT_PRIZES.challengers[0];
  if (state.teams.some((t) => t.id === champion && t.org !== false)) assert.ok(Math.abs(state.career.budgets[champion] - money[champion] - prize * ORG_PRIZE_SHARE - share - CUP_MONEY.results[0]) < 1e-6, "part de l'org, une seule fois");
  const share2 = challengers.field.filter((/** @type {string} */ x) => x !== champion && isOrg(state.teams.find((t) => t.id === x)) && state.teams.some((t) => t.id === x));
  assert.ok(share2.length > 5 && share2.every((/** @type {string} */ x) => state.career.budgets[x] - money[x] >= share - 1e-6), "le même montant pour chaque équipe");
  const reputation = managerReputation().titles;
  challengers.ranking = [id, ...challengers.ranking.filter((/** @type {string} */ x) => x !== id)];
  assert.ok(managerReputation().titles - reputation <= REPUTATION.titles.challengers);
  while (!seasonFinished()) { // les Worlds, puis les barrages de la ligue s'il y en a
    playNext();
    skipStep();
  }
  finishSeason();
  assert.equal(state.career.history[0].challengers.ranking[0], id);
}
assert.ok(seen.true && seen.false, "un club dedans, un club dehors");

// 8. Nom : une carrière commencée avant « Utopia Cup » l'affiche partout, éditions passées comprises. Chaque texte du nom est traduit.
const oldCareer = /** @type {any} */ ({ currentRun: { run: { challengers: { name: "Challengers Cup", ranking: ["a"] } } }, history: [{ challengers: { name: "Challengers Cup" } }], inbox: [{ params: { event: "Challengers Cup" } }] });
renameCup(oldCareer);
assert.deepEqual([oldCareer.currentRun.run.challengers, oldCareer.history[0].challengers.name, oldCareer.inbox[0].params.event], [{ name: "Utopia Cup", ranking: ["a"] }, "Utopia Cup", "Utopia Cup"]);
assert.ok(Object.values(CUP_NAME).every((x) => x in FR));

// 9. Argent d'une place : la fin de la Coupe affiche ce qui est versé. Au-delà du top 8, chaque équipe a sa place.
assert.deepEqual([cupIncome({}, 1, 0, ORG_PRIZE_SHARE).total, cupIncome({}, 1, 31, ORG_PRIZE_SHARE).total], [cupWinner, CUP_MONEY.tv + ORG_PRIZE_SHARE * (EVENT_PRIZES.challengers[31] ?? 0)]);
assert.deepEqual([4, 5, 8, 9, 22].map((n) => placeRange("challengers", n)), [[3, 4], [5, 8], [5, 8], [9, 9], [22, 22]]);
console.log("OK : l'Utopia Cup se joue avant les Worlds.");
