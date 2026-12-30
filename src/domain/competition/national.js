// @ts-check
// Sélectionneur national (Gauthier, 29/12/2026 ; docs/design.md, section 21) : à la Coupe des nations, le manager peut
// diriger le pays de sa nationalité, sans quitter son club. La fédération l'appelle avant le LCQ, il joue
// les qualifications (sans les joueurs des équipes qualifiées aux Worlds) si le pays n'est pas invité, puis la phase finale à l'intersaison.
// État : career.nation, career.national (la campagne), career.nations (les qualifications), career.nationalRecord.
import { ovrOf } from "../players/players.js";
import { nationalityOf } from "../players/nationality.js";
import { isInjured } from "../players/injuries.js";
import { NATIONAL } from "../rules/officeRules.js";
import { finishCup } from "./offCircuit.js";
import { filled, nationPlayer } from "./nationFillers.js";
import { currentStep, worldsTeamIds } from "./season/seasonRunner.js";
import { GROUP_DAYS, decidersOf, inQualifiers, nationTeams, openQualification, playKnockout, playMatchday, playQualification, startFinals, trioRating } from "./nationsCup.js";

/** @typedef {{ season: number, nation: string, status: "accepted" | "declined", objective: number, picks: string[], place: number }} Campaign
 *  season : saison de la Coupe ; picks : 1er, 2e, 3e homme puis remplaçant ; place : 49 si le pays ne se qualifie pas */

/** Saison de la prochaine phase finale : en cours de saison, c'est celle de l'intersaison qui suit. */
export const cupSeasonOf = (/** @type {any} */ career) => (career.currentRun ? career.season + 1 : career.season);
/** Moment des qualifications : juste avant le LCQ, comme en juillet 2026 (Gauthier, 29/12/2026). */
export const isQualifying = (/** @type {any} */ career) => Boolean(career.currentRun?.run) && currentStep(career.currentRun.run)?.kind === "lcq";
/** Continental FIFAe : début septembre, juste avant les Worlds. */
export const isContinental = (/** @type {any} */ career) => Boolean(career.currentRun?.run?.worldsPrep) && currentStep(career.currentRun.run)?.kind === "worlds";
/** Équipes qualifiées aux Worlds : pendant les qualifications, leurs joueurs restent au club (en vrai, la France
 *  aligne des jeunes en FIFAe quand Vatira, zen et juicy sont pris par le calendrier RLCS). */
export const busyTeams = (/** @type {any} */ career) => (isQualifying(career) ? career.nations?.busy ?? [] : []);

/** Joueurs sélectionnables d'un pays, les meilleurs d'abord. */
export const nationPool = (/** @type {{ players: Record<string, any> }} */ { players }, /** @type {string} */ nation, /** @type {string[]} */ busy = []) =>
  filled(nation, Object.values(players).filter((p) => p.role !== "coach" && p.teamId && !busy.includes(p.teamId) && !isInjured(p) && nationalityOf(p) === nation).sort((a, b) => ovrOf(b) - ovrOf(a)), 4);

/** Pays qui peuvent avoir un sélectionneur, les plus forts d'abord. */
export const nationsAvailable = (/** @type {{ players: Record<string, any> }} */ world) => nationTeams(world).map((e) => e.key);

const nationsEvent = (/** @type {any} */ career) => career.offCircuit?.events.find((/** @type {any} */ e) => e.id === "nations");

export const campaignOf = (/** @type {any} */ career) => /** @type {Campaign | null} */ (career.national?.season === cupSeasonOf(career) ? career.national : null);

/** Les qualifications de la prochaine Coupe, créées au besoin ; null les saisons sans Coupe. */
export function qualificationOf(/** @type {any} */ career, /** @type {{ players: Record<string, any> }} */ world) {
  const season = cupSeasonOf(career);
  if (season % 2) return null;
  if (career.nations?.season !== season) career.nations = openQualification(world, season, isQualifying(career) ? worldsTeamIds(career.currentRun.run, /** @type {any} */ (world).teams) : []);
  return /** @type {import("./nationsCup.js").Qualification} */ (career.nations);
}

