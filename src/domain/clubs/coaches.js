// @ts-check
// Recrutement des coachs (docs/design.md, section 1 « Coach »).
// En début de saison, une équipe IA sans coach en recrute un si elle en a les moyens.
// L'utilisateur, lui, choisit son coach parmi des candidats (sim/transfers.js).
// Les coachs progressent avec l'âge jusqu'à leur potentiel de coach, puis baissent dès 40 ans, et des joueurs retraités
// (presque toujours les légendes) deviennent coachs : ils attendent une équipe dans world.coachPool.
import { state } from "../../app/state.js";
import { statsForOvr, isOrg, ovrOf } from "../players/players.js";
import { ACADEMY, COACH_HIRING } from "../rules/economy.js";
import { COACH_GROWTH, RETIRED_TO_COACH, COACHING } from "../rules/playerRules.js";
import { randInt } from "../../shared/random.js";
import { drawNationality } from "../players/nationality.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("../market/offseason.js").World} World */
/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {import("../../shared/random.js").Rng} Rng */

// Prénoms au hasard pour les coachs générés (« Coach Christophe ») : seulement quand aucun ancien joueur ne convient.
const COACH_NAMES = [
  "Christophe", "Julien", "Nicolas", "Thomas", "Maxime", "Antoine", "Romain", "Kevin", "Florian", "Guillaume", "Pierre", "Mathieu",
  "Sébastien", "Alexandre", "Benoît", "Olivier", "Laurent", "Damien", "Jérôme", "Cédric", "Vincent", "Yann", "Arnaud", "Loïc",
  "Lucas", "Hugo", "Théo", "Enzo", "Bastien", "Quentin", "Adrien", "Martin", "Jonas", "Felix", "Lukas", "Jan",
  "Marco", "Luca", "Diego", "Pablo", "Javier", "Carlos", "Mateus", "Rafael", "Bruno", "Gabriel", "Ryan", "Tyler",
  "Jake", "Kyle", "Connor", "Ethan", "Logan", "Jordan", "Sam", "Ben", "Liam", "Noah", "Oscar", "Erik",
  "Mikkel", "Anders", "Ahmed", "Omar", "Yusuf", "Karim", "Kenji", "Hiro", "Min-jun", "Ji-ho", "Wei", "Chen",
];

/**
 * Identifiants et noms déjà pris par un coach : en poste (world.players), libre (coachPool) ou retraité.
 * Un coach généré ne doit jamais réutiliser l'id ou le nom d'un autre, sinon il « se dédouble » à l'écran.
 * @param {Pick<World, "players"> & { coachPool?: Player[], retired?: Record<string, unknown> }} world
 */
export function takenCoachKeys(world) {
  const ids = new Set([...Object.keys(world.players), ...Object.keys(world.retired ?? {})]);
  const names = new Set(Object.values(world.players).filter((p) => p.role === "coach").map((p) => p.name));
  for (const c of world.coachPool ?? []) {
    ids.add(c.id);
    names.add(c.name);
  }
  // Coachs des académies : hors de world.players, mais leur nom et leur id sont pris aussi.
  const { academy, outpost, aiAcademies, richOutposts } = state.career ?? {};
  for (const a of [academy, outpost, ...Object.values(aiAcademies ?? {}), ...Object.values(richOutposts ?? {})]) {
    if (!a?.coach) continue;
    ids.add(a.coach.id);
    names.add(a.coach.name);
  }
  return { ids, names };
}

/** Premier id libre à partir de base (base, puis base-2, base-3...). */
function freeId(/** @type {string} */ base, /** @type {Set<string>} */ ids) {
  let id = base;
  for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
  ids.add(id);
  return id;
}

/** Nom de coach généré pas encore utilisé (suffixe 2, 3... si toute la liste est prise). */
function freeName(/** @type {Rng} */ rng, /** @type {Set<string>} */ names) {
  const free = COACH_NAMES.map((n) => `Coach ${n}`).filter((n) => !names.has(n));
  if (free.length) {
    const name = free[randInt(rng, 0, free.length - 1)];
    names.add(name);
    return name;
  }
  const base = `Coach ${COACH_NAMES[randInt(rng, 0, COACH_NAMES.length - 1)]}`;
  let name = `${base} 2`;
  for (let n = 3; names.has(name); n++) name = `${base} ${n}`;
  names.add(name);
  return name;
}

