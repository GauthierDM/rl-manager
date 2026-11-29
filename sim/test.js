// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/test.js
// Simule plusieurs saisons complètes et vérifie les règles joueurs (docs/design.md, section 1).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../core/state.js";
import { buildBaseData } from "../data/loader.js";
import { ovrOf, shiftOvr } from "../data/players.js";
import { snapshotWorld } from "../data/careerStore.js";
import { ROSTER, POSITIONS } from "../data/playerRules.js";
import { lineupIds, rosterTarget, teamRating } from "./lineup.js";
import { runSeason, applySeason } from "./career.js";
import { retirementChance } from "./retirement.js";
import { drawNormalPotential, drawCrackPotential } from "./regens.js";
import { resultsDelta, progressPlayer } from "./progression.js";
import { coachModifier } from "./coach.js";
import {
  openTransferWindow, acceptOffer, refuseOffer, signCandidate, marketIsBlocking, placeBid, acceptCounter, releasePlayer,
  askingPrice, searchTargets, offerContract, contractDemand, releaseCost, releaseCoach,
  offerRenewal, letContractExpire, renewalDemand, pitchProject, pitchChance,
} from "./transfers.js";
import { positionOf, positionModifier, positionMalus } from "./positions.js";
import { progressCoach, coachFromRetired, coachingCareerChance } from "./coaches.js";
import { coachingOf } from "./coach.js";
import { salaryFor } from "../data/players.js";
import { hireMissingCoaches } from "./coaches.js";
import { mustHandleMarket, refuseTransfer, signRecruit, progressDuringSeason, renewContract, eventPrize } from "./career.js";
import { startingTreasury, structureRevenue } from "../data/players.js";
import { ORG_PRIZE_SHARE, PRIZE_SHARES } from "../data/economy.js";
import { runAiMarket } from "./aiMarket.js";
import { styleKeyOf, fitsProject, recruitValue, recruitNeed, weakLinks } from "./recruiting.js";
import { initialStyle, clubOf } from "./clubs.js";
import { rollClubEvents, rollNewOrgs } from "./clubEvents.js";
import { reallocateSlots } from "../season/slots.js";
import { computeAwards, worldsStats } from "./awards.js";
import { advanceInjuries, healAll, isInjured } from "./injuries.js";
import { INJURY } from "../data/playerRules.js";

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
assert.ok(Math.abs(share(normal, (p) => p <= 84) - 0.8) < 0.02, "80 % des régens entre 70 et 84");
assert.ok(crack.every((p) => p >= 78 && p <= 99), "potentiel crack dans 78-99");
assert.ok(share(crack, (p) => p === 78) > share(crack, (p) => p === 99), "78 plus fréquent que 99");

// Retraite : bornes et effet des bons résultats.
const fake = (/** @type {number} */ age) => /** @type {any} */ ({ age, region: "EU", stats: { ...state.players["eu-zen"].stats } });
assert.equal(retirementChance(fake(30), { note: 5, worldsPlace: null, ovrDrop: 5 }), 0.8, "plafond 80 %");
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
      assert.ok(g <= 6.5, `jeune pro : +6,5 au plus (obtenu ${g.toFixed(2)})`);
      assert.ok(p.stats.mental >= mental, "le mental ne baisse pas");
      sum += g;
    }
    return sum / 2000;
  };
  const neutral = avgGain({ note: 6, worldsPlace: 12, coaching: 60 });
  const winning = avgGain({ note: 7.5, worldsPlace: 1, coaching: 60 });
  const losing = avgGain({ note: 4.9, worldsPlace: null, coaching: 60 });
  assert.ok(neutral > 0.5 && neutral < 2, `gain moyen neutre ≈ +1 (${neutral.toFixed(2)})`);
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

