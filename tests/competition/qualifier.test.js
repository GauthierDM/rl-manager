// @ts-check
// Qualifs ouvertes des Opens (Gauthier 04/12/2026) : 16 pros et des amateurs par région, double élimination
// jusqu'à 32 (ou 24 et 8 exemptées), phase suisse jusqu'à 16, puis l'Open. Une équipe amateur qui marque assez va au Major et aux Worlds.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state, teamById } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { OpenQualifier } from "../../src/domain/competition/tournament/engine.js";
import { seedOrder } from "../../src/domain/competition/tournament/formats/qualifier.js";
import { simulateLcq, simulateOpen } from "../../src/domain/competition/season/tournaments.js";
import { simulateSeason } from "../../src/domain/competition/season/simulateSeason.js";
import { createSeasonRun, playNextStep, SEASON_STEPS, seasonResult, upgradeCalendar } from "../../src/domain/competition/season/seasonRunner.js";
import { kickoffTeam, lcqRegions, majorRace, qualifyForMajor, worldsRace } from "../../src/domain/competition/season/qualification.js";
import { computeRegionReview } from "../../src/domain/competition/season/regionReview.js";
import { makeSeriesResolver } from "../../src/domain/competition/season/series.js";
import { amateurIds, amateurTeam, amateurPlayer, amateursOf, drawAmateurRatings, isAmateurId } from "../../src/domain/competition/season/amateurs.js";
import { AMATEURS } from "../../src/domain/competition/season/config.js";

/** Fausse série : pile ou face par manche. */
const playSeries = (/** @type {string} */ a, /** @type {string} */ b, /** @type {number} */ bestOf) => {
  const need = Math.ceil(bestOf / 2);
  let wa = 0;
  let wb = 0;
  while (wa < need && wb < need) Math.random() < 0.5 ? wa++ : wb++;
  return { winnerId: wa === need ? a : b, scoreA: wa, scoreB: wb };
};

// 1. Tableau : 1 contre 64, les seeds 1 et 2 dans deux moitiés opposées.
const order = seedOrder(64);
assert.deepEqual(order.slice(0, 2), [1, 64]);
assert.equal(new Set(order).size, 64);
assert.ok(order.indexOf(2) >= 32, "seed 2 dans l'autre moitié");

// 2. 80 matchs de double élimination, 32 en phase suisse, 16 qualifiés, 48 éliminés, chacun une seule fois.
const t64 = Array.from({ length: 64 }, (_, i) => `T${i + 1}`);
for (let k = 0; k < 100; k++) {
  const q = new OpenQualifier("Open", t64).play(playSeries);
  assert.equal(q.bracket.matches.length, 80);
  assert.deepEqual(q.swiss.map((s) => s.teamIds.length), [16, 16], "2 groupes suisses de 16");
  assert.equal(q.qualified.length, 16);
  assert.equal(new Set([...q.qualified, ...q.eliminated]).size, 64, "chaque équipe a une place");
  // Personne n'est éliminé du tableau avant sa 2e défaite.
  const losses = {};
  for (const m of q.bracket.matches) losses[/** @type {string} */ (m.loserId)] = (losses[/** @type {string} */ (m.loserId)] ?? 0) + 1;
  for (const id of q.eliminated.slice(16)) assert.equal(losses[id], 2, `${id} sorti après 2 défaites`);
  // Lower tour 2 : jamais la revanche d'un match du tour 1.
  for (let i = 1; i <= 16; i++) {
    const m = q.bracket.get(`l2-${i}`);
    const met = q.bracket.matches.some((x) => x.round === 1 && [x.teamA, x.teamB].includes(m.teamA) && [x.teamA, x.teamB].includes(m.teamB));
    assert.ok(!met, "pas de revanche au Lower tour 2");
  }
}

// Opens 2, 3, 5 et 6 : 72 équipes, les 8 premières commencent en phase suisse, un tour de Lower de plus.
const t72 = Array.from({ length: 72 }, (_, i) => `T${i + 1}`);
for (let k = 0; k < 50; k++) {
  const q = new OpenQualifier("Open", t72).play(playSeries);
  assert.equal(q.bracket.matches.length, 88);
  const seen = new Set(q.bracket.matches.flatMap((m) => [m.teamA, m.teamB]));
  assert.ok(t72.slice(0, 8).every((id) => !seen.has(id)) && seen.size === 64, "8 têtes de série exemptées");
  assert.deepEqual(q.swiss.map((s) => s.teamIds.filter((id) => t72.indexOf(id) < 8).length), [4, 4], "4 par groupe suisse");
  assert.equal(new Set([...q.qualified, ...q.eliminated]).size, 72, "chaque équipe a une place");
}

