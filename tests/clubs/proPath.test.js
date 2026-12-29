// @ts-check
// Repartir avec une petite équipe et chemin du passage pro (Gauthier, 28/12/2026 ; docs/design.md, section 16).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { startCareer } from "../../src/app/career.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { isOrg } from "../../src/domain/players/players.js";
import { drawRestartOffers, restartOffers, takeJob, worldTitlesHere } from "../../src/domain/clubs/managerJobs.js";
import { isRankedTeam } from "../../src/domain/clubs/myTeam.js";
import { formerClub, localSponsor, pathOf, proPath, trackProPath } from "../../src/domain/clubs/proPath.js";
import { PRO_PATH } from "../../src/domain/rules/economy.js";
import { OFFICE } from "../../src/domain/rules/officeRules.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const club = /** @type {any} */ (state.teams.find((t) => t.region === "EU" && isOrg(t)));
state.career = /** @type {any} */ ({
  season: 1, userTeamId: club.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {}, manager: "Gotye",
});
startCareer();
const career = /** @type {any} */ (state.career);
const world = () => /** @type {any} */ ({ teams: state.teams, players: state.players, prospects: career.prospects, coachPool: career.coachPool ?? [], retired: career.retired ?? {} });
const R = OFFICE.restart;

// 1. Personne n'écrit avant 5 titres mondiaux avec le même club, puis toutes les 3 saisons.
const titles = (/** @type {number} */ n, user = club.id) => Array.from({ length: n }, (_, i) => ({ season: -i, champion: club.id, userTeamId: user }));
career.season = 6;
career.history = titles(R.titles - 1);
assert.deepEqual(drawRestartOffers(career, world()), []);
career.history = [...titles(R.titles - 1), ...titles(3, "other")];
assert.equal(worldTitlesHere(career), R.titles - 1, "les titres du club avant l'arrivée du manager ne comptent pas");
career.history = titles(R.titles);
for (let i = 0; i < 30; i++) {
  const offers = drawRestartOffers(career, world()).map((id) => /** @type {any} */ (state.teams.find((t) => t.id === id)));
  assert.equal(offers.length, R.home + R.away);
  assert.equal(new Set(offers).size, offers.length, "aucune équipe deux fois");
  assert.equal(offers.filter((t) => t.region === "EU").length, R.home);
  assert.equal(new Set(offers.map((t) => t.region)).size, 1 + R.away, "des régions différentes");
  assert.equal(offers.filter(isOrg).length, R.struggling, "une seule org, les autres n'en ont pas");
}
career.restart = { season: 4, teamIds: [] };
assert.deepEqual(drawRestartOffers(career, world()), [], "2 saisons après : trop tôt");
career.restart.season = career.season - R.every;
assert.ok(drawRestartOffers(career, world()).length);

// 2. Partir : l'équipe reste sans org, l'ancien club passe à l'IA et devient l'équipe à battre.
career.restart = { season: career.season, teamIds: drawRestartOffers(career, world()) };
const team = /** @type {any} */ (state.teams.find((t) => career.restart.teamIds.includes(t.id) && !isOrg(t)));
career.market = { ...career.market, window: "preWorlds" };
assert.deepEqual(restartOffers(career), [], "la saison a commencé : plus de messages");
assert.ok(takeJob(career, world(), team.id)?.error);
career.market.window = "postWorlds";
assert.equal(takeJob(career, world(), team.id), null);
assert.equal(career.userTeamId, team.id);
assert.ok(!isOrg(team) && isRankedTeam(team.id), "pas une org avant le passage pro");
assert.equal(formerClub(career), club.id);
assert.ok(isOrg(club) && club.playerIds.length >= 3, "l'ancien club continue");

// 3. Amateur : 2 Opens dans la même saison, plus 2 objectifs au choix.
const cashNeeded = 144;
const track = (/** @type {any} */ step = {}) => trackProPath(career, team, world(), { cashNeeded, ...step });
const now = () => proPath(career, team, world(), cashNeeded);
const open = (/** @type {number} */ place) => ({ ranking: Array.from({ length: 16 }, (_, i) => (i === place - 1 ? team.id : `x${i}`)) });
const season = (/** @type {number[]} */ places, /** @type {any} */ more = {}) => ({ season: career.season, userTeamId: team.id, totals: { [team.id]: 5 }, splits: [{ opens: places.map(open) }], ...more });
const past = career.history;
career.myTeam.season = career.season;
career.budgets[team.id] = PRO_PATH.savings;
career.history = [...past, season([12])];
const trio = team.playerIds.slice(0, 3);
track({ lineup: trio });
assert.equal(pathOf(career).stage, "amateur", "un seul Open joué");
assert.equal(localSponsor(career), 0);
career.history = [...past, season([12, 16])];
career.budgets[team.id] = 0;
track({ lineup: [...trio].reverse() });
assert.ok(now().stages[0].choices.find((g) => g.id === "savings")?.done, "un objectif atteint le reste, même l'argent dépensé");
assert.equal(pathOf(career).stage, "amateur", "le trio se juge en fin de saison");
track({ ended: true });
assert.equal(pathOf(career).stage, "semiPro");
assert.equal(pathOf(career).done.sameTrio, career.season);
assert.equal(localSponsor(career), PRO_PATH.sponsor, "sponsor local");
assert.ok(career.inbox?.some((/** @type {any} */ m) => /semi-pro/.test(m.key ?? "")), "un message le dit");

// 4. Semi-pro : 3 Top 8 d'Open, la caisse, et 3 objectifs au choix. La caisse se juge au moment de passer.
career.history = [...past, season([12, 16, 8, 7, 3], { rivals: { [club.id]: { w: 1, l: 4 } } })];
team.playerIds.slice(0, 1).forEach((/** @type {string} */ id) => (pathOf(career).from[id] -= PRO_PATH.growth));
track();
assert.ok(now().stages[1].choices.filter((g) => g.done).length >= 3, "Top 4, ancien club battu, joueur qui progresse");
assert.ok(now().stages[1].choices.find((g) => g.id === "beatFormer")?.done);
assert.ok(!now().ready, "pas d'argent");
career.budgets[team.id] = cashNeeded;
assert.ok(now().ready);
career.budgets[team.id] = cashNeeded - 1;
assert.ok(!now().ready, "argent dépensé");

// 5. Un trio changé en cours de saison ne compte pas.
delete pathOf(career).done.sameTrio;
track({ lineup: [...trio.slice(0, 2), "other"] });
track({ ended: true });
assert.equal(pathOf(career).done.sameTrio, undefined);

console.log("proPath OK");
