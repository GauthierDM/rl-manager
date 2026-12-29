// @ts-check
// Vraies sauvegardes d'avant l'Esports World Cup (calendrier 3, écrites par le jeu au commit 3fa0eec) : chacune reprend au bon endroit,
// sans tournoi perdu ni joué deux fois. tests/fixtures/saves-calendar-3.json.br : dix moments d'une saison, du Major 2 à l'intersaison.
// Lancer : node --import ./tests/seed.js tests/infra/savesBeforeEwc.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
import { state } from "../../src/app/state.js";
import { leagueOf } from "../../src/app/league.js";
import * as game from "../../src/app/career.js";
import { decideBetweenGames, finishSeason, handOverCoaching, liveView, nextStep, playNext, seasonFinished, skipStep } from "../../src/app/liveSeason.js";
import { worldIssues } from "../../src/domain/career/worldCheck.js";
import { cupShare } from "../../src/domain/competition/season/cupMoney.js";
import { SEASON_STEPS } from "../../src/domain/competition/season/seasonRunner.js";
import { championOrgs } from "../../src/domain/history/honours.js";
import { renewalDemand } from "../../src/domain/market/transfers.js";
import { isOrg, startingTreasury } from "../../src/domain/players/players.js";
import { LEAGUE } from "../../src/domain/rules/leagueRules.js";
import { CUP_MONEY, EVENT_PRIZES, OPEN_PRIZE_FACTOR, RESULTS_SPONSORING } from "../../src/domain/rules/economy.js";
import { restoreWorld, LATE_ORGS, snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { fromSaveFile, toSaveFile } from "../../src/infra/persistence/saveFile.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const saves = JSON.parse(brotliDecompressSync(readFileSync(new URL("../fixtures/saves-calendar-3.json.br", import.meta.url))).toString());

/** Ouvre une sauvegarde comme le jeu au démarrage. */
async function open(/** @type {string} */ text) {
  buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
  state.formerTeams = [];
  state.career = await fromSaveFile(text);
  restoreWorld(state.career);
  return /** @type {any} */ (state.career);
}
/** Répond au mercato : garde l'effectif, complète ce qui manque. */
function settle() {
  const { market } = state.career;
  if (!market) return;
  for (const o of market.offers.filter((/** @type {any} */ x) => x.status === "pending")) game.refuseTransfer(o.id);
  for (const r of (market.renewals ?? []).filter((/** @type {any} */ x) => x.status === "pending")) {
    const p = /** @type {any} */ (state.players[r.playerId]), team = state.teams.find((t) => t.id === state.career.userTeamId), terms = /** @type {any} */ ({ seasons: 3, salary: 0 });
    if (p && team) game.renewContract(r.playerId, { ...terms, salary: renewalDemand(/** @type {any} */ ({ players: state.players, teams: state.teams }), p, team, terms) });
    if (r.status === "pending") game.letGo(r.playerId);
  }
  for (let i = 0; i < 8 && market.candidates.length; i++) game.signRecruit(market.candidates[0].id);
  game.finishUserWindow();
}
/** Joue jusqu'au bout de la saison. @returns {string[]} étapes jouées */
function playOut() {
  const played = [];
  while (!seasonFinished()) {
    settle();
    played.push(/** @type {any} */ (nextStep()).id);
    playNext();
    skipStep();
    assert.ok(played.length <= SEASON_STEPS.length, "la saison ne finit pas");
  }
  settle();
  return played;
}
/** Tournois d'une saison et leur sorte, pour recompter l'argent depuis les classements. @returns {[any, string][]} */
const eventsOf = (/** @type {any} */ run) => [
  ...run.splits.flatMap((/** @type {any} */ s) => [...s.opens.map((/** @type {any} */ e) => [e, "open"]), [s.major, "major"]]), [run.ewc, "ewc"], [run.challengers, "challengers"], [run.worlds, "worlds"],
].filter(([e]) => e);
function clubMoney(/** @type {any} */ run, /** @type {string} */ id) {
  let sum = 0;
  for (const [event, kind] of eventsOf(run)) {
    const place = event.ranking.indexOf(id);
    if (place < 0) continue;
    sum += 0.2 * (/** @type {any} */ (EVENT_PRIZES)[kind][place] ?? 0) * (kind === "open" ? /** @type {any} */ (OPEN_PRIZE_FACTOR)[event.region] : 1);
    if (kind === "challengers") sum += cupShare(state.career, run.season) + (CUP_MONEY.results[place] ?? 0);
  }
  return sum;
}
/** Étapes attendues : les barrages de la ligue suivent les Worlds, seulement s'il y en a eu. */
const withTies = (/** @type {string[]} */ steps) => (state.career.currentRun.run.promotion?.ties.length ? [...steps, "promotion"] : steps);
const LICENCES = Object.values(LEAGUE.licences).reduce((a, b) => a + b, 0);
/** Prime de résultats versée en fin de saison, recomptée depuis les classements. */
function resultsBonus(/** @type {any} */ run, /** @type {string} */ id) {
  const place = run.worlds.ranking.indexOf(id) + 1, majors = run.splits.map((/** @type {any} */ s) => s.major);
  return (place ? RESULTS_SPONSORING.worlds.find((r) => place <= r.maxPlace)?.bonus ?? 0 : 0)
    + majors.reduce((/** @type {number} */ sum, /** @type {any} */ m) => sum + (m.field.includes(id) ? RESULTS_SPONSORING.majorPlayed : 0) + (m.ranking[0] === id ? RESULTS_SPONSORING.majorWon : 0), 0);
}
const scores = (/** @type {any[]} */ list) => list.map((x) => [x.a, x.b, x.scoreA, x.scoreB]);

/** Étapes qui restent à jouer après chaque moment. @type {Record<string, string[] | null>} */
const LEFT = {
  "avant-major2": ["major2", "ewc", "lcq", "challengers", "worlds"],
  "serie2-major2": ["ewc", "lcq", "challengers", "worlds"],
  "avant-lcq": ["ewc", "lcq", "challengers", "worlds"],
  "serie2-lcq": ["challengers", "worlds"], // LCQ commencé : l'Esports World Cup attend la saison suivante
  "avant-challengers": ["challengers", "worlds"],
  "serie2-challengers": ["worlds"],
  "avant-worlds": ["worlds"],
  "serie2-worlds": [],
  "saison-finie": [],
  intersaison: null, // aucune saison commencée
};
assert.deepEqual(Object.keys(saves), Object.keys(LEFT));

for (const [moment, left] of Object.entries(LEFT)) {
  const text = JSON.stringify(saves[moment]), raw = /** @type {any} */ (await fromSaveFile(text)), old = raw.currentRun;
  const career = await open(text);
  // 1. Au chargement : rien de joué ne bouge, seule l'étape suivante est recalée.
  // Seules exceptions : les équipes devenues des orgs le 29/12/2026 reçoivent leur caisse et paient leurs joueurs (lateOrgs.test.js).
  const newOrgs = LATE_ORGS.filter((id) => raw.rosters[id]?.every((/** @type {string} */ p) => !raw.players[p].contract.salary) && isOrg(state.teams.find((t) => t.id === id)));
  for (const team of newOrgs) {
    raw.budgets[team] = Math.max(raw.budgets[team], startingTreasury(/** @type {any} */ (state.teams.find((t) => t.id === team))));
    for (const id of [...raw.rosters[team], raw.coaches[team]].filter(Boolean)) raw.players[id].contract.salary = /** @type {any} */ (state.players)[id].contract.salary;
  }
  assert.deepEqual(career.budgets, raw.budgets, `${moment} : argent`);
  assert.deepEqual(state.players, raw.players, `${moment} : joueurs`);
  assert.deepEqual(career.history, raw.history, `${moment} : saisons passées`);
  assert.equal(Boolean(left), Boolean(old));
  const licences = leagueOf(career).partners;
  assert.deepEqual([licences.length, new Set(licences).size], [LICENCES, LICENCES], `${moment} : licences`);
  if (left) {
    const { run } = career.currentRun, next = left[0];
    assert.equal(nextStep()?.id, next, moment);
    for (const key of ["splits", "totals", "majorPoints", "worldsPrep", "challengers", "worlds"]) assert.deepEqual(run[key], old.run[key], `${moment} : ${key}`);
    assert.deepEqual([career.currentRun.view, career.currentRun.seasonStats], [old.view, old.seasonStats], `${moment} : match affiché`);
    // 2. Enregistrée puis rouverte dans la nouvelle version : elle ne se recale pas une deuxième fois.
    snapshotWorld(career);
    const again = await open(await toSaveFile(career));
    assert.deepEqual(again.currentRun.run, run, `${moment} : deuxième chargement`);
    // 3. Match en cours : un choix ne rejoue ni les séries ni les manches déjà vues, et le tournoi reste le même.
    if (again.currentRun.pending) {
      const { seen } = again.currentRun.pending, view = structuredClone(liveView()), k = view.cursor;
      assert.ok(k > 0 && seen > 0, "une série et des manches déjà vues");
      assert.ok(!("error" in decideBetweenGames(seen, { type: "calm" })));
      handOverCoaching("tactics", true);
      handOverCoaching("tactics", false);
      assert.deepEqual([liveView().stepId, nextStep()?.id], [view.stepId, next], `${moment} : même tournoi`);
      assert.deepEqual(scores(liveView().series.slice(0, k)), scores(view.series.slice(0, k)), `${moment} : séries vues`);
      const games = (/** @type {any} */ v) => v.series[k].games.slice(0, seen).map((/** @type {any} */ g) => [g.scoreA, g.scoreB]);
      assert.deepEqual(games(liveView()), games(view), `${moment} : manches vues`);
      skipStep();
    }
    // 4. Fin de saison : chaque tournoi une fois, l'argent et le palmarès suivent les classements.
    const steps = playOut();
    assert.deepEqual(steps, left.includes("worlds") ? withTies(left) : left, moment); // Worlds déjà joués : la ligue attend la saison suivante
    const done = state.career.currentRun.run, withEwc = left.includes("ewc");
    assert.deepEqual([done.splits.map((/** @type {any} */ s) => s.opens.length), done.worlds.ranking.length, done.challengers.ranking.length, Boolean(done.ewc)], [[21, 21], 20, 32, withEwc], moment);
    assert.ok(eventsOf(done).every(([e]) => e.prizePaid));
    for (const t of state.teams.filter(isOrg)) {
      const paid = state.career.sportIncome?.[t.id] ?? 0;
      // Sans org au début de cette saison : elle n'a pas touché sa part des tournois déjà joués.
      if (newOrgs.includes(t.id)) assert.ok(paid <= clubMoney(done, t.id) + 1e-6);
      else assert.ok(Math.abs(paid - clubMoney(done, t.id)) < 1e-6, `${moment} : ${t.name} a touché ${paid}`);
    }
    // Le même objet reçoit les gains de fin de saison : primes de résultats, puis cachet de la ligue.
    const income = (state.career.sportIncome ??= {}), beforeEnd = { ...income }, orgs = state.teams.filter(isOrg).map((t) => t.id);
    const champion = done.worlds.ranking[0], ewcChampion = done.ewc?.ranking[0];
    finishSeason();
    const n = state.career.history.length, last = state.career.history.at(-1);
    assert.deepEqual([n, last.champion, last.ewc?.ranking[0]], [raw.history.length + 1, champion, ewcChampion]);
    const { fees } = last.league;
    assert.ok(Object.keys(fees).length > 20 && Object.keys(fees).every((id) => orgs.includes(id)), `${moment} : cachets`);
    for (const id of orgs) {
      const got = (income[id] ?? 0) - (beforeEnd[id] ?? 0), due = resultsBonus(done, id) + (fees[id]?.total ?? 0);
      assert.ok(Math.abs(got - due) < 1e-6, `${moment} : ${id} a touché ${got} en fin de saison, attendu ${due}`);
    }
    const won = (/** @type {"career" | "majors" | "regionals" | "challengers" | "ewc"} */ kind) => championOrgs(state.career.history, (id) => id, String, null, false).reduce((sum, o) => sum + o[kind], 0);
    assert.deepEqual([won("career"), won("majors"), won("regionals"), won("challengers"), won("ewc")], [n, 2 * n, 42 * n, n, withEwc ? 1 : 0], `${moment} : palmarès`);
  }
  assert.deepEqual(worldIssues(/** @type {any} */ (state)), []);
  // 5. Saison suivante : les 14 étapes dans l'ordre, puis les barrages s'il y en a. Avec, sans, puis avant l'Esports World Cup de la saison reprise.
  if (!["avant-lcq", "serie2-lcq", "intersaison"].includes(moment)) continue;
  const holder = state.career.history.at(-1).ewc?.ranking[0] ?? null;
  snapshotWorld(state.career);
  await open(await toSaveFile(state.career));
  const all = playOut();
  assert.deepEqual(all, withTies(SEASON_STEPS.map((s) => s.id).filter((id) => id !== "promotion")), `${moment} : saison suivante`);
  assert.equal(state.career.currentRun.run.ewcHolder, holder);
}

// 6. L'ancienne version ne doit jamais rouvrir une partie passée au nouveau calendrier : elle finirait la saison sans les Worlds.
// Elle n'accepte que le format 1, et refuse tout ce qui est plus récent sans rien écraser (checkFormat, tests/infra/saveSlots.test.js).
assert.ok(JSON.parse(await toSaveFile(state.career)).saveFormat > saves["avant-lcq"].saveFormat);
console.log("OK : les sauvegardes d'avant l'Esports World Cup reprennent au bon endroit.");
