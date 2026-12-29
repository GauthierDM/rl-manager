// @ts-check
// Saison de l'académie : promotions d'urgence, alignement, circuit académique et intersaison.
import { state } from "../../app/state.js";
import { ACADEMY } from "../rules/economy.js";
import { ovrOf } from "../players/players.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { teamRating } from "../clubs/lineup.js";
import { SEASON_STEPS } from "../competition/season/seasonRunner.js";
import { fillTrainees } from "./coachTraining.js";
import { callUp, endCallUps, injuredStartersWithoutCover, releaseGraduate, sendBack, trainAcademy } from "./academyShared.js";
import { aiAcademiesOffseason, aiCallUps } from "./aiAcademies.js";
import { ACADEMY_STARTERS, academyLineup, newCircuit, playCircuitStep, zoneOf } from "./academyCircuit.js";
import { academyRecordsOf, recordAcademySeason, recordCircuitTitles, recordExit, recordFormerCoach, recordPromotion } from "./academyRecords.js";
import { academyClubId, academyOf, academyOfTeam, academyPrices, academyRegion, academyTeamId, aiAcademies, eachAcademy, inOutpost, keepLists, liveWorld, richOutposts, teamName, userTeam } from "./academyCore.js";
import { richOutpostId, trainRichOutposts } from "./richOutposts.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./academyShared.js").Academy} Academy */

// ---------- Promotion d'urgence sur blessure ----------

/** Titulaires blessés de l'équipe de l'utilisateur qu'un jeune de l'académie principale peut remplacer. */
export const callUpNeeds = () => {
  const team = userTeam();
  return team && academyOf() && !inOutpost() ? injuredStartersWithoutCover(team, state.players) : [];
};

/** Jeunes de l'académie appelés en équipe première (avec le titulaire blessé qu'ils remplacent). */
export const calledUpPlayers = () =>
  (userTeam()?.playerIds ?? []).map((id) => state.players[id]).filter((p) => p?.callUp);

/** Appelle un jeune de l'académie pour remplacer un titulaire blessé (quel que soit son âge). */
export function callUpFromAcademy(/** @type {string} */ id) {
  const academy = academyOf();
  const team = userTeam();
  if (!academy || !team) return { error: "Found the academy first." };
  return callUp(state, team, academy, id);
}

/** Renvoie un jeune appelé dans l'académie (avant la fin de la blessure). */
export function sendBackToAcademy(/** @type {string} */ id) {
  const team = userTeam();
  const kid = state.players[id];
  if (!team || !kid?.callUp || kid.callUp.teamId !== team.id) return { error: "Unknown academy player." };
  sendBack(liveWorld(), team, academyOf(), kid);
  return {};
}

/**
 * Fin des promotions d'urgence : les jeunes reviennent quand le blessé est guéri, et tous (all) avant une fenêtre
 * de transferts ou l'intersaison. Concerne l'utilisateur et les équipes IA.
 */
export function endAcademyCallUps({ all = false } = {}) {
  if (!state.career) return [];
  const world = liveWorld();
  const back = endCallUps(world, academyOfTeam, { all });
  keepLists(world);
  return back;
}

// ---------- Titulaires et banc au circuit académique (demande de Gauthier, 01/12/2026) ----------

/** @typedef {import("./academyCircuit.js").AcademyRole} AcademyRole */
const ACADEMY_ROLES = /** @type {const} */ (["starter", "bench"]);

/**
 * Choix titulaire / banc encore valables : un jeune parti (promu, libéré, trop âgé) perd son choix ; un jeune appelé
 * en équipe première sur blessure le garde pour son retour. Sans aucun choix, l'académie revient en automatique.
 */
function pruneRoles(/** @type {Academy} */ academy) {
  if (!academy.roles) return {};
  const here = new Set(academy.players.map((p) => p.id));
  const kept = Object.entries(academy.roles).filter(([id]) => here.has(id) || state.players[id]?.callUp);
  if (kept.length) academy.roles = Object.fromEntries(kept);
  else delete academy.roles;
  return academy.roles ?? {};
}

