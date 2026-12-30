// @ts-check
// Bureau du club : sponsors, installations, staff, stage, conseil, comptes, et changement de club.
// Lancer : node tests/clubs/clubOffice.test.js
import { CLUB_EVENTS } from "../../src/domain/rules/economy.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { restoreWorld, snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { OFFICE } from "../../src/domain/rules/officeRules.js";
import { startCareer, finishUserWindow, refuseTransfer, officeAction, acceptJob, declineJobs, mustHandleMarket, letGo, signRecruit } from "../../src/app/career.js";
import { playNext, skipStep, seasonFinished, finishSeason } from "../../src/app/liveSeason.js";
import { drawSponsorOffers, sponsorPrestige, officeOf, officeAfterEvent, officeBonus, boardFires, startingStaff, trainingEffects, closeAccounts } from "../../src/domain/clubs/clubOffice.js";
import { drawJobOffers } from "../../src/domain/clubs/managerJobs.js";
import { teamRating } from "../../src/domain/clubs/lineup.js";
import { isOrg } from "../../src/domain/players/players.js";
import { seededRng } from "../../src/shared/random.js";
import { managerReputation } from "../../src/domain/clubs/reputation.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const user = /** @type {any} */ (state.teams.find((t) => t.id === "team-vitality"));
state.career = /** @type {any} */ ({ season: 1, userTeamId: user.id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])), worlds: {}, history: [], seenSeason: true, prospects: [], retired: {} });
const career = state.career;
startCareer();
const office = officeOf(career);

// Sponsor, installation, staff : payés, et notés dans les comptes.
assert.equal(office.sponsorOffers.length, 3);
const before = career.budgets[user.id];
const safe = office.sponsorOffers.find((o) => o.kind === "safe");
assert.equal(officeAction("sponsor", safe?.id), null);
assert.equal(career.budgets[user.id], before + (safe?.fixed ?? 0));
assert.ok(officeAction("sponsor", safe?.id));
assert.equal(officeAction("facility", "training"), null);
assert.equal(office.facilities.training, 1);
// Un grand club a déjà son staff, sans rien payer à l'arrivée ; un petit club n'a personne.
assert.equal(office.staff.length, Object.keys(OFFICE.staff).length);
assert.equal(office.ledger.staff, undefined);
const starting = (/** @type {string} */ id) => startingStaff(/** @type {any} */ (state.teams.find((t) => t.id === id))).length;
assert.ok(starting("gentle-mates") === 4 && starting("karmine-corp") === 2 && starting("white-rabbit-gaming") === 0);
assert.equal(officeAction("staff", "psychologist"), null);
assert.equal(trainingEffects(career, "open1").moraleGain, 0);
assert.equal(officeAction("staff", "psychologist"), null);
assert.equal(trainingEffects(career, "open1").moraleGain, OFFICE.effects.psychologistMorale);
assert.ok(trainingEffects(career, "open1").gainFactor > 1);
assert.equal(officeAction("bootcamp", "major1"), null);
assert.ok(officeAction("bootcamp", "open1"));
career.currentRun = { pending: { stepId: "major1" } };
assert.equal(officeBonus(career, user.id, 2), OFFICE.bootcamp.rating);
assert.equal(officeBonus(career, "nrg", 2), 0);
delete career.currentRun;

// Résultats : supporters, confiance, prime de sponsor.
const fans = office.fans;
office.sponsor = { id: "x", name: "X", kind: "bold", fixed: 0, major: 10, title: 100, seasons: 1 };
officeAfterEvent(career, { kind: "major", place: 1, played: true });
assert.ok(office.fans > fans && office.confidence > OFFICE.board.start && office.bootcamp === null);
officeAfterEvent(career, { kind: "major", place: null, played: false }, { goal: "title" });
assert.ok(office.confidence < OFFICE.board.start + OFFICE.board.majorWon);

// Une saison entière : les comptes tombent juste.
const play = () => {
  finishUserWindow();
  while (!seasonFinished()) {
    playNext();
    skipStep();
    for (const o of career.market?.offers ?? []) refuseTransfer(o.id);
    finishUserWindow();
  }
  finishSeason();
};
// Sans vente de l'org au hasard : la suite a besoin d'un club qui en a toujours une.
CLUB_EVENTS.orgSold.chance = 0;
for (const o of career.market.offers) refuseTransfer(o.id);
play();
const account = officeOf(career).accounts.at(-1);
assert.ok(account);
assert.equal(account.start + Object.values(account.lines).reduce((a, b) => a + b, 0), account.end, "départ + lignes = fin");
assert.ok(account.lines.salaries < 0 && account.lines.structure > 0 && account.lines.merch > 0);
assert.equal(career.history[0].userTeamId, user.id);

