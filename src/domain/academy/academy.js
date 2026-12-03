// @ts-check
// Équipe académique de l'utilisateur (cahier des charges, point 13 puis section 5), rangée dans career.academy,
// et branchement des académies IA (career.aiAcademies, sim/aiAcademies.js) et du circuit académique
// (career.academyCircuit, sim/academyCircuit.js) sur la carrière. Règles et montants : ACADEMY (data/economy.js).
// Les jeunes ne jouent pas les RLCS : ils s'entraînent à l'intersaison, jouent le circuit académique (potentiel seulement),
// montent dans le roster pendant une fenêtre de transferts (13 ans minimum), ou remplacent un titulaire blessé
// le temps de sa blessure (promotion d'urgence, quel que soit leur âge).
import { state } from "../../app/state.js";
import { ACADEMY } from "../rules/economy.js";
import { REGIONS } from "../rules/constants.js";
import { PRO_MIN_AGE, PERSONALITY } from "../rules/playerRules.js";
import { markFirstClub } from "../players/personality.js";
import { ovrOf, newContract, isOrg, regionLevel, statsForOvr } from "../players/players.js";
import { randInt } from "../../shared/random.js";
import { createReplacement, drawNormalPotential } from "../players/regens.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { rosterTarget, teamRating } from "../clubs/lineup.js";
import { SEASON_STEPS } from "../competition/season/seasonRunner.js";
import {
  academyCostOf, trainAcademy, asFreeProspect, academyContract, rivalMaxBid, academyCoachChoices,
  hireAcademyCoachFrom, freeAcademyCoach, injuredStartersWithoutCover, callUp, sendBack, endCallUps, markJoined, addAlumnus,
} from "./academyShared.js";
import { aiAcademiesOffseason, aiCallUps, rivalAcademyFor, aiSignProspect, signableProspects } from "./aiAcademies.js";
import { newCircuit, playCircuitStep, academyLineup, ACADEMY_STARTERS } from "./academyCircuit.js";
import { recordOutbid } from "../market/outbids.js";
import { recordDeal, dealFor } from "../market/deals.js";
import { academyRecordsOf, recordCircuitTitles, recordPromotion } from "./academyRecords.js";
import { regionStrength, academyPriceFactors, foundingCostIn, upkeepIn } from "./academyPricing.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./academyShared.js").Academy} Academy */

/** Académie de la carrière, ou null si elle n'est pas fondée. */
export const academyOf = () => /** @type {Academy | null} */ (state.career?.academy ?? null);
/** Académies des orgs IA, par id d'équipe. */
export const aiAcademies = () => /** @type {Record<string, Academy>} */ ((state.career.aiAcademies ??= {}));

const userTeam = () => state.teams.find((t) => t.id === state.career?.userTeamId);
const budgetOf = () => state.career?.budgets?.[state.career.userTeamId] ?? 0;
const liveWorld = () => ({
  players: state.players,
  teams: state.teams,
  prospects: (state.career.prospects ??= []),
  coachPool: (state.career.coachPool ??= []),
});
const keepLists = (/** @type {ReturnType<typeof liveWorld>} */ world) => {
  state.career.prospects = world.prospects;
  state.career.coachPool = world.coachPool;
};
const academyOfTeam = (/** @type {string} */ teamId) => (teamId === state.career.userTeamId ? academyOf() : aiAcademies()[teamId]);
const teamName = (/** @type {string} */ teamId) => state.teams.find((t) => t.id === teamId)?.name ?? teamId;

/** Région où l'académie recrute : celle choisie à la fondation, sinon celle de l'équipe. */
export const academyRegion = () => academyOf()?.region ?? userTeam()?.region ?? null;

// ---------- Prix selon la région (ACADEMY.regionPricing, academyPricing.js) ----------

/**
 * Facteurs de prix des académies pour la saison en cours, calculés une fois par saison (career.academyPrices) :
 * les prix ne bougent pas pendant le mercato. Mêmes prix pour l'utilisateur et les orgs IA.
 * @returns {import("./academyPricing.js").AcademyPrices}
 */
