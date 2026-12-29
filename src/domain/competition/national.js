// @ts-check
// Sélectionneur national (Gauthier, 29/12/2026 ; docs/design.md, section 21) : à la Coupe des nations, le manager peut
// diriger le pays de sa nationalité, sans quitter son club. Il choisit 3 titulaires et 1 remplaçant, puis joue la Coupe
// tour par tour. État : career.nation (sa nationalité), career.national (la campagne de la saison), career.nationalRecord.
import { ovrOf } from "../players/players.js";
import { nationalityOf } from "../players/nationality.js";
import { isInjured } from "../players/injuries.js";
import { NATIONAL } from "../rules/officeRules.js";
import { OFF_CIRCUIT, finishCup, nationEntries, playRound } from "./offCircuit.js";

/** @typedef {{ season: number, nation: string, status: "accepted" | "declined", objective: number, picks: string[], place: number }} Campaign picks : titulaires puis remplaçant */

const SEEDS = [0, 15, 7, 8, 3, 12, 4, 11, 1, 14, 6, 9, 2, 13, 5, 10];
const mean = (/** @type {number[]} */ l) => l.reduce((s, x) => s + x, 0) / Math.max(1, l.length);

/** Joueurs sélectionnables d'un pays, les meilleurs d'abord. */
export const nationPool = (/** @type {{ players: Record<string, any> }} */ { players }, /** @type {string} */ nation) =>
  Object.values(players).filter((p) => p.role !== "coach" && p.teamId && !isInjured(p) && nationalityOf(p) === nation).sort((a, b) => ovrOf(b) - ovrOf(a));

/** Pays qui peuvent aligner une équipe, les plus forts d'abord. */
export const nationsAvailable = (/** @type {{ players: Record<string, any> }} */ world) => nationEntries(world).map((e) => e.key);

const nationsEvent = (/** @type {any} */ career) => career.offCircuit?.events.find((/** @type {any} */ e) => e.id === "nations");

/** La campagne de la saison en cours, ou null. */
export const campaignOf = (/** @type {any} */ career) => /** @type {Campaign | null} */ (career.national?.season === career.season ? career.national : null);

/**
 * L'offre de la fédération, tant que la Coupe n'est pas jouée et que le manager n'a pas répondu.
 * @param {any} career
 * @param {{ players: Record<string, any> }} world
 * @param {number} reputation 0 à 100
 */
export function nationalOffer(career, world, reputation) {
  const event = nationsEvent(career), nation = career.nation;
  if (!event || event.done || event.alive || campaignOf(career) || !nation) return null;
  const rank = nationsAvailable(world).indexOf(nation);
  if (rank < 0) return null;
  const tier = NATIONAL.tiers.find((x) => rank < x.upTo) ?? NATIONAL.tiers[NATIONAL.tiers.length - 1];
  // Reconduit : objectif atteint à la Coupe précédente avec le même pays.
  const last = career.nationalRecord?.at(-1);
  const renewed = Boolean(last && last.nation === nation && last.season === career.season - 2 && last.place <= last.objective);
  if (!renewed && reputation < tier.reputation) return null;
  return { nation, objective: tier.objective, renewed };
}

/** Réponse à l'offre. */
export function answerOffer(/** @type {any} */ career, /** @type {{ players: Record<string, any> }} */ world, /** @type {number} */ reputation, /** @type {boolean} */ accept) {
  const offer = nationalOffer(career, world, reputation);
  if (!offer) return { error: "This offer is no longer open." };
  career.national = { season: career.season, nation: offer.nation, status: accept ? "accepted" : "declined", objective: offer.objective, picks: [], place: 0 };
  return null;
}

/** Nombre de joueurs à retenir : 3 titulaires, plus un remplaçant si le pays en a un. */
export const squadSize = (/** @type {{ players: Record<string, any> }} */ world, /** @type {string} */ nation) => Math.min(4, nationPool(world, nation).length);