// Joue le rôle de l'utilisateur pendant une fenêtre : refuse les offres, signe la 1re recrue proposée.
function actAsUser() {
  for (const o of state.career.market.offers.filter((x) => x.status === "pending")) refuseTransfer(o.id);
  // Fins de contrat : prolongées (salaire large) ; aucun renouvellement automatique pour l'utilisateur.
  for (const r of (state.career.market.renewals ?? []).filter((x) => x.status === "pending")) {
    assert.equal(state.players[r.playerId].contract.seasonsLeft, 0, "contrat expiré non renouvelé automatiquement");
    renewContract(r.playerId, { seasons: 2, salary: 9999 });
    renewalsDone++;
  }
  while (mustHandleMarket()) signRecruit(state.career.market.candidates[0].id);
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
  assert.deepEqual(userAfter, userBefore.filter((id) => !report.retired.includes(id)), "roster utilisateur intact hors retraites");
  offersSeen += state.career.market.offers.length;
  actAsUser();
  assert.ok(!mustHandleMarket(), "fenêtre close une fois les décisions prises");

  // Pas de bond irréaliste : +7 au plus pour un 15-19 ans (+6 environ pour un champion du monde très bien noté).
  for (const p of Object.values(state.players)) {
    const b = ovrBefore[p.id];
    if (b && b.age >= 15 && b.age <= 19 && b.ovr >= 75) maxYoungGain = Math.max(maxYoungGain, ovrOf(p) - b.ovr);
  }
  assert.ok(state.teams.every((t) => t.playerIds.length >= rosterTarget(t) && t.playerIds.length <= ROSTER.size), "3 titulaires + 1 remplaçant (ou le coach)");
  assert.ok(state.teams.every((t) => lineupIds(t, state.players).length === ROSTER.starters), "3 titulaires par équipe");
  for (const p of Object.values(state.players)) {
    if (p.role === "coach") continue; // le mental d'un coach monte avec son coaching (potentiel de coach à part)
    assert.ok(ovrOf(p) <= p.potential + 1e-9, `${p.name} : OVR sous le potentiel`);
    assert.ok(p.potential <= 99);
  }
  assert.ok(report.potentialUps.length <= 5, "+1 potentiel pour 5 joueurs au plus");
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
  assert.equal(buyer.playerIds.length, rosterTarget(buyer), "l'acheteur libère son joueur en trop");
  assert.ok(marketIsBlocking({ market }), "roster incomplet : recrue à choisir");
  signCandidate(world, market, market.candidates[0].id);
  assert.equal(user.playerIds.length, rosterTarget(user), "roster complété par le choix de l'utilisateur");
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
  const hired = hireMissingCoaches(world, budgets, { season: 1 }, Math.random);
  assert.ok(hired.length > 0, "des équipes sans coach recrutent");
  assert.ok(hired.every((id) => coachingOf(state.players[state.teams.find((t) => t.id === id).coachId]) > 40), "jamais un coach qui affaiblit l'équipe");
  assert.ok(hired.every((id) => state.teams.find((t) => t.id === id).org !== false), "pas de recrutement sans org");
  assert.ok(without.filter((t) => t.org === false).every((t) => !t.coachId), "les équipes sans org restent sans coach");

  // Offres de l'utilisateur.
  const user = state.teams.find((t) => t.id === "karmine-corp");
  user.playerIds.pop(); // place libre dans le roster
  budgets[user.id] = 5000;
  const market = openTransferWindow(world, { window: "preseason", season: 1, userTeamId: user.id, budgets }, Math.random);
  assert.equal(market.offers.length, 0, "pas d'offre IA en pré-saison");
  const target = state.players["eu-vatira"];
  const price = askingPrice(world, target);
  assert.ok(price.fee > 330, "la star d'une équipe coûte plus que l'indemnité de base");
  const low = placeBid(world, market, target.id, Math.round(price.fee * 0.5), budgets);
  assert.equal("status" in low && low.status, "refused", "offre trop basse refusée");
  assert.ok("error" in placeBid(world, market, target.id, price.fee, budgets), "le club ne rediscute plus après un refus");
  const zen = state.players["eu-zen"];
  const zenPrice = askingPrice(world, zen);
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
  const talk = offerContract(world, market, bidId, { seasons: 2, salary: Math.round(fair * 0.9), position: "first" }, budgets);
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
  assert.equal(askingPrice(world, state.players[freeTarget]).total, 0, "joueur sans org : gratuit");
  while (user.playerIds.length < ROSTER.size) user.playerIds.push(state.teams.find((t) => t.id === "team-vitality").playerIds[0]);
  assert.ok("error" in placeBid(world, market, freeTarget, 0, budgets), "roster plein : il faut libérer");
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
  assert.ok(!searchTargets(world, market, { query: "zen" }).some((x) => x.player.id === zen.id), "ses propres joueurs ne sont pas des cibles");

  // Coachs : débaucher le coach d'une autre org (buyout, puis contrat), le vendeur en retrouve un.
  if (user.coachId) releaseCoach(world, market, budgets);
  assert.ok(!user.coachId, "coach libéré");
  const coachTarget = searchTargets(world, market, { kind: "coach", query: "Vitality" })[0];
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
  const atWorlds = state.teams.find((t) => t.id === "team-vitality").playerIds[0];
  assert.ok("error" in placeBid(world, worldsMarket, atWorlds, 1000, budgets), "une équipe qualifiée ne vend pas pendant les Worlds");
  const expiring = state.teams.find((t) => t.id === "team-heretics").playerIds.map((id) => state.players[id])[0];
  expiring.contract.seasonsLeft = 1;
  assert.equal(askingPrice(world, expiring, worldsMarket).total, 0, "fin de contrat d'une équipe non qualifiée : gratuit");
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

  // Cash prizes versés une fois : 20 % à l'org, le reste aux 3 titulaires et au coach.
  const [winner] = state.teams.filter((t) => t.org && t.id !== state.career.userTeamId);
  const budget0 = state.career.budgets[winner.id];
  const earn0 = state.players[winner.playerIds[0]].careerEarnings ?? 0;
  const open = { region: winner.region, ranking: [winner.id] };
  state.career.currentRun = { run: { splits: [{ opens: [open] }] } };
  progressDuringSeason("open");
  progressDuringSeason("open");
  const prize = eventPrize("open", 0, winner.region);
  assert.ok(Math.abs(state.career.budgets[winner.id] - budget0 - prize * ORG_PRIZE_SHARE) < 1e-9, "l'org garde 20 % du cash prize, une seule fois");
  const earned = (state.players[winner.playerIds[0]].careerEarnings ?? 0) - earn0;
  assert.ok(Math.abs(earned - (prize * (1 - ORG_PRIZE_SHARE)) / PRIZE_SHARES) < 1e-9, "un titulaire touche sa part");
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
    assert.equal(Boolean(m.international), buyer?.region !== seller?.region, "transfert international signalé");
    if (m.international) assert.ok(world.players[m.playerId].contract.salary >= salaryFor(ovrOf(world.players[m.playerId]), world.players[m.playerId].region), "un joueur parti à l'étranger garde au moins son salaire");
    if (seller?.org) assert.ok(before[buyer.id] > before[seller.id], "l'acheteur est plus riche que le vendeur");
    else assert.equal(m.total, 0, "joueur sans org : gratuit");
  }
  const involved = new Set(moves.flatMap((m) => [m.toTeamId, m.fromTeamId]));
  const touched = world.teams.filter((t) => involved.has(t.id));
  assert.ok(touched.every((t) => t.playerIds.length >= rosterTarget(t) && t.playerIds.length <= ROSTER.size), "rosters complets après le mercato IA");
  assert.ok(Object.keys(budgets).every((id) => !world.teams.find((t) => t.id === id)?.org || budgets[id] >= Math.min(0, before[id])), "aucun achat au-delà du budget");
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