export function academyPrices() {
  const career = state.career;
  if (!career) return {};
  if (career.academyPrices?.season !== career.season) {
    const strength = regionStrength({
      teams: state.teams.map((t) => ({ id: t.id, region: t.region, rating: teamRating(t, state.players) })),
      history: (career.history ?? []).filter((/** @type {any} */ h) => h.splits).slice(-ACADEMY.regionPricing.seasons),
      regions: REGIONS,
    });
    career.academyPrices = { season: career.season, factors: academyPriceFactors(strength) };
  }
  return career.academyPrices.factors;
}

/** Prix de fondation dans une région (par défaut celle de l'équipe), en $K. */
export const academyFoundingCost = (/** @type {string | undefined} */ region) => foundingCostIn(region ?? userTeam()?.region, academyPrices());

/** Entretien par saison dans une région (par défaut celle de l'académie, sinon de l'équipe), hors salaires, en $K. */
export const academyUpkeep = (/** @type {string | undefined} */ region) => upkeepIn(region ?? academyRegion(), academyPrices());

/** Fondation la moins chère, toutes régions confondues : seuil d'argent affiché par le tuto. */
export const cheapestFoundingCost = () => Math.min(...REGIONS.map((r) => academyFoundingCost(r)));

/**
 * Vrai si l'utilisateur peut fonder son académie : une org qui a de quoi payer la fondation (plus de seuil de trésorerie),
 * dans `region` si elle est donnée, sinon dans au moins une région.
 */
export const canFoundAcademy = (/** @type {string | undefined} */ region) =>
  Boolean(state.career) && !academyOf() && isOrg(userTeam()) && budgetOf() >= (region ? academyFoundingCost(region) : cheapestFoundingCost());

/** Coût d'une saison de l'académie : fonctionnement (selon sa région), salaires des jeunes et du coach d'académie. */
export const academyCost = () => academyCostOf(academyOf(), academyUpkeep());

/**
 * Fonde l'académie dans une région (par défaut celle de l'équipe). Renvoie { error } si ce n'est pas possible.
 * Les jeunes gardent leur région d'origine : une fois promus, leur salaire suit le barème de cette région.
 */
export function foundAcademy(/** @type {string | undefined} */ region) {
  if (academyOf()) return { error: "The academy already exists." };
  if (!isOrg(userTeam())) return { error: "A team without an org cannot found an academy." };
  const home = /** @type {string} */ (userTeam()?.region);
  if (region && !REGIONS.includes(region)) return { error: "Unknown region." };
  const cost = academyFoundingCost(region || home);
  if (budgetOf() < cost) return { error: `The academy costs ${cost}K to found.` };
  const career = /** @type {any} */ (state.career);
  career.budgets[career.userTeamId] -= cost;
  career.academy = { founded: career.season, region: region || home, players: [], coach: null, left: [] };
  return {};
}

// ---------- Recrutement : jeunes de 13 ans et plus, liste des prospects de moins de 13 ans ----------

/**
 * Jeunes de 13 ans et plus de la région de l'académie : prospects non signés, les plus gros potentiels d'abord,
 * complétés par des joueurs du ranked repérés par l'académie (gardés jusqu'à la fenêtre suivante).
 */
export function academyScouting(rng = Math.random) {
  const team = userTeam();
  const academy = academyOf();
  if (!academy || !team) return [];
  const region = academy.region ?? team.region;
  const prospects = (state.career.prospects ?? [])
    .filter((p) => p.region === region && p.role !== "coach" && p.age >= PRO_MIN_AGE && p.age < ACADEMY.maxAge)
    .sort((a, b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))
    .slice(0, ACADEMY.scoutChoices);
  const key = `${state.career.season}-${state.career.market?.window ?? ""}`;
  if (academy.trialists?.key !== key) {
    const T = ACADEMY.trialists;
    const level = regionLevel(region);
    academy.trialists = {
      key,
      players: Array.from({ length: ACADEMY.scoutChoices }, (_, i) => {
        const p = createReplacement(rng, `acad-${key}-${i}`, region);
        const ovr = level + randInt(rng, T.ovrGap[0], T.ovrGap[1]);
        p.age = randInt(rng, T.ages[0], T.ages[1]);
        p.stats = statsForOvr(rng, ovr, p.age);
        p.potential = Math.min(99, Math.max(drawNormalPotential(rng), ovr + T.minGrowth));
        return p;
      }),
    };
  }
  return [...prospects, ...academy.trialists.players]
    .sort((a, b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))
    .slice(0, ACADEMY.scoutChoices);
}