/** Équipe dont ce coach est le coach (null s'il est libre). */
export const teamOfCoach = (/** @type {World} */ world, /** @type {string} */ coachId) =>
  world.teams.find((t) => t.coachId === coachId) ?? null;

/**
 * Répare une carrière sauvegardée avant la correction des coachs en double :
 * un coach en poste dans deux équipes reste chez la première (celle de l'utilisateur en priorité),
 * un coach en poste sort des coachs libres, et deux coachs générés au même nom sont renommés.
 * Retourne le nombre de corrections.
 * @param {World} world
 * @param {string} [userTeamId]
 * @param {Rng} [rng]
 */
export function dedupeCoaches(world, userTeamId, rng = Math.random) {
  let fixes = 0;
  const teams = [...world.teams].sort((a, b) => Number(b.id === userTeamId) - Number(a.id === userTeamId));
  const employed = new Set();
  for (const team of teams) {
    if (!team.coachId) continue;
    if (employed.has(team.coachId) || !world.players[team.coachId]) {
      team.coachId = null;
      fixes++;
    } else employed.add(team.coachId);
  }
  const pool = world.coachPool ?? [];
  const seenPool = new Set();
  world.coachPool = pool.filter((c) => {
    const keep = !employed.has(c.id) && !seenPool.has(c.id);
    seenPool.add(c.id);
    return keep;
  });
  fixes += pool.length - world.coachPool.length;
  // Noms : seuls les coachs générés (« Coach X ») sont renommés, les vrais coachs gardent leur nom.
  const names = new Set();
  const generated = [];
  for (const c of [...[...employed].map((id) => world.players[id]), ...world.coachPool]) {
    if (names.has(c.name) && c.name.startsWith("Coach ")) generated.push(c);
    else names.add(c.name);
  }
  for (const c of generated) {
    c.name = freeName(rng, names);
    fixes++;
  }
  return fixes;
}

/** Salaire annuel d'un coach selon sa note de coaching. */
export const coachSalary = (/** @type {number} */ coaching) =>
  COACH_HIRING.salaryByCoaching.find((t) => coaching >= t.minCoaching)?.salary ?? 0;

/** Titre récent d'un coach ; left : saisons où il compte encore. @typedef {{ kind: string, academy: boolean, left: number }} CoachTitle */
/** Aspirant : saisons passées en académie, saisons sans académie, big : Major ou Mondial gagné. @typedef {{ seasons: number, alone: number, big?: boolean }} Trainee */
/** @typedef {Player & { recentTitles?: CoachTitle[], trainee?: Trainee, reservedFor?: string }} Coach reservedFor : club qui l'a formé, prioritaire jusqu'à la fin de son mercato */

/** Aspirant : seule une académie peut l'engager. */
export const isTrainee = (/** @type {Coach | null | undefined} */ c) => Boolean(c?.trainee);

/** Salaire demandé par un coach : sa note de coaching, puis ses titres récents. Il change à la signature ou au renouvellement. */
export function coachPay(/** @type {Coach} */ coach) {
  const T = COACH_HIRING.titles;
  const bonus = (coach.recentTitles ?? []).reduce((sum, x) => sum + ((x.academy ? T.academy : T.first)[x.kind] ?? 0), 0);
  return Math.round(Math.min(isTrainee(coach) ? T.traineeMax : T.max, coachSalary(coachingOfCoach(coach)) * (1 + bonus)));
}

/** Ajoute un titre au palmarès récent d'un coach. academy : gagné avec une académie. */
export function noteCoachTitle(/** @type {Coach | null | undefined} */ coach, /** @type {string} */ kind, academy = false) {
  if (!coach || !COACH_HIRING.titles.first[kind]) return;
  (coach.recentTitles ??= []).push({ kind, academy, left: COACH_HIRING.titles.seasons + 1 });
  if (coach.trainee && kind !== "open") coach.trainee.big = true;
}

