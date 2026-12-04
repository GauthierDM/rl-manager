// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/test.js
// Simule plusieurs saisons complètes et vérifie les règles joueurs (docs/design.md, section 1).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../src/app/state.js";
import { buildBaseData } from "../src/infra/persistence/loader.js";
import { ovrOf, shiftOvr, setReactivityForAge, ensureReactivity, statsForOvr } from "../src/domain/players/players.js";
import { snapshotWorld } from "../src/infra/persistence/careerStore.js";
import { ROSTER, POSITIONS } from "../src/domain/rules/playerRules.js";
import { lineupIds, rosterTarget, teamRating, squadOf, rewardedIds } from "../src/domain/clubs/lineup.js";

// Effectif maximal d'une équipe IA : 3 + 1 (le coach peut aussi tenir le rôle de remplaçant), sa réserve (LOANS.aiReserveMax) et un joueur prêté.
// L'équipe de l'utilisateur n'a pas de limite (réserve illimitée) ; 3 joueurs lui suffisent, sans coach ni remplaçant (Gauthier 04/12/2026).
const ownCount = (/** @type {any} */ t) => t.playerIds.filter((/** @type {string} */ id) => !(/** @type {any} */ (state.players[id] ?? {})).loan).length;
const rosterOk = (/** @type {any} */ t, /** @type {string | null} */ userTeamId = null) =>
  t.playerIds.length >= (t.id === userTeamId ? ROSTER.starters : rosterTarget(t)) && (t.id === userTeamId || (ownCount(t) <= ROSTER.size + (t.org === false ? 0 : LOANS.aiReserveMax) && t.playerIds.length - ownCount(t) <= LOANS.maxPerHost));
import { runSeason, applySeason } from "../src/app/career.js";
import { retirementChance } from "../src/domain/players/retirementChance.js";
import { drawNormalPotential, drawCrackPotential } from "../src/domain/players/regens.js";
import { resultsDelta, progressPlayer } from "../src/domain/players/progression.js";
import { coachModifier } from "../src/domain/clubs/coachInfluence.js";
import {
  openTransferWindow, acceptOffer, refuseOffer, signCandidate, marketIsBlocking, placeBid, acceptCounter, releasePlayer,
  askingPrice, searchTargets, offerContract, contractDemand, releaseCost, releaseCoach,
  offerRenewal, letContractExpire, renewalDemand, pitchProject, pitchChance, hireCoach, bidBlocker, setSquadRole, loanOut, loanHosts, wouldStart,
} from "../src/domain/market/transfers.js";
import { positionOf, positionModifier, positionMalus } from "../src/domain/players/positions.js";
import { progressCoach, coachFromRetired, coachingCareerChance } from "../src/domain/clubs/coaches.js";
import { coachingOf } from "../src/domain/clubs/coachInfluence.js";
import { salaryFor } from "../src/domain/players/players.js";
import { hireMissingCoaches, freeCoach, dedupeCoaches, createCoach, takenCoachKeys } from "../src/domain/clubs/coaches.js";
import { mustHandleMarket, refuseTransfer, acceptTransfer, letGo, signRecruit, progressDuringSeason, renewContract, eventPrize } from "../src/app/career.js";
import { startingTreasury, structureRevenue } from "../src/domain/players/players.js";
import { ORG_PRIZE_SHARE, PRIZE_SHARES, NEW_ORGS, CLUB_EVENTS, LOANS } from "../src/domain/rules/economy.js";
import { runAiMarket, isSmallTeam, windowIndex } from "../src/domain/market/aiMarket.js";
import { traitOf, markFirstClub, isHomeClub } from "../src/domain/players/personality.js";
import { goalFor, goalMet, evaluateGoals } from "../src/domain/clubs/objectives.js";
import { PERSONALITY, CONTRACT_TALKS } from "../src/domain/rules/playerRules.js";
import { SEASON_GOALS, DYNAMIC_GOALS } from "../src/domain/rules/economy.js";
import { styleKeyOf, fitsProject, recruitValue, recruitNeed, weakLinks } from "../src/domain/market/recruiting.js";
import { initialStyle, clubOf } from "../src/domain/clubs/clubs.js";
import { rollClubEvents, rollNewOrgs } from "../src/domain/economy/clubEvents.js";
import { reallocateSlots } from "../src/domain/competition/season/slots.js";
import { computeAwards, worldsStats } from "../src/domain/players/awards.js";
import { advanceInjuries, healAll, isInjured, advanceIllnesses, isIll } from "../src/domain/players/injuries.js";
import { deathShare, deathChance, rollDeaths } from "../src/domain/players/mortality.js";
import { coachRetirementChance } from "../src/domain/clubs/coaches.js";
import { rollCeoDeaths, returnWithdrawnOrgs } from "../src/domain/economy/clubEvents.js";
import { salaryShare, payrollOf, runAiLoans, returnAllLoans } from "../src/domain/market/loans.js";
import { INJURY } from "../src/domain/rules/playerRules.js";
import { Group4, drawGroups, serpentineGroups } from "../src/domain/competition/tournament/engine.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));

// Gains réels d'avant la carrière (careers.json, $ → milliers) : joueurs et coachs.
{
  buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
  assert.equal(state.players["eu-m0nkeym00n"].careerEarnings, 1050, "gains réels de M0nkey M00n");
  assert.equal(state.players["eu-coach-ferra"].careerEarnings, 157, "gains réels d'un coach ex-pro");
  assert.equal(state.players["eu-bibbaba"].careerEarnings, 0, "hors top 500 Liquipedia : 0");
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
}

// Tirages de potentiel.
const normal = Array.from({ length: 20000 }, () => drawNormalPotential(Math.random));
const crack = Array.from({ length: 20000 }, () => drawCrackPotential(Math.random));
const share = (/** @type {number[]} */ xs, /** @type {(x: number) => boolean} */ f) => xs.filter(f).length / xs.length;
assert.ok(normal.every((p) => p >= 70 && p <= 99), "potentiel normal dans 70-99");
assert.ok(Math.abs(share(normal, (p) => p <= 84) - 0.65) < 0.02, "65 % des régens entre 70 et 84");
assert.ok(Math.abs(share(normal, (p) => p >= 90) - 0.1) < 0.015, "10 % de grosses pépites (90 et plus)");
assert.ok(Math.abs(share(normal, (p) => p >= 95) - 0.02) < 0.006, "2 % à 95 et plus");
assert.ok(crack.every((p) => p >= 78 && p <= 99), "potentiel crack dans 78-99");
assert.ok(share(crack, (p) => p === 78) > share(crack, (p) => p === 99), "78 plus fréquent que 99");

// Retraite : bornes et effet des bons résultats.
const fake = (/** @type {number} */ age) => /** @type {any} */ ({ age, region: "EU", stats: { ...state.players["eu-zen"].stats } });
assert.equal(retirementChance(fake(30), { note: 5, worldsPlace: null, ovrDrop: 5 }), 0.9, "plafond 90 %");
// Carrières courtes : à 26 ans, un champion du monde n'est plus retenu par ses résultats.
assert.equal(retirementChance(fake(26), { note: 7.5, worldsPlace: 1, ovrDrop: 0 }), retirementChance(fake(26), { note: 6, worldsPlace: null, ovrDrop: 0 }));
assert.ok(retirementChance(fake(25), { note: 6, worldsPlace: null, ovrDrop: 0 }) >= 0.35, "au moins 35 % à 25 ans");

// Réactivité : haute chez les jeunes, en baisse dès 23 ans ; l'OVR de départ ne change pas.
{
  const base = { mechanics: 88, gameSpeed: 86, attack: 90, defense: 84, goalkeeping: 80, mental: 85, pressure: 80 };
  const oldOvr = 88 * 0.2 + 86 * 0.15 + 90 * 0.2 + 84 * 0.15 + 80 * 0.1 + 85 * 0.2;
  const young = /** @type {any} */ ({ age: 17, stats: { ...base } });
  const old = /** @type {any} */ ({ age: 27, stats: { ...base } });
  setReactivityForAge(young);
  ensureReactivity([old]);
  assert.ok(Math.abs(ovrOf(young) - oldOvr) < 1e-9 && Math.abs(ovrOf(old) - oldOvr) < 1e-9, "OVR d'avant la réactivité conservé");
  assert.ok(young.stats.reactivity - old.stats.reactivity >= 25, "réactivité bien plus haute à 17 ans qu'à 27 ans");
  // Intersaison sans résultats ni aléa : un joueur de 26 ans à son potentiel perd environ 1,75 d'OVR.
  const vet = /** @type {any} */ ({ age: 26, stats: statsForOvr(() => 0.5, 90, 26), potential: 90 });
  const before = ovrOf(vet);
  progressPlayer(vet, { note: 6, worldsPlace: 9 }, () => 0.5);
  assert.ok(before - ovrOf(vet) > 1.5, `baisse à 26 ans : ${(before - ovrOf(vet)).toFixed(2)}`);
  // Pendant la saison, pas de vieillissement.
  const mid = /** @type {any} */ ({ age: 26, stats: statsForOvr(() => 0.5, 90, 26), potential: 90 });
  const midBefore = ovrOf(mid);
  progressPlayer(mid, { note: 6, worldsPlace: null, share: 0.06, inSeason: true }, () => 0.5);
  assert.ok(Math.abs(ovrOf(mid) - midBefore) < 0.2, "pas de baisse d'âge pendant la saison");
}
assert.equal(retirementChance(fake(15), { note: 7.5, worldsPlace: 1, ovrDrop: 0 }), 0.01, "plancher 1 %");
assert.ok(retirementChance(fake(22), { note: 7.5, worldsPlace: 1, ovrDrop: 0 }) < retirementChance(fake(22), { note: 6, worldsPlace: null, ovrDrop: 0 }));

// Un bon joueur dans une équipe qui échoue progresse moins qu'un joueur moyen qui gagne.
assert.ok(resultsDelta(7.3, null) < resultsDelta(6.3, 1));
assert.equal(resultsDelta(7.5, 1), 4, "champion très bien noté : +4 par stat");
assert.ok(resultsDelta(4.05, null) <= -2, "non qualifié et mal noté : −2 par stat");

// Progression stat par stat : un jeune pro (16 ans, ~76 d'OVR) progresse peu,
// davantage s'il gagne ; mental et pression ne baissent jamais et montent plus avec un bon coach.
{
  const young = () => /** @type {any} */ ({ age: 16, potential: 94, region: "EU", stats: { ...state.players["eu-bibbaba"].stats } });
  const avgGain = (/** @type {any} */ ctx) => {
    let sum = 0;
    for (let i = 0; i < 2000; i++) {
      const p = young();
      const mental = p.stats.mental;
      const g = progressPlayer(p, ctx, Math.random);
      assert.ok(g <= 7, `jeune pro : +7 au plus (obtenu ${g.toFixed(2)})`);
      assert.ok(p.stats.mental >= mental, "le mental ne baisse pas");
      sum += g;
    }
    return sum / 2000;
  };
  const neutral = avgGain({ note: 6, worldsPlace: 12, coaching: 60 });
  const winning = avgGain({ note: 7.5, worldsPlace: 1, coaching: 60 });
  const losing = avgGain({ note: 4.9, worldsPlace: null, coaching: 60 });
  // Pépite (gros écart au potentiel) : environ +3 par an sans résultats particuliers (29/11/2026, avant ≈ +1).
  assert.ok(neutral > 1.5 && neutral < 4, `gain moyen neutre ≈ +3 (${neutral.toFixed(2)})`);
  assert.ok(winning > neutral && neutral > losing, "les résultats pilotent la progression");
  assert.ok(winning > 3 && losing < neutral - 1, `champion ≈ +4/+5, perdant nettement en dessous (${winning.toFixed(2)} / ${losing.toFixed(2)})`);
  const mentalAfter = (/** @type {number | null} */ coaching) => {
    let sum = 0;
    for (let i = 0; i < 2000; i++) {
      const p = young();
      progressPlayer(p, { note: 5.5, worldsPlace: 12, coaching }, Math.random);
      sum += p.stats.mental;
    }
    return sum / 2000;
  };
  assert.ok(mentalAfter(80) > mentalAfter(40), "un bon coach fait monter le mental");

  // Un régen de 13 ans (OVR 20, potentiel 80) devient jouable vers 16-17 ans, pas avant 15.
  const regen = /** @type {any} */ ({ age: 13, potential: 80, region: "EU", stats: {} });
  for (const k of Object.keys(state.players["eu-zen"].stats)) regen.stats[k] = 20;
  const path = [];
  for (; regen.age < 18; regen.age++) {
    progressPlayer(regen, { note: null, worldsPlace: 8, coaching: null }, () => 0.5);
    path.push(Math.round(ovrOf(regen)));
  }
  assert.ok(path[1] < 54 && path[4] >= 54, `régen prêt vers 16-17 ans (OVR ${path.join(" → ")})`);
}