/** Liste des prospects : jeunes du ranked de moins de 13 ans de la région de l'académie, les plus gros potentiels d'abord. */
export function prospectList() {
  const academy = academyOf();
  if (!academy) return [];
  return signableProspects(state.career.prospects ?? [], academyRegion() ?? "")
    .filter((p) => p.age < ACADEMY.prospects.underAge)
    .sort((a, b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))
    .slice(0, ACADEMY.prospects.choices);
}

/** Académie IA qui s'intéresse aussi à ce prospect (la plus riche de sa région avec de la place), ou null. */
export function rivalFor(/** @type {Player} */ p) {
  const rival = rivalAcademyFor(p, aiAcademies(), state.career.budgets);
  return rival ? { ...rival, name: teamName(rival.teamId) } : null;
}

/**
 * Offre de l'utilisateur pour un jeune (contrat d'attente de `salary` par saison). Sans rival : il signe.
 * Avec une académie IA rivale : enchère sous pli, il signe chez l'offre la plus haute (plafond caché du rival,
 * sim/academyShared.js) ; à égalité, il choisit le rival. Perdu : il signe tout de suite chez le rival.
 * @param {string} id
 * @param {number} salary une des offres ACADEMY.bids
 */
export function bidForYoung(id, salary) {
  const academy = academyOf();
  if (!academy) return { error: "Found the academy first." };
  if (academy.players.length >= ACADEMY.maxPlayers) return { error: "The academy is full." };
  if (!ACADEMY.bids.includes(salary)) return { error: "Unknown offer." };
  const prospect = (state.career.prospects ?? []).find((x) => x.id === id);
  const trialist = academy.trialists?.players.find((x) => x.id === id);
  const listed = [...prospectList(), ...academyScouting()].some((x) => x.id === id);
  const p = listed ? prospect ?? trialist : null;
  if (!p) return { error: "This player is no longer available." };
  const rival = prospect ? rivalFor(prospect) : null;
  if (rival && salary <= rivalMaxBid(p, rival.treasury)) {
    const world = liveWorld();
    aiSignProspect(world, aiAcademies()[rival.teamId], p, ACADEMY.salary, state.career.season);
    keepLists(world);
    // Pop-up « Surenchéri » (ui/outbidModal.js) : l'offre du rival reste secrète (enchère sous pli).
    recordOutbid(state.career, {
      kind: "academy", playerId: p.id, name: p.name, nationality: p.nationality, region: p.region, age: p.age,
      ovr: Math.round(ovrOf(p)), potential: p.potential, rivalId: rival.teamId, rivalName: rival.name,
      yourOffer: salary, theirOffer: null, season: state.career.season,
    });
    return { error: `Outbid: ${p.name} signed for the ${rival.name} academy.` };
  }
  state.career.prospects = (state.career.prospects ?? []).filter((x) => x.id !== id);
  if (academy.trialists) academy.trialists.players = academy.trialists.players.filter((x) => x.id !== id);
  p.contract = academyContract(salary);
  markJoined(p, state.career.season, salary);
  academy.players.push(p);
  // Pop-up « Accord trouvé » (ui/dealModal.js) ; fromName : académie IA battue à l'enchère sous pli.
  const team = userTeam();
  recordDeal(state.career, dealFor(p, {
    kind: "academy", ovr: ovrOf(p), teamId: team?.id ?? state.career.userTeamId, teamName: team?.name ?? teamName(state.career.userTeamId),
    fromName: rival?.name ?? null, salary, seasons: 0, season: state.career.season,
  }));
  return {};
}

/** Libère un jeune de l'académie : il redevient un prospect libre. */
export function releaseFromAcademy(/** @type {string} */ id) {
  const academy = academyOf();
  const p = academy?.players.find((x) => x.id === id);
  if (!academy || !p) return { error: "Unknown academy player." };
  academy.players = academy.players.filter((x) => x !== p);
  addAlumnus(academy, p, state.career.season, "released");
  (state.career.prospects ??= []).push(asFreeProspect(p));
  return {};
}