/** Choix de l'utilisateur pour chaque jeune (absent = automatique). */
export const academyRoles = () => {
  const academy = academyOf();
  return academy ? pruneRoles(academy) : {};
};

/** Alignement de l'académie de l'utilisateur au circuit : ids des jeunes titulaires, jeunes qui manquent pour s'inscrire, mode automatique ou non. */
export function userAcademyLineup() {
  const academy = academyOf();
  if (!academy) return { starterIds: [], missing: ACADEMY_STARTERS, auto: true };
  const roles = pruneRoles(academy);
  const { kids } = academyLineup({ id: "", name: "", players: academy.players, roles });
  return { starterIds: kids.map((p) => p.id), missing: ACADEMY_STARTERS - kids.length, auto: !Object.keys(roles).length };
}

/**
 * Choisit le rôle d'un jeune au circuit : "starter" (titulaire), "bench" (banc) ou "" (automatique).
 * Au plus ACADEMY_STARTERS titulaires choisis. Possible à tout moment (le circuit se joue pendant la saison).
 */
export function setAcademyRole(/** @type {string} */ id, /** @type {string} */ role) {
  const academy = academyOf();
  if (!academy) return { error: "Found the academy first." };
  if (!academy.players.some((p) => p.id === id)) return { error: "Unknown academy player." };
  if (role && !ACADEMY_ROLES.includes(/** @type {AcademyRole} */ (role))) return { error: "Unknown role." };
  const roles = { ...pruneRoles(academy) };
  delete roles[id];
  if (role === "starter") {
    const starters = academy.players.filter((p) => roles[p.id] === "starter").length;
    if (starters >= ACADEMY_STARTERS) return { error: "Already 3 starters chosen: set one to Auto or Bench first." };
  }
  if (role) roles[id] = /** @type {AcademyRole} */ (role);
  academy.roles = roles;
  pruneRoles(academy);
  return {};
}

/** Remet l'académie en automatique (les 3 meilleurs jouent). */
export function resetAcademyRoles() {
  const academy = academyOf();
  if (!academy) return { error: "Found the academy first." };
  delete academy.roles;
  return {};
}

// ---------- Saison : circuit académique et appels des équipes IA ----------

/** Académies engagées dans le circuit (utilisateur et IA). */
function circuitSquads() {
  const teamRegion = (/** @type {string} */ id) => state.teams.find((t) => t.id === id)?.region ?? "";
  /** @type {(import("./academyCircuit.js").AcademySquad & { region: string })[]} */
  const squads = Object.entries(aiAcademies()).map(([id, a]) => ({ id, name: teamName(id), region: a.region ?? teamRegion(id), players: a.players, coach: a.coach }));
  for (const [club, o] of Object.entries(richOutposts())) squads.push({ id: richOutpostId(club, o.region), name: teamName(richOutpostId(club, o.region)), region: o.region, players: o.players ?? [], coach: o.coach });
  eachAcademy(() => {
    const mine = /** @type {Academy} */ (academyOf()), id = academyTeamId();
    squads.push({ id, name: teamName(id), region: academyRegion() ?? teamRegion(state.career.userTeamId), players: mine.players, coach: mine.coach, roles: pruneRoles(mine) });
  });
  return squads.filter((s) => s.players.length);
}

/**
 * Joue une étape du circuit et verse la prime du Mondial au club vainqueur (utilisateur ou IA).
 * @param {import("./academyCircuit.js").Circuit} circuit
 * @param {{ id: string, kind: string, split: number, title: string }} step
 * @param {import("../../shared/random.js").Rng} rng
 */
function playStep(circuit, step, rng) {
  const events = playCircuitStep(circuit, step, circuitSquads(), rng, { mine: eachAcademy(academyTeamId) });
  const { budgets } = state.career;
  for (const { prize } of events) {
    const clubId = prize && academyClubId(prize.teamId);
    if (clubId && budgets) budgets[clubId] = (budgets[clubId] ?? 0) + prize.amount;
  }
}