// Coach : un bon coach renforce l'équipe, surtout sous pression ; un coach qui joue garde la moitié de son effet.
{
  const players = /** @type {any} */ ({ good: { stats: { mental: 75 } }, weak: { stats: { mental: 45 } }, star: { stats: { mental: 50, coaching: 90 } } });
  const good = coachModifier({ coachId: "good" }, players, 0);
  const weak = coachModifier({ coachId: "weak" }, players, 0);
  assert.ok(good > 0 && weak < 0, "coach 75 positif, coach 45 négatif");
  assert.ok(coachModifier({ coachId: "star" }, players, 0) > good, "le champ coaching prime sur mental");
  assert.ok(coachModifier({ coachId: "good" }, players, 3) > good, "le coach pèse plus aux Worlds");
  assert.ok(Math.abs(coachModifier({ coachId: "good" }, players, 0, ["good"]) - good / 2) < 1e-9, "coach sur le terrain : moitié de son effet");
  assert.ok(coachModifier({ coachId: "good" }, players, 0, ["good"]) > coachModifier({ coachId: null }, players, 0), "coach qui joue vaut mieux que pas de coach");
}

// Coach : remplaçant possible, OVR 40-50 sans carrière connue, ne joue que s'il manque un titulaire.
{
  const coachTeam = { id: "x", name: "X", region: "EU", coach: { id: "x-coach", name: "Coach" }, players: [{ id: "x-1", name: "A" }, { id: "x-2", name: "B" }, { id: "x-3", name: "C" }] };
  buildBaseData([coachTeam], {});
  const team = state.teams[0];
  const coachOvr = ovrOf(state.players["x-coach"]);
  // Note de coaching seule dans stats.json : le coach garde un OVR de joueur par défaut (40-50).
  buildBaseData([coachTeam], { "x-coach": { coaching: 80 } });
  assert.equal(coachingOf(state.players["x-coach"]), 80, "coaching lu dans stats.json");
  assert.ok(ovrOf(state.players["x-coach"]) <= 50 + 1e-9, "coaching seul : OVR de joueur par défaut");
  buildBaseData([coachTeam], {});
  assert.ok(coachOvr >= 40 && coachOvr <= 50 + 1e-9, "OVR coach par défaut 40-50");
  assert.equal(rosterTarget(team), 3, "le coach compte comme remplaçant");
  assert.ok(!lineupIds(team, state.players).includes("x-coach"), "le coach ne joue pas si 3 joueurs");
  team.playerIds.pop();
  assert.ok(lineupIds(team, state.players).includes("x-coach"), "le coach joue s'il manque un titulaire");
}
buildBaseData(readJson("teams.json"), readJson("stats.json"));

// Saisons complètes.
state.career = {
  season: 1,
  userTeamId: state.teams[0].id,
  budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {},
  history: [],
  seenSeason: true,
  prospects: [],
  retired: {},
};
snapshotWorld(state.career);

// Un coach n'a qu'une équipe : ids uniques entre les équipes et les coachs libres, noms uniques à l'écran.
function assertCoachesUnique(/** @type {string} */ label) {
  const ids = state.teams.map((t) => t.coachId).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length, `${label} : un coach en poste dans deux équipes`);
  const pool = state.career.coachPool ?? [];
  assert.ok(pool.every((c) => !ids.includes(c.id)), `${label} : coach en poste encore parmi les coachs libres`);
  // Noms : seuls les coachs générés (« Coach X ») doivent être uniques. Deux vrais joueurs (ou régens) homonymes,
  // ex. Misty en OCE et Misty en APAC, sont deux personnes différentes et peuvent devenir coachs tous les deux.
  const names = [...ids.map((id) => state.players[id].name), ...pool.map((c) => c.name)].filter((n) => n.startsWith("Coach "));
  const dup = names.filter((n, i) => names.indexOf(n) !== i);
  assert.equal(dup.length, 0, `${label} : coachs générés au même nom (${dup.join(", ")})`);
}

// Joue le rôle de l'utilisateur pendant une fenêtre : refuse les offres, signe la 1re recrue proposée.
function actAsUser() {
  // Club en dette (sim/debt.js) : le refus est interdit, l'utilisateur doit vendre.
  for (const o of state.career.market.offers.filter((x) => x.status === "pending")) if (refuseTransfer(o.id)) acceptTransfer(o.id);
  // Fins de contrat : prolongées (salaire large) ; aucun renouvellement automatique pour l'utilisateur.
  for (const r of (state.career.market.renewals ?? []).filter((x) => x.status === "pending")) {
    assert.equal(state.players[r.playerId].contract.seasonsLeft, 0, "contrat expiré non renouvelé automatiquement");
    // En dette, le conseil ne prolonge que les jeunes : les autres partent.
    if (renewContract(r.playerId, { seasons: 2, salary: 9999 }) !== "Contract extended.") letGo(r.playerId);
    else renewalsDone++;
  }
  while (mustHandleMarket()) signRecruit(state.career.market.candidates[0].id);
}

// Groupes des Majors et des Worlds : round robin strict, tirage sans doublon de région.
const pairKey = (/** @type {string} */ a, /** @type {string} */ b) => [a, b].sort().join("|");
/** Paires de même région inévitables pour ces régions réparties en 4 groupes. */
function minClashPairs(/** @type {string[]} */ regions) {
  const counts = {};
  for (const r of regions) counts[r] = (counts[r] ?? 0) + 1;
  return Object.values(counts).reduce((s, n) => {
    const q = Math.floor(n / 4), rem = n % 4;
    return s + rem * ((q + 1) * q) / 2 + (4 - rem) * (q * (q - 1)) / 2;
  }, 0);
}
const clashPairs = (/** @type {{ teams: string[] }[]} */ clashes) => clashes.reduce((s, c) => s + (c.teams.length * (c.teams.length - 1)) / 2, 0);
let drawClashSeen = 0;
function checkGroups(/** @type {any} */ stage, /** @type {Record<string, string>} */ regionOf, /** @type {string} */ label) {
  for (const g of stage.groups) {
    const ids = g.standings.map((r) => r.id);
    const pairs = g.matches.map((m) => pairKey(m.teamA, m.teamB));
    assert.equal(g.matches.length, 6, `${label} groupe ${g.id} : 6 matchs`);
    assert.equal(new Set(pairs).size, 6, `${label} groupe ${g.id} : aucun adversaire joué deux fois`);
    for (const id of ids) assert.equal(g.matches.filter((m) => m.teamA === id || m.teamB === id).length, 3, `${label} : 3 matchs par équipe`);
  }
  const all = stage.groups.flatMap((g) => g.standings.map((r) => r.id));
  const actual = stage.groups.reduce((s, g) => {
    const regs = g.standings.map((r) => regionOf[r.id]);
    return s + regs.reduce((n, r, i) => n + regs.slice(i + 1).filter((x) => x === r).length, 0);
  }, 0);
  assert.equal(actual, minClashPairs(all.map((id) => regionOf[id])), `${label} : doublons de région réduits au minimum`);
  assert.equal(clashPairs(stage.drawClashes), actual, `${label} : doublons signalés dans drawClashes`);
  drawClashSeen += actual;
}

// Round robin : 2 000 groupes au hasard, chacun joue les 3 autres exactement une fois.
{
  const coin = (a, b, bestOf) => {
    const need = Math.ceil(bestOf / 2);
    let wa = 0, wb = 0;
    while (wa < need && wb < need) (Math.random() < 0.5 ? wa++ : wb++);
    return { winnerId: wa === need ? a : b, scoreA: wa, scoreB: wb };
  };
  for (let i = 0; i < 2000; i++) {
    const g = new Group4("A", ["a", "b", "c", "d"]).play(coin);
    assert.equal(new Set(g.matches.map((m) => pairKey(m.teamA, m.teamB))).size, 6, "groupe de 4 : 6 affiches différentes");
    assert.deepEqual(g.matches.map((m) => m.round), [1, 1, 2, 2, 3, 3], "2 matchs par ronde");
  }
}

// Tirage : sans doublon quand c'est possible, minimum sinon, chapeaux du serpentin respectés.
{
  const seeds = Array.from({ length: 16 }, (_, i) => `T${i + 1}`);
  // 4 régions de 4 équipes : le serpentin brut mettrait 2 EU dans le groupe A (seeds 1 et 8), le tirage les sépare.
  const regs = ["EU", "EU", "NA", "NA", "EU", "EU", "NA", "NA", "SAM", "SAM", "MENA", "MENA", "SAM", "SAM", "MENA", "MENA"];
  const regionOf = Object.fromEntries(seeds.map((id, i) => [id, regs[i]]));
  const { groups, clashes } = drawGroups(seeds, regionOf);
  assert.equal(clashes.length, 0, "4 équipes par région : aucun doublon");
  assert.deepEqual(groups.flat().sort(), [...seeds].sort(), "chaque équipe tirée une fois");
  groups.forEach((g) => g.forEach((id, k) => assert.ok(seeds.indexOf(id) >= 4 * k && seeds.indexOf(id) < 4 * k + 4, "une équipe de chaque chapeau par groupe")));
  // Région avec 6 équipes (slots réalloués) : 2 paires de même région au minimum, signalées.
  const six = ["EU", "EU", "EU", "NA", "EU", "NA", "EU", "SAM", "EU", "MENA", "NA", "APAC", "SAM", "OCE", "SSA", "NA"];
  const r6 = Object.fromEntries(seeds.map((id, i) => [id, six[i]]));
  const d6 = drawGroups(seeds, r6);
  assert.equal(clashPairs(d6.clashes), 2, "6 équipes EU dans 4 groupes : 2 doublons, pas plus");
  assert.ok(d6.clashes.every((c) => c.region === "EU"), "seule la région en surnombre a des doublons");
  assert.deepEqual(drawGroups(seeds).groups, serpentineGroups(seeds), "sans régions : serpentin inchangé");
}

