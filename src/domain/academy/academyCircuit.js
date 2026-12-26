// @ts-check
// Circuit académique parallèle (cahier des charges, section 5) : Opens, Majors et Worlds académiques joués
// en même temps que les étapes RLCS. Toutes les académies (utilisateur et IA) jouent les Opens, les meilleures
// du split le Major, les meilleures de la saison les Worlds. Aucun gain d'OVR : seulement +1 de potentiel possible.
// Fonctions pures, rng injectable. Réglages : ACADEMY.circuit (data/economy.js).
import { ACADEMY } from "../rules/economy.js";
import { MAJOR_BASE_POINTS, MAJOR_MULTIPLIER } from "../competition/season/config.js";
import { ovrOf } from "../players/players.js";
import { raisePotential } from "../players/progression.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("../../shared/random.js").Rng} Rng */
/** Choix de l'utilisateur pour un jeune au circuit : titulaire ou banc (absent = automatique). */
/** @typedef {"starter" | "bench"} AcademyRole */
/** @typedef {{ id: string, name: string, region?: string, players: Player[], coach?: Player | null, roles?: Record<string, AcademyRole> }} AcademySquad */
/** @typedef {"open" | "major" | "worlds"} CircuitKind */
/**
 * @typedef {{
 *   season: number, played: string[], points: Record<string, number>, splitPoints: Record<string, Record<string, number>>,
 *   events: { id: string, kind: CircuitKind, title: string, ranking: string[], names: Record<string, string>, boosted: string[],
 *     prize?: { teamId: string, amount: number } | null }[]
 * }} Circuit
 */

/** Circuit vide d'une saison. */
export const newCircuit = (/** @type {number} */ season) => /** @type {Circuit} */ ({ season, played: [], points: {}, splitPoints: {}, events: [] });

/** Nombre de titulaires d'une académie au circuit. */
export const ACADEMY_STARTERS = 3;

/**
 * Alignement d'une académie : d'abord les jeunes choisis titulaires (squad.roles, onglet Académie), puis les
 * jeunes en automatique, puis ceux mis sur le banc s'il manque encore du monde (chaque groupe trié par OVR).
 * S'il manque toujours des jeunes, le coach d'académie joue (son OVR de joueur), sinon la place compte pour
 * emptySlotOvr. Les jeunes appelés en équipe première ne sont plus dans l'académie : un choix qui ne
 * correspond plus à personne est ignoré (complément automatique).
 * @param {AcademySquad} squad
 */
export function academyLineup(squad) {
  const byOvr = [...squad.players].sort((a, b) => ovrOf(b) - ovrOf(a));
  const roleOf = (/** @type {Player} */ p) => squad.roles?.[p.id];
  const kids = [
    ...byOvr.filter((p) => roleOf(p) === "starter"),
    ...byOvr.filter((p) => !roleOf(p)),
    ...byOvr.filter((p) => roleOf(p) === "bench"),
  ].slice(0, ACADEMY_STARTERS);
  const values = kids.map(ovrOf);
  const coachPlays = values.length < ACADEMY_STARTERS && Boolean(squad.coach);
  if (coachPlays && squad.coach) values.push(ovrOf(squad.coach));
  while (values.length < ACADEMY_STARTERS) values.push(ACADEMY.circuit.emptySlotOvr);
  return { kids, coachPlays, rating: values.reduce((s, v) => s + v, 0) / ACADEMY_STARTERS };
}

/** Classement d'un événement : note d'alignement + aléa (± noise), la meilleure en premier. */
export function rankSquads(/** @type {AcademySquad[]} */ squads, /** @type {Rng} */ rng) {
  return squads
    .map((s) => ({ id: s.id, score: academyLineup(s).rating + (rng() * 2 - 1) * ACADEMY.circuit.noise }))
    .sort((a, b) => b.score - a.score)
    .map((s) => s.id);
}

/** Les n meilleures académies selon des points (à égalité : ordre d'entrée). */
const topBy = (/** @type {AcademySquad[]} */ squads, /** @type {Record<string, number>} */ points, /** @type {number} */ n) =>
  [...squads].sort((a, b) => (points[b.id] ?? 0) - (points[a.id] ?? 0)).slice(0, n);

/**
 * Joue un événement du circuit et l'ajoute à circuit (points, potentiel des jeunes alignés).
 * Rien ne se joue s'il y a moins de minSquads académies.
 * @param {Circuit} circuit
 * @param {{ id: string, kind: string, split: number, title: string }} step étape RLCS correspondante
 * @param {AcademySquad[]} squads
 * @param {Rng} [rng]
 */
export function playCircuitStep(circuit, step, squads, rng = Math.random) {
  if (circuit.played.includes(step.id)) return null;
  circuit.played.push(step.id);
  const kind = /** @type {CircuitKind} */ (step.kind);
  if (!["open", "major", "worlds"].includes(kind) || squads.length < ACADEMY.circuit.minSquads) return null;
  const split = (circuit.splitPoints[step.split] ??= {});
  const field =
    kind === "open" ? squads : kind === "major" ? topBy(squads, split, ACADEMY.circuit.majorField) : topBy(squads, circuit.points, ACADEMY.circuit.worldsField);
  const ranking = rankSquads(field, rng);
  const byId = Object.fromEntries(field.map((s) => [s.id, s]));
  const chances = ACADEMY.circuit.potentialChance[kind];
  /** @type {string[]} */
  const boosted = [];
  ranking.forEach((id, place) => {
    if (kind !== "worlds") {
      const pts = (MAJOR_BASE_POINTS[place] ?? 0) * (kind === "major" ? MAJOR_MULTIPLIER : 1);
      circuit.points[id] = (circuit.points[id] ?? 0) + pts;
      if (kind === "open") split[id] = (split[id] ?? 0) + pts;
    }
    // Léger boost de potentiel pour les jeunes alignés, selon la place. Jamais d'OVR.
    for (const p of academyLineup(byId[id]).kids) {
      const boost = rng() < (chances[place] ?? 0) && raisePotential(p);
      if (boost) boosted.push(p.id);
      // Parcours du jeune (onglet Académie) : événement, place, gain de potentiel.
      (p.academyLog ??= []).push({ season: circuit.season, event: step.id, title: step.title, place: place + 1, of: ranking.length, potential: boost ? 1 : 0 });
    }
  });
  // Worlds académiques : petite prime pour le club vainqueur (versée par academy.js, qui tient les budgets).
  const prize = kind === "worlds" && ranking[0] ? { teamId: ranking[0], amount: ACADEMY.circuit.worldsPrize } : null;
  const event = { id: step.id, kind, title: step.title, ranking, names: Object.fromEntries(field.map((s) => [s.id, s.name])), boosted, prize };
  circuit.events.push(event);
  return event;
}
