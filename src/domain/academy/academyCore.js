// @ts-check
// Académie de l'utilisateur : lecture, prix selon la région, fondation et déménagement.
import { state } from "../../app/state.js";
import { ACADEMY } from "../rules/economy.js";
import { REGIONS } from "../rules/constants.js";
import { isOrg } from "../players/players.js";
import { teamRating } from "../clubs/lineup.js";
import { academyClubId, academyCostOf } from "./academyShared.js";
import { academyPriceFactors, foundingCostIn, regionStrength, upkeepIn } from "./academyPricing.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./academyShared.js").Academy} Academy */

/**
 * L'utilisateur peut avoir deux académies : la principale (career.academy) et son antenne (career.outpost, outpost.js). Toutes les
 * règles travaillent sur celle du contexte, la principale par défaut ; inAcademy change le contexte le temps d'une fonction.
 * @typedef {"main" | "outpost"} AcademyKind
 */
/** @type {AcademyKind} */
let context = "main";

/** Lance fn (synchrone) sur l'académie demandée. @template T @param {AcademyKind} kind @param {() => T} fn @returns {T} */
export function inAcademy(kind, fn) {
  const before = context;
  context = kind;
  try {
    return fn();
  } finally {
    context = before;
  }
}

export const inOutpost = () => context === "outpost";

/** Lance fn sur chaque académie ouverte de l'utilisateur, la principale d'abord. @template T @param {() => T} fn @returns {T[]} */
export const eachAcademy = (fn) => ACADEMY_KINDS.filter((kind) => inAcademy(kind, academyOf)).map((kind) => inAcademy(kind, fn));
const ACADEMY_KINDS = /** @type {AcademyKind[]} */ (["main", "outpost"]);

/** Académie du contexte où se trouve ce jeune, sinon celle par défaut. @param {string} id @param {AcademyKind} [fallback] */
export const academyKindOf = (id, fallback = "main") => ACADEMY_KINDS.find((kind) => inAcademy(kind, academyOf)?.players.some((p) => p.id === id)) ?? fallback;

/** Académie de la carrière, ou null si elle n'est pas fondée. */
export const academyOf = () => /** @type {Academy | null} */ ((inOutpost() ? state.career?.outpost : state.career?.academy) ?? null);

/** Nom de l'académie dans le circuit et les bilans : l'id du club, ou celui de son antenne, qui a ses propres points. */
const OUTPOST_SUFFIX = "+outpost";
export const outpostIdOf = (/** @type {string} */ teamId) => `${teamId}${OUTPOST_SUFFIX}`;
export const academyTeamId = () => (inOutpost() ? outpostIdOf(state.career.userTeamId) : state.career.userTeamId);
export { academyClubId };

/** Places de l'académie du contexte. */
export const academySize = () => (inOutpost() ? ACADEMY.outpost.maxPlayers : ACADEMY.maxPlayers);

/** Académies des orgs IA, par id d'équipe. */
export const aiAcademies = () => /** @type {Record<string, Academy>} */ ((state.career.aiAcademies ??= {}));

/** Antennes des clubs IA trop riches, par id de club (richOutposts.js). */
export const richOutposts = () => /** @type {Record<string, import("./richOutposts.js").RichOutpost>} */ ((state.career.richOutposts ??= {}));

export const userTeam = () => state.teams.find((t) => t.id === state.career?.userTeamId);

export const budgetOf = () => state.career?.budgets?.[state.career.userTeamId] ?? 0;

export const liveWorld = () => ({
  players: state.players,
  teams: state.teams,
  prospects: (state.career.prospects ??= []),
  coachPool: (state.career.coachPool ??= []),
});

export const keepLists = (/** @type {ReturnType<typeof liveWorld>} */ world) => {
  state.career.prospects = world.prospects;
  state.career.coachPool = world.coachPool;
};

export const academyOfTeam = (/** @type {string} */ teamId) => (teamId === state.career.userTeamId ? academyOf() : aiAcademies()[teamId]);

/** Nom d'un club ; une antenne porte celui de son club et sa région. */
export function teamName(/** @type {string} */ teamId) {
  const club = academyClubId(teamId), name = state.teams.find((t) => t.id === club)?.name ?? club;
  if (club === teamId) return name;
  return `${name} ${teamId === outpostIdOf(club) ? state.career.outpost?.region ?? state.career.outpostRegion ?? "2" : teamId.slice(club.length + 1)}`;
}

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
export const academyFoundingCost = (/** @type {string | undefined} */ region = undefined) => foundingCostIn(region ?? userTeam()?.region, academyPrices());