// 3. Équipes amateurs : toujours les mêmes noms et joueurs, notes sous la 16e équipe de la région.
const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const ids = amateurIds("EU");
assert.equal(ids.length, AMATEURS.perRegion);
assert.equal(new Set(ids.map((id) => amateurTeam(id)?.name)).size, ids.length, "noms différents dans une région");
assert.equal(amateurTeam(ids[0]), amateurTeam(ids[0]), "même équipe à chaque appel");
assert.equal(teamById(ids[0])?.name, amateurTeam(ids[0])?.name, "teamById trouve les équipes amateurs");
assert.ok(amateurPlayer(`${ids[0]}-1`)?.name, "joueurs amateurs nommés");
assert.equal(amateurTeam(`${ids[0]}-1`), null, "un id de joueur n'est pas une équipe");
const ratings = drawAmateurRatings(state.teams, ["EU"]);
const floor = state.teams.filter((t) => t.region === "EU").map((t) => t.rating).sort((a, b) => b - a)[AMATEURS.prosPerRegion - 1];
ids.forEach((id, i) => {
  const gap = i < AMATEURS.semiPro ? AMATEURS.semiProGap : AMATEURS.weakGap;
  assert.ok(ratings[id] <= floor - gap.min + 0.05 && ratings[id] >= floor - gap.max - 0.05, `${id} : ${ratings[id]} sous ${floor}`);
});

// 4. Open à 64 : 16 à l'Open, points pour eux seuls, détail des qualifs seulement si demandé.
const pros = state.teams.filter((t) => t.region === "EU");
const field = [...pros, ...amateursOf("EU", ratings)].slice(0, 64).sort((a, b) => b.rating - a.rating);
const byId = Object.fromEntries(field.map((t) => [t.id, t]));
const open = simulateOpen(field, makeSeriesResolver(byId, 0), "Open 1 (EU)");
assert.equal(open.ranking.length, 16);
assert.deepEqual(new Set(open.ranking), new Set(open.qualifier?.qualified));
assert.equal(open.qualifier?.bracket?.length, 80, "détail du tableau");
const light = simulateOpen(field, makeSeriesResolver(byId, 0), "Open 1 (EU)", { detail: false });
assert.equal(light.qualifier?.bracket, undefined, "autre région : pas de détail");

const lcq = simulateLcq("EU", field, makeSeriesResolver(byId, 0), "LCQ EU");
assert.ok(lcq.qualifier?.size === 64 && lcq.groups.length === 2 && lcq.winnerId === lcq.ranking[0], "LCQ : format complet, le vainqueur va aux Worlds");

// 5. Saison complète : Opens à 64 ou 72 ; les classements enregistrés ne contiennent que les pros.
const result = simulateSeason(state.teams);
for (const split of result.splits) {
  for (const o of split.opens) assert.equal(o.qualifier?.size, /Open [14] /.test(o.name) ? 64 : 72, `${o.name} : nombre d'équipes`);
  assert.ok(Object.keys(split.splitPoints).every((id) => !isAmateurId(id)), "splitPoints : les pros seulement");
  assert.equal(new Set(split.major.field).size, 16);
}

// Kick-Off : EU contre NA, un slot de plus pour la région gagnante, son équipe au Major 1.
const ko = result.kickoff;
assert.deepEqual(ko.matches.map((/** @type {any} */ m) => m.bestOf), [5, 5, 5, 5, 7, 7, 7]);
assert.equal(new Set(ko.ranking).size, 8);
assert.equal(Object.values(result.slots).reduce((a, b) => a + b, 0), 16, "16 places au Major");
assert.equal(result.slots[ko.region], 5);
assert.ok(result.splits[0].major.field.includes(ko.teamId), "le vainqueur va au Major 1");
assert.equal(result.worlds.bonusRegion, ko.region, "et sa région a la place bonus aux Worlds");
const early = { run: { ...createSeasonRun(state.teams), calendar: undefined, slots: { EU: 5, NA: 4 }, stepIndex: 1 } };
upgradeCalendar(early);
assert.deepEqual([early.run.stepIndex, early.run.slots.EU], [1, 4], "Open 1 joué : le Kick-Off suit");
const late = { run: { ...createSeasonRun(state.teams), calendar: undefined, slots: { EU: 5, NA: 4 }, stepIndex: 6 }, pending: { before: { stepIndex: 5 } } };
upgradeCalendar(late);
upgradeCalendar(late);
assert.deepEqual([late.run.stepIndex, late.pending.before.stepIndex, late.run.slots.EU], [7, 6, 5], "saison avancée : décalée une seule fois");
assert.equal(result.worlds.lcq.length, 4, "4 LCQ");
assert.equal(new Set(result.worlds.field).size, 20);
assert.ok(result.slotSeeds?.EU1, "têtes de série gardées pour la saison suivante");