/**
 * Liste validée : la Coupe commence, le pays du manager y entre à la place du moins bien noté s'il n'était pas qualifié.
 * @param {any} career
 * @param {{ players: Record<string, any> }} world
 * @param {string[]} picks titulaires puis remplaçant
 */
export function startNationalCup(career, world, picks) {
  const event = nationsEvent(career), run = campaignOf(career);
  if (!event || event.done || event.alive || run?.status !== "accepted") return { error: "This tournament is over." };
  const pool = new Set(nationPool(world, run.nation).map((p) => p.id));
  if (picks.length !== squadSize(world, run.nation) || new Set(picks).size !== picks.length || picks.some((x) => !pool.has(x))) return { error: "Choose your squad first." };
  run.picks = [...picks];
  const all = nationEntries(world), size = OFF_CIRCUIT.nations.size;
  const entries = all.slice(0, size);
  if (!entries.some((e) => e.key === run.nation)) entries[size - 1] = /** @type {any} */ (all.find((e) => e.key === run.nation));
  event.entries = entries.map((e) => (e.key === run.nation ? { ...e, playerIds: picks.slice(0, 3), rating: mean(picks.slice(0, 3).map((x) => ovrOf(world.players[x]))), mine: true, coached: true } : e));
  event.matches = [];
  // Tableau fixe : têtes de série placées comme dans un tableau à 16, la 1re et la 2e ne se croisent qu'en finale.
  const seeded = event.entries.map((/** @type {any} */ _, /** @type {number} */ i) => i).sort((/** @type {number} */ a, /** @type {number} */ b) => event.entries[b].rating - event.entries[a].rating);
  event.alive = SEEDS.filter((s) => s < seeded.length).map((s) => seeded[s]);
  event.ranking = [];
  return null;
}

/** Entre deux tours : le remplaçant prend la place d'un titulaire. */
export function substitute(/** @type {any} */ career, /** @type {{ players: Record<string, any> }} */ world, /** @type {string} */ outId) {
  const event = nationsEvent(career), run = campaignOf(career);
  const at = run?.picks.indexOf(outId) ?? -1;
  if (!event?.alive || !run || run.picks.length < 4 || at < 0 || at > 2) return { error: "This substitution is not possible." };
  [run.picks[at], run.picks[3]] = [run.picks[3], run.picks[at]];
  const mine = event.entries.find((/** @type {any} */ e) => e.coached);
  mine.playerIds = run.picks.slice(0, 3);
  mine.rating = mean(mine.playerIds.map((/** @type {string} */ x) => ovrOf(world.players[x])));
  return null;
}

/**
 * Joue le tour suivant. Au dernier, classement, fatigue des joueurs du club et palmarès du sélectionneur.
 * @param {any} career
 * @param {{ teams: any[], players: Record<string, any> }} world
 * @param {() => number} [rng]
 */
export function playNationalRound(career, world, rng = Math.random) {
  const event = nationsEvent(career), run = campaignOf(career);
  if (!event?.alive || event.done || !run) return { error: "This tournament is over." };
  const round = (event.matches.at(-1)?.round ?? 0) + 1;
  const res = playRound(event.alive, event.entries, OFF_CIRCUIT.nations, round, rng, true);
  event.matches.push(...res.matches);
  event.alive = res.alive;
  event.ranking = [...res.losers, ...event.ranking];
  if (event.alive.length > 1) return null;
  event.ranking = [...event.alive, ...event.ranking];
  delete event.alive;
  run.place = event.ranking.findIndex((/** @type {number} */ i) => event.entries[i].coached) + 1;
  (career.nationalRecord ??= []).push({ season: run.season, nation: run.nation, place: run.place, objective: run.objective });
  finishCup(career, world, event);
  return null;
}

/** Début de saison : la Coupe en cours se termine avec la dernière équipe alignée. */
export function closeNational(/** @type {any} */ career, /** @type {{ teams: any[], players: Record<string, any> }} */ world, rng = Math.random) {
  while (nationsEvent(career)?.alive) if (playNationalRound(career, world, rng)) return;
}
