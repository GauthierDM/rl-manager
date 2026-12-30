// @ts-check
// Règles communes aux académies de l'utilisateur et des orgs IA (cahier des charges, section 5).
// Fonctions pures : l'académie est passée en paramètre, rng injectable. Montants : ACADEMY (data/economy.js).
import { ACADEMY } from "../rules/economy.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { progressPlayer, raiseOvr } from "../players/progression.js";
import { ROSTER, PRO_MIN_AGE } from "../rules/playerRules.js";
import { ovrOf } from "../players/players.js";
import { isContestedPepite } from "../players/regens.js";
import { isInjured } from "../players/injuries.js";
import { teamRating } from "../clubs/lineup.js";
import { coachRetirementChance, coachPay, isTrainee } from "../clubs/coaches.js";
import { trainCoach } from "./coachTraining.js";

/** @typedef {import("../players/players.js").Player} Player */
/**
 * @typedef {{
 *   founded: number, region?: string, players: Player[], coach?: Player | null,
 *   left?: { name: string, season: number }[], trialists?: { key: string, players: Player[] },
 *   roles?: Record<string, import("./academyCircuit.js").AcademyRole>, movedSeason?: number,
 *   youngProTries?: { key: string, ids: string[] }, sponsor?: string, sponsorPaid?: number,
 *   lostBids?: LostBid[], alumni?: any[], coachSince?: number, graduate?: any
 * }} Academy
 *   region : région où l'académie recrute (absente dans les sauvegardes d'avant : région de l'équipe).
 *   coach : coach de l'académie (2e coach de la structure), hors de state.players.
 *   coachSince : saison de son arrivée ; graduate : diplômé de l'intersaison, avant de rejoindre les coachs libres.
 *   trialists : jeunes du ranked repérés pour la fenêtre en cours (key = saison-fenêtre).
 *   roles : titulaires / banc du circuit académique choisis par l'utilisateur (absent ou vide = automatique).
 *   movedSeason : saison du dernier déménagement de l'académie (un par saison).
 *   youngProTries : jeunes pros déjà sollicités pendant la fenêtre en cours (key = saison-fenêtre).
 *   sponsor : id du club qui paie l'entretien et le coach de cette académie (fundedAcademies.js) ; sponsorPaid : dernière saison payée par lui.
 *   lostBids : enchères perdues contre une académie IA pendant la fenêtre (contre-proposition possible, academy.js).
 */
/**
 * @typedef {{ playerId: string, rivalId: string, rivalName: string, yourOffer: number, theirOffer: number, key: string, tried?: boolean }} LostBid
 *   theirOffer : contrat d'attente signé chez le rival ($K par saison) ; key : saison-fenêtre ; tried : contre-proposition déjà faite.
 */

/** Club d'une académie du circuit : une antenne a pour id celui de son club, puis « + » et sa région (« outpost » pour celle de l'utilisateur). */
export const academyClubId = (/** @type {string} */ id) => id.split("+")[0];

/** Entretien et coach d'une académie pour une saison : la part que paie le parrain d'une petite équipe. */
export const academyRunningCost = (/** @type {Academy} */ academy, upkeep = ACADEMY.upkeep) => upkeep + (academy.coach?.contract.salary ?? 0);

/**
 * Coût d'une saison : fonctionnement (upkeep, selon la région : academyPricing.js), salaires des jeunes (contrat signé)
 * et du coach d'académie.
 */
export const academyCostOf = (/** @type {Academy | null | undefined} */ academy, upkeep = ACADEMY.upkeep) =>
  academy ? academyRunningCost(academy, upkeep) + academy.players.reduce((s, p) => s + (p.contract?.salary ?? 0), 0) : 0;

/**
 * Intersaison d'une académie : les jeunes s'entraînent avec le coach d'académie (sans lui, le coach de l'équipe première)
 * et vieillissent ; ceux qui dépassent ACADEMY.maxAge partent. Renvoie les partants (à rendre aux prospects).
 * keepAged (académie de l'utilisateur, Gauthier 04/12/2026) : ils restent jusqu'à son choix pendant le mercato
 * (le signer ou valider sa sortie, academy.js : agedOutKids).
 * Un jeune rentré de prêt a déjà progressé pendant la saison (p.loanReturn) : cette part est déduite, et sa note chez les pros compte.
 * @param {Academy} academy
 * @param {number | null} fallbackCoaching coaching du coach de l'équipe première
 * @param {number} season
 * @param {import("../../shared/random.js").Rng} rng
 * @param {{ keepAged?: boolean }} [opts]
 */