/** Fin des qualifications, jouées d'un coup. @returns les 48 pays */
export function closeQualification(/** @type {any} */ career, /** @type {{ players: Record<string, any> }} */ world, rng = Math.random) {
  const q = qualificationOf(career, world);
  if (!q) return [];
  const run = campaignOf(career);
  while (!q.field) playQualification(q, rng);
  if (run?.status === "accepted" && !run.place && !q.field.includes(run.nation)) fail(career, run);
  return q.field;
}

export function settled(/** @type {import("./nationsCup.js").Qualification} */ q, /** @type {string} */ nation) {
  const [name, region] = /** @type {[string, any]} */ (Object.entries(q.regions).find(([, r]) => r.seeds.includes(nation)));
  const deciders = decidersOf(name, q.places?.[name]);
  const mine = region.matches.filter((/** @type {any} */ m) => m.a === nation || m.b === nation);
  const won = (/** @type {any} */ m) => (m.sa > m.sb) === (m.a === nation);
  return mine.some((/** @type {any} */ m) => won(m) && deciders.includes(m.id)) || mine.filter((/** @type {any} */ m) => !won(m)).length >= 2;
}

/** Pas qualifié : la campagne s'arrête là. */
function fail(/** @type {any} */ career, /** @type {Campaign} */ run) {
  run.place = 49;
  (career.nationalRecord ??= []).push({ season: run.season, nation: run.nation, place: 49, objective: run.objective });
}

/**
 * L'offre de la fédération : avant le LCQ, ou avant la phase finale si le manager n'a pas encore été appelé.
 * @param {any} career
 * @param {{ players: Record<string, any> }} world
 * @param {number} reputation 0 à 100
 */
export function nationalOffer(career, world, reputation) {
  const nation = career.nation, event = nationsEvent(career);
  if (!nation || campaignOf(career)) return null;
  const q = isQualifying(career) ? qualificationOf(career, world) : !career.currentRun && event && !event.done && !event.alive ? qualificationOf(career, world) : null;
  if (!q || (q.field && !q.field.includes(nation))) return null;
  const rank = nationsAvailable(world).indexOf(nation);
  if (rank < 0) return null;
  const tier = NATIONAL.tiers.find((x) => rank < x.upTo) ?? NATIONAL.tiers[NATIONAL.tiers.length - 1];
  // Reconduit : objectif atteint à la Coupe précédente avec le même pays.
  const last = career.nationalRecord?.at(-1);
  const renewed = Boolean(last && last.nation === nation && last.season === cupSeasonOf(career) - 2 && last.place <= last.objective);
  if (!renewed && reputation < tier.reputation) return null;
  return { nation, objective: tier.objective, renewed };
}

/** Réponse à l'offre. */
export function answerOffer(/** @type {any} */ career, /** @type {{ players: Record<string, any> }} */ world, /** @type {number} */ reputation, /** @type {boolean} */ accept) {
  const offer = nationalOffer(career, world, reputation);
  if (!offer) return { error: "This offer is no longer open." };
  career.national = { season: cupSeasonOf(career), nation: offer.nation, status: accept ? "accepted" : "declined", objective: offer.objective, picks: [], place: 0 };
  return null;
}

/** Nombre de joueurs à retenir : 3 titulaires et un remplaçant, ou ce que le pays a de libre. */
export const squadSize = (/** @type {{ players: Record<string, any> }} */ world, /** @type {string} */ nation, /** @type {string[]} */ busy = []) => Math.min(4, nationPool(world, nation, busy).length);

const rate = (/** @type {{ players: Record<string, any> }} */ world, /** @type {string} */ nation, /** @type {string[]} */ ids) => trioRating(nation, ids.map((x) => nationPlayer(world.players, x)));

/**
 * Liste validée. Avant le LCQ, elle joue les qualifications ; à l'intersaison, la phase finale commence.
 * @param {any} career
 * @param {{ players: Record<string, any> }} world
 * @param {string[]} picks 1er, 2e et 3e homme puis remplaçant
 */
