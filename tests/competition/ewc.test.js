// @ts-check
// Esports World Cup (docs/design.md, section 12) : 16 équipes, entre le Major 2 et le LCQ.
// Lancer : node --import ./tests/seed.js tests/competition/ewc.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { archiveSeason } from "../../src/infra/persistence/historyArchive.js";
import { championOrgs } from "../../src/domain/history/honours.js";
import { playerTitles } from "../../src/domain/history/titles.js";
import { coachTitles } from "../../src/domain/history/coachTitles.js";
import { managerReputation } from "../../src/domain/clubs/reputation.js";
import { isOrg } from "../../src/domain/players/players.js";
import { EVENT_PRIZES } from "../../src/domain/rules/economy.js";
import { liveRun, liveView, playNext, skipStep, seasonFinished, finishTransferWindow, finishSeason, ensureSeason } from "../../src/app/liveSeason.js";
import { stakesOf } from "../../src/ui/season/ewcView.js";
import * as game from "../../src/app/career.js";
import { addPromotionStep, createSeasonRun, playNextStep, SEASON_STEPS, upgradeCalendar } from "../../src/domain/competition/season/seasonRunner.js";
import { ewcEntry } from "../../src/domain/competition/season/ewc.js";
import { placeRange } from "../../src/domain/competition/placeRange.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const EWC = SEASON_STEPS.findIndex((s) => s.kind === "ewc");
assert.deepEqual([SEASON_STEPS[EWC - 1].id, SEASON_STEPS[EWC + 1].id], ["major2", "lcq"], "entre le Major 2 et le LCQ");

// 1. Équipes : 14 par région aux points, le tenant du titre, et 8 équipes au LCQ pour la dernière place.
const run = createSeasonRun(state.teams, 1, null, null, "team-falcons");
while (run.stepIndex < EWC) playNextStep(run, state.teams);
const regionOf = Object.fromEntries(state.teams.map((t) => [t.id, t.region]));
const entry = ewcEntry(run, state.teams);
assert.ok(entry);
const invited = entry.invited.map((t) => t.id), lcq = entry.lcq.map((t) => t.id);
assert.deepEqual([invited.length, lcq.length, new Set([...invited, ...lcq]).size], [15, 8, 23]);
/** @type {Record<string, number>} */ const count = {};
for (const t of entry.invited) count[t.region] = (count[t.region] ?? 0) + 1;
for (const [region, n] of Object.entries({ EU: 3, NA: 3, MENA: 3, SAM: 2, OCE: 1, APAC: 1, SSA: 1 })) assert.ok(count[region] >= n, `${region} : au moins ${n}`);
assert.ok(invited.includes("team-falcons"));
// Un tenant mal classé garde sa place, et n'en prend pas une à sa région.
const last = state.teams.filter((t) => t.region === "EU").sort((a, b) => run.totals[a.id] - run.totals[b.id] || a.rating - b.rating)[0];
const held = ewcEntry({ ...run, ewcHolder: last.id }, state.teams);
assert.ok(held?.holder === last.id && held.invited.filter((t) => t.region === "EU").length === 4 && held.invited.length === 15);
// Tenant disparu, ou saison commencée sans lui : la meilleure équipe restante prend sa place.
for (const ewcHolder of [undefined, "gone"]) assert.equal(ewcEntry({ ...run, ewcHolder }, state.teams)?.invited.length, 15);
// Tenant repris par une nouvelle org ou par l'utilisateur : son équipe garde sa place sous son nouvel id.
for (const link of ["formerTeamId", "fromAmateur"]) {
  const taken = state.teams.map((t) => (t.id === last.id ? { ...t, id: "new-org", [link]: last.id } : t));
  assert.equal(ewcEntry({ ...run, ewcHolder: last.id }, taken)?.holder, "new-org", link);
}
// Trop peu d'équipes : pas de tournoi.
const few = state.teams.slice(0, 20);
assert.equal(ewcEntry(createSeasonRun(few), few), null);