export function trainAcademy(academy, fallbackCoaching, season, rng, { keepAged = false } = {}) {
  const coaching = academy.coach ? coachingOf(academy.coach) : fallbackCoaching;
  for (const p of academy.players) {
    const { note = null, share = 1 } = p.loanReturn ?? {};
    delete p.loanReturn;
    progressPlayer(p, { note, worldsPlace: null, coaching, share }, rng);
    raiseOvr(p, ACADEMY.trainingBonus);
    p.age++;
  }
  // Diplôme passé : l'appelant le rend libre (academy.graduate).
  const graduate = trainCoach(academy);
  if (graduate) academy.graduate = graduate;
  if (academy.coach) {
    // Le coach d'académie prend sa retraite comme un coach libre (COACH_GROWTH).
    if (rng() < coachRetirementChance(academy.coach.age)) academy.coach = null;
  }
  if (keepAged) return [];
  const leaving = academy.players.filter((p) => p.age > ACADEMY.maxAge);
  academy.players = academy.players.filter((p) => p.age <= ACADEMY.maxAge);
  (academy.left ??= []).push(...leaving.map((p) => ({ name: p.name, season })));
  for (const p of leaving) addAlumnus(academy, p, season, "aged");
  return leaving;
}

/** Anciens gardés avec leur carnet complet. */
const ALUMNI_KEPT = 60;

// ---------- Parcours d'académie (onglet Académie, 30/11/2026) ----------
// p.academyJoin : arrivée à l'académie ; p.academyLog : son carnet, une ligne par saison (academyNotebook.js) ;
// academy.alumni : jeunes partis (promus, libérés, trop âgés), avec leur parcours.

/**
 * Note l'arrivée d'un jeune dans une académie (saison, âge, OVR, potentiel, contrat d'attente). Son carnet le suit s'il vient
 * d'une autre académie ; p.academyFirst garde alors sa toute première arrivée.
 * @param {Player} p
 * @param {number} season
 * @param {number} salary
 */
export function markJoined(p, season, salary) {
  if (p.academyJoin) p.academyFirst ??= p.academyJoin;
  p.academyJoin = { season, age: p.age, ovr: Math.round(ovrOf(p)), potential: p.potential, salary };
  p.academyLog ??= [];
}

/** Garde la trace d'un jeune qui quitte l'académie, avec son carnet (tous les départs sont comptés au bilan : recordExit). kind : promoted, released, aged, sold, loaned. */
export function addAlumnus(/** @type {Academy} */ academy, /** @type {Player} */ p, /** @type {number} */ season, /** @type {string} */ kind) {
  const alumni = (academy.alumni ??= []);
  alumni.unshift({ id: p.id, name: p.name, nationality: p.nationality, season, kind, age: p.age, ovr: Math.round(ovrOf(p)), potential: p.potential, join: p.academyJoin ?? null, log: p.academyLog ?? [] });
  alumni.length = Math.min(alumni.length, ALUMNI_KEPT);
}

/** OVR arrondi, celui que l'écran montre : les seuils de l'académie se lisent dessus. */
const shownOvr = (/** @type {Player} */ p) => Math.round(ovrOf(p));

/** Jeune fort (ACADEMY.graduateOvr, 13 ans minimum) : il coûte cher à garder, et des clubs veulent l'acheter. */
export const isGraduate = (/** @type {Player} */ p) => p.age >= PRO_MIN_AGE && shownOvr(p) >= ACADEMY.graduateOvr;

/** Salaire à payer pour le garder à l'académie ($K par saison) : 0 pour un jeune qui n'est pas encore fort. */
export const keepSalaryOf = (/** @type {Player} */ p) => (isGraduate(p) ? ACADEMY.keepSalaries[Math.min(ACADEMY.leaveOvr - 1, shownOvr(p))] : 0);