/**
 * Monte un jeune de l'académie dans le roster principal (contrat pro au barème de son OVR).
 * Verrou : 13 ans minimum (limite Psyonix) ; un plus jeune ne joue qu'en promotion d'urgence sur blessure.
 */
export function promoteFromAcademy(/** @type {string} */ id, rng = Math.random) {
  const academy = academyOf();
  const team = userTeam();
  const p = academy?.players.find((x) => x.id === id);
  if (!academy || !team || !p) return { error: "Unknown academy player." };
  if (p.age < PRO_MIN_AGE) return { error: `Too young to sign a pro contract (${PRO_MIN_AGE} minimum).` };
  // Effectif illimité : au-delà des 3 titulaires et du remplaçant, il commence en réserve (sim/lineup.js).
  academy.players = academy.players.filter((x) => x !== p);
  addAlumnus(academy, p, state.career.season, "promoted");
  recordPromotion(academyRecordsOf(state.career), team.id, p, state.career.season, ovrOf(p)); // bilan de l'académie (fiche équipe)
  p.teamId = team.id;
  p.teamName = team.name;
  p.contract = newContract(rng, p, team.id, true);
  // Formé dans ton académie : ton équipe est son club formateur, et il y devient souvent fidèle.
  markFirstClub(p, team.id, rng, PERSONALITY.academyLoyalChance, true);
  state.players[p.id] = p;
  team.playerIds.push(p.id);
  team.rating = teamRating(team, state.players);
  return {};
}

// ---------- Coach d'académie (2e coach de la structure) ----------

/** Coachs libres proposés pour l'académie (les meilleurs et le moins cher). */
export const academyCoachCandidates = () => (academyOf() && !academyOf()?.coach ? academyCoachChoices(state.career.coachPool ?? []) : []);

/** Engage un coach libre comme coach d'académie. */
export function hireAcademyCoach(/** @type {string} */ id) {
  const academy = academyOf();
  if (!academy) return { error: "Found the academy first." };
  if (academy.coach) return { error: "Your academy already has a coach." };
  const coach = academyCoachCandidates().find((c) => c.id === id);
  if (!coach) return { error: "This coach is no longer available." };
  const world = liveWorld();
  hireAcademyCoachFrom(world, academy, coach);
  keepLists(world);
  return {};
}

/** Le coach d'académie s'en va (il redevient un coach libre). */
export function releaseAcademyCoach() {
  const academy = academyOf();
  if (!academy?.coach) return { error: "Your academy has no coach." };
  const world = liveWorld();
  freeAcademyCoach(world, academy);
  keepLists(world);
  return {};
}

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
    events: circuit.events.map(({ id, kind, title, ranking, names }) => ({ id, kind, title, ranking, names })),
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
  if (step.kind !== "worlds" && step.kind !== "window") aiCallUps(state, aiAcademies());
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
  return circuit.events.map(({ id, kind, title, ranking, names }) => ({ id, kind, title, ranking: ranking.slice(0, 8), names }));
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
  let left = [];
  if (academy && team) {
    const coaching = team.coachId ? coachingOf(state.players[team.coachId]) : null;
    const leaving = trainAcademy(academy, coaching, career.season, rng);
    world.prospects.push(...leaving.map(asFreeProspect)); // à 19 ans, il redevient un joueur libre
    left = leaving.map((p) => p.name);
  }
  const ai = aiAcademiesOffseason(world, aiAcademies(), career.budgets, { season: career.season, userTeamId: career.userTeamId, revenueOf, prices: academyPrices() }, rng);
  // Jeunes promus par les IA : notés au bilan de leur académie (fiche équipe).
  for (const id of ai.promoted) {
    const p = world.players[id];
    if (p?.teamId) recordPromotion(academyRecordsOf(career), p.teamId, p, career.season, ovrOf(p));
  }
  for (const t of state.teams) t.rating = teamRating(t, state.players);
  return { left, ai };
}
