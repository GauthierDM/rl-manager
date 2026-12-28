// @ts-check
// Académie payée à une autre équipe par un club champion du monde (Gauthier, 27/12/2026 ; docs/design.md, section 24).
// Lancer : node tests/academy/fundedAcademies.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { applySeason, runSeason, startCareer } from "../../src/app/career.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { worldIssues } from "../../src/domain/career/worldCheck.js";
import { isOrg } from "../../src/domain/players/players.js";
import { takeJob } from "../../src/domain/clubs/managerJobs.js";
import { aiAcademiesOffseason, aiSignProspect } from "../../src/domain/academy/aiAcademies.js";
import {
  academyCost, academyPrices, aiAcademies, fundableClubs, fundAcademy, fundingCost, fundingState, handOverAcademy, isSmallTeam,
  paySponsors, rivalFor, sponsoredAcademies, sponsoringCost, stopSponsoring, yearlyCostFor,
} from "../../src/domain/academy/academy.js";
import { clubRevenue } from "../../src/domain/clubs/clubs.js";
import { budgetForecast } from "../../src/ui/market/marketExtras.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const RADOSIN = "radosin-corp", USER = "karmine-corp", RICH = "team-vitality";
const team = (/** @type {string} */ id) => /** @type {any} */ (state.teams.find((t) => t.id === id));
const world = () => /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: state.career.prospects, coachPool: state.career.coachPool, retired: {} });
const kid = (/** @type {string} */ id) => /** @type {any} */ ({ ...structuredClone(state.players["eu-radosin"]), id, name: id, age: 13, potential: 80, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
const offseason = () => aiAcademiesOffseason(world(), aiAcademies(), state.career.budgets, { season: state.career.season, userTeamId: state.career.userTeamId, revenueOf: () => 0, prices: academyPrices() }, () => 0.99);

/** Nouvelle carrière à la tête de Karmine Corp. */
function newCareer() {
  buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
  state.career = /** @type {any} */ ({
    season: 1, userTeamId: USER, budgets: Object.fromEntries(state.teams.map((t) => [t.id, /** @type {any} */ (t).budget])),
    worlds: {}, history: [], seenSeason: true, settings: { sacking: false }, prospects: [], retired: {},
  });
  snapshotWorld(state.career);
  startCareer();
  state.career.aiAcademies = {}; // les clubs riches ouvrent la leur dès le début : ce test part sans aucune
}
newCareer();
const career = state.career;
career.aiAcademies = {};
career.budgets[USER] = 5000;
career.budgets[RICH] = 5000;

// 1. Sans titre récent : rien. Champion : trois saisons, équipes sans org comprises.
assert.equal(fundingState().kind, "noTitle");
assert.deepEqual(fundableClubs(), []);
career.season = 5;
career.history = [{ season: 1, champion: USER }];
assert.equal(fundingState().kind, "noTitle", "titre trop ancien");
career.history = [{ season: 2, champion: USER }, { season: 3, champion: RICH }, { season: 4, champion: RICH }];
assert.deepEqual(fundingState(), { kind: "ready", until: 5 });
assert.ok(!isOrg(team(RADOSIN)) && fundableClubs().some((t) => t.id === RADOSIN), "Radosin Corp, sans org, peut être aidée");
assert.ok(fundableClubs().every((t) => t.region === "EU" && t.id !== USER));
career.budgets[RICH] = -1;
assert.ok(!fundableClubs().some((t) => t.id === RICH), "une org dans le rouge ne peut pas être aidée");
career.budgets[RICH] = 5000;

// 2. Radosin Corp : fondation à moitié prix, puis entretien et coach chaque saison, une seule fois.
const yearly = yearlyCostFor(team(RADOSIN));
const forecast = budgetForecast(undefined);
assert.deepEqual(fundAcademy(RADOSIN), {});
assert.equal(career.budgets[USER], 5000 - fundingCost());
assert.equal(aiAcademies()[RADOSIN].sponsor, USER);
assert.equal(fundingState().kind, "done");
assert.ok("error" in fundAcademy(RICH), "une seule par saison");
assert.equal(sponsoringCost(), yearly, "le prix annoncé est celui qui est payé");
assert.equal(budgetForecast(undefined), forecast - fundingCost() - yearly, "compté dans la prévision de budget");
aiSignProspect(world(), aiAcademies()[RADOSIN], kid("k1"), 15, 5);
assert.equal(rivalFor(kid("k2")), null, "une équipe sans org ne surenchérit pas");
const before = { user: career.budgets[USER], poor: career.budgets[RADOSIN] };
const due = sponsoringCost();
paySponsors();
offseason();
assert.equal(career.budgets[USER], before.user - due, "entretien et coach payés une fois");
assert.equal(career.budgets[RADOSIN], before.poor, "l'équipe sans org ne paie rien");
assert.ok(aiAcademies()[RADOSIN], "son académie ne ferme pas faute d'org");
assert.ok(aiAcademies()[RADOSIN].players.every((p) => p.contract.salary === 0), "jeunes sans salaire");

// 3. Org riche : elle paie tout elle-même après la fondation.
career.season = 6;
career.history.push({ season: 5, champion: USER });
assert.ok(!isSmallTeam(team(RICH)) && yearlyCostFor(team(RICH)) === 0);
delete aiAcademies()[RICH]; // riche, elle en avait ouvert une seule à l'intersaison
assert.deepEqual(fundAcademy(RICH), {});
assert.equal(aiAcademies()[RICH].sponsor, undefined);
const rich = career.budgets[RICH];
paySponsors();
assert.equal(career.budgets[RICH], rich);
offseason();
assert.ok(career.budgets[RICH] < rich, "org riche inchangée");

// 4. Petite org : elle ne garde que les salaires de ses jeunes.
career.season = 7;
const small = fundableClubs().find((t) => isOrg(t) && isSmallTeam(t));
assert.ok(small);
assert.deepEqual(fundAcademy(small.id), {});
aiSignProspect(world(), aiAcademies()[small.id], kid("k3"), 15, 7);
const wages = aiAcademies()[small.id].players.reduce((s, p) => s + p.contract.salary, 0);
const cash = career.budgets[small.id];
paySponsors();
offseason();
assert.equal(career.budgets[small.id], cash - wages);
assert.equal(sponsoredAcademies().length, 2);

// 5. Une nouvelle structure reprend Radosin Corp : l'académie suit et n'est plus à la charge de l'utilisateur.
const saved = structuredClone(career.aiAcademies);
handOverAcademy(RADOSIN, "new-org-eu");
assert.ok(!aiAcademies()[RADOSIN] && aiAcademies()["new-org-eu"].sponsor === undefined);
career.aiAcademies = saved;

// 6. Changement de club : l'ancien continue de payer. À la tête d'une équipe aidée, l'utilisateur paie son académie lui-même.
career.season = 8;
career.jobOffers = [small.id];
assert.equal(takeJob(career, world(), small.id), null);
assert.equal(career.academy.sponsor, undefined);
assert.equal(sponsoringCost(), 0);
assert.equal(sponsoredAcademies(USER).length, 1, "l'ancien club reste parrain de Radosin Corp");
const former = career.budgets[USER];
paySponsors();
assert.ok(career.budgets[USER] < former && academyCost() > 0);
career.jobOffers = [USER];
assert.equal(takeJob(career, world(), USER), null);
assert.equal(sponsoredAcademies().length, 1);

// 7. Arrêt : immédiat, puis l'académie d'une équipe sans org ferme à l'intersaison. Même chose si le parrain est dans le rouge.
assert.ok("error" in stopSponsoring(RICH));
assert.deepEqual(stopSponsoring(RADOSIN), {});
assert.equal(sponsoringCost(), 0);
offseason();
assert.equal(aiAcademies()[RADOSIN], undefined);
assert.deepEqual(fundAcademy(RADOSIN), {});
career.budgets[USER] = -1;
offseason();
assert.equal(aiAcademies()[RADOSIN], undefined, "parrain dans le rouge");

// 8. Plusieurs saisons complètes : comptes justes, carrière cohérente, annonce après un titre.
newCareer();
let seasonsPaid = 0;
for (let n = 0; n < 6; n++) {
  const c = state.career;
  if (!isOrg(team(USER))) break;
  c.budgets[USER] = Math.max(c.budgets[USER], 6000);
  if (fundingState().kind === "ready") {
    const poor = fundableClubs().find((t) => !isOrg(t));
    if (poor) assert.deepEqual(fundAcademy(poor.id), {});
  }
  c.market = null; // le mercato de l'utilisateur n'est pas testé ici
  const paid = sponsoringCost() + academyCost();
  const result = runSeason(c.season);
  result.worlds.ranking = [USER, ...result.worlds.ranking.filter((/** @type {string} */ id) => id !== USER)];
  applySeason(result);
  if (paid) seasonsPaid++;
  assert.equal(Math.abs(c.office.accounts.at(-1).lines.academy ?? 0), Math.round(paid), "ligne « Académie » des comptes");
  if (isOrg(team(USER))) assert.equal(c.history.at(-1).clubEvents.filter((/** @type {any} */ e) => e.kind === "academyFunding").length, 1, "annoncé une fois");
  for (const [id, a] of Object.entries(aiAcademies())) {
    assert.ok(team(id), `académie sans équipe : ${id}`);
    if (!isOrg(team(id))) assert.ok(a.sponsor && a.players.every((p) => !p.contract.salary), `équipe sans org : ${id}`);
  }
  assert.deepEqual(worldIssues(/** @type {any} */ ({ ...state, career: c })), []);
}
assert.ok(seasonsPaid >= 2 && clubRevenue(team(USER)) >= 0);
console.log(`OK : académies payées à d'autres équipes (${seasonsPaid} saisons complètes).`);