// Changement de club : volontaire, puis forcé.
const world = () => /** @type {any} */ ({ players: state.players, teams: state.teams, prospects: career.prospects, retired: career.retired, coachPool: career.coachPool });
const offers = drawJobOffers(career, world(), 50, { rng: () => 0.1 });
assert.ok(offers.length > 0 && !offers.includes(user.id));
career.jobOffers = offers;
career.academy = { founded: 1, region: "EU", players: [], coach: null, left: [] };
const reputation = managerReputation().total;
assert.equal(acceptJob(offers[0]), null);
assert.equal(career.userTeamId, offers[0]);
assert.ok(career.aiAcademies[user.id], "l'académie reste à l'ancien club");
assert.equal(managerReputation().total, reputation, "la réputation suit le manager");
assert.equal(career.market.userTeamId, offers[0]);
for (const id of user.playerIds) assert.ok(state.players[id].contract.seasonsLeft > 0 && !state.players[id].contract.role);
assert.ok(user.playerIds.length >= 3);
assert.ok(acceptJob("nrg"), "seulement un club qui le propose");
const club = /** @type {any} */ (state.teams.find((t) => t.id === offers[0]));
officeOf(career).confidence = 5;
assert.ok(boardFires(career, club));
career.settings = { sacking: false };
assert.ok(!boardFires(career, club));
delete career.settings;
career.fired = { teamId: club.id, season: 1 };
career.jobOffers = drawJobOffers(career, world(), 0, { fired: true });
assert.equal(career.jobOffers.length, 3);
// Toujours 3 offres, même avec 0, 1 ou 2 clubs à sa portée : les plus modestes complètent. 24 tirages par cas.
const modest = state.teams.filter((t) => t.id !== club.id && isOrg(t) && !(/** @type {any} */ (t).withdrawn))
  .map((t) => ({ id: t.id, rating: teamRating(t, state.players) })).sort((a, b) => a.rating - b.rating);
for (const inReach of [0, 1, 2, 3, 8]) {
  // Réputation qui met la limite entre deux clubs voisins (la portée d'un manager remercié perd 4 points).
  const limit = inReach ? (modest[inReach - 1].rating + modest[inReach].rating) / 2 : modest[0].rating - 1;
  const rep = (limit + 4 - OFFICE.jobs.baseRating) / OFFICE.jobs.ratingPerReputation;
  for (let seed = 1; seed <= 24; seed++) {
    const drawn = drawJobOffers(career, world(), rep, { fired: true, rng: seededRng(seed) });
    const label = `${inReach} club(s) à portée, graine ${seed}`;
    assert.equal(new Set(drawn).size, 3, `3 offres différentes : ${label}`);
    assert.ok(!drawn.includes(club.id), `jamais le club qui l'a remercié : ${label}`);
    if (inReach >= 1 && inReach <= 3) assert.deepEqual(new Set(drawn), new Set(modest.slice(0, 3).map((x) => x.id)), `les plus modestes : ${label}`);
  }
}
assert.ok(mustHandleMarket() && declineJobs(), "remercié : il doit choisir");
assert.equal(acceptJob(career.jobOffers[1]), null);
assert.ok(!career.fired);

// Rechargement, puis une saison dans le nouveau club.
snapshotWorld(career);
const saved = JSON.parse(JSON.stringify(career));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
state.career = saved;
restoreWorld(saved);
assert.equal(state.career.userTeamId, career.userTeamId);
for (const o of saved.market.offers) refuseTransfer(o.id);
for (const r of [...(saved.market.renewals ?? [])]) if (r.status === "pending") letGo(r.playerId);
for (let i = 0; i < 4 && saved.market.candidates.length; i++) signRecruit(saved.market.candidates[0].id);
assert.ok(finishUserWindow());

// Sponsors et maillots suivent les revenus du moment (nouveau sponsor, nouvelle org riche), pas ceux du début de carrière.
const myClub = /** @type {any} */ (state.teams.find((t) => t.id === state.career.userTeamId));
const fixedOffer = () => {
  drawSponsorOffers(state.career, myClub, () => 0.5);
  return officeOf(state.career).sponsorOffers.find((o) => o.kind === "safe")?.fixed ?? 0;
};
state.career.clubs[myClub.id].revenueFactor = 1;
const base = fixedOffer();
state.career.clubs[myClub.id].revenueFactor = 2;
assert.ok(Math.abs(fixedOffer() - 2 * base) <= 1, "revenus doublés, sponsors doublés");

// Les offres suivent les titres récents et les stars, sans jamais plus que doubler.
const champion = /** @type {any} */ ({ id: "kc", playerIds: ["star", "mvp", "rookie"] });
const pastSeason = (/** @type {string} */ winner, /** @type {string} */ majorWinner) => ({ champion: winner, splits: [{ major: { ranking: [majorWinner] } }] });
const prestigeOf = (/** @type {any[]} */ history, extra = {}) => Math.round(sponsorPrestige({ history, ...extra }, champion) * 100);
assert.equal(prestigeOf([]), 0, "ni titre ni star");
assert.equal(prestigeOf([pastSeason("kc", "kc")]), 65, "Worlds et Major de la saison dernière");
assert.equal(prestigeOf([pastSeason("kc", "kc"), ...Array(3).fill(pastSeason("x", "x"))]), 50, "le Major est trop vieux, pas les Worlds");
assert.equal(prestigeOf([pastSeason("kc", "kc"), ...Array(4).fill(pastSeason("x", "x"))]), 0, "titres trop vieux");
assert.equal(prestigeOf([], { titles: { star: { worlds: 2, majors: 0 }, rookie: { worlds: 0, majors: 1 } }, awards: { mvp: { seasonMvp: 1 } } }), 20, "deux stars");
assert.equal(prestigeOf(Array(4).fill(pastSeason("kc", "kc"))), 100, "doublé au maximum");
const plain = fixedOffer();
state.career.titles = { ...state.career.titles, [myClub.playerIds[0]]: { worlds: 1, majors: 0 } };
assert.ok(fixedOffer() > plain, "une star championne du monde fait monter l'offre");

// Comptes d'un club repris sans point de départ.
const bare = /** @type {any} */ ({ season: 3, userTeamId: "a", budgets: { a: 100 } });
closeAccounts(bare, { structure: 50, salaries: -30 });
assert.deepEqual(bare.office.accounts[0], { season: 3, start: 80, end: 100, lines: { structure: 50, salaries: -30 } });
console.log("OK : bureau du club.");