export function startNationalCup(career, world, picks) {
  const run = campaignOf(career), event = nationsEvent(career), qualifying = isQualifying(career);
  const q = qualificationOf(career, world);
  if (!q || run?.status !== "accepted" || run.place || (!qualifying && (!event || event.done || event.alive))) return { error: "This tournament is over." };
  const busy = busyTeams(career);
  const pool = new Set(nationPool(world, run.nation, busy).map((p) => p.id));
  if (picks.length !== squadSize(world, run.nation, busy) || new Set(picks).size !== picks.length || picks.some((x) => !pool.has(x))) return { error: "Choose your squad first." };
  run.picks = [...picks];
  if (qualifying) {
    q.ratings[run.nation] = rate(world, run.nation, picks);
    return null;
  }
  const field = closeQualification(career, world);
  if (!field.includes(run.nation)) return { error: "This tournament is over." };
  const coached = { playerIds: picks.slice(0, 3), rating: rate(world, run.nation, picks), mine: true, coached: true };
  startFinals(event, nationTeams(world).filter((t) => field.includes(t.key)).map((t) => (t.key === run.nation ? { ...t, ...coached } : t)));
  return null;
}

/** Entre deux tours : le remplaçant prend la place d'un titulaire. */
export function substitute(/** @type {any} */ career, /** @type {{ players: Record<string, any> }} */ world, /** @type {string} */ outId) {
  const event = nationsEvent(career), run = campaignOf(career), qualifying = isQualifying(career);
  const at = run?.picks.indexOf(outId) ?? -1;
  if (!(qualifying ? career.nations && !career.nations.field : event?.alive) || !run || run.picks.length < 4 || at < 0 || at > 2) return { error: "This substitution is not possible." };
  [run.picks[at], run.picks[3]] = [run.picks[3], run.picks[at]];
  if (qualifying) career.nations.ratings[run.nation] = rate(world, run.nation, run.picks);
  else {
    const mine = event.entries.find((/** @type {any} */ e) => e.coached);
    mine.playerIds = run.picks.slice(0, 3);
    mine.rating = rate(world, run.nation, run.picks);
  }
  return null;
}

/**
 * Joue la suite : un tour des qualifications avant le LCQ, puis une journée de groupes ou un tour du tableau.
 * @param {any} career
 * @param {{ teams: any[], players: Record<string, any> }} world
 * @param {() => number} [rng]
 */
export function playNationalRound(career, world, rng = Math.random) {
  const event = nationsEvent(career), run = campaignOf(career);
  if (isQualifying(career)) {
    const q = qualificationOf(career, world);
    if (!q || q.field || !run || run.picks.length < squadSize(world, run.nation, busyTeams(career)) || !inQualifiers(q, run.nation)) return { error: "This tournament is over." };
    playQualification(q, rng);
    // Sort du pays fixé (qualifié, ou battu deux fois) : le reste des qualifications se joue tout de suite.
    while (!q.field && settled(q, run.nation)) playQualification(q, rng);
    if (q.field && !(/** @type {string[]} */ (q.field)).includes(run.nation)) fail(career, run);
    return null;
  }
  if (!event?.alive || event.done || !run) return { error: "This tournament is over." };
  if (event.groups && event.day < GROUP_DAYS) {
    playMatchday(event, rng);
    return null;
  }
  playKnockout(event, rng);
  if (event.alive) return null;
  run.place = event.ranking.findIndex((/** @type {number} */ i) => event.entries[i].coached) + 1;
  (career.nationalRecord ??= []).push({ season: run.season, nation: run.nation, place: run.place, objective: run.objective });
  finishCup(career, world, event);
  return null;
}

/** Début de saison : la Coupe en cours se termine avec la dernière équipe alignée. */
export function closeNational(/** @type {any} */ career, /** @type {{ teams: any[], players: Record<string, any> }} */ world, rng = Math.random) {
  while (nationsEvent(career)?.alive) if (playNationalRound(career, world, rng)) return;
}