/** Circuit de la saison en cours (créé au premier événement). */
export function academyCircuit() {
  const career = state.career;
  if (career.academyCircuit?.season !== career.season) career.academyCircuit = newCircuit(career.season);
  return career.academyCircuit;
}

/** @typedef {{ id: string, name: string, zone: string, isUser: boolean, amateur: boolean, players: number, points: number, won: number, lost: number }} CircuitEntrant */

/** Équipes engagées cette saison, classées aux points de leur zone, puis à la différence de séries. Les amateurs apparaissent au premier Open. @returns {CircuitEntrant[]} */
export function circuitEntrants() {
  const circuit = academyCircuit();
  /** @type {Record<string, { won: number, lost: number }>} */
  const series = {};
  for (const m of circuit.events.flatMap((/** @type {any} */ e) => e.matches ?? [])) {
    const [winner, loser] = m.scoreA > m.scoreB ? [m.a, m.b] : [m.b, m.a];
    (series[winner] ??= { won: 0, lost: 0 }).won++;
    (series[loser] ??= { won: 0, lost: 0 }).lost++;
  }
  const row = (/** @type {string} */ id, /** @type {string} */ name, /** @type {string} */ zone, /** @type {number} */ players, amateur = false) =>
    ({ id, name, zone, isUser: academyClubId(id) === state.career.userTeamId, amateur, players, points: circuit.points[id] ?? 0, ...(series[id] ?? { won: 0, lost: 0 }) });
  const amateurs = Object.entries(circuit.amateurs ?? {}).flatMap(([zone, teams]) => /** @type {any[]} */ (teams).filter((x) => series[x.id]).map((x) => row(x.id, x.name, zone, x.players.length, true)));
  return [...circuitSquads().map((s) => row(s.id, s.name, zoneOf(s.region), s.players.length)), ...amateurs]
    .sort((a, b) => b.points - a.points || b.won - b.lost - (a.won - a.lost));
}

/** Étapes du circuit, dans l'ordre de la saison : événements joués (un Open en compte un par zone) ou à venir. */
export function circuitSteps() {
  const { events } = academyCircuit();
  return SEASON_STEPS.filter((s) => ["open", "major", "worlds"].includes(s.kind))
    .map(({ id, kind, title }) => ({ id, kind, title, events: /** @type {import("./academyCircuit.js").CircuitEvent[]} */ (events.filter((/** @type {any} */ e) => (e.step ?? e.id) === id)) }));
}

/** Meilleure note de la saison parmi les jeunes d'une académie, avec assez de manches pour compter. */
function bestKid(/** @type {Player[]} */ kids, /** @type {string} */ teamId, /** @type {number} */ season) {
  const notes = kids.flatMap((p) => {
    const stats = /** @type {any} */ (p).academyLog?.find((/** @type {any} */ y) => y.season === season && y.teamId === teamId)?.stats;
    return stats?.games >= ACADEMY.ranking.noteGames ? [{ name: p.name, note: Math.round((100 * stats.score) / stats.games) / 100 }] : [];
  });
  return notes.sort((a, b) => b.note - a.note)[0] ?? null;
}

/**
 * Après chaque étape RLCS jouée : fin des appels des blessés guéris, appels des équipes IA,
 * puis l'événement du circuit académique correspondant (Open, Major ou Worlds).
 * @param {{ id: string, kind: string, split: number, title: string }} step
 */
export function academyAfterStep(step, rng = Math.random) {
  if (!state.career) return;
  endAcademyCallUps();
  // Pas d'appel pendant une fenêtre de transferts ni après les Worlds (l'intersaison soigne tout).
  if (step.kind !== "worlds" && step.kind !== "window") aiCallUps(/** @type {any} */ (state), aiAcademies());
  const circuit = academyCircuit();
  playStep(circuit, step, rng);
  recordCircuitTitles(academyRecordsOf(state.career), circuit.season, circuit.events); // titres gardés hors de l'historique archivé
}

/**
 * Fin de saison (avant l'intersaison) : tous les jeunes appelés rentrent, les événements du circuit pas encore joués
 * (saison simulée d'un coup) le sont. Renvoie le résumé gardé dans l'historique.
 */