const SEASONS = 12;
const userId = state.career.userTeamId;
const retiredPerSeason = [];
let maxYoungGain = 0;
let offersSeen = 0;
let renewalsDone = 0;
let retiredToCoach = 0;
let exProCoaches = 0;
let poolSize = 0;
for (let s = 0; s < SEASONS; s++) {
  const userBefore = [...state.teams.find((t) => t.id === userId).playerIds];
  const ovrBefore = Object.fromEntries(Object.values(state.players).map((p) => [p.id, { ovr: ovrOf(p), age: p.age }]));
  const result = runSeason(state.career.season);
  // Comme en jeu : progression continue après les 6 Opens et les 2 Majors, le reste à l'intersaison.
  for (let e = 0; e < 8; e++) progressDuringSeason(e % 4 === 3 ? "major" : "open");
  const worldsRosters = new Set(result.worlds.field.flatMap((id) => state.teams.find((t) => t.id === id)?.playerIds ?? []));
  const regionNow = Object.fromEntries(state.teams.map((t) => [t.id, t.region]));
  for (const split of result.splits) checkGroups(split.major.stage, regionNow, `S${s + 1} ${split.major.name}`);
  checkGroups(result.worlds.stage, regionNow, `S${s + 1} Worlds`);
  applySeason(result);
  // Trophées : remis seulement à des joueurs des Worlds, MVP des Worlds dans l'équipe championne.
  const { awards } = state.career.history.at(-1);
  assert.ok(awards.some((a) => a.kind === "seasonMvp"), "un MVP de saison chaque saison");
  assert.ok(awards.every((a) => worldsRosters.has(a.playerId)), "trophées réservés aux joueurs des Worlds");
  assert.equal(awards.find((a) => a.kind === "worldsMvp")?.teamId, result.worlds.ranking[0], "MVP des Worlds dans l'équipe championne");
  const report = state.career.history.at(-1).offseason;
  retiredToCoach += report.newCoaches.length;
  exProCoaches = state.teams.filter((t) => t.coachId && state.career.retired[t.coachId]).length;
  poolSize = state.career.coachPool.length;
  retiredPerSeason.push(report.retired.length);

  // Équipe de l'utilisateur : seules les retraites la modifient avant ses propres choix.
  const userAfter = state.teams.find((t) => t.id === userId).playerIds;
  assert.ok(!report.newcomers.some((n) => n.teamId === userId), "aucune recrue automatique chez l'utilisateur");
  // Décès du dirigeant de l'utilisateur (rare) : l'équipe redevient amateur, remplaçant et réserve libérés (domain/clubs/myTeam.js).
  const amateur = (state.career.history.at(-1).clubEvents ?? []).some((/** @type {any} */ e) => e.kind === "ceoDeath" && e.teamId === userId);
  const kept = userBefore.filter((id) => !report.retired.includes(id));
  if (amateur) assert.ok(userAfter.every((id) => kept.includes(id)), "équipe redevenue amateur : seulement des départs");
  else assert.deepEqual(userAfter, kept, "roster utilisateur intact hors retraites");
  offersSeen += state.career.market.offers.length;
  assertCoachesUnique(`saison ${s + 1}, après l'intersaison`);
  actAsUser();
  assert.ok(!mustHandleMarket(), "fenêtre close une fois les décisions prises");
  assertCoachesUnique(`saison ${s + 1}, après la fenêtre`);

  // Pas de bond irréaliste : +7 au plus pour un 15-19 ans (+6 environ pour un champion du monde très bien noté).
  for (const p of Object.values(state.players)) {
    const b = ovrBefore[p.id];
    if (b && b.age >= 15 && b.age <= 19 && b.ovr >= 75) maxYoungGain = Math.max(maxYoungGain, ovrOf(p) - b.ovr);
  }
  const badRoster = state.teams.find((t) => !rosterOk(t, userId));
  assert.ok(!badRoster, `3 titulaires + 1 remplaçant (ou le coach), réserve IA bornée, 1 prêté au plus : ${badRoster && JSON.stringify({ id: badRoster.id, org: badRoster.org, n: badRoster.playerIds.length, own: ownCount(badRoster), target: rosterTarget(badRoster), coach: badRoster.coachId })}`);
  assert.ok(state.teams.every((t) => lineupIds(t, state.players).length === ROSTER.starters), "3 titulaires par équipe");
  for (const p of Object.values(state.players)) {
    if (p.role === "coach") continue; // le mental d'un coach monte avec son coaching (potentiel de coach à part)
    assert.ok(ovrOf(p) <= p.potential + 1e-9, `${p.name} : OVR sous le potentiel`);
    assert.ok(p.potential <= 99);
  }
  assert.ok(report.potentialUps.length <= 5, "+1 potentiel pour 5 joueurs au plus");
}
{
  // Carrières courtes : âge moyen de retraite, niveau des titulaires et âge des meilleurs joueurs en fin de simulation.
  const retiredAges = Object.values(state.career.retired).filter((r) => r.role !== "coach").map((r) => r.age);
  const starters = state.teams.flatMap((t) => lineupIds(t, state.players).map((id) => state.players[id]));
  const vets = Object.values(state.players).filter((p) => p.role !== "coach" && p.age >= 27).length;
  const best = Object.values(state.players).filter((p) => p.role !== "coach").sort((a, b) => ovrOf(b) - ovrOf(a)).slice(0, 10);
  console.log("Âge moyen de retraite :", (retiredAges.reduce((a, b) => a + b, 0) / retiredAges.length).toFixed(1),
    "| OVR moyen des titulaires :", (starters.reduce((s, p) => s + ovrOf(p), 0) / starters.length).toFixed(1),
    "| joueurs de 27 ans et plus :", vets, "| top 10 :", best.map((p) => `${Math.round(ovrOf(p))} (${p.age} ans)`).join(", "));
}

// Note de saison : un Major manqué la fait baisser tout de suite, une seule fois.
{
  const [inTeam, outTeam] = state.teams;
  const [inId, outId] = [inTeam.playerIds[0], outTeam.playerIds[0]];
  state.seasonStats = { [inId]: { games: 10, score: 60 }, [outId]: { games: 10, score: 60 } };
  const major = { field: [inTeam.id], ranking: [inTeam.id] };
  state.career.currentRun = { run: { splits: [{ major }] } };
  progressDuringSeason("major");
  progressDuringSeason("major");
  assert.equal(state.seasonStats[inId].score / 10, 6, "équipe qualifiée : note inchangée");
  assert.equal(state.seasonStats[outId].score / 10, 5.9, "équipe non qualifiée : −0,1 de note, appliqué une fois");
  state.career.currentRun = null;
}

// Palmarès : un titre mondial et deux Majors par saison, crédités à tout l'effectif du vainqueur (3 à 5 personnes).
{
  const all = Object.values(state.career.titles ?? {});
  const worldsWon = all.reduce((n, t) => n + t.worlds, 0);
  const majorsWon = all.reduce((n, t) => n + t.majors, 0);
  assert.ok(worldsWon >= SEASONS * 3 && worldsWon <= SEASONS * 5, `Worlds gagnés crédités (${worldsWon})`);
  assert.ok(majorsWon >= SEASONS * 6 && majorsWon <= SEASONS * 10, `Majors gagnés crédités (${majorsWon})`);
}

console.log("Doublons de région dans les groupes (12 saisons, 36 tournois) :", drawClashSeen);
assert.ok(maxYoungGain <= 7 + 1e-9, `progression des jeunes pros bornée (max ${maxYoungGain.toFixed(1)})`);

// Offres : accepter fait partir le joueur et paie l'utilisateur ; refuser ne change rien.
{
  const world = { players: state.players, teams: state.teams, prospects: state.career.prospects, retired: state.career.retired };
  const budgets = state.career.budgets;
  const user = state.teams.find((t) => t.id === userId);
  const rich = Object.fromEntries(state.teams.map((t) => [t.id, 1e6]));
  // Un joueur de l'utilisateur nettement au-dessus du lot : il intéresse forcément une équipe de sa région.
  const star = state.players[user.playerIds[0]];
  shiftOvr(star, 97 - ovrOf(star));
  star.potential = Math.max(star.potential, 98);
  const market = openTransferWindow(world, { window: "midSeason", season: 99, userTeamId: userId, budgets: rich }, () => 0);
  assert.ok(market.offers.length > 0, "une offre au moins quand tout le monde est riche et chance forcée");
  const [first, second] = market.offers;
  if (second) {
    refuseOffer(market, second.id);
    assert.ok(user.playerIds.includes(second.playerId), "offre refusée : le joueur reste");
  }
  const userBudget = budgets[userId];
  const buyerBudget = budgets[first.toTeamId];
  acceptOffer(world, market, first.id, budgets);
  const buyer = state.teams.find((t) => t.id === first.toTeamId);
  assert.ok(!user.playerIds.includes(first.playerId) && buyer.playerIds.includes(first.playerId), "offre acceptée : le joueur part");
  assert.equal(budgets[userId], userBudget + first.total, "l'utilisateur encaisse indemnité + salaire restant");
  assert.equal(budgets[first.toTeamId], buyerBudget - first.total, "l'acheteur paie");
  assert.ok(buyer.playerIds.length <= rosterTarget(buyer) + LOANS.aiReserveMax, "l'acheteur garde au plus 1 joueur en réserve");
  assert.ok(marketIsBlocking({ market }), "roster incomplet : recrue à choisir");
  signCandidate(world, market, market.candidates[0].id);
  assert.equal(user.playerIds.length, ROSTER.starters, "roster complété par le choix de l'utilisateur (3 joueurs suffisent)");
}

