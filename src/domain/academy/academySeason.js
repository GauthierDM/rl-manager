// @ts-check
// Saison de l'académie : promotions d'urgence, alignement, circuit académique et intersaison.
import { boostedRegions } from "../economy/regionBoost.js";
import { state } from "../../app/state.js";
import { ACADEMY } from "../rules/economy.js";
import { ovrOf } from "../players/players.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { teamRating } from "../clubs/lineup.js";
import { SEASON_STEPS } from "../competition/season/seasonRunner.js";
import { callUp, endCallUps, injuredStartersWithoutCover, sendBack, trainAcademy } from "./academyShared.js";
import { aiAcademiesOffseason, aiCallUps } from "./aiAcademies.js";
import { ACADEMY_STARTERS, academyLineup, newCircuit, playCircuitStep } from "./academyCircuit.js";
import { academyRecordsOf, recordCircuitTitles, recordPromotion } from "./academyRecords.js";
import { academyOf, academyOfTeam, academyPrices, academyRegion, aiAcademies, keepLists, liveWorld, teamName, userTeam } from "./academyCore.js";
import { setAgedExitMorale } from "./academyExits.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./academyShared.js").Academy} Academy */

// ---------- Promotion d'urgence sur blessure ----------

/** Titulaires blessés de l'équipe de l'utilisateur qu'un jeune de l'académie peut remplacer. */
export const callUpNeeds = () => {
  const team = userTeam();
  return team && academyOf() ? injuredStartersWithoutCover(team, state.players) : [];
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

/**
 * Alignement de l'académie de l'utilisateur au circuit : ids des jeunes titulaires, coach qui complète,
 * mode automatique ou non.
 */
export function userAcademyLineup() {
  const academy = academyOf();
  if (!academy) return { starterIds: [], coachPlays: false, auto: true };
  const roles = pruneRoles(academy);
  const { kids, coachPlays } = academyLineup({ id: "", name: "", players: academy.players, coach: academy.coach, roles });
  return { starterIds: kids.map((p) => p.id), coachPlays, auto: !Object.keys(roles).length };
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
  const mine = academyOf();
  const userId = state.career.userTeamId;
  if (mine) {
    const roles = pruneRoles(mine);
    squads.push({ id: userId, name: teamName(userId), region: academyRegion() ?? teamRegion(userId), players: mine.players, coach: mine.coach, roles });
  }
  return squads.filter((s) => s.players.length);
}

/**
 * Joue une étape du circuit et verse la prime des Worlds académiques au club vainqueur (utilisateur ou IA).
 * @param {import("./academyCircuit.js").Circuit} circuit
 * @param {{ id: string, kind: string, split: number, title: string }} step
 * @param {import("../../shared/random.js").Rng} rng
 */
function playStep(circuit, step, rng) {
  const event = playCircuitStep(circuit, step, circuitSquads(), rng);
  const prize = event?.prize;
  if (prize && state.career.budgets) state.career.budgets[prize.teamId] = (state.career.budgets[prize.teamId] ?? 0) + prize.amount;
  return event;
}

/** Circuit de la saison en cours (créé au premier événement). */
export function academyCircuit() {
  const career = state.career;
  if (career.academyCircuit?.season !== career.season) career.academyCircuit = newCircuit(career.season);
  return career.academyCircuit;
}

/**
 * @typedef {{
 *   id: string, name: string, region: string, isUser: boolean, players: number, hasCoach: boolean, rating: number, points: number
 * }} CircuitEntrant
 * @typedef {{ id: string, kind: string, title: string, ranking: string[], names: Record<string, string> }} CircuitResult
 * @typedef {{
 *   season: number, running: boolean, minSquads: number, entrants: CircuitEntrant[], regions: string[],
 *   events: CircuitResult[], upcoming: { id: string, kind: string, title: string }[],
 *   previous: { season: number, events: CircuitResult[] } | null
 * }} CircuitOverview
 */

/**
 * Vue d'ensemble du circuit académique (onglet Circuit) : un seul circuit pour toutes les régions, visible
 * même sans académie. Académies engagées (avec jeunes) classées aux points puis au niveau d'alignement,
 * événements joués et à venir de la saison, résultats de la saison précédente (gardés dans l'historique).
 * @returns {CircuitOverview}
 */
export function circuitOverview() {
  const circuit = academyCircuit();
  const userId = state.career.userTeamId;
  const entrants = circuitSquads()
    .map((s) => ({
      id: s.id, name: s.name, region: s.region, isUser: s.id === userId, players: s.players.length, hasCoach: Boolean(s.coach),
      rating: Math.round(academyLineup(s).rating), points: circuit.points[s.id] ?? 0,
    }))
    .sort((a, b) => b.points - a.points || b.rating - a.rating);
  const running = entrants.length >= ACADEMY.circuit.minSquads;
  const upcoming = SEASON_STEPS.filter((s) => ["open", "major", "worlds"].includes(s.kind) && !circuit.played.includes(s.id))
    .map(({ id, kind, title }) => ({ id, kind, title }));
  // Seule la dernière saison jouée garde academyCircuit (data/historyArchive.js retire le champ des plus anciennes).
  const last = (state.career.history ?? []).findLast((/** @type {any} */ h) => h.academyCircuit?.length);
  return {
    season: circuit.season, running, minSquads: ACADEMY.circuit.minSquads, entrants,
    regions: [...new Set(entrants.map((e) => e.region).filter(Boolean))].sort(),
    events: circuit.events.map((/** @type {any} */ { id, kind, title, ranking, names }) => ({ id, kind, title, ranking, names })),
    upcoming: running ? upcoming : [],
    previous: last ? { season: last.season, events: last.academyCircuit } : null,
  };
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
  recordCircuitTitles(academyRecordsOf(state.career), circuit.season, circuit.events);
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
  const academy = academyOf();
  const team = userTeam();
  /** @type {string[]} */
  const left = []; // plus de départ automatique à l'âge limite (agedOutKids)
  if (academy && team) {
    const coaching = team.coachId ? coachingOf(state.players[team.coachId]) : null;
    // À l'âge limite, il ne part plus seul : l'utilisateur le signe ou valide sa sortie pendant le mercato (agedOutKids).
    trainAcademy(academy, coaching, career.season, rng, { keepAged: true });
    setAgedExitMorale(academy.players.filter((p) => p.age > ACADEMY.maxAge), academy.players);
  }
  const ai = aiAcademiesOffseason(/** @type {any} */ (world), aiAcademies(), career.budgets, { season: career.season, userTeamId: career.userTeamId, revenueOf, prices: academyPrices(), boosted: boostedRegions(career) }, rng);
  // Jeunes promus par les IA : notés au bilan de leur académie (fiche équipe).
  for (const id of ai.promoted) {
    const p = world.players[id];
    if (p?.teamId) recordPromotion(academyRecordsOf(career), p.teamId, p, career.season, ovrOf(p));
  }
  for (const t of state.teams) t.rating = teamRating(t, state.players);
  return { left, ai };
}