/** Une saison de plus : les titres trop vieux ne comptent plus. */
export function ageCoachTitles(/** @type {Coach} */ coach) {
  if (!coach.recentTitles) return;
  coach.recentTitles = coach.recentTitles.map((x) => ({ ...x, left: x.left - 1 })).filter((x) => x.left > 0);
  if (!coach.recentTitles.length) delete coach.recentTitles;
}

/** Coachs libres qu'une équipe première IA peut engager : ni aspirants, ni réservés au club qui les a formés. */
const readyCoaches = (/** @type {{ coachPool?: Coach[] }} */ world) => (world.coachPool ?? []).filter((c) => !isTrainee(c) && !c.reservedFor);

/** Fourchette de coaching qu'une équipe peut viser avec son budget. */
const coachingRange = (/** @type {number} */ budget) =>
  COACH_HIRING.coachingByBudget.find((t) => budget >= t.minBudget)?.coaching ?? [40, 50];

/**
 * Coach généré, libre de contrat.
 * @param {Rng} rng
 * @param {string} id
 * @param {string} region
 * @param {number} coaching
 * @param {{ ids: Set<string>, names: Set<string> }} [taken] ids et noms déjà pris (takenCoachKeys), complétés au passage
 * @returns {Player & { role: string }}
 */
export function createCoach(rng, id, region, coaching, taken = { ids: new Set(), names: new Set() }) {
  const coachId = freeId(id, taken.ids);
  const stats = statsForOvr(rng, randInt(rng, COACH_HIRING.playerOvr[0], COACH_HIRING.playerOvr[1]));
  stats.coaching = coaching;
  const [lo, hi] = COACH_GROWTH.potentialMargin;
  return {
    id: coachId,
    name: freeName(rng, taken.names),
    role: "coach",
    region,
    nationality: drawNationality(coachId, region),
    teamId: null,
    teamName: "",
    stats,
    age: randInt(rng, COACH_HIRING.ages[0], COACH_HIRING.ages[1]),
    proYears: 0,
    potential: Math.ceil(ovrOf({ stats })),
    coachPotential: Math.min(COACH_GROWTH.max, coaching + randInt(rng, lo, hi)),
    contract: { teamId: null, salary: coachSalary(coaching), seasonsLeft: 0 },
    careerEarnings: 0,
  };
}

const byCoaching = (/** @type {Player} */ a, /** @type {Player} */ b) => (b.stats.coaching ?? 0) - (a.stats.coaching ?? 0);

/**
 * Candidats coach à la portée d'une équipe (le meilleur en premier) :
 * les meilleurs coachs libres de sa région (anciens joueurs) et des coachs générés.
 * @param {Rng} rng
 * @param {Team} team
 * @param {number} budget
 * @param {() => string} nextId
 * @param {World} world
 */
export function coachCandidates(rng, team, budget, nextId, world, count = 3) {
  const [lo, hi] = coachingRange(budget);
  const taken = takenCoachKeys(world);
  const free = (world.coachPool ?? []).filter((c) => c.region === team.region && !isTrainee(c)).sort(byCoaching).slice(0, COACH_HIRING.poolCandidates);
  const generated = Array.from({ length: count }, () => createCoach(rng, nextId(), team.region, randInt(rng, lo, hi), taken));
  return [...free, ...generated].sort(byCoaching);
}

/**
 * Installe un coach dans une équipe (sans salaire pour une équipe sans organisation).
 * Refuse (false) un coach déjà en poste dans une autre équipe : un coach n'a qu'une équipe.
 */
export function installCoach(/** @type {World} */ world, /** @type {Team} */ team, /** @type {Player} */ coach, terms = { salary: coach.contract.salary, seasons: 2 }) {
  const owner = teamOfCoach(world, coach.id);
  if (owner && owner !== team) return false;
  const salary = isOrg(team) ? terms.salary : 0;
  if (world.coachPool) world.coachPool = world.coachPool.filter((c) => c.id !== coach.id);
  world.players[coach.id] = { ...coach, teamId: team.id, teamName: team.name, contract: { teamId: team.id, salary, seasonsLeft: terms.seasons } };
  team.coachId = coach.id;
  return true;
}