// Équipes sans organisation : ni budget ni salaires (données de base).
{
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  const radosin = state.teams.find((t) => t.name === "Radosin Corp");
  assert.ok(radosin && radosin.org === false && radosin.budget === 0, "Radosin Corp : pas d'org, pas de budget");
  assert.ok([...radosin.playerIds, radosin.coachId].filter(Boolean).every((id) => state.players[id].contract.salary === 0), "Radosin Corp : pas de salaires");
  assert.ok(state.teams.find((t) => t.id === "karmine-corp").budget > 0, "Karmine Corp garde son budget");

  // Recrutement des coachs : seules les vraies orgs qui ont le budget recrutent.
  const world = { players: state.players, teams: state.teams, prospects: [], retired: {} };
  const budgets = Object.fromEntries(state.teams.map((t) => [t.id, t.budget]));
  const without = state.teams.filter((t) => !t.coachId);
  // force : chaque org sans coach cherche (sans le tirage selon le budget, qui laissait parfois les 16 petites orgs sans coach).
  const hired = hireMissingCoaches(world, budgets, { season: 1, force: true }, Math.random);
  assert.ok(hired.length > 0, "des équipes sans coach recrutent");
  assert.ok(hired.every((id) => coachingOf(state.players[state.teams.find((t) => t.id === id).coachId]) > 40), "jamais un coach qui affaiblit l'équipe");
  assert.ok(hired.every((id) => state.teams.find((t) => t.id === id).org !== false), "pas de recrutement sans org");
  assert.ok(without.filter((t) => t.org === false).every((t) => !t.coachId), "les équipes sans org restent sans coach");

  // Coachs en double : une équipe qui change deux fois de coach dans la même saison (mercato IA puis début de saison)
  // ne doit pas recréer un id déjà pris, sinon un autre club peut engager le « même » coach depuis les coachs libres.
  {
    const w = { players: { ...state.players }, teams: state.teams.map((t) => ({ ...t, playerIds: [...t.playerIds] })), prospects: [], retired: {}, coachPool: [] };
    const b = Object.fromEntries(w.teams.map((t) => [t.id, 1e6]));
    const [a, other] = w.teams.filter((t) => t.org !== false && t.region === "EU");
    for (let round = 0; round < 3; round++) {
      freeCoach(w, a);
      hireMissingCoaches(w, b, { season: 7, onlyTeamIds: [a.id], force: true }, () => 0.99);
    }
    assert.equal(new Set(w.coachPool.map((c) => c.id)).size, w.coachPool.length, "coachs libres : ids uniques");
    assert.ok(!w.coachPool.some((c) => c.id === a.coachId), "le nouveau coach n'a pas l'id d'un coach libre");
    // L'autre club prend le meilleur coach libre : jamais celui de a.
    freeCoach(w, other);
    hireMissingCoaches(w, b, { season: 7, onlyTeamIds: [other.id], force: true });
    assert.notEqual(other.coachId, a.coachId, "deux équipes, deux coachs");
    // Noms générés : tous différents, même au-delà de la liste de noms.
    const taken = takenCoachKeys(w);
    const names = Array.from({ length: 80 }, (_, i) => createCoach(Math.random, `gen-${i}`, "EU", 60, taken).name);
    assert.equal(new Set(names).size, names.length, "noms de coachs générés uniques");
    assert.ok(names.every((n) => !Object.values(w.players).some((p) => p.role === "coach" && p.name === n)), "jamais le nom d'un coach en poste");

    // Utilisateur : un candidat coach engagé ailleurs entre-temps n'est pas dupliqué.
    const user = w.teams.find((t) => t.id === "karmine-corp");
    freeCoach(w, user);
    const m = openTransferWindow(w, { window: "preseason", season: 7, userTeamId: user.id, budgets: b }, Math.random);
    const free = w.coachPool.find((c) => c.region === user.region);
    assert.ok(free && m.coachCandidates.some((c) => c.id === free.id), "un coach libre de la région est proposé");
    freeCoach(w, other);
    hireMissingCoaches(w, b, { season: 7, onlyTeamIds: [other.id], force: true }, () => 0.99);
    if (other.coachId === free.id) {
      assert.ok("error" in (hireCoach(w, m, free.id, b) ?? {}), "candidat déjà engagé ailleurs : refusé");
      assert.equal(user.coachId, null);
    }

    // Réparation d'une ancienne sauvegarde : même coach dans deux équipes, coach en poste parmi les libres, noms en double.
    const shared = a.coachId;
    other.coachId = shared;
    user.coachId = shared;
    w.coachPool.push({ ...w.players[shared] });
    w.coachPool.push({ ...createCoach(Math.random, "twin-1", "EU", 60), name: "Coach Mirk" }, { ...createCoach(Math.random, "twin-2", "EU", 60), name: "Coach Mirk" });
    assert.ok(dedupeCoaches(w, user.id) >= 4, "corrections comptées");
    assert.equal(user.coachId, shared, "l'utilisateur garde le coach");
    assert.ok(a.coachId === null && other.coachId === null, "les autres équipes le perdent");
    assert.ok(!w.coachPool.some((c) => c.id === user.coachId), "plus parmi les coachs libres");
    const poolNames = w.coachPool.map((c) => c.name);
    assert.equal(new Set(poolNames).size, poolNames.length, "noms renommés");
  }

  // Offres de l'utilisateur.
  const user = state.teams.find((t) => t.id === "karmine-corp");
  user.playerIds.pop(); // place libre dans le roster
  budgets[user.id] = 5000;
  const market = openTransferWindow(world, { window: "preseason", season: 1, userTeamId: user.id, budgets }, Math.random);
  assert.equal(market.offers.length, 0, "pas d'offre IA en pré-saison");
  const target = state.players["eu-vatira"];
  const price = askingPrice(world, target, null, budgets);
  assert.ok(price.fee > 330, "la star d'une équipe coûte plus que l'indemnité de base");
  const low = placeBid(world, market, target.id, Math.round(price.fee * 0.5), budgets);
  assert.equal("status" in low && low.status, "refused", "offre trop basse refusée");
  assert.ok("error" in placeBid(world, market, target.id, price.fee, budgets), "le club ne rediscute plus après un refus");
  const zen = state.players["eu-zen"];
  const zenPrice = askingPrice(world, zen, null, budgets);
  const counter = placeBid(world, market, zen.id, Math.round(zenPrice.fee * 0.9), budgets);
  assert.equal("status" in counter && counter.status, "countered", "offre proche : contre-proposition");
  const before = budgets[user.id];
  const sellerBefore = budgets["gentle-mates"];
  const agreed = acceptCounter(world, market, "id" in counter ? counter.id : "", budgets);
  assert.equal("status" in agreed && agreed.status, "agreed", "contre-proposition acceptée : le club est d'accord");
  assert.ok(!user.playerIds.includes(zen.id), "rien ne bouge avant le contrat avec le joueur");
  const bidId = "id" in agreed ? agreed.id : "";
  // Négociation : poste, durée, salaire.
  const fair = contractDemand(world, zen, user, { seasons: 2, salary: 0, position: "first" });
  assert.ok(fair >= salaryFor(ovrOf(zen), zen.region), "il demande au moins le salaire de son niveau");
  assert.ok(contractDemand(world, zen, user, { seasons: 2, salary: 0, position: "third" }) > fair, "hors de son poste, il demande plus");
  const talk = offerContract(world, market, bidId, { seasons: 2, salary: Math.round(fair * 0.9), position: "first" }, budgets, () => 0.99); // tirage caché raté
  assert.equal("status" in talk && talk.status, "countered", "salaire un peu bas : il fait une contre-proposition");
  const signed = offerContract(world, market, bidId, { seasons: 2, salary: fair, position: "first" }, budgets);
  assert.equal("status" in signed && signed.status, "signed", "salaire demandé : il signe");
  assert.ok(user.playerIds.includes(zen.id), "contrat signé : le joueur arrive");
  assert.deepEqual([zen.id, state.players[zen.id].contract.salary, state.players[zen.id].contract.seasonsLeft, state.players[zen.id].contract.position], [zen.id, fair, 2, "first"], "contrat aux conditions signées");
  assert.equal(budgets[user.id], before - zenPrice.total, "l'utilisateur paie le prix demandé + salaire restant");
  assert.equal(budgets["gentle-mates"], sellerBefore + zenPrice.total, "le vendeur encaisse");
  assert.ok(state.teams.find((t) => t.id === "gentle-mates").playerIds.length >= 3, "le vendeur complète son roster");
  // Joueur d'une équipe sans org : gratuit.
  const freeTarget = state.teams.find((t) => t.name === "Radosin Corp").playerIds[0];
  assert.equal(askingPrice(world, state.players[freeTarget], null, budgets).total, 0, "joueur sans org : gratuit");
  while (user.playerIds.length < ROSTER.size) user.playerIds.push(state.teams.find((t) => t.id === "team-vitality").playerIds[0]);
  assert.equal(bidBlocker(world, market, 0, budgets), null, "effectif illimité : on recrute même avec 3 + 1 (réserve)");
  // Libération : indemnité + salaire restant, gratuite (salaire seulement) en fin de contrat à la mi-saison.
  const leaving = state.players[user.playerIds.at(-1)];
  leaving.contract = { ...leaving.contract, salary: 100, seasonsLeft: 3 };
  assert.deepEqual(releaseCost(leaving, "postWorlds"), { salaryDue: 0, severance: 150, total: 150 }, "3 saisons restantes : la moitié en indemnité");
  assert.deepEqual(releaseCost({ ...leaving, contract: { ...leaving.contract, seasonsLeft: 1 } }, "midSeason"), { salaryDue: 50, severance: 0, total: 50 }, "fin de contrat à la mi-saison : seulement le salaire");
  const beforeRelease = budgets[user.id];
  releasePlayer(world, market, leaving.id, budgets);
  assert.equal(budgets[user.id], beforeRelease - 150, "la libération est payée");
  const free = placeBid(world, market, freeTarget, 0, budgets);
  assert.equal("status" in free && free.status, "pitch", "joueur d'un trio sans org : il faut d'abord le convaincre");
  const trioPlayer = state.players[freeTarget];
  assert.ok(pitchChance(world, trioPlayer, user) > 0 && pitchChance(world, trioPlayer, user) < 1, "chance de le convaincre bornée");
  assert.ok(contractDemand(world, trioPlayer, user, { seasons: 1, salary: 0 }) >= Math.round(salaryFor(ovrOf(trioPlayer), trioPlayer.region) * 1.3) - 1, "quitter son trio : il demande plus");
  assert.ok("error" in placeBid(world, market, freeTarget, 0, budgets), "pas de contrat avant de l'avoir convaincu");
  const pitched = pitchProject(world, market, "id" in free ? free.id : "", () => 0);
  assert.equal("status" in pitched && pitched.status, "agreed", "convaincu : on passe au contrat");
  const freeSigned = offerContract(world, market, "id" in free ? free.id : "", { seasons: 1, salary: 500 }, budgets);
  assert.equal("status" in freeSigned && freeSigned.status, "signed", "il signe gratuitement côté club");
  assert.ok(!searchTargets(world, market, { query: "zen" }, budgets).some((x) => x.player.id === zen.id), "ses propres joueurs ne sont pas des cibles");

  // Coachs : débaucher le coach d'une autre org (buyout, puis contrat), le vendeur en retrouve un.
  if (user.coachId) releaseCoach(world, market, budgets);
  assert.ok(!user.coachId, "coach libéré");
  const coachTarget = searchTargets(world, market, { kind: "coach", query: "Vitality" }, budgets)[0];
  assert.ok(coachTarget && coachTarget.price.fee > 0, "le coach d'une org a un prix");
  const coachBid = placeBid(world, market, coachTarget.player.id, coachTarget.price.fee, budgets);
  assert.equal("status" in coachBid && coachBid.status, "agreed", "le club accepte le buyout du coach");
  const coachDemand = contractDemand(world, coachTarget.player, user, { seasons: 2, salary: 0 });
  offerContract(world, market, "id" in coachBid ? coachBid.id : "", { seasons: 2, salary: coachDemand }, budgets);
  assert.equal(user.coachId, coachTarget.player.id, "le coach rejoint l'utilisateur");
  assert.ok(!state.teams.find((t) => t.id === "team-vitality").coachId, "Vitality ne remplace pas son coach tout de suite");

  // Fenêtre pendant les Worlds (équipe de l'utilisateur non qualifiée).
  const field = ["team-vitality"];
  const worldsMarket = openTransferWindow(world, { window: "worlds", season: 1, userTeamId: user.id, budgets, worldsField: field }, Math.random);
  assert.equal(worldsMarket.offers.length, 0, "pas d'offre IA pendant les Worlds");
  assert.ok(!marketIsBlocking({ market: worldsMarket }), "la fenêtre des Worlds ne bloque pas");
  // (Un joueur encore sous contrat avec Vitality : son premier joueur a été ajouté au roster de l'utilisateur puis libéré plus haut.)
  const atWorlds = state.teams.find((t) => t.id === "team-vitality").playerIds.find((id) => state.players[id]?.teamId === "team-vitality");
  assert.ok("error" in placeBid(world, worldsMarket, atWorlds, 1000, budgets), "une équipe qualifiée ne vend pas pendant les Worlds");
  const expiring = state.teams.find((t) => t.id === "team-heretics").playerIds.map((id) => state.players[id])[0];
  expiring.contract.seasonsLeft = 1;
  assert.equal(askingPrice(world, expiring, worldsMarket, budgets).total, 0, "fin de contrat d'une équipe non qualifiée : gratuit");
  assert.equal(releaseCost({ ...expiring, contract: { ...expiring.contract, salary: 100, seasonsLeft: 1 } }, "worlds").severance, 0, "libération en fin de contrat pendant les Worlds : sans indemnité");
}