// 2. Format : LCQ à 8, deux groupes de 8, tableau final avec petite finale. Ses points ne comptent nulle part.
const totals = structuredClone(run.totals), majorPoints = structuredClone(run.majorPoints);
playNextStep(run, state.teams);
const { ewc } = run;
assert.deepEqual([run.totals, run.majorPoints], [totals, majorPoints]);
assert.ok(ewc.ranking.length === 16 && new Set(ewc.ranking).size === 16);
assert.deepEqual([...ewc.ranking].sort(), [...ewc.field].sort());
assert.ok(invited.every((id) => ewc.field.includes(id)) && ewc.field.filter((/** @type {string} */ id) => lcq.includes(id)).length === 1);
assert.deepEqual([ewc.stage.lcq.matches.length, ewc.stage.groups.length, ewc.stage.playoffs.matches.length], [7, 2, 8]);
for (const g of ewc.stage.groups) assert.equal(g.standings.length, 8);
const match = (/** @type {string} */ id) => ewc.stage.playoffs.matches.find((/** @type {any} */ m) => m.id === id);
assert.deepEqual(ewc.ranking.slice(0, 4), [match("final").winnerId, match("final").loserId, match("third").winnerId, match("third").loserId]);
const groupOf = (/** @type {string} */ id) => ewc.stage.groups.findIndex((/** @type {any} */ g) => g.standings.some((/** @type {any} */ r) => r.id === id));
for (const id of ["qf1", "qf2", "qf3", "qf4"]) assert.notEqual(groupOf(match(id).teamA), groupOf(match(id).teamB), "un quart oppose les deux groupes");
assert.ok(ewc.stage.groups.every((/** @type {any} */ g) => regionOf[g.standings[0].id]));
assert.deepEqual([1, 3, 4, 7, 12, 13].map((n) => placeRange("ewc", n)), [[1, 1], [3, 3], [4, 4], [5, 8], [9, 12], [13, 16]]);

// 3. Partie en cours : l'EWC se joue si le LCQ n'a pas commencé, sinon elle attend. L'étape suivante reste la même, quelle que soit la version.
const V3 = ["open1", "kickoff", "open2", "open3", "major1", "window", "open4", "open5", "open6", "major2", "lcq", "challengers", "worlds", null];
const V2 = V3.filter((x) => x !== "challengers");
for (const [calendar, steps] of /** @type {const} */ ([[3, V3], [2, V2]])) {
  steps.forEach((id, stepIndex) => {
    const saved = /** @type {any} */ ({ run: { ...createSeasonRun(state.teams), calendar, stepIndex, ewc: undefined, promotion: undefined }, pending: { before: { stepIndex: stepIndex - 1 } } });
    // Comme careerStore.js. Worlds déjà joués : les barrages de la ligue sont sautés.
    const reopen = () => {
      upgradeCalendar(saved);
      addPromotionStep(saved);
    };
    reopen();
    const expected = id === "lcq" ? "ewc" : calendar === 2 && id === "worlds" ? "challengers" : id;
    assert.equal(SEASON_STEPS[saved.run.stepIndex]?.id ?? null, expected, `version ${calendar}, avant ${id}`);
    assert.equal(saved.pending.before.stepIndex, id ? saved.run.stepIndex - 1 : SEASON_STEPS.findIndex((s) => s.kind === "worlds"));
    const again = structuredClone(saved);
    reopen();
    assert.deepEqual(saved, again, "une seule fois");
  });
}

// 4. Gains : les vrais montants de 2026, 1 000 K$ en tout.
assert.deepEqual(EVENT_PRIZES.ewc, [400, 180, 100, 60, 35, 35, 35, 35, 20, 20, 20, 20, 10, 10, 10, 10]);