/** Retire le coach d'une équipe et le place parmi les coachs libres. */
export function freeCoach(/** @type {World} */ world, /** @type {Team} */ team) {
  const coach = team.coachId ? world.players[team.coachId] : null;
  if (!coach) return;
  delete world.players[coach.id];
  team.coachId = null;
  (world.coachPool ??= []).push({ ...coach, teamId: null, teamName: "", contract: { teamId: null, salary: coachPay(coach), seasonsLeft: 0 } });
}

const coachingOfCoach = (/** @type {Player} */ c) => c.stats.coaching ?? c.stats.mental;

/**
 * Une saison de plus pour un coach : sa note de coaching (et son mental) montent selon l'âge,
 * un peu plus si l'équipe a brillé aux Worlds, sans dépasser son potentiel de coach. Dès 40 ans, elle baisse
 * avec son potentiel (declineCoach). Retourne la variation de coaching.
 * @param {Player} coach
 * @param {number | null} worldsPlace
 * @param {number} [share] part de la progression (aspirant sans académie)
 */
export function progressCoach(coach, worldsPlace, share = 1) {
  ageCoachTitles(coach);
  const coaching = coachingOfCoach(coach);
  coach.coachPotential ??= Math.min(COACH_GROWTH.max, coaching + COACH_GROWTH.potentialMargin[0]);
  const bonus = worldsPlace != null && worldsPlace <= 4 ? COACH_GROWTH.goodResultsBonus : 0;
  if (coachLoss(coach.age) > 0) return declineCoach(coach, bonus);
  const { gap, bonus: talent } = COACH_GROWTH.farFromPotential;
  const base = (COACH_GROWTH.perSeason.find((r) => coach.age <= r.maxAge)?.gain ?? 0) + (coach.coachPotential - coaching >= gap ? talent : 0);
  const gain = Math.max(0, Math.min(coach.coachPotential, coaching + Math.floor((base + bonus) * share)) - coaching);
  coach.stats.coaching = coaching + gain;
  coach.stats.mental = Math.min(99, coach.stats.mental + gain);
  return gain;
}

/** Points de coaching perdus par saison à cet âge (0 avant 40 ans). */
const coachLoss = (/** @type {number} */ age) => COACH_GROWTH.decline.find((r) => age <= r.maxAge)?.loss ?? 0;

/**
 * Une saison de plus pour un coach sur le déclin : coaching et potentiel baissent, un peu moins après de bons Worlds.
 * Rien ne se passe avant 40 ans. La baisse part de la note actuelle : un coach déjà âgé dans une ancienne sauvegarde
 * baisse saison après saison, sans rattrapage. Retourne la variation de coaching.
 * @param {Player} coach
 * @param {number} [bonus]
 */
export function declineCoach(coach, bonus = 0) {
  const loss = coachLoss(coach.age);
  if (loss === 0) return 0;
  const { declineFloor, unusedPotentialLoss } = COACH_GROWTH;
  const before = coachingOfCoach(coach);
  // Un coach déjà sous le plancher garde sa note.
  const after = Math.max(Math.min(before, declineFloor), before - Math.max(0, loss - bonus));
  coach.stats.coaching = after;
  coach.coachPotential = Math.max(after, (coach.coachPotential ?? before) - loss - unusedPotentialLoss);
  // Sans club, son prix suit sa note ; en poste, son contrat court jusqu'au prochain renouvellement.
  if (!coach.contract.teamId) coach.contract.salary = coachPay(coach);
  return after - before;
}

/** Part des joueurs dont le mental est plus faible que celui de ce joueur (0 à 1). */
export const mentalRank = (/** @type {Player} */ p, /** @type {number[]} */ mentals) =>
  (mentals.length ? mentals.filter((m) => m < p.stats.mental).length / mentals.length : 0);

/**
 * Chance qu'un joueur qui prend sa retraite devienne coach (forte pour une légende, un peu plus avec un gros mental).
 * @param {Player} p
 * @param {number} [rank] son rang de mental (mentalRank)
 */