// Postes : 1er, 2e et 3e homme.
{
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  assert.deepEqual(["eu-zen", "eu-atow", "eu-vatira"].map((id) => positionOf(state.players[id])), ["first", "second", "third"], "zen 1er, Atow 2e, Vatira 3e homme");
  const gm = ["eu-zen", "eu-atow", "eu-vatira"].map((id) => state.players[id]);
  assert.equal(positionModifier(gm), 0, "trois postes couverts : pas de malus");
  const twoStrikers = gm.map((p) => ({ ...p, contract: { ...p.contract, position: "first" } }));
  assert.ok(positionModifier(twoStrikers) < -2, "trois 1er homme : gros malus");
  // Malus hors poste selon les stats : Vatira (complet) perd le minimum, zen (attaquant pur) beaucoup plus en 3e homme.
  const [zen, , vatira] = gm;
  assert.equal(positionMalus(vatira, "first"), POSITIONS.outOfPosition.min, "Vatira en 1er homme : malus minimal");
  assert.ok(positionMalus(zen, "third") >= 5, "zen en 3e homme : gros malus");
  assert.equal(positionMalus(zen, "first"), 0, "à son poste préféré : pas de malus");

  // Coachs : progression avec l'âge jusqu'au potentiel, légendes reconverties.
  const coach = { ...state.players["eu-coach-ferra"], stats: { ...state.players["eu-coach-ferra"].stats } };
  coach.age = 30;
  coach.coachPotential = coachingOf(coach) + 3;
  const start = coachingOf(coach);
  for (let i = 0; i < 5; i++) progressCoach(coach, 1);
  assert.equal(coachingOf(coach), start + 3, "le coach progresse jusqu'à son potentiel de coach");
  const legend = { ...state.players["eu-vatira"], age: 29 };
  assert.ok(coachingCareerChance(legend) >= 0.8, "une légende devient presque toujours coach");
  const reconverted = coachFromRetired(Math.random, legend);
  assert.ok(reconverted.role === "coach" && (reconverted.coachPotential ?? 0) > coachingOf(reconverted) + 10, "légende : gros potentiel de coach");
  // Coaching de départ : mental et pression du joueur, pas son OVR.
  const calm = coachFromRetired(Math.random, { ...legend, stats: { ...legend.stats, mental: 80, pressure: 76 } });
  const nervous = coachFromRetired(Math.random, { ...legend, stats: { ...legend.stats, mental: 60, pressure: 56 } });
  assert.equal(coachingOf(calm), 68, "mental 80 et pression 76 : coaching 68");
  assert.equal(coachingOf(nervous), 48, "mental 60 et pression 56 : coaching 48");

  // Renouvellement : le joueur signe à sa demande, part s'il se sent sous-estimé.
  {
    const team = state.teams.find((t) => t.id === "gentle-mates");
    const w = { players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] };
    for (const id of team.playerIds) state.players[id].contract.seasonsLeft = 0;
    const b = Object.fromEntries(state.teams.map((t) => [t.id, 5000]));
    const m = openTransferWindow(w, { window: "postWorlds", season: 2, userTeamId: team.id, budgets: b }, () => 0.99);
    assert.equal(m.renewals?.length, 3, "3 contrats à renouveler");
    assert.ok(marketIsBlocking({ market: m }), "fins de contrat à régler avant de jouer");
    const [zenId, atowId] = ["eu-zen", "eu-atow"];
    const ask = renewalDemand(w, state.players[zenId], team, { seasons: 2, salary: 0, position: "first" });
    // Zone orange de la jauge (70 à 100 % de sa demande) : contre-offre à son prix, jamais un refus (Gauthier 04/12/2026).
    for (const share of [0.72, 0.8, 0.95]) {
      const res = offerRenewal(w, m, zenId, { seasons: 2, salary: Math.floor(ask * share), position: "first" }, () => 0.99); // tirage caché raté
      assert.deepEqual(res, { status: "countered", demand: ask }, `contre-offre à ${share * 100} % de sa demande`);
    }
    assert.equal("status" in offerRenewal(w, m, zenId, { seasons: 2, salary: ask, position: "first" }) && state.players[zenId].contract.seasonsLeft, 2, "zen prolonge 2 saisons");
    offerRenewal(w, m, atowId, { seasons: 2, salary: 1 });
    assert.ok(!team.playerIds.includes(atowId) && w.prospects.some((p) => p.id === atowId), "Atow sous-estimé part en agent libre");
    letContractExpire(w, m, "eu-vatira");
    assert.ok(!team.playerIds.includes("eu-vatira"), "Vatira libre en fin de contrat");
    assert.ok(m.candidates.length > 0, "recrues proposées pour compléter le roster");
  }

  // Progression continue : une part de saison pendant les Opens et Majors.
  const young = { ...state.players["eu-bibbaba"] ?? Object.values(state.players).find((p) => p.age <= 16), stats: { ...(state.players["eu-bibbaba"] ?? Object.values(state.players).find((p) => p.age <= 16)).stats } };
  const ovr0 = ovrOf(young);
  progressPlayer(young, { note: 7, worldsPlace: null, coaching: 70, share: 0.06, inSeason: true }, Math.random);
  const gain = ovrOf(young) - ovr0;
  assert.ok(gain > 0 && gain < 1, `un jeune gagne un peu d'OVR après un événement (+${gain.toFixed(2)})`);
}

// Finances par organisation : Gentle Mates bien plus riche qu'OGC FC, Karmine Corp en difficulté.
{
  const team = (id) => ({ id, region: "EU" });
  assert.ok(structureRevenue(team("gentle-mates")) >= 5 * structureRevenue(team("ogc-fc")), "Gentle Mates : revenus bien au-dessus d'OGC FC");
  assert.ok(startingTreasury(team("gentle-mates")) >= 10 * startingTreasury(team("ogc-fc")), "Gentle Mates : trésorerie bien au-dessus d'OGC FC");
  assert.ok(startingTreasury(team("karmine-corp")) < startingTreasury(team("ogc-fc")), "Karmine Corp : presque pas de trésorerie");
  assert.equal(structureRevenue({ id: "x", region: "EU", org: false }), 0, "équipe sans org : pas de revenus");
  assert.equal(eventPrize("worlds", 0), 300, "Worlds gagnés : 300 K$");
  assert.equal(eventPrize("major", 15), 4.5, "Major 16e : 4,5 K$");
  assert.ok(Math.abs(eventPrize("open", 0, "APAC") - 21 * 0.24) < 1e-9, "Open APAC : barème EU × 0,24");

  // Cash prizes versés une fois : 20 % à l'org, le reste partagé entre 3 titulaires, remplaçant et coach ; rien pour la réserve.
  const [winner] = state.teams.filter((t) => t.org && t.id !== state.career.userTeamId);
  const budget0 = state.career.budgets[winner.id];
  const starterId = squadOf(winner, state.players).starters[0];
  const earn0 = state.players[starterId].careerEarnings ?? 0;
  // Un joueur en plus, mis en réserve : il ne touche rien.
  const reserveP = { ...structuredClone(state.players[starterId]), id: "reserve-test", name: "Reserve Test", careerEarnings: 0 };
  reserveP.contract = { ...reserveP.contract, role: "reserve" };
  state.players[reserveP.id] = reserveP;
  winner.playerIds.push(reserveP.id);
  const members = rewardedIds(winner, state.players);
  assert.ok(!members.includes(reserveP.id) && members.length <= PRIZE_SHARES, "3 + 1 + coach récompensés, pas la réserve");
  const open = { region: winner.region, ranking: [winner.id] };
  state.career.currentRun = { run: { splits: [{ opens: [open] }] } };
  progressDuringSeason("open");
  progressDuringSeason("open");
  const prize = eventPrize("open", 0, winner.region);
  assert.ok(Math.abs(state.career.budgets[winner.id] - budget0 - prize * ORG_PRIZE_SHARE) < 1e-9, "l'org garde 20 % du cash prize, une seule fois");
  const earned = (state.players[starterId].careerEarnings ?? 0) - earn0;
  assert.ok(Math.abs(earned - (prize * (1 - ORG_PRIZE_SHARE)) / members.length) < 1e-9, "un titulaire touche sa part");
  assert.equal(state.players[reserveP.id].careerEarnings, 0, "la réserve ne touche pas de cash prize");
  winner.playerIds = winner.playerIds.filter((id) => id !== reserveP.id);
  delete state.players[reserveP.id];
  state.career.currentRun = null;
}

// Mercato IA : les orgs riches achètent aux équipes plus pauvres (de leur région ou de l'étranger), l'utilisateur n'est pas touché.
{
  const world = structuredClone({ players: state.players, teams: state.teams, prospects: state.career.prospects, retired: {}, coachPool: [] });
  const budgets = { ...state.career.budgets };
  const before = { ...budgets };
  const userTeam = world.teams.find((t) => t.id === state.career.userTeamId);
  const userRoster = [...(userTeam?.playerIds ?? [])];
  const moves = runAiMarket(world, budgets, { window: "postWorlds", season: 99, skipTeamIds: [state.career.userTeamId] }, () => 0);
  assert.ok(moves.length > 0, "au moins un transfert entre équipes IA");
  assert.deepEqual(world.teams.find((t) => t.id === state.career.userTeamId)?.playerIds, userRoster, "roster utilisateur intact");
  for (const m of moves) {
    const [buyer, seller] = [m.toTeamId, m.fromTeamId].map((id) => world.teams.find((t) => t.id === id));
    assert.ok(buyer?.playerIds.includes(m.playerId) && !seller?.playerIds.includes(m.playerId), "le joueur a changé d'équipe");
    // Transferts internationaux autorisés (point 12) : le drapeau international suit les régions.
    // Agent libre signé (fromTeamId null) : pas de vendeur, donc jamais international.
    assert.equal(Boolean(m.international), Boolean(seller) && buyer?.region !== seller?.region, "transfert international signalé");
    if (m.international) assert.ok(world.players[m.playerId].contract.salary >= salaryFor(ovrOf(world.players[m.playerId]), world.players[m.playerId].region), "un joueur parti à l'étranger garde au moins son salaire");
    if (seller?.org) assert.ok(before[buyer.id] > before[seller.id], "l'acheteur est plus riche que le vendeur");
    else assert.equal(m.total, 0, "joueur sans org : gratuit");
  }
  const involved = new Set(moves.flatMap((m) => [m.toTeamId, m.fromTeamId]));
  const touched = world.teams.filter((t) => involved.has(t.id));
  assert.ok(touched.every((t) => rosterOk(t)), "rosters complets après le mercato IA");
  assert.ok(Object.keys(budgets).every((id) => !world.teams.find((t) => t.id === id)?.org || budgets[id] >= Math.min(0, before[id])), "aucun achat au-delà du budget");
}