// Nouvelles structures (point 15) : une grosse org reprend le meilleur roster sans org d'APAC et reconstruit.
{
  const world = structuredClone({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] });
  const budgets = { ...state.career.budgets };
  const saved = state.career.clubs;
  state.career.clubs = structuredClone(saved ?? {});
  const arrived = {};
  // 1er tirage : arrivée ; 2e : choix de l'org parmi celles possibles (0,99 = la dernière, Team One).
  const draws = [0, 0.99];
  const formerTeams = [];
  const count = world.teams.length;
  const [event] = rollNewOrgs(world, budgets, { season: 3, userTeamId: state.career.userTeamId, arrived, formerTeams }, () => draws.shift() ?? 0);
  const team = world.teams.find((t) => t.id === event.teamId);
  const old = formerTeams[0];
  assert.equal(event.kind, "newOrgGiant", "grosse org internationale");
  assert.ok(team && team.org && team.name === "Team One" && team.region === "APAC", "l'org reprend une équipe d'APAC");
  assert.equal(state.career.clubs[team.id].rebuild, "mega", "reconstruction au prochain mercato");
  assert.equal(team.id, "team-one-apac", "nouvelle équipe avec son propre id (et donc son logo)");
  assert.ok(old && old.id === team.formerTeamId && old.name !== team.name && !world.teams.some((t) => t.id === old.id), "l'ancienne équipe garde son id et son nom, hors jeu");
  assert.equal(world.teams.length, count, "autant d'équipes qu'avant");
  assert.ok(team.playerIds.length > 0 && team.playerIds.every((id) => world.players[id].teamId === team.id), "le roster passe à la nouvelle équipe");
  assert.equal(arrived[old.id].id, team.id, "arrivée enregistrée sous l'id de l'équipe reprise");
  assert.deepEqual(rollNewOrgs(world, budgets, { season: 3, userTeamId: "", arrived, formerTeams }, () => 0.99), [], "pas d'arrivée si le tirage échoue");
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

console.log("OK");