export const coachingCareerChance = (p, rank = 0) =>
  (RETIRED_TO_COACH.chance.find((r) => ovrOf(p) >= r.minOvr)?.chance ?? 0) + (rank >= RETIRED_TO_COACH.mentalChance.minRank ? RETIRED_TO_COACH.mentalChance.bonus : 0);

/** Potentiel de coach moyen pour un rang de mental. */
function potentialForRank(/** @type {number} */ rank) {
  const steps = RETIRED_TO_COACH.potentialByMentalRank;
  const i = Math.max(1, steps.findIndex(([r]) => rank <= r));
  const [[r0, p0], [r1, p1]] = [steps[i - 1], steps[i]];
  return p0 + ((p1 - p0) * (rank - r0)) / (r1 - r0);
}

/**
 * Le joueur retraité devient un aspirant (même id : c'est la même personne) : il doit passer son diplôme avant de prendre une équipe première.
 * @param {Rng} rng
 * @param {Player} p
 * @param {number} rank son rang de mental parmi les joueurs du moment (mentalRank)
 */
export function coachFromRetired(rng, p, rank) {
  const { statShift, min, max, potentialLuck, minMargin } = RETIRED_TO_COACH;
  // Un coach lit le jeu et gère le groupe : son coaching vient de son mental et de sa résistance à la pression.
  const coaching = Math.round(Math.min(max, Math.max(min, (p.stats.mental + p.stats.pressure) / 2 + statShift)));
  // Son avenir de coach dépend de son mental de joueur, pas de son niveau.
  const potential = Math.round(potentialForRank(rank)) + randInt(rng, -potentialLuck, potentialLuck);
  return {
    ...p,
    role: "coach",
    trainee: { seasons: 0, alone: 0 },
    teamId: null,
    teamName: "",
    stats: { ...p.stats, coaching },
    coachPotential: Math.min(COACH_GROWTH.max, Math.max(coaching + minMargin, potential)),
    contract: { teamId: null, salary: coachSalary(coaching), seasonsLeft: 0 },
  };
}

/** Chance qu'un coach de cet âge prenne sa retraite cette intersaison (0 avant 50 ans). */
export const coachRetirementChance = (/** @type {number} */ age) =>
  age < COACH_GROWTH.retireFromAge ? 0 : COACH_GROWTH.retireChanceByAge.find((r) => age <= r.maxAge)?.chance ?? 0;

/**
 * Intersaison des coachs libres : ils vieillissent, progressent, les plus âgés arrêtent (à partir de 50 ans),
 * et seuls les meilleurs restent en mémoire. Un coach libre qui arrête rejoint les retraités (world.retired).
 * @param {World} world
 * @param {Rng} rng
 * @param {number} [season] saison qui vient de se jouer (fiche de retraité)
 * @returns {string[]} ids des coachs libres qui ont pris leur retraite
 */
export function ageCoachPool(world, rng, season = 0) {
  const pool = (world.coachPool ??= []);
  /** @type {string[]} */
  const retiredIds = [];
  for (const c of /** @type {Coach[]} */ (pool)) {
    progressCoach(c, null, isTrainee(c) ? 0.5 : 1);
    c.age++;
    if (c.trainee && ++c.trainee.alone >= ACADEMY.trainee.alone) delete c.trainee; // diplôme passé seul
    if (c.contract && !c.contract.teamId) c.contract.salary = coachPay(c);
  }
  world.coachPool = pool
    .filter((c) => {
      if (rng() >= coachRetirementChance(c.age)) return true;
      world.retired[c.id] = {
        ...world.retired[c.id], name: c.name, age: c.age, teamName: world.retired[c.id]?.teamName ?? "", teamId: world.retired[c.id]?.teamId ?? null,
        region: c.region, season, role: "coach", coachRetired: true, proYears: c.proYears, nationality: c.nationality, coaching: Math.round(coachingOfCoach(c)),
      };
      retiredIds.push(c.id);
      return false;
    })
    .sort(byCoaching);
  // Trop de coachs libres : les moins bons quittent la scène. Leur fiche est gardée pour le palmarès.
  const trainees = world.coachPool.filter(isTrainee);
  world.coachPool = world.coachPool.filter((c) => !isTrainee(c));
  const surplus = [...world.coachPool.splice(RETIRED_TO_COACH.poolMax), ...trainees.splice(RETIRED_TO_COACH.poolMax)];
  world.coachPool.push(...trainees);
  for (const c of surplus) {
    if (!isTrainee(c) && world.retired[c.id]) world.retired[c.id].diploma = true; // le registre des retraités ne le reprend pas
    world.retired[c.id] ??= { name: c.name, age: c.age, teamName: "", teamId: null, region: c.region, season, role: "coach", coachRetired: true, proYears: c.proYears, nationality: c.nationality, coaching: Math.round(coachingOfCoach(c)) };
  }
  return retiredIds;
}