// Personnalité des joueurs, objectifs de saison et protection des petites équipes (sim/personality.js, sim/objectives.js).
{
  const players = Object.values(state.players).filter((p) => p.role !== "coach");
  const fresh = (/** @type {any} */ p) => ({ ...p, trait: undefined, homeClubId: undefined });
  assert.equal(traitOf(fresh(players[0])), traitOf(fresh(players[0])), "trait stable pour un même joueur");
  const counts = Object.fromEntries(PERSONALITY.traits.map((t) => [t.key, 0]));
  for (const p of players) counts[traitOf(fresh(p))]++;
  assert.ok(Object.values(counts).every((n) => n > players.length * 0.1), "les quatre traits existent");
  // Négociation : même joueur, même équipe, seul le trait change.
  const userTeam = state.teams.find((t) => t.id === state.career.userTeamId);
  const other = state.teams.find((t) => t.org !== false && t.id !== userTeam?.id && t.region === userTeam?.region && t.playerIds.length);
  const world = { players: state.players, teams: state.teams, prospects: [], retired: {} };
  const target = /** @type {any} */ (state.players[other.playerIds[0]]);
  const saved = { trait: target.trait, homeClubId: target.homeClubId };
  const terms = { seasons: 2, salary: 0, position: positionOf(target) };
  const demandAs = (/** @type {string} */ trait, home = false) => {
    target.trait = trait;
    target.homeClubId = home ? other.id : undefined;
    return contractDemand(world, target, userTeam, terms);
  };
  const base = demandAs("balanced");
  assert.ok(demandAs("money") >= base * 1.15, "cherche l'argent : il demande plus");
  assert.ok(demandAs("loyal") > base && demandAs("loyal", true) > demandAs("loyal"), "fidèle : plus cher à faire partir, encore plus de son club formateur");
  target.trait = "loyal";
  assert.ok(renewalDemand(world, target, other, terms) < (target.trait = "balanced", renewalDemand(world, target, other, terms)), "fidèle : prolonge moins cher");
  Object.assign(target, saved);
  if (saved.trait === undefined) delete target.trait;
  if (saved.homeClubId === undefined) delete target.homeClubId;
  // Club formateur : un jeune qui signe son premier contrat devient parfois fidèle.
  const kid = /** @type {any} */ ({ id: "kid", age: 15 });
  markFirstClub(kid, "club-a", () => 0);
  assert.equal(kid.homeClubId, "club-a");
  assert.equal(traitOf(kid), "loyal", "jeune lancé par son club : fidèle");
  markFirstClub(kid, "club-b", () => 0);
  assert.equal(kid.homeClubId, "club-a", "un seul club formateur");
  assert.ok(isHomeClub(kid, "club-a") && !isHomeClub(kid, "club-b"));

  // Objectifs : selon la mentalité et le niveau, pour toutes les équipes.
  const gm = state.teams.find((t) => t.org !== false && t.id !== state.career.userTeamId);
  const gmStyle = clubOf(gm).style;
  clubOf(gm).style = "superTeam";
  assert.equal(goalFor(gm, state.teams, state.players), "title", "super team : un titre");
  clubOf(gm).style = "contender";
  const order = DYNAMIC_GOALS.order;
  assert.ok(order.indexOf(goalFor(gm, state.teams, state.players)) >= order.indexOf("regionTop4"), "contender : au moins le top 4 de la région");
  clubOf(gm).style = gmStyle;
  const trio = state.teams.find((t) => t.org === false);
  assert.ok(Object.keys(SEASON_GOALS).includes(goalFor(trio, state.teams, state.players)), "une équipe sans org a aussi un objectif");
  const region = state.teams.filter((t) => t.region === trio.region);
  const fakeResult = {
    splits: [{ opens: [{ ranking: [trio.id] }], major: { field: [], ranking: [] } }, { opens: [], major: null }],
    totals: Object.fromEntries(region.map((t, i) => [t.id, t.id === trio.id ? 0 : 100 - i])),
    worlds: { field: [], ranking: [] },
  };
  assert.equal(goalMet("openTop8", trio, fakeResult, state.teams), true, "vainqueur d'un Open : top 8 atteint");
  assert.equal(goalMet("major", trio, fakeResult, state.teams), false, "pas de Major joué");
  assert.equal(goalMet("notLast", trio, fakeResult, state.teams), false, "dernier de la région");
  const report = evaluateGoals({ [trio.id]: "notLast" }, fakeResult, state.teams);
  assert.deepEqual(report.summary, { met: 0, failed: 1 });
  assert.deepEqual(recruitNeed(trio, { players: state.players, stats: {}, events: [], goalMet: { [trio.id]: false } }), { count: 1, reason: "missedGoal" }, "trio qui rate son objectif : il bouge");
  assert.equal(recruitNeed(trio, { players: state.players, stats: {}, events: [] }).count, 0, "trio sans déclencheur : il ne bouge pas");

  // Mercato IA : une petite équipe qui a vendu à la fenêtre précédente ne vend pas ; un fidèle (tirage 0) reste.
  const w = structuredClone({ players: state.players, teams: state.teams, prospects: state.career.prospects, retired: {}, coachPool: [] });
  const small = w.teams.filter((t) => isSmallTeam(t)).map((t) => t.id);
  const sales = Object.fromEntries(small.slice(0, Math.ceil(small.length / 2)).map((id) => [id, windowIndex(99, "postWorlds") - 1]));
  const cooled = new Set(Object.keys(sales));
  const goalMetAll = Object.fromEntries(w.teams.map((t) => [t.id, false]));
  const moves = runAiMarket(w, { ...state.career.budgets }, { window: "postWorlds", season: 99, skipTeamIds: [state.career.userTeamId], goalMet: goalMetAll, sales }, () => 0);
  assert.ok(moves.some((m) => m.reason === "missedGoal"), "des équipes bougent sur un objectif raté");
  assert.ok(moves.every((m) => !m.fromTeamId || !cooled.has(m.fromTeamId)), "pas de vente juste après une vente");
  assert.ok(moves.filter((m) => m.kind !== "coach" && m.fromTeamId).every((m) => traitOf(w.players[m.playerId]) !== "loyal"), "un fidèle reste");
  for (const m of moves.filter((x) => x.kind !== "coach")) {
    const [buyer, seller] = [m.toTeamId, m.fromTeamId].map((id) => w.teams.find((t) => t.id === id));
    if (buyer?.org === false) assert.ok(!seller || seller.org === false, "une équipe sans org ne prend qu'à un autre trio ou un agent libre");
    if (m.fromTeamId && moves.some((x) => x !== m && x.fromTeamId === m.fromTeamId)) assert.fail("une vente par équipe et par fenêtre");
  }
}

// Mentalités de recrutement : super team, contender, projet jeune autour d'un vétéran, petit poucet.
{
  const org = (id) => ({ id, region: "EU", playerIds: [], rating: 0 });
  assert.equal(initialStyle(org("gentle-mates"), state.players), "superTeam");
  assert.equal(initialStyle(org("team-falcons"), state.players), "superTeam");
  assert.equal(initialStyle(org("karmine-corp"), state.players), "youthProject");
  assert.equal(initialStyle(org("team-vitality"), state.players), "contender");
  assert.equal(initialStyle(org("ogc-fc"), state.players), "underdog");
  assert.equal(styleKeyOf({ ...org("x"), org: false }), null, "équipe sans org : pas de mentalité");
  const player = (age, ovr, potential) => ({ age, potential, stats: Object.fromEntries(Object.keys(state.players["eu-zen"].stats).map((k) => [k, ovr])) });
  const kid = player(17, 75, 92);
  const veteran = player(27, 84, 84);
  const mid = player(22, 84, 86);
  assert.ok(fitsProject(kid, "youthProject", [veteran]), "projet jeune : un jeune à fort potentiel");
  assert.ok(!fitsProject(mid, "youthProject", [veteran]), "projet jeune : pas de joueur de 22 ans sans potentiel");
  assert.ok(fitsProject(veteran, "youthProject", [kid]), "projet jeune : un vétéran s'il n'y en a pas");
  assert.ok(!fitsProject(veteran, "youthProject", [player(26, 80, 80)]), "projet jeune : un seul vétéran");
  assert.ok(recruitValue(kid, "youthProject") > recruitValue(kid, "superTeam"), "projet jeune : le potentiel compte");
}

// Projet jeune détecté : un vétéran et deux jeunes dans le trio. Déclencheurs du mercato IA.
{
  const players = {
    v: { id: "v", age: 27, potential: 85, stats: { ...state.players["eu-zen"].stats }, contract: { salary: 0, seasonsLeft: 1 } },
    y1: { id: "y1", age: 17, potential: 92, stats: { ...state.players["eu-zen"].stats }, contract: { salary: 0, seasonsLeft: 1 } },
    y2: { id: "y2", age: 18, potential: 90, stats: { ...state.players["eu-zen"].stats }, contract: { salary: 0, seasonsLeft: 1 } },
  };
  const trio = { id: "some-org", region: "EU", playerIds: ["v", "y1", "y2"], rating: 0 };
  assert.equal(initialStyle(trio, /** @type {any} */ (players)), "youthProject", "1 vétéran + 2 jeunes : projet jeune");

  // Un titulaire mal noté décroche ; un trio en forme ne bouge pas.
  const fine = { v: { games: 20, score: 120 }, y1: { games: 20, score: 120 }, y2: { games: 20, score: 120 } };
  assert.equal(weakLinks(trio, /** @type {any} */ (players), fine).length, 0, "trio en forme : personne ne décroche");
  const bad = { ...fine, y2: { games: 20, score: 80 } };
  assert.deepEqual(weakLinks(trio, /** @type {any} */ (players), bad).map((p) => p.id), ["y2"], "note de 4 : il décroche");

  // Super team éliminée avant le bracket final : 2 changements ; contender absente d'un Major : 1.
  const saved = state.career.clubs;
  state.career.clubs = { "some-org": { style: "superTeam", revenueFactor: 1 } };
  const ranking = Array.from({ length: 16 }, (_, i) => (i === 11 ? "some-org" : `t${i}`));
  const ctx = { players: /** @type {any} */ (players), stats: fine, events: [{ kind: /** @type {const} */ ("major"), field: ranking, ranking }] };
  assert.deepEqual(recruitNeed(trio, ctx), { count: 2, reason: "eliminated" }, "super team 12e d'un Major : 2 changements");
  const won = [...ranking].sort((a) => (a === "some-org" ? -1 : 0));
  assert.equal(recruitNeed(trio, { ...ctx, events: [{ kind: "major", field: won, ranking: won }] }).count, 0, "super team qui gagne : pas de mercato");
  state.career.clubs["some-org"].style = "contender";
  const without = ranking.filter((id) => id !== "some-org");
  assert.deepEqual(recruitNeed(trio, { ...ctx, events: [{ kind: "major", field: without, ranking: without }] }), { count: 1, reason: "missedMajor" }, "contender sans Major : 1 changement");
  state.career.clubs = saved;
}