/** Entretien par saison dans une région (par défaut celle de l'académie, sinon de l'équipe), hors salaires, en $K. */
export const academyUpkeep = (/** @type {string | undefined} */ region = undefined) => (inOutpost() ? ACADEMY.outpost.upkeep : upkeepIn(region ?? academyRegion(), academyPrices()));

/** Fondation la moins chère, toutes régions confondues : seuil d'argent affiché par le tuto. */
export const cheapestFoundingCost = () => Math.min(...REGIONS.map((r) => academyFoundingCost(r)));

/**
 * Vrai si l'utilisateur peut fonder son académie : une org qui a de quoi payer la fondation (plus de seuil de trésorerie),
 * dans `region` si elle est donnée, sinon dans au moins une région.
 */
export const canFoundAcademy = (/** @type {string | undefined} */ region = undefined) =>
  Boolean(state.career) && !academyOf() && isOrg(userTeam()) && budgetOf() >= (region ? academyFoundingCost(region) : cheapestFoundingCost());

/** Coût d'une saison des académies de l'utilisateur, antenne comprise. */
export const allAcademiesCost = () => eachAcademy(academyCost).reduce((sum, cost) => sum + cost, 0);

/** Coût d'une saison de l'académie : fonctionnement (selon sa région), salaires des jeunes et du coach d'académie. */
export const academyCost = () => academyCostOf(academyOf(), academyUpkeep());

/**
 * Fonde l'académie dans une région (par défaut celle de l'équipe). Renvoie { error } si ce n'est pas possible.
 * Les jeunes gardent leur région d'origine : une fois promus, leur salaire suit le barème de cette région.
 */
export function foundAcademy(/** @type {string | undefined} */ region = undefined) {
  if (academyOf()) return { error: "The academy already exists." };
  if (!isOrg(userTeam())) return { error: "A team without an org cannot found an academy." };
  const home = /** @type {string} */ (userTeam()?.region);
  if (region && !REGIONS.includes(region)) return { error: "Unknown region." };
  const cost = academyFoundingCost(region || home);
  if (budgetOf() < cost) return { error: `The academy costs ${cost}K to found.` };
  const career = /** @type {any} */ (state.career);
  career.budgets[career.userTeamId] -= cost;
  // Rouverte après une fermeture (academyExits.js) : ses anciens reviennent avec elle.
  career.academy = { founded: career.season, region: region || home, players: [], coach: null, left: [], ...career.academyPast };
  delete career.academyPast;
  return {};
}

// ---------- Déménagement de l'académie (Gauthier 03/12/2026) ----------

/** Prix d'un déménagement vers `region` ($K) : part du prix de fondation de la saison dans cette région (ACADEMY.move). */
export const academyMoveCost = (/** @type {string} */ region) => Math.round(academyFoundingCost(region) * ACADEMY.move.costShare);

/**
 * Raison pour laquelle l'académie ne peut pas déménager vers `region`, ou null : une fois par saison,
 * vers une autre région, avec de quoi payer. La fenêtre de transferts est vérifiée par l'appelant (app/career.js).
 */
export function moveRefusal(/** @type {string} */ region) {
  const academy = academyOf();
  if (!academy) return "Found the academy first.";
  if (inOutpost()) return "This academy cannot move.";
  if (!REGIONS.includes(region)) return "Unknown region.";
  if (region === academyRegion()) return "Your academy is already there.";
  if (academy.movedSeason === state.career.season) return "Your academy already moved this season.";
  const cost = academyMoveCost(region);
  if (budgetOf() < cost) return `Moving the academy costs ${cost}K.`;
  return null;
}

/**
 * Déménage l'académie dans une autre région (plus forte, ou retour dans celle du club). Les jeunes et le coach suivent
 * et gardent leur région d'origine ; le recrutement (prospects, essais, rivaux) se fait ensuite dans la nouvelle région,
 * et l'entretien suit son prix.
 */
export function moveAcademy(/** @type {string} */ region) {
  const refusal = moveRefusal(region);
  if (refusal) return { error: refusal };
  const academy = /** @type {Academy} */ (academyOf());
  const career = /** @type {any} */ (state.career);
  career.budgets[career.userTeamId] -= academyMoveCost(region);
  academy.region = region;
  academy.movedSeason = career.season;
  delete academy.trialists; // nouveaux essais repérés dans la nouvelle région
  return {};
}
