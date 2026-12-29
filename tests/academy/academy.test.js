// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/testAcademy.js
// Académie et scouting (cahier des charges, section 5) : coût, coach d'académie, régens dès 11 ans, prospects de moins
// de 13 ans et concurrence IA, limite de 18 ans, circuit académique (potentiel seulement), promotion d'urgence verrouillée.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { ovrOf, statsForOvr } from "../../src/domain/players/players.js";
import { ACADEMY } from "../../src/domain/rules/economy.js";
import { REGEN_NORMAL, PRO_MIN_AGE, RANKED_GAIN } from "../../src/domain/rules/playerRules.js";
import { createNormalRegen, startingProspects } from "../../src/domain/players/regens.js";
import { progressPlayer } from "../../src/domain/players/progression.js";
import { runSeason, applySeason } from "../../src/app/career.js";
import {
  foundAcademy, canFoundAcademy, academyOf, academyCost, prospectList, bidForYoung, rivalFor, promoteFromAcademy,
  counterTargets, counterOfferYoung, counterChance,
  callUpFromAcademy, callUpNeeds, endAcademyCallUps, hireAcademyCoach, academyCoachCandidates, aiAcademies, academyAfterStep,
  academyCircuit, circuitEntrants, circuitSteps, academyUpkeep,
} from "../../src/domain/academy/academy.js";
import { lineupIds } from "../../src/domain/clubs/lineup.js";
import { rivalMaxBid, trainAcademy } from "../../src/domain/academy/academyShared.js";
import { playCircuitStep, newCircuit } from "../../src/domain/academy/academyCircuit.js";
import { SEASON_STEPS } from "../../src/domain/competition/season/seasonRunner.js";
import { placeBid } from "../../src/domain/market/transfers.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
const userId = "karmine-corp";
state.career = /** @type {any} */ ({
  season: 1, userTeamId: userId, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
const user = /** @type {any} */ (state.teams.find((t) => t.id === userId));
let seq = 0;
const regen = (/** @type {number} */ age, /** @type {number} */ potential, region = user.region) => {
  const p = createNormalRegen(Math.random, `t-${++seq}`, region);
  p.age = age;
  p.potential = potential;
  state.career.prospects.push(p);
  return p;
};

// 1. Régens dès 11 ans, au niveau d'avant à 13 ans (2 saisons de ranked).
const kid = createNormalRegen(Math.random, "kid", "EU");
assert.equal(kid.age, 11, "régen repéré à 11 ans");
const ovr11 = ovrOf(kid);
kid.potential = 90;
for (let s = 0; s < 2; s++) {
  progressPlayer(kid, { note: null, worldsPlace: null }, Math.random);
  kid.age++;
}
assert.ok(Math.abs(ovrOf(kid) - (ovr11 + 2 * RANKED_GAIN)) < 0.01, "2 saisons de ranked");
assert.ok(ovrOf(kid) >= REGEN_NORMAL.ovr[0] + 2 * RANKED_GAIN - 1 && ovrOf(kid) <= 21, `à 13 ans, OVR d'avant (19-20) : ${ovrOf(kid)}`);

// 1 bis. Début de carrière : un régen de 11 ou 12 ans par équipe, pour que les premiers jeunes ne manquent pas.
const starting = startingProspects(Math.random, state.teams);
const seeded = starting.filter((p) => p.age <= 12);
const older = starting.filter((p) => p.age > 12);
assert.ok(older.length > state.teams.length && older.every((p) => p.age <= 16), "et des jeunes de 13 à 16 ans, pour ne pas creuser une génération");
assert.equal(seeded.length, state.teams.length, "un régen de départ par équipe");
assert.ok(seeded.every((p, i) => p.age === (i % 2 ? 12 : 11) && p.region === state.teams[i].region), "11 ou 12 ans, dans la région de l'équipe");
assert.equal(new Set(starting.map((p) => p.id)).size, starting.length, "ids uniques");
// 2. Fondation : 500 000 sans seuil de trésorerie (prix plein en Europe), puis l'entretien européen par saison.
// Prix par région : tests/academy/academyPricing.test.js.
state.career.budgets[userId] = ACADEMY.foundingCost - 1;
assert.ok(!canFoundAcademy("EU"), "pas assez pour payer la fondation en Europe");
assert.ok(foundAcademy().error, "fondation refusée sans 500 000");
state.career.budgets[userId] = ACADEMY.foundingCost + 50;
assert.ok(canFoundAcademy("EU"), "plus de seuil de 5 M : 500 000 suffisent");
assert.deepEqual(foundAcademy(), {});
assert.equal(state.career.budgets[userId], 50, "500 000 payés à la fondation");
assert.ok(academyUpkeep() > ACADEMY.upkeep, "entretien majoré en Europe");
assert.equal(academyCost(), academyUpkeep(), "entretien seul sans jeune ni coach");
assert.equal(ACADEMY.maxAge, 18, "18 ans maximum en académie");

// 3. Coach d'académie : un aspirant, en plus du coach de l'équipe première.
state.career.coachPool = [{ id: "c-free", name: "Free coach", role: "coach", region: "EU", age: 30, stats: { coaching: 60, mental: 60 }, trainee: { seasons: 0, alone: 0 }, contract: { teamId: null, salary: 60, seasonsLeft: 0 } }];
const [candidate] = academyCoachCandidates();
assert.deepEqual(hireAcademyCoach(candidate.id), {});
assert.equal(academyOf()?.coach?.id, "c-free");
assert.equal(state.career.coachPool.length, 0, "le coach d'académie sort des coachs libres");
assert.equal(academyCost(), academyUpkeep() + 60, "salaire du coach d'académie compté");

// 4. Liste des prospects (moins de 13 ans) et concurrence d'une académie IA.
const young = regen(11, 80);
regen(15, 95); // 13 ans et plus : pas dans la liste des prospects
assert.ok(prospectList().every((p) => p.age < 13), "liste des prospects : moins de 13 ans seulement");
assert.ok(prospectList().some((p) => p.id === young.id));
assert.equal(rivalFor(young), null, "sans académie IA dans la région : pas de rival");
assert.deepEqual(bidForYoung(young.id, ACADEMY.bids[0]), {}, "sans rival : signé au plus petit contrat d'attente");
assert.equal(academyOf()?.players.find((p) => p.id === young.id)?.contract.salary, ACADEMY.bids[0]);
assert.deepEqual(/** @type {any} */ (academyOf()?.players.find((p) => p.id === young.id))?.academyJoin?.age, 11, "parcours : arrivée notée (âge)");
const rivalId = "gentle-mates";
aiAcademies()[rivalId] = { founded: 1, region: user.region, players: [], coach: null, left: [] };
const wanted = regen(12, 92);
const rival = rivalFor(wanted);
assert.equal(rival?.teamId, rivalId, "l'académie IA de la région s'intéresse au prospect");
const cap = rivalMaxBid(wanted, /** @type {any} */ (rival).treasury);
const losing = ACADEMY.bids.filter((b) => b <= cap).at(-1);
if (losing) {
  assert.match(String(bidForYoung(wanted.id, losing).error), /Outbid/, "offre trop basse : le rival signe");
  assert.ok(aiAcademies()[rivalId].players.some((p) => p.id === wanted.id), "le prospect part dans l'académie rivale");
  // Contre-proposition (Gauthier 04/12/2026) : offre du rival révélée, une tentative, chance très faible et cachée.
  const signedThere = aiAcademies()[rivalId].players.find((p) => p.id === wanted.id);
  assert.equal(signedThere?.contract.salary, cap, "il signe chez le rival à l'offre du rival");
  const [target] = counterTargets();
  assert.equal(target?.playerId, wanted.id, "contre-proposition possible");
  assert.equal(target.theirOffer, cap, "offre du rival visible");
  assert.ok(target.offers.every((a) => a > cap), "contre-propositions au-dessus de l'offre du rival");
  assert.ok(target.offers.every((a) => counterChance(cap, a) > 0 && counterChance(cap, a) <= ACADEMY.counterOffer.maxChance), "chance faible");
  assert.equal(counterOfferYoung(wanted.id, target.offers[0] + 1).error, "Unknown offer.");
  assert.deepEqual(counterOfferYoung(wanted.id, target.offers[0], () => 0.99), { signed: false }, "refus");
  assert.equal(counterTargets().length, 0, "une seule tentative par jeune");
  assert.ok(aiAcademies()[rivalId].players.some((p) => p.id === wanted.id), "refus : il reste chez le rival");
  // Réussite (tirage forcé) sur un autre jeune perdu à l'enchère.
  const second = regen(12, 92);
  const cap2 = rivalMaxBid(second, state.career.budgets[rivalId]);
  const losing2 = ACADEMY.bids.filter((b) => b <= cap2).at(-1);
  if (losing2 && academyOf()?.players.length < ACADEMY.maxPlayers) {
    assert.match(String(bidForYoung(second.id, losing2).error), /Outbid/);
    const offer = counterTargets()[0].offers.at(-1) ?? 0;
    assert.deepEqual(counterOfferYoung(second.id, offer, () => 0), { signed: true }, "réussite");
    assert.equal(academyOf()?.players.find((p) => p.id === second.id)?.contract.salary, offer, "il rejoint votre académie à votre offre");
    assert.ok(!aiAcademies()[rivalId].players.some((p) => p.id === second.id), "il quitte l'académie rivale");
  }
}
const other = regen(12, 80);
const winning = ACADEMY.bids.find((b) => b > rivalMaxBid(other, state.career.budgets[rivalId]));
if (winning) assert.deepEqual(bidForYoung(other.id, winning), {}, "offre au-dessus du plafond du rival : signé");

// 5. Verrou d'âge : pas de contrat pro avant 13 ans, hors blessure.
assert.match(String(promoteFromAcademy(young.id).error), /Too young/, "pas de promotion à 11 ans");
assert.match(String(callUpFromAcademy(young.id).error), /injured/, "pas d'appel sans titulaire blessé");

// 5 bis. Pas d'équipe pro avant 13 ans, même en visant l'id d'un prospect de 11 ans au mercato.
const kid11 = regen(11, 95);
const market = /** @type {any} */ ({ userTeamId: userId, bids: [], season: 1, window: "preseason", seq: 0 });
const world = { players: state.players, teams: state.teams, prospects: state.career.prospects, retired: {}, coachPool: [] };
assert.equal(/** @type {any} */ (placeBid(/** @type {any} */ (world), market, kid11.id, 0, { ...state.career.budgets, [userId]: 1e6 })).error, "Unknown player.", "offre refusée pour un joueur de 11 ans");
assert.ok(!user.playerIds.includes(kid11.id));
// 6. Promotion d'urgence : un titulaire blessé, un jeune de 11 ans le remplace puis rentre à la guérison.
const starters = [...user.playerIds].sort((a, b) => ovrOf(state.players[b]) - ovrOf(state.players[a]));
const hurt = state.players[starters[0]];
hurt.injury = { eventsLeft: 2 };
assert.deepEqual(callUpNeeds(), [hurt.id]);
assert.deepEqual(callUpFromAcademy(young.id), {}, "appel d'urgence accepté");
assert.ok(user.playerIds.includes(young.id) && state.players[young.id].callUp?.forId === hurt.id);
assert.deepEqual(callUpNeeds(), [], "un seul jeune par blessé");
assert.deepEqual(endAcademyCallUps(), [], "toujours blessé : le jeune reste");
delete hurt.injury;
assert.deepEqual(endAcademyCallUps(), [young.id], "blessé guéri : le jeune rentre");
assert.ok(!user.playerIds.includes(young.id) && !state.players[young.id] && academyOf()?.players.some((p) => p.id === young.id));
hurt.injury = { eventsLeft: 5 };
callUpFromAcademy(young.id);
endAcademyCallUps({ all: true }); // avant une fenêtre ou l'intersaison
assert.ok(!user.playerIds.includes(young.id), "jamais de jeune appelé pendant un mercato");
delete hurt.injury;

// 6 bis. Deux titulaires blessés : les jeunes promus jouent, le coach reste sur le banc.
const [hurtA, hurtB] = starters.slice(0, 2).map((id) => state.players[id]);
const [kidA, kidB] = [regen(15, 80), regen(15, 80)];
state.career.prospects = state.career.prospects.filter((p) => p !== kidA && p !== kidB);
academyOf()?.players.push(kidA, kidB);
const coachBefore = user.coachId;
user.coachId = Object.values(state.players).find((p) => p.role === "coach")?.id;
assert.ok(user.coachId, "un coach pour le test");
for (const p of [hurtA, hurtB]) p.injury = { eventsLeft: 2 };
for (const kid of [kidA, kidB]) assert.deepEqual(callUpFromAcademy(kid.id), {});
const trio = lineupIds(user, state.players);
assert.ok(!trio.includes(user.coachId), "le coach ne joue pas tant qu'un jeune promu est valide");
assert.ok(trio.includes(kidA.id) || trio.includes(kidB.id), "un jeune promu joue");
assert.ok(!trio.includes(hurtA.id) && !trio.includes(hurtB.id), "les blessés ne jouent pas");
endAcademyCallUps({ all: true });
for (const p of [hurtA, hurtB]) delete p.injury;
user.coachId = coachBefore;

// 7. Limite de 18 ans : à 19 ans, le jeune quitte l'académie.
const old = { ...regen(18, 85), contract: { teamId: null, salary: 15, seasonsLeft: 0 } };
const solo = /** @type {any} */ ({ founded: 1, players: [old], coach: null, left: [] });
assert.equal(trainAcademy(solo, null, 1, Math.random).length, 1, "19 ans : départ");
assert.equal(solo.alumni?.[0]?.kind, "aged", "parti à 19 ans : gardé dans les anciens de l'académie");

// 8. Circuit académique : potentiel seulement, jamais d'OVR.
const squads = [0, 1, 2].map((i) => ({ id: `s${i}`, name: `S${i}`, players: [regen(14, 80), regen(15, 80), regen(16, 80)], coach: null }));
for (const p of squads.flatMap((s) => s.players)) p.stats = statsForOvr(Math.random, 65, p.age); // devant les équipes amateurs : elles jouent aussi Majors et Worlds
const ovrs = squads.flatMap((s) => s.players.map(ovrOf));
const circuit = newCircuit(1);
const always = () => 0; // aléa minimal : chaque jeune aligné tente sa chance de potentiel
for (const step of SEASON_STEPS) playCircuitStep(circuit, step, squads, always);
assert.equal(circuit.events.length, 6 * ACADEMY.circuit.zones.length + 3, "6 Opens par zone, 2 Majors et les Worlds académiques");
assert.deepEqual(squads.flatMap((s) => s.players.map(ovrOf)), ovrs, "aucun gain d'OVR au circuit");
assert.ok(circuit.events.some((e) => e.boosted.length), "léger boost de potentiel");
const kidLog = /** @type {any} */ (squads[0].players[0]).academyLog;
assert.equal(kidLog.length, 1, "carnet : une ligne pour la saison");
const kidPlaces = [...kidLog[0].opens, ...kidLog[0].majors, kidLog[0].worlds];
assert.equal(kidPlaces.length, 9, "carnet : chaque événement du circuit noté pour le jeune aligné");
assert.ok(kidLog[0].season === 1 && kidPlaces.every((place) => place >= 1 && place <= 16));
assert.equal(playCircuitStep(circuit, SEASON_STEPS[0], squads, always).length, 0, "un événement ne se joue qu'une fois");

// 9. Simulation de 12 saisons : académies IA, circuit, régens, jeunes jamais au-delà de 18 ans.
let maxAiAcademies = 0;
let circuitEvents = 0;
for (let s = 0; s < 12; s++) {
  const result = runSeason(state.career.season);
  for (const step of SEASON_STEPS.slice(0, 4)) academyAfterStep(step); // une partie du circuit en direct, le reste à la fin
  applySeason(result);
  const last = state.career.history.at(-1);
  circuitEvents += last.academyCircuit.length;
  maxAiAcademies = Math.max(maxAiAcademies, Object.keys(aiAcademies()).length);
  for (const [teamId, a] of Object.entries(aiAcademies())) {
    assert.ok(state.teams.some((t) => t.id === teamId && t.org !== false), "académie IA d'une org existante");
    assert.ok(a.players.every((p) => p.age <= ACADEMY.maxAge), "aucun jeune de plus de 18 ans en académie");
  }
  const everywhere = [...Object.keys(state.players), ...state.career.prospects.map((p) => p.id), ...Object.values(aiAcademies()).flatMap((a) => a.players.map((p) => p.id)), ...(academyOf()?.players.map((p) => p.id) ?? [])];
  assert.equal(new Set(everywhere).size, everywhere.length, `saison ${s + 1} : un joueur à un seul endroit`);
  for (const t of state.teams) assert.ok(t.playerIds.every((id) => state.players[id]), `saison ${s + 1} : roster de ${t.name} complet`);
  for (const t of state.teams) for (const id of t.playerIds) assert.ok(state.players[id].age >= PRO_MIN_AGE, "pas de joueur de moins de 13 ans dans un roster hors blessure");
  state.career.market = null;
}
assert.ok(maxAiAcademies >= 3, `des orgs IA riches fondent une académie (${maxAiAcademies})`);
assert.ok(circuitEvents >= 12 * 8, `circuit joué chaque saison (${circuitEvents} événements)`);
assert.equal(academyCircuit().season, state.career.season);
// 10. Page « La saison » : lisible sans académie, une ligne par équipe engagée, un Open par zone.
{
  assert.ok(circuitEntrants().every((e) => e.zone && e.players > 0 && !e.amateur), "avant le premier Open : seulement les académies");
  for (const step of SEASON_STEPS.slice(0, 3)) academyAfterStep(step);
  const steps = circuitSteps();
  assert.equal(steps.length, 9);
  assert.deepEqual(steps.map((s) => s.events.length), [4, 4, 0, 0, 0, 0, 0, 0, 0], "2 Opens joués, un par zone");
  const entrants = circuitEntrants();
  assert.ok(entrants.every((e, i, all) => i === 0 || all[i - 1].points >= e.points), "classement aux points");
  for (const zone of ACADEMY.circuit.zones) assert.ok(entrants.filter((e) => e.zone === zone.id && (e.amateur || e.players >= 3)).length >= ACADEMY.circuit.zoneSize, `zone ${zone.id} complétée`);
}
const ages = state.career.prospects.map((p) => p.age);
assert.ok(Math.min(...ages) === 11, "des prospects de 11 ans en ranked");
console.log(`Académies IA (max) : ${maxAiAcademies} | événements du circuit sur 12 saisons : ${circuitEvents} | prospects en attente : ${ages.length}`);
console.log("OK");