// Événements financiers : une org très endettée fait banqueroute (3 jeunes + 1 vétéran) ; un sponsor augmente les revenus.
{
  const world = structuredClone({ players: state.players, teams: state.teams, prospects: state.career.prospects, retired: {}, coachPool: [] });
  const saved = state.career.clubs;
  state.career.clubs = {};
  const team = world.teams.find((t) => t.org !== false && t.id !== state.career.userTeamId && t.region === "EU");
  const budgets = { ...state.career.budgets, [team.id]: -1000 };
  // rng : 0,1 → banqueroute (pas de pause : 0,5 > pauseShare), puis 0,5 pour la pause.
  const draws = [0.1, 0.5];
  const events = rollClubEvents({ ...world, teams: [team] }, budgets, { season: 3, userTeamId: state.career.userTeamId }, () => draws.shift() ?? 0.99);
  assert.ok(events.some((e) => e.teamId === team.id && e.kind === "bankruptcy"), "banqueroute tirée");
  assert.equal(budgets[team.id], 0, "banqueroute : budget à 0");
  assert.equal(clubOf(team).style, "youthProject", "banqueroute : projet jeune");
  const roster = team.playerIds.map((id) => world.players[id]);
  assert.ok(roster.filter((p) => p.age <= 20).length >= 2, "banqueroute : des jeunes");
  assert.ok(!team.coachId, "banqueroute : plus de coach");

  const rich = world.teams.find((t) => t.id === "gentle-mates" && t.id !== state.career.userTeamId) ?? world.teams.find((t) => t.org !== false && t.id !== team.id && t.id !== state.career.userTeamId);
  state.career.clubs = { [rich.id]: { style: "contender", revenueFactor: 1 } };
  const budgets2 = { ...state.career.budgets, [rich.id]: 500 };
  rollClubEvents({ ...world, teams: [rich] }, budgets2, { season: 3, userTeamId: state.career.userTeamId }, () => 0.01);
  assert.ok(state.career.clubs[rich.id].revenueFactor > 1 && state.career.clubs[rich.id].rebuild === "sponsor", "nouveau sponsor : revenus en hausse et un renfort");

  // Club de l'utilisateur : mêmes chances qu'une org IA (ici un tirage qui tombe sur le sponsor), sans effet sur le roster.
  const mine = world.teams.find((t) => t.org !== false && t.id !== team.id);
  state.career.clubs = { [mine.id]: { style: "contender", revenueFactor: 1 } };
  const roster0 = [...mine.playerIds];
  const [sponsor] = rollClubEvents({ ...world, teams: [mine] }, { ...state.career.budgets, [mine.id]: 500 }, { season: 3, userTeamId: mine.id }, () => CLUB_EVENTS.sponsor.chance / 2);
  assert.equal(sponsor?.kind, "sponsor", "club de l'utilisateur : même tirage qu'une org IA");
  assert.deepEqual(mine.playerIds, roster0, "club de l'utilisateur : roster intact");
  assert.ok(!state.career.clubs[mine.id].rebuild, "club de l'utilisateur : pas de renfort automatique");
  state.career.clubs = saved;
}

// Bilan des régions (point 16) : saisons 5 et 10, 16 slots de Major et 15 places Worlds conservés, ±1 au plus.
{
  const reviews = state.career.history.filter((h) => h.regionReview);
  assert.deepEqual(reviews.map((h) => h.season), [5, 10], "un bilan toutes les 5 saisons");
  for (const { regionReview: r } of reviews) {
    for (const kind of ["major", "worlds"]) {
      const sum = (/** @type {Record<string, number>} */ o) => Object.values(o).reduce((a, b) => a + b, 0);
      assert.equal(sum(r.after[kind]), sum(r.before[kind]), `total de slots ${kind} conservé`);
      assert.ok(Object.keys(r.after[kind]).every((reg) => Math.abs(r.after[kind][reg] - r.before[kind][reg]) <= 1 && r.after[kind][reg] >= 1), "±1 slot par bilan, 1 au moins");
    }
  }
  assert.deepEqual(state.career.currentRun ? null : state.career.regionSlots, reviews.at(-1).regionReview.after, "la saison suivante lit la dernière répartition");
  // Une région en plein essor gagne un slot, la plus faible en perd un.
  const next = reallocateSlots({ EU: 5, NA: 4, APAC: 1, SSA: 1 }, { EU: 0.3, NA: 0.3, APAC: 0.35, SSA: 0.05 });
  assert.deepEqual(next, { EU: 4, NA: 4, APAC: 2, SSA: 1 }, "réallocation vers la région en essor");
  console.log("Bilans des régions :", reviews.map((h) => `S${h.season} Major ${JSON.stringify(h.regionReview.after.major)}`).join(" | "));
}

// Nouvelles structures (point 15) : une grosse org reprend le meilleur roster sans org de MENA et reconstruit.
{
  const world = structuredClone({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] });
  const budgets = { ...state.career.budgets };
  const saved = state.career.clubs;
  state.career.clubs = structuredClone(saved ?? {});
  const arrived = {};
  // 1er tirage : arrivée ; 2e : choix de l'org parmi celles possibles (0,99 = la dernière, Al Qadsiah).
  const draws = [0, 0.99];
  const formerTeams = [];
  const count = world.teams.length;
  const [event] = rollNewOrgs(world, budgets, { season: 3, userTeamId: state.career.userTeamId, arrived, formerTeams }, () => draws.shift() ?? 0);
  const team = world.teams.find((t) => t.id === event.teamId);
  const old = formerTeams[0];
  assert.equal(event.kind, "newOrgGiant", "grosse org internationale");
  assert.ok(team && team.org && team.name === "Al Qadsiah" && team.region === "MENA", "l'org reprend une équipe de MENA");
  assert.equal(state.career.clubs[team.id].rebuild, "mega", "reconstruction au prochain mercato");
  assert.equal(team.id, "al-qadsiah-mena", "nouvelle équipe avec son propre id (et donc son logo)");
  assert.ok(old && old.id === team.formerTeamId && old.name !== team.name && !world.teams.some((t) => t.id === old.id), "l'ancienne équipe garde son id et son nom, hors jeu");
  assert.equal(world.teams.length, count, "autant d'équipes qu'avant");
  assert.ok(team.playerIds.length > 0 && team.playerIds.every((id) => world.players[id].teamId === team.id), "le roster passe à la nouvelle équipe");
  assert.equal(arrived[old.id].id, team.id, "arrivée enregistrée sous l'id de l'équipe reprise");
  assert.deepEqual(rollNewOrgs(world, budgets, { season: 3, userTeamId: "", arrived, formerTeams }, () => 0.99), [], "pas d'arrivée si le tirage échoue");
  // Aucune nouvelle org n'existe déjà dans le jeu (ex. Gen.G, BIG).
  const base = readJson("teams.json").map((t) => t.name.toLowerCase());
  for (const o of NEW_ORGS.orgs) assert.ok(!base.some((n) => n === o.name.toLowerCase() || n.startsWith(o.name.toLowerCase() + " ")), o.name + " n'est pas déjà dans teams.json");
  state.career.clubs = saved;
  console.log("Nouvelles structures arrivées en carrière :", Object.values(state.career.newOrgs ?? {}).map((o) => `${o.name} (S${o.season})`).join(", ") || "aucune");
}

const ages = Object.values(state.players).map((p) => p.age);
const steady = retiredPerSeason.slice(4);
const avg = steady.reduce((a, b) => a + b, 0) / steady.length;
const fromProspects = state.career.history.flatMap((h) => h.offseason.newcomers).filter((n) => n.fromProspects).length;
console.log("Retraites par saison :", retiredPerSeason.join(", "), `(moyenne saisons 5+ : ${avg.toFixed(1)})`);
console.log("Âges actifs : min", Math.min(...ages), "max", Math.max(...ages), "moyenne", (ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1));
console.log("Prospects en attente :", state.career.prospects.length, "| arrivées issues des prospects :", fromProspects);
console.log("Cracks générés :", state.career.history.reduce((s, h) => s + h.offseason.cracks.length, 0), `sur ${SEASONS} saisons`);
console.log("Offres reçues par l'utilisateur :", offersSeen, `sur ${SEASONS} saisons | gain max d'un jeune pro sur une saison : +${maxYoungGain.toFixed(1)}`);
console.log("Contrats de l'utilisateur renouvelés :", renewalsDone, `sur ${SEASONS} saisons`);
console.log("Retraités devenus coachs :", retiredToCoach, "| coachs en poste issus de joueurs (fin) :", exProCoaches, "| coachs libres :", poolSize);
// Trophées : stat dédiée d'abord, note en cas d'égalité ; stats des Worlds = saison moins l'instantané d'avant.
{
  const line = (games, goals, saves, assists, score) => ({ games, goals, saves, assists, points: 0, mvps: 0, score });
  const seasonStats = {
    a: line(30, 45, 15, 10, 210), // note 7, 1,5 but par manche
    b: line(30, 30, 36, 30, 180), // note 6, 1,2 arrêt, 1 passe
    c: line(30, 45, 15, 10, 150), // même stat que a, note plus basse
    d: line(10, 40, 40, 40, 100), // trop peu de manches
  };
  const candidates = [{ id: "a", teamId: "x", proYears: 3 }, { id: "b", teamId: "y", proYears: 0 }, { id: "c", teamId: "x", proYears: 2 }, { id: "d", teamId: "x", proYears: 0 }];
  const before = { a: line(24, 36, 12, 8, 170), c: line(24, 36, 12, 8, 110), d: line(10, 40, 40, 40, 100) };
  const worlds = worldsStats(seasonStats, before);
  assert.deepEqual([worlds.a.games, worlds.c.score], [6, 40]);
  const won = Object.fromEntries(computeAwards({ candidates, seasonStats, worldsStats: worlds, championId: "x" }).map((a) => [a.kind, a.playerId]));
  assert.deepEqual(won, { seasonMvp: "a", worldsMvp: "a", bestStriker: "a", bestPlaymaker: "b", bestDefender: "b", rookie: "b" });
}

// Blessures : le blessé sort du trio, le remplaçant ou le coach entre ; sans personne, il joue diminué.
{
  const mk = (/** @type {string} */ id, /** @type {number} */ ovr) => /** @type {any} */ ({ id, stats: Object.fromEntries(Object.keys(state.players["eu-zen"].stats).map((k) => [k, ovr])) });
  const players = /** @type {any} */ ({ a: mk("a", 90), b: mk("b", 85), c: mk("c", 80), d: mk("d", 70), k: mk("k", 50) });
  const team = { playerIds: ["a", "b", "c", "d"], coachId: "k" };
  players.a.injury = { eventsLeft: 2 };
  assert.deepEqual(lineupIds(team, players), ["b", "c", "d"], "le remplaçant remplace le blessé");
  const trio = { playerIds: ["a", "b", "c"], coachId: "k" };
  assert.deepEqual(lineupIds(trio, players), ["b", "c", "k"], "sans remplaçant, le coach joue");
  const alone = { playerIds: ["a", "b", "c"], coachId: null };
  assert.deepEqual(lineupIds(alone, players), ["b", "c", "a"], "personne d'autre : le blessé joue");
  assert.ok(Math.abs(teamRating(alone, players) - teamRating({ ...alone }, { ...players, a: mk("a", 90 - INJURY.playHurtMalus) })) < 1e-9, "malus du blessé");
  // Le compteur baisse à chaque événement ; la fenêtre ne crée pas de blessure.
  const never = () => 0.99;
  advanceInjuries([team], players, {}, never);
  assert.equal(players.a.injury.eventsLeft, 1);
  advanceInjuries([team], players, { rollNew: false }, () => 0);
  assert.ok(!isInjured(players.a) && !isInjured(players.b), "guéri, aucune blessure tirée à la fenêtre");
  const hurt = advanceInjuries([team], players, {}, () => 0);
  assert.equal(hurt.length, 4, "tirage forcé : tout le roster se blesse");
  healAll(players);
  assert.ok(Object.values(players).every((p) => !isInjured(p)), "intersaison : tout le monde guéri");
  // Fréquence réelle sur le monde entier : environ chancePerEvent par joueur et par événement.
  let count = 0, rolls = 0;
  for (let e = 0; e < 200; e++) {
    count += advanceInjuries(state.teams, state.players).length;
    rolls += state.teams.reduce((n, t) => n + t.playerIds.length, 0);
  }
  healAll(state.players);
  console.log("Blessures : " + (100 * count / rolls).toFixed(2) + " % des joueurs valides par événement");
}