// 6. Équipe amateur au Major (Gauthier, 28/12/2026 : « Case » a 6 points et n'est pas dans le classement).
const CASE = "am-eu-02";
const run = createSeasonRun(state.teams);
run.amateurs = { [CASE]: 200 }; // imbattable : elle gagne tout, Kick-Off compris
while (run.stepIndex < 4) playNextStep(run, state.teams);
const race = majorRace(run, run.splits[0], state.teams);
assert.equal(race.points[CASE], 45, "ses points des 3 Opens sont dans la course");
assert.equal(race.teams.find((t) => t.id === CASE)?.rating, 200, "avec sa note de la saison");
assert.equal(kickoffTeam({ ...run, kickoff: { ...run.kickoff, teamId: null } }, 1, "EU"), CASE, "Kick-Off gagné avant la correction : sa place aussi");
assert.ok(!majorRace(run, run.splits[0], [...state.teams, { id: "amc-eu-02", fromAmateur: CASE }]).teams.some((t) => t.id === CASE), "reprise par l'utilisateur : pas deux fois");
while (run.stepIndex < SEASON_STEPS.length) playNextStep(run, state.teams);
const cased = seasonResult(run);
for (const split of cased.splits) {
  assert.equal(split.major.field.length, 16);
  assert.equal(split.major.ranking[0], CASE, "elle joue et gagne le Major");
  assert.ok(!(CASE in split.splitPoints));
}
assert.ok(Object.values(cased.totals).every(Number.isFinite), "aucun total cassé");
assert.equal(cased.majorPoints[CASE], 66);
assert.equal(worldsRace(cased, state.teams).points[CASE], 45 + 54 + 66, "ses 6 Opens et ses 2 Majors comptent pour les Worlds");
assert.equal(cased.worlds.qualifiedVia[CASE], "direct", "qualifiée aux points");
assert.equal(cased.worlds.ranking[0], CASE, "elle joue et gagne les Worlds");
assert.equal(new Set(cased.worlds.field).size, 20);
assert.ok(cased.worlds.lcq.every((/** @type {any} */ l) => !l.ranking.includes(CASE) && !l.qualifier.eliminated.includes(CASE)), "déjà qualifiée : pas de LCQ");
assert.equal(lcqRegions({ [CASE]: 66 }, { NA: [], EU: [] })[0], "EU", "ses points de Major comptent pour sa région");
const review = computeRegionReview({ history: [{ majorPoints: { [CASE]: 66 }, worlds: { ranking: [CASE] } }], current: { major: { EU: 4, NA: 4 }, worlds: { EU: 4, NA: 4 } }, regionOfTeam: {} });
assert.deepEqual(review.after.major, { EU: 7, NA: 1 }, "et pour le bilan des régions");

// Au bord de la qualification : à égalité avec un pro, elle joue le barrage comme lui.
const edge = { totals: { a: 9, b: 5 }, splits: [{ splitPoints: { a: 9, b: 5 }, opens: [{ points: { [CASE]: 5 } }], major: /** @type {any} */ (null) }] };
const duo = [{ id: "a", region: "EU", rating: 90 }, { id: "b", region: "EU", rating: 80 }];
const tieRace = majorRace(edge, edge.splits[0], duo);
qualifyForMajor({ EU: tieRace.teams }, tieRace.points, { EU: 2 }, edge.totals, () => null, (/** @type {string} */ _r, /** @type {any[]} */ tied) => {
  assert.deepEqual(tied.map((t) => t.id).sort(), [CASE, "b"]);
  return [CASE];
});
edge.splits[0].major = { field: ["a", "b"] };
assert.deepEqual(majorRace(edge, edge.splits[0], duo).teams, duo, "Major joué avant la règle : il reste comme il s'est joué");

// Par le LCQ : faible toute la saison, imbattable ensuite. La région reste celle d'un pro aux Worlds.
const outsider = createSeasonRun(state.teams);
while (SEASON_STEPS[outsider.stepIndex].id !== "lcq") playNextStep(outsider, state.teams);
const host = lcqRegions(outsider.majorPoints, Object.fromEntries(outsider.regions.map((r) => [r, state.teams.filter((t) => t.region === r)])))[0];
const LATE = `am-${host.toLowerCase()}-20`;
outsider.amateurs[LATE] = 200;
playNextStep(outsider, state.teams);
assert.ok(outsider.worldsPrep.lcqWinners.includes(LATE), "un amateur qui gagne son LCQ va aux Worlds");
playNextStep(outsider, state.teams); // Utopia Cup
playNextStep(outsider, state.teams);
assert.equal(outsider.worlds.qualifiedVia[LATE], "play_in");

// LCQ joué avant la règle : le classement et les qualifiés restent ceux des pros.
assert.deepEqual(worldsRace({ ...cased, worlds: { ...cased.worlds, openToAmateurs: undefined } }, state.teams).teams, state.teams);

console.log("qualifier OK");