// 5. En direct, avec un club invité, un club du LCQ et un club absent : même saison jouée pas à pas.
function career(/** @type {string} */ userTeamId) {
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  state.career = /** @type {any} */ ({ season: 1, userTeamId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, 500])), worlds: {}, history: [], seenSeason: true, settings: { sacking: false }, retired: {}, prospects: [] });
  snapshotWorld(state.career);
  game.startCareer();
  const { market } = state.career;
  for (let i = 0; i < 8 && market.candidates.length; i++) game.signRecruit(market.candidates[0].id);
  finishTransferWindow();
  while (!liveRun() || liveRun().run.stepIndex < EWC) step();
}
function step() {
  playNext();
  skipStep();
  for (const o of state.career.market.offers.filter((/** @type {any} */ x) => x.status === "pending")) game.refuseTransfer(o.id);
  finishTransferWindow();
}
/** @type {Set<string>} */ const seen = new Set();
// Puis des clubs du ventre mou, puis toutes les orgs, jusqu'à en voir un au LCQ.
for (const id of new Set(["gentle-mates", "team-falcons", "pioneers", "fut-esports", "shopify-rebellion", "geekay-esports", "ninjas-in-pyjamas", "manchester-city-esports", "team-heretics", "m80", ...state.teams.filter(isOrg).map((t) => t.id)])) {
  if (["in", "lcq", "out"].every((x) => seen.has(x))) break;
  career(id);
  assert.equal(liveRun().run.ewcHolder, "team-falcons", "première saison : le vrai vainqueur de 2026");
  const body = () => state.teams.flatMap((t) => t.playerIds).map((p) => [state.players[p].injury, /** @type {any} */ (state.players[p]).fatigue]);
  const tired = structuredClone(body()), money = structuredClone(state.career.budgets), reputation = managerReputation().titles;
  playNext();
  const view = liveView(), inside = liveRun().run.ewc.field.includes(id), tried = liveRun().run.ewc.lcq.includes(id);
  seen.add(tried ? "lcq" : inside ? "in" : "out");
  assert.equal(view.kind, "ewc");
  assert.equal(view.series.length > 0, inside || tried, "le club y joue, ou la regarde");
  skipStep();
  const { ewc: played } = liveRun().run;
  assert.deepEqual(body(), tired, "ni fatigue ni blessure");
  assert.ok(played.prizePaid);
  const champion = played.ranking[0];
  if (isOrg(state.teams.find((t) => t.id === champion))) {
    assert.ok(Math.abs(state.career.budgets[champion] - money[champion] - 80) < 1e-6, "le club garde 20 % de 400 K$");
    assert.equal(playerTitles([], state.career.currentRun, { withReal: false }).find((x) => x.ewc)?.wins[0].team, champion, "titre des joueurs");
  }
  assert.equal(played.winnerName, state.teams.find((t) => t.id === champion)?.name, "son nom au moment du titre");
  if (played.coach) assert.equal(coachTitles(state.career, { withReal: false }).find((x) => x.id === played.coach)?.ewc, 1);
  const before = managerReputation().titles;
  assert.ok(before >= reputation);
  while (!seasonFinished()) step();
  finishSeason();
  assert.equal(state.career.history[0].ewc.ranking[0], champion, "gardée dans l'historique");
  const slim = archiveSeason(state.career.history[0]);
  assert.ok(slim.ewc.ranking[0] === champion && !slim.ewc.stage, "archivée sans ses matchs");
  // La saison suivante, son vainqueur est invité d'office.
  for (let i = 0; i < 8 && state.career.market.candidates.length; i++) game.signRecruit(state.career.market.candidates[0].id);
  assert.equal(ensureSeason().run.ewcHolder, champion);
}
assert.deepEqual([...seen].sort(), ["in", "lcq", "out"], "les trois cas ont été joués");

// 6. Palmarès : entre un Major et un Open, compté une fois dans le total.
const won = (/** @type {string} */ id) => ({ ranking: [id, "z"] });
const orgs = championOrgs([{ season: 1, splits: [{ opens: [won("o"), won("o")], major: won("m") }], ewc: won("e") }], (id) => id, String, null, false);
assert.deepEqual(orgs.map((o) => [o.org, o.total, o.ewc]), [["m", 1, 0], ["e", 1, 1], ["o", 2, 0]]);

// 7. Enjeu d'un match : la part du club au pire, 20 % du prix de la place assurée. Chaque match du tournoi en a un.
const club = state.teams.find((t) => t.id === "gentle-mates");
const worth = (/** @type {string} */ id) => stakesOf(id, club).map((x) => [Math.round(x.amount * 10) / 10, x.settled]);
assert.deepEqual(worth("sf1"), [[36, false], [12, false]], "finale assurée, ou match pour la 3e place");
assert.deepEqual(worth("final"), [[80, true], [36, true]]);
assert.deepEqual(worth("third"), [[20, true], [12, true]]);
assert.deepEqual(worth("qf2"), [[12, false], [7, true]]);
assert.deepEqual(worth("A-u1"), [[4, false], [2, false]]);
assert.deepEqual(worth("ef"), [[2, false], [0, false]]);
const all = [ewc.stage.lcq, ...ewc.stage.groups, ewc.stage.playoffs].flatMap((/** @type {any} */ x) => x.matches);
assert.ok(all.length === 35 && all.every((m) => stakesOf(m.id, club).length === 2));
console.log("OK : l'Esports World Cup se joue entre le Major 2 et le LCQ.");