// Section 7 : retraite des coachs à partir de 50 ans, maladies longues, décès, décès du dirigeant.
{
  assert.equal(coachRetirementChance(49), 0, "pas de retraite de coach avant 50 ans");
  assert.ok(coachRetirementChance(50) > 0 && coachRetirementChance(70) > coachRetirementChance(50), "retraite de coach possible dès 50 ans, plus probable ensuite");
  // Courbe des décès : très faible avant 80 ans, ≈ 90 % à 90 ans, 99 % à 125 ans, jamais 100 %.
  assert.ok(deathShare(79) < 0.2 && Math.abs(deathShare(90) - 0.9) < 1e-9 && Math.abs(deathShare(125) - 0.99) < 1e-9);
  assert.ok(deathShare(200) < 1 && deathChance(150) < 1, "jamais 100 %");
  for (let a = 20; a < 140; a++) assert.ok(deathShare(a + 1) >= deathShare(a), "courbe croissante");
  // Un retraité de 120 ans meurt avec un tirage sous la chance de l'année ; un retraité devenu coach n'est tiré que comme coach.
  const world = /** @type {any} */ ({
    players: { k: { id: "k", name: "K", role: "coach", age: 60, region: "EU" } }, coachPool: [],
    teams: [{ id: "t", name: "T", region: "EU", playerIds: [], coachId: "k" }],
    retired: { old: { name: "Old", age: 25, teamName: "T", teamId: "t", region: "EU", season: 1 }, k: { name: "K", age: 25, teamName: "T", region: "EU", season: 1 } },
  });
  const deaths = rollDeaths(world, 96, () => deathChance(120) / 2);
  assert.deepEqual(deaths.map((d) => d.id), ["old"], "seul le centenaire décède");
  assert.equal(world.retired.old.deathAge, 120);
  rollDeaths(world, 96, () => 0);
  assert.equal(world.teams[0].coachId, null, "coach mort en poste : l'équipe n'a plus de coach");
  assert.equal(world.retired.k.diedSeason, 96);
  // Maladie longue : absent plusieurs événements (même à l'intersaison), puis −10 à −15 d'OVR et de potentiel.
  const p = /** @type {any} */ ({ id: "p", name: "P", age: 22, potential: 90, stats: { ...state.players["eu-zen"].stats } });
  const team = { playerIds: ["p"] };
  const ovr0 = ovrOf(p);
  const fallen = advanceIllnesses([team], { p }, {}, () => 0).fallen;
  assert.equal(fallen.length, 1);
  assert.ok(isIll(p) && isInjured(p), "malade = indisponible");
  healAll({ p });
  assert.ok(isIll(p), "une maladie longue ne guérit pas à l'intersaison");
  const { ovrLoss } = p.illness;
  let back = [];
  for (let e = 0; e < 8 && !back.length; e++) back = advanceIllnesses([team], { p }, {}, () => 0.99).recovered;
  assert.equal(back.length, 1, "retour au bout de 4 à 8 événements");
  assert.ok(ovrLoss >= 10 && ovrLoss <= 15 && Math.abs(ovr0 - ovrOf(p) - ovrLoss) < 1, "perte de 10 à 15 d'OVR");
  assert.ok(ovrOf(p) <= p.potential, "potentiel au-dessus de l'OVR");
  // Décès du dirigeant de l'org de l'utilisateur : plus d'org, plus d'argent ; un Major gagné la fait revenir.
  const saved = state.career.clubs;
  state.career.clubs = {};
  const w = structuredClone({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] });
  const mine = w.teams.find((t) => t.org !== false);
  const budgets = { [mine.id]: 800 };
  const withdrawn = {};
  const [ceo] = rollCeoDeaths({ ...w, teams: [mine] }, budgets, { season: 4, userTeamId: mine.id, withdrawn }, () => 0);
  assert.equal(ceo.kind, "ceoDeath");
  assert.equal(mine.org, false, "l'org se retire");
  assert.equal(budgets[mine.id], 0, "l'utilisateur perd son argent");
  assert.ok(mine.playerIds.every((id) => w.players[id].contract.salary === 0), "plus de salaires");
  assert.deepEqual(returnWithdrawnOrgs(w, budgets, { result: { splits: [], worlds: { ranking: ["x"] } }, withdrawn, userTeamId: mine.id }), [], "pas de retour sans titre");
  const [back2] = returnWithdrawnOrgs(w, budgets, { result: { splits: [{ major: { ranking: [mine.id] } }], worlds: { ranking: ["x"] } }, withdrawn, userTeamId: mine.id });
  assert.equal(back2?.kind, "ceoReturn", "Major gagné : l'org revient");
  assert.ok(mine.org !== false && budgets[mine.id] > 0 && !withdrawn[mine.id], "de nouveau une org, avec un budget");
  state.career.clubs = saved;
}

// Effectif, réserve, clause Remplaçant et prêts (docs/design.md, section 1 « Effectif, réserve et prêts »).
{
  const base = state.players["eu-zen"];
  const mk = (/** @type {string} */ id, /** @type {number} */ ovr, /** @type {string} */ teamId, salary = 100) => /** @type {any} */ ({
    ...structuredClone(base), id, name: id, teamId, teamName: teamId, age: 20, potential: 99, careerEarnings: 0, injury: undefined,
    stats: Object.fromEntries(Object.keys(base.stats).map((k) => [k, ovr])),
    contract: { teamId, salary, seasonsLeft: 2 },
  });
  const players = /** @type {any} */ ({});
  const add = (/** @type {any} */ p) => (players[p.id] = p);
  ["u1", "u2", "u3", "u4", "u5", "u6"].forEach((id, i) => add(mk(id, 88 - 3 * i, "me")));
  add({ ...mk("uk", 50, "me"), role: "coach" });
  ["h1", "h2", "h3"].forEach((id, i) => add(mk(id, 74 - i, "host")));
  ["r1", "r2", "r3"].forEach((id, i) => add(mk(id, 80 - i, "rich")));
  add(mk("r4", 76, "rich"));
  add(mk("r5", 75, "rich"));
  ["p1", "p2", "p3"].forEach((id, i) => add(mk(id, 70 - i, "poor")));
  const me = { id: "me", name: "Me", region: "EU", org: true, playerIds: ["u1", "u2", "u3", "u4", "u5", "u6"], coachId: "uk", rating: 0 };
  const host = { id: "host", name: "Host", region: "EU", org: true, playerIds: ["h1", "h2", "h3"], coachId: null, rating: 0 };
  const rich = { id: "rich", name: "Rich", region: "EU", org: true, playerIds: ["r1", "r2", "r3", "r4", "r5"], coachId: null, rating: 0 };
  const poor = { id: "poor", name: "Poor", region: "EU", org: true, playerIds: ["p1", "p2", "p3"], coachId: null, rating: 0 };
  const world = /** @type {any} */ ({ players, teams: [me, host, rich, poor], prospects: [], retired: {}, coachPool: [] });
  const budgets = { me: 5000, host: 1000, rich: 9000, poor: 500 };

  // Effectif illimité : 3 titulaires, 1 remplaçant, le reste en réserve ; seuls 3 + 1 + le coach sont récompensés.
  assert.deepEqual(squadOf(me, players), { starters: ["u1", "u2", "u3"], bench: ["u4"], reserve: ["u5", "u6"] }, "3 + 1 + réserve, selon l'OVR");
  assert.deepEqual(rewardedIds(me, players), ["u1", "u2", "u3", "u4", "uk"], "titres et cash prizes : 3 + 1 + coach");
  // Rôles choisis : ils passent avant l'OVR ; 3 titulaires choisis au plus.
  setSquadRole(world, "me", "u6", "starter");
  assert.ok(squadOf(me, players).starters.includes("u6"), "titulaire choisi malgré son OVR");
  setSquadRole(world, "me", "u1", "reserve");
  assert.ok(squadOf(me, players).reserve.includes("u1") && !lineupIds(me, players).includes("u1"), "la réserve ne joue pas");
  ["u2", "u3", "u4"].forEach((id) => setSquadRole(world, "me", id, "starter"));
  assert.equal(Object.values(players).filter((p) => p.contract.role === "starter").length, 3, "3 titulaires choisis au plus");
  // Tout le monde blessé sauf la réserve : remplaçant, puis coach, puis réserve.
  for (const id of ["u2", "u3", "u4", "u5", "u6"]) players[id].injury = { eventsLeft: 1 };
  assert.deepEqual(lineupIds(me, players), ["uk", "u1", "u2"], "blessés : le coach puis la réserve entrent avant de faire jouer un blessé");
  for (const id of ["u2", "u3", "u4", "u5", "u6"]) delete players[id].injury;
  for (const id of me.playerIds) delete players[id].contract.role;

  // Clause Remplaçant : −25 % de salaire, refusée par un joueur qui serait titulaire.
  const strong = mk("strong", 90, "rich"), weak = mk("weak", 70, "rich");
  assert.ok(wouldStart(world, me, strong) && !wouldStart(world, me, weak), "titulaire potentiel : OVR au-dessus du 3e titulaire");
  const plain = contractDemand(world, weak, me, { seasons: 2, salary: 0 });
  assert.equal(contractDemand(world, weak, me, { seasons: 2, salary: 0, bench: true }), Math.round(plain * CONTRACT_TALKS.benchFactor), "clause Remplaçant : salaire réduit");

  // Prêt : seulement la réserve, un hôte que le joueur renforce, 1 prêté par club, salaire 60/40.
  const market = /** @type {any} */ ({ window: "preseason", season: 1, userTeamId: "me", offers: [], candidates: [], seq: 0, bids: [], worldsField: [] });
  assert.ok("error" in (loanOut(world, market, "u1", "host", budgets) ?? {}), "un titulaire ne se prête pas");
  assert.ok(loanHosts(world, market, players.u5, budgets).some((t) => t.id === "host"), "l'hôte accepte un joueur qui le renforce");
  assert.equal(loanOut(world, market, "u5", "host", budgets), null, "prêt de la réserve");
  assert.ok(host.playerIds.includes("u5") && !me.playerIds.includes("u5") && players.u5.loan.fromTeamId === "me", "le joueur part chez l'hôte");
  assert.ok("error" in (loanOut(world, market, "u6", "host", budgets) ?? {}), "un seul prêté par club");
  assert.equal(salaryShare(players.u5, "me"), 60, "le prêteur paie 60 %");
  assert.equal(salaryShare(players.u5, "host"), 40, "l'hôte paie 40 %");
  assert.equal(payrollOf(players, host), 3 * 100 + 40, "masse salariale de l'hôte : 40 % du prêté");
  assert.ok(!rewardedIds(host, players).includes("u5"), "le prêté ne touche ni titres ni cash prizes chez l'hôte");
  assert.ok(!searchTargets(world, market, { kind: "player" }).some((x) => x.player.id === "u5"), "un joueur prêté n'est pas à vendre");

  // Prêts IA : l'org riche prête sa réserve à une équipe plus pauvre de sa région.
  setSquadRole(world, "me", "u6", "reserve");
  const ai = runAiLoans(world, budgets, { season: 1, skipTeamIds: ["me"] }, () => 0);
  assert.ok(ai.some((m) => m.kind === "loan" && m.playerId === "r5" && m.fromTeamId === "rich" && m.toTeamId === "poor"), "prêt IA vers une équipe plus pauvre");

  // Fin de saison : tout le monde rentre, en réserve de son club.
  assert.deepEqual(returnAllLoans(world).sort(), ["r5", "u5"], "les prêts se terminent à la fin de la saison");
  assert.ok(me.playerIds.includes("u5") && !players.u5.loan && players.u5.teamId === "me", "retour au club prêteur");
  assert.ok(rich.playerIds.includes("r5") && !poor.playerIds.includes("r5"), "retour du prêt IA");
}

console.log("OK");