/** Ne peut plus rester à l'académie : trop âgé, ou au niveau ACADEMY.leaveOvr. */
export const mustLeave = (/** @type {Player} */ p) => p.age > ACADEMY.maxAge || (isGraduate(p) && shownOvr(p) >= ACADEMY.leaveOvr);

/** Son club doit décider : il doit partir, ou son salaire doit monter pour qu'il reste. */
export const needsDecision = (/** @type {Player} */ p) => mustLeave(p) || (p.contract?.salary ?? 0) < keepSalaryOf(p);

/**
 * Peut entrer à l'académie : encore sous ACADEMY.graduateOvr, ou pépite de ranked encore disputée (Gauthier 04/12/2026 :
 * les académies se battent pour elles avec les amateurs ; signée, elle sort aussitôt de l'académie vers le roster pro).
 */
export const fitsAcademy = (/** @type {Player} */ p) => shownOvr(p) < ACADEMY.graduateOvr || isContestedPepite(p);

/** Rend libres les jeunes et le coach d'une académie qui disparaît d'un coup (sans passer par les départs normaux). */
export function dissolveAcademy(/** @type {any} */ world, /** @type {Academy | null | undefined} */ academy) {
  if (!academy) return;
  world.prospects.push(...academy.players.map(asFreeProspect));
  freeAcademyCoach(world, academy);
}

/** Joueur rendu libre (prospect sans contrat). */
export const asFreeProspect = (/** @type {Player} */ p) => ({ ...p, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });

/** Salaire d'académie : petit contrat d'attente, au montant de l'offre signée. */
export const academyContract = (/** @type {number} */ salary) => ({ teamId: null, salary, seasonsLeft: 0 });