/** Note de coaching minimale qu'une org accepte : à la hauteur de son budget, et meilleure qu'aucun coach. */
export const minCoachingFor = (/** @type {number} */ budget) => Math.max(COACHING.noCoach + 1, coachingRange(budget)[0]);

/**
 * Début de saison : une org IA sans coach décide d'en chercher un (chance selon son budget). Elle regarde
 * les coachs libres de sa région et le marché (coachs générés, pas toujours au niveau), et ne prend que
 * le meilleur coach à la hauteur de son standing qu'elle peut payer. Sinon elle reste sans coach.
 * Retourne les ids des équipes qui ont recruté.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ season: number, skipTeamIds?: string[], onlyTeamIds?: string[] | null, force?: boolean }} ctx onlyTeamIds : limiter à ces équipes ;
 *   force : l'org veut un coach (changement de coach, reconstruction), sans tirage selon le budget
 * @param {Rng} [rng]
 */
export function hireMissingCoaches(world, budgets, { season, skipTeamIds = [], onlyTeamIds = null, force = false }, rng = Math.random) {
  /** @type {string[]} */
  const hired = [];
  const taken = takenCoachKeys(world);
  for (const team of world.teams) {
    if (team.coachId || skipTeamIds.includes(team.id) || !isOrg(team) || (onlyTeamIds && !onlyTeamIds.includes(team.id))) continue;
    const budget = budgets[team.id] ?? 0;
    const wantsCoach = force || rng() < (COACH_HIRING.hireChanceByBudget.find((t) => budget >= t.minBudget)?.chance ?? 0);
    if (!wantsCoach) continue;
    const [lo, hi] = coachingRange(budget);
    const market = Array.from({ length: 3 }, () =>
      createCoach(rng, `coach-${season}-${team.id}`, team.region, randInt(rng, lo - COACH_HIRING.marketSpread, hi), taken)
    );
    const free = readyCoaches(world).filter((c) => c.region === team.region);
    const pick = [...free, ...market]
      .filter((c) => coachingOfCoach(c) >= minCoachingFor(budget) && budget - c.contract.salary >= COACH_HIRING.reserve)
      .sort(byCoaching)[0];
    if (!pick || !installCoach(world, team, pick)) continue;
    hired.push(team.id);
  }
  return hired;
}

/**
 * Intersaison : une organisation IA remplace son coach par un coach libre nettement meilleur
 * (souvent une légende reconvertie) si elle peut payer son salaire. L'ancien coach rejoint les coachs libres.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ skipTeamIds?: string[] }} ctx
 * @param {Rng} [rng]
 * @returns {string[]} ids des équipes qui ont changé de coach
 */
export function upgradeCoaches(world, budgets, { skipTeamIds = [] }, rng = Math.random) {
  /** @type {string[]} */
  const changed = [];
  for (const team of world.teams) {
    const current = team.coachId ? world.players[team.coachId] : null;
    if (!current || skipTeamIds.includes(team.id) || !isOrg(team) || rng() >= COACH_HIRING.upgradeChance) continue;
    const budget = budgets[team.id] ?? 0;
    const better = readyCoaches(world)
      .filter((c) => c.region === team.region && coachingOfCoach(c) >= coachingOfCoach(current) + COACH_HIRING.upgradeGap)
      .filter((c) => budget - c.contract.salary >= COACH_HIRING.reserve)
      .sort(byCoaching)[0];
    if (!better) continue;
    freeCoach(world, team);
    installCoach(world, team, better);
    changed.push(team.id);
  }
  return changed;
}