export function finishAcademySeason(rng = Math.random) {
  endAcademyCallUps({ all: true });
  const circuit = academyCircuit();
  for (const step of SEASON_STEPS) playStep(circuit, step, rng);
  const records = academyRecordsOf(state.career);
  recordCircuitTitles(records, circuit.season, circuit.events);
  const teams = circuitSquads().map((s) => [s.id, { trio: academyLineup(s).kids.map(({ id, name, age }) => ({ id, name, age })), coach: s.coach?.name ?? null, best: bestKid(s.players, s.id, circuit.season) }]);
  recordAcademySeason(records, circuit, Object.fromEntries(teams));
  return circuit.events.map((/** @type {any} */ { id, kind, title, ranking, names }) => ({ id, kind, title, ranking: ranking.slice(0, 8), names }));
}

/**
 * Intersaison : académie de l'utilisateur (entraînement avec son coach d'académie, sinon celui de l'équipe première ;
 * départ des plus de 18 ans), puis académies IA (sim/aiAcademies.js). Renvoie les noms des partants de l'utilisateur.
 * Travaille sur le monde de l'intersaison en cours (mêmes listes de prospects et de coachs que l'appelant).
 * @param {ReturnType<typeof liveWorld>} world
 * @param {(team: any) => number} revenueOf revenus de structure d'une équipe
 */
export function academyOffseason(world, revenueOf = () => 0, rng = Math.random) {
  const career = state.career;
  const team = userTeam();
  /** @type {any} */
  let graduate = null;
  /** @type {string[]} */
  const left = []; // plus de départ automatique à l'âge limite (agedOutKids)
  const coaching = team?.coachId ? coachingOf(state.players[team.coachId]) : null;
  eachAcademy(() => {
    const academy = /** @type {Academy} */ (academyOf());
    // À l'âge limite, il ne part plus seul : l'utilisateur le signe ou valide sa sortie pendant le mercato (agedOutKids).
    const since = academy.coachSince ?? 1;
    trainAcademy(academy, coaching, career.season, rng, { keepAged: true });
    const coach = releaseGraduate(world, academy, career.userTeamId);
    if (coach) recordFormerCoach(academyRecordsOf(career), academyTeamId(), coach, { from: since, to: career.season, kind: "diploma" });
    graduate ??= coach;
  });
  const ai = aiAcademiesOffseason(/** @type {any} */ (world), aiAcademies(), career.budgets, { season: career.season, userTeamId: career.userTeamId, revenueOf, prices: academyPrices(), closures: (career.academyClosures ??= {}), sportIncome: career.sportIncome ?? {} }, rng);
  // Antennes des clubs riches, après les académies de la région : elles choisissent parmi les jeunes encore libres.
  for (const { id, p, kind } of trainRichOutposts(/** @type {any} */ (world), richOutposts(), career.season, rng)) recordExit(academyRecordsOf(career), id, p, { season: career.season, kind, ovr: ovrOf(p) });
  // Jeunes promus par les IA : notés au bilan de leur académie (fiche équipe).
  for (const id of ai.promoted) {
    const p = world.players[id];
    if (p?.teamId) recordPromotion(academyRecordsOf(career), p.teamId, p, career.season, ovrOf(p));
  }
  // Et tous ceux qui sont partis sans être promus.
  for (const { teamId, p, kind } of ai.exits) recordExit(academyRecordsOf(career), teamId, p, { season: career.season, kind, ovr: ovrOf(p) });
  for (const { teamId, coach } of ai.diplomas) recordFormerCoach(academyRecordsOf(career), teamId, coach, { from: 0, to: career.season, kind: "diploma" });
  delete /** @type {any} */ (ai).diplomas;
  fillTrainees(world, rng);
  delete /** @type {any} */ (ai).exits; // le rapport va dans l'historique : pas de fiches complètes
  for (const t of state.teams) t.rating = teamRating(t, state.players);
  return { left, ai, graduate };
}