/** Petit hachage stable d'un id (0..1), pour que le plafond caché d'un rival ne change pas d'un clic à l'autre. */
function unitHash(/** @type {string} */ id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * Plafond caché de l'offre d'une académie rivale pour un prospect : selon son potentiel, un cran de plus si le rival est riche,
 * un cran de moins une fois sur deux (tirage stable par joueur).
 * @param {Player} p
 * @param {number} rivalTreasury
 */
export function rivalMaxBid(p, rivalTreasury) {
  const ladder = [...ACADEMY.bids, ACADEMY.rivalRichBid];
  const base = ACADEMY.rivalBidByPotential.find((r) => p.potential >= r.minPotential)?.bid ?? ACADEMY.bids[0];
  let i = ladder.indexOf(base);
  if (rivalTreasury >= ACADEMY.richTreasury) i++;
  if (unitHash(p.id) < 0.5) i--;
  return ladder[Math.max(0, Math.min(ladder.length - 1, i))];
}

/**
 * Aspirants libres proposés à une académie : les meilleurs, puis le moins cher (il en faut un abordable).
 * @param {Player[]} pool
 */
export function academyCoachChoices(pool) {
  const sorted = pool.filter(isTrainee).sort((a, b) => coachingOf(b) - coachingOf(a));
  const best = sorted.slice(0, ACADEMY.coach.choices - 1);
  const cheapest = sorted.filter((c) => !best.includes(c)).at(-1);
  return cheapest ? [...best, cheapest] : best;
}

/** Engage un coach libre comme coach d'académie (il sort des coachs libres). */
export function hireAcademyCoachFrom(/** @type {{ coachPool?: Player[] }} */ world, /** @type {Academy} */ academy, /** @type {Player} */ coach) {
  world.coachPool = (world.coachPool ?? []).filter((c) => c.id !== coach.id);
  academy.coach = { ...coach, teamId: null, teamName: "", contract: { teamId: null, salary: coachPay(coach), seasonsLeft: 0 } };
}

/** Le nouveau diplômé rejoint les coachs libres ; reservedFor : club prioritaire. @returns {any} le diplômé, ou null */
export function releaseGraduate(/** @type {{ coachPool?: any[] }} */ world, /** @type {Academy} */ academy, /** @type {string | undefined} */ reservedFor = undefined) {
  const coach = academy.graduate;
  if (!coach) return null;
  delete academy.graduate;
  const free = { ...coach, contract: { teamId: null, salary: coachPay(coach), seasonsLeft: 0 }, ...(reservedFor ? { reservedFor } : {}) };
  (world.coachPool ??= []).push(free);
  return free;
}

/** Le coach d'académie redevient un coach libre. */
export function freeAcademyCoach(/** @type {{ coachPool?: Player[] }} */ world, /** @type {Academy} */ academy) {
  const coach = /** @type {any} */ (academy.coach);
  if (coach?.diploma) delete coach.trainee; // parties du 29/12/2026 : un diplômé avait pu repasser en académie, il garde son diplôme
  if (coach) (world.coachPool ??= []).push(coach);
  academy.coach = null;
}

// ---------- Promotion d'urgence sur blessure ----------
// Un jeune de l'académie (quel que soit son âge) peut remplacer un titulaire blessé de l'équipe première
// le temps de la blessure : p.callUp = { teamId, forId }. Il revient à l'académie dès que le blessé est guéri,
// et toujours avant une fenêtre de transferts ou l'intersaison : il ne peut donc jamais rester dans le roster
// (ni être vendu, ni contourner l'âge minimum de 13 ans hors blessure).

/** @typedef {{ playerIds: string[], id: string, name: string, coachId?: string | null, rating?: number }} CallUpTeam */

/** Titulaires (3 meilleurs OVR du roster, hors jeunes appelés) blessés et pas encore remplacés par un jeune. */
export function injuredStartersWithoutCover(/** @type {CallUpTeam} */ team, /** @type {Record<string, Player>} */ players) {
  const own = team.playerIds.filter((id) => players[id] && !players[id].callUp);
  const starters = [...own].sort((a, b) => ovrOf(players[b]) - ovrOf(players[a])).slice(0, ROSTER.starters);
  const covered = new Set(team.playerIds.map((id) => players[id]?.callUp?.forId).filter(Boolean));
  return starters.filter((id) => isInjured(players[id]) && !covered.has(id));
}

/**
 * Appelle un jeune de l'académie dans l'équipe première pour remplacer forId (blessé).
 * Renvoie { error } si la règle ne le permet pas.
 * @param {{ players: Record<string, Player> }} world
 * @param {CallUpTeam} team
 * @param {Academy} academy
 * @param {string} kidId
 */
export function callUp(world, team, academy, kidId) {
  const kid = academy.players.find((p) => p.id === kidId);
  if (!kid) return { error: "Unknown academy player." };
  const forId = injuredStartersWithoutCover(team, world.players)[0];
  if (!forId) return { error: "An academy player can only step in for an injured starter." };
  academy.players = academy.players.filter((p) => p !== kid);
  kid.callUp = { teamId: team.id, forId };
  kid.teamId = team.id;
  kid.teamName = team.name;
  world.players[kid.id] = kid;
  team.playerIds.push(kid.id);
  team.rating = teamRating(team, world.players);
  return {};
}

/** Renvoie un jeune appelé dans son académie (ou parmi les prospects si l'académie a fermé). */
export function sendBack(/** @type {{ players: Record<string, Player>, prospects: Player[] }} */ world, /** @type {CallUpTeam} */ team, /** @type {Academy | null | undefined} */ academy, /** @type {Player} */ kid) {
  team.playerIds = team.playerIds.filter((id) => id !== kid.id);
  delete world.players[kid.id];
  delete kid.callUp;
  kid.teamId = null;
  kid.teamName = "";
  if (academy) academy.players.push(kid);
  else world.prospects.push(asFreeProspect(kid));
  team.rating = teamRating(team, world.players);
}

/**
 * Fin des appels : le jeune revient quand le blessé est guéri (ou n'est plus dans le roster), ou toujours si all.
 * @param {{ players: Record<string, Player>, prospects: Player[], teams: CallUpTeam[] }} world
 * @param {(teamId: string) => Academy | null | undefined} academyOfTeam
 * @param {{ all?: boolean }} [options]
 * @returns {string[]} ids des jeunes revenus
 */
export function endCallUps(world, academyOfTeam, { all = false } = {}) {
  const back = [];
  for (const team of world.teams) {
    for (const id of [...team.playerIds]) {
      const kid = world.players[id];
      if (!kid?.callUp) continue;
      const injured = world.players[kid.callUp.forId];
      if (!all && injured && isInjured(injured) && team.playerIds.includes(injured.id)) continue;
      sendBack(world, team, academyOfTeam(team.id), kid);
      back.push(id);
    }
  }
  return back;
}
