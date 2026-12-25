// @ts-check
// Équipe académique de l'utilisateur (cahier des charges, point 13 puis section 5), rangée dans career.academy,
// et branchement des académies IA (career.aiAcademies, sim/aiAcademies.js) et du circuit académique
// (career.academyCircuit, sim/academyCircuit.js) sur la carrière. Règles et montants : ACADEMY (data/economy.js).
// Les jeunes ne jouent pas les RLCS : ils s'entraînent à l'intersaison, jouent le circuit académique (potentiel seulement),
// montent dans le roster pendant une fenêtre de transferts (13 ans minimum), ou remplacent un titulaire blessé
// le temps de sa blessure (promotion d'urgence, quel que soit leur âge).
import { state } from "../../app/state.js";
import { ACADEMY, LOANS } from "../rules/economy.js";
import { REGIONS } from "../rules/constants.js";
import { PRO_MIN_AGE, PERSONALITY } from "../rules/playerRules.js";
import { markFirstClub, academyLoyalRoll, traitOf } from "../players/personality.js";
import { moraleOf } from "../players/morale.js";
import { homegrownDemand } from "./homegrownPay.js";
import { ovrOf, newContract, isOrg, regionLevel, statsForOvr } from "../players/players.js";
import { randInt } from "../../shared/random.js";
import { createReplacement, drawNormalPotential } from "../players/regens.js";
import { coachingOf } from "../clubs/coachInfluence.js";
import { rosterTarget, teamRating, lineupIds } from "../clubs/lineup.js";
import { SEASON_STEPS } from "../competition/season/seasonRunner.js";
import {
  academyCostOf, trainAcademy, asFreeProspect, academyContract, rivalMaxBid, academyCoachChoices,
  hireAcademyCoachFrom, freeAcademyCoach, injuredStartersWithoutCover, callUp, sendBack, endCallUps, markJoined, addAlumnus,
  isGraduate, fitsAcademy,
} from "./academyShared.js";
import { transferFee } from "../market/marketShared.js";
import { loanRefusal, startLoan } from "../market/loans.js";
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
export const academyFoundingCost = (/** @type {string | undefined} */ region = undefined) => foundingCostIn(region ?? userTeam()?.region, academyPrices());

/** Entretien par saison dans une région (par défaut celle de l'académie, sinon de l'équipe), hors salaires, en $K. */
export const academyUpkeep = (/** @type {string | undefined} */ region = undefined) => upkeepIn(region ?? academyRegion(), academyPrices());

/** Fondation la moins chère, toutes régions confondues : seuil d'argent affiché par le tuto. */
export const cheapestFoundingCost = () => Math.min(...REGIONS.map((r) => academyFoundingCost(r)));

/**
 * Vrai si l'utilisateur peut fonder son académie : une org qui a de quoi payer la fondation (plus de seuil de trésorerie),
 * dans `region` si elle est donnée, sinon dans au moins une région.
 */
export const canFoundAcademy = (/** @type {string | undefined} */ region = undefined) =>
  Boolean(state.career) && !academyOf() && isOrg(userTeam()) && budgetOf() >= (region ? academyFoundingCost(region) : cheapestFoundingCost());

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
  career.academy = { founded: career.season, region: region || home, players: [], coach: null, left: [] };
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
    .filter((/** @type {Player} */ p) => p.region === region && p.role !== "coach" && p.age >= PRO_MIN_AGE && p.age < ACADEMY.maxAge && fitsAcademy(p))
    .sort((/** @type {Player} */ a, /** @type {Player} */ b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))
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
  return [...prospects, ...academy.trialists.players.filter(fitsAcademy)]
    .sort((/** @type {Player} */ a, /** @type {Player} */ b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))
    .slice(0, ACADEMY.scoutChoices);
}

/** Liste des prospects : jeunes du ranked de moins de 13 ans de la région de l'académie, les plus gros potentiels d'abord. */
export function prospectList() {
  const academy = academyOf();
  if (!academy) return [];
  return signableProspects(state.career.prospects ?? [], academyRegion() ?? "")
    .filter((p) => p.age < ACADEMY.prospects.underAge)
    .sort((/** @type {Player} */ a, /** @type {Player} */ b) => b.potential - a.potential || ovrOf(b) - ovrOf(a))
    .slice(0, ACADEMY.prospects.choices);
}

// ---------- Jeunes pros d'autres clubs (Gauthier 03/12/2026) ----------

/** Clé de la fenêtre en cours : une tentative par jeune pro et par fenêtre. */
const windowKey = () => `${state.career.season}-${state.career.market?.window ?? ""}`;

/**
 * Conditions pour faire venir un jeune pro dans l'académie : indemnité au club, salaire d'académie, chance qu'il accepte.
 * @param {Player} p
 */
export function youngProTerms(p) {
  const Y = ACADEMY.youngPros;
  const fee = Math.round(transferFee(p) * Y.feeFactor);
  const salary = Math.max(ACADEMY.bids.at(-1) ?? 0, Math.round((p.contract?.salary ?? 0) * Y.salaryShare));
  let chance = Y.baseChance;
  if (p.potential >= Y.bigPotential) chance -= Y.potentialPenalty;
  if (p.region !== academyRegion()) chance -= Y.abroadPenalty;
  return { fee, salary, chance: Math.max(Y.minChance, chance) };
}

/**
 * Jeunes pros qu'on peut envoyer dans son académie : 13 à 18 ans, sous ACADEMY.graduateOvr, remplaçants ou en réserve
 * d'une autre équipe (pas prêtés, pas appelés d'urgence), les plus gros potentiels d'abord (ceux de la région de l'académie
 * à égalité). Avec leur club, leurs conditions et s'ils ont déjà dit non pendant cette fenêtre.
 */
export function youngProTargets() {
  const academy = academyOf();
  if (!academy) return [];
  const userId = state.career.userTeamId;
  const tried = academy.youngProTries?.key === windowKey() ? academy.youngProTries.ids : [];
  const region = academyRegion();
  return state.teams
    .filter((t) => t.id !== userId)
    .flatMap((t) => {
      const starters = new Set(lineupIds(t, state.players));
      return t.playerIds
        .map((id) => state.players[id])
        .filter((/** @type {any} */ p) => p && !starters.has(p.id) && p.role !== "coach" && !p.loan && !p.callUp && p.age >= PRO_MIN_AGE && p.age <= ACADEMY.maxAge && fitsAcademy(p))
        .map((p) => ({ p, teamId: t.id, teamName: t.name, ...youngProTerms(p), refused: tried.includes(p.id) }));
    })
    .sort((a, b) => b.p.potential - a.p.potential || Number(b.p.region === region) - Number(a.p.region === region) || ovrOf(b.p) - ovrOf(a.p))
    .slice(0, ACADEMY.youngPros.choices);
}

/**
 * Tente de faire venir un jeune pro dans l'académie : son club accepte l'indemnité, puis lui accepte ou non (chance
 * de youngProTerms). Une seule tentative par fenêtre. Signé : il quitte son club (qui pourra recruter un remplaçant
 * en fin de mercato) et rejoint l'académie avec un contrat d'attente.
 * @returns {{ error?: string, signed?: boolean }}
 */
export function signYoungPro(/** @type {string} */ id, rng = Math.random) {
  const academy = academyOf();
  if (!academy) return { error: "Found the academy first." };
  if (academy.players.length >= ACADEMY.maxPlayers) return { error: "The academy is full." };
  const target = youngProTargets().find((x) => x.p.id === id);
  if (!target) return { error: "This player is no longer available." };
  if (target.refused) return { error: "He already said no during this transfer window." };
  if (budgetOf() < target.fee) return { error: `His club wants ${target.fee}K: not enough budget.` };
  if (academy.youngProTries?.key !== windowKey()) academy.youngProTries = { key: windowKey(), ids: [] };
  academy.youngProTries.ids.push(id);
  if (rng() >= target.chance) return { error: `${target.p.name} prefers to stay at ${target.teamName}.` };
  const seller = /** @type {any} */ (state.teams.find((t) => t.id === target.teamId));
  const p = target.p;
  const budgets = state.career.budgets;
  budgets[state.career.userTeamId] -= target.fee;
  budgets[seller.id] = (budgets[seller.id] ?? 0) + target.fee;
  seller.playerIds = seller.playerIds.filter((/** @type {string} */ x) => x !== p.id);
  seller.rating = teamRating(seller, state.players);
  delete state.players[p.id];
  delete /** @type {any} */ (p).transferListed;
  p.teamId = null;
  p.teamName = "";
  p.contract = academyContract(target.salary);
  markJoined(p, state.career.season, target.salary);
  academy.players.push(p);
  // Le club vendeur cherche un remplaçant quand l'utilisateur termine son mercato (phase 3, app/career.js).
  const market = state.career.market;
  if (market) (market.losses ??= []).push(seller.id);
  const team = userTeam();
  recordDeal(state.career, dealFor(p, {
    kind: "academy", ovr: ovrOf(p), teamId: team?.id ?? state.career.userTeamId, teamName: team?.name ?? teamName(state.career.userTeamId),
    fromName: null, salary: target.salary, seasons: 0, season: state.career.season,
  }));
  return { signed: true };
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
  const prospect = (state.career.prospects ?? []).find((/** @type {Player} */ x) => x.id === id);
  const trialist = academy.trialists?.players.find((/** @type {Player} */ x) => x.id === id);
  const listed = [...prospectList(), ...academyScouting()].some((x) => x.id === id);
  const p = listed ? prospect ?? trialist : null;
  if (!p) return { error: "This player is no longer available." };
  if (!fitsAcademy(p)) return { error: `Too strong for the academy (${ACADEMY.graduateOvr} OVR or more).` };
  const rival = prospect ? rivalFor(prospect) : null;
  const rivalBid = rival ? rivalMaxBid(p, rival.treasury) : 0;
  if (rival && salary <= rivalBid) {
    const world = liveWorld();
    // Il signe chez le rival à l'offre du rival (son plafond), révélée une fois l'enchère perdue (Gauthier 04/12/2026).
    aiSignProspect(/** @type {any} */ (world), aiAcademies()[rival.teamId], p, rivalBid, state.career.season);
    keepLists(world);
    // Seules les enchères de la fenêtre en cours sont gardées (contre-proposition possible jusqu'à la fin du mercato).
    academy.lostBids = [...(academy.lostBids ?? []).filter((b) => b.key === windowKey()), { playerId: p.id, rivalId: rival.teamId, rivalName: rival.name, yourOffer: salary, theirOffer: rivalBid, key: windowKey() }];
    // Pop-up « Surenchéri » (ui/outbidModal.js) : offre du rival et contre-proposition possible.
    recordOutbid(state.career, {
      kind: "academy", playerId: p.id, name: p.name, nationality: p.nationality, region: p.region, age: p.age,
      ovr: Math.round(ovrOf(p)), potential: p.potential, rivalId: rival.teamId, rivalName: rival.name,
      yourOffer: salary, theirOffer: rivalBid, season: state.career.season,
    });
    return { error: `Outbid: ${p.name} signed for the ${rival.name} academy.` };
  }
  state.career.prospects = (state.career.prospects ?? []).filter((/** @type {Player} */ x) => x.id !== id);
  if (academy.trialists) academy.trialists.players = academy.trialists.players.filter((/** @type {Player} */ x) => x.id !== id);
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

// ---------- Contre-proposition après une enchère perdue (Gauthier 04/12/2026) ----------

/** Montants de contre-proposition possibles face à l'offre du rival ($K par saison, arrondis à 5). */
export const counterOffers = (/** @type {number} */ theirOffer) =>
  [...new Set(ACADEMY.counterOffer.factors.map((f) => Math.max(theirOffer + 5, Math.round((theirOffer * f) / 5) * 5)))];

/** Chance (cachée) qu'un jeune quitte l'académie rivale pour une contre-proposition de `amount`. */
export function counterChance(/** @type {number} */ theirOffer, /** @type {number} */ amount) {
  const C = ACADEMY.counterOffer;
  const factor = amount / Math.max(1, theirOffer);
  return factor <= 1 ? 0 : Math.min(C.maxChance, C.baseChance + C.perExtra * (factor - 1));
}

/**
 * Enchères perdues de la fenêtre en cours où une contre-proposition est encore possible : le jeune est toujours dans
 * l'académie du rival et l'utilisateur n'a pas encore tenté sa chance.
 */
export function counterTargets() {
  const academy = academyOf();
  if (!academy) return [];
  const key = windowKey();
  return (academy.lostBids ?? [])
    .filter((b) => b.key === key && !b.tried)
    .map((b) => ({ ...b, p: aiAcademies()[b.rivalId]?.players.find((x) => x.id === b.playerId) ?? null, offers: counterOffers(b.theirOffer) }))
    .filter((b) => b.p);
}

/**
 * Contre-proposition à un jeune qui vient de signer dans une académie IA : une seule tentative, réussite rare et cachée
 * (counterChance). Réussie : il quitte l'académie rivale et signe chez vous à ce contrat d'attente. Renvoie { signed } ou { error }.
 * @param {string} id
 * @param {number} amount
 */
export function counterOfferYoung(id, amount, rng = Math.random) {
  const academy = academyOf();
  if (!academy) return { error: "Found the academy first." };
  const target = counterTargets().find((b) => b.playerId === id);
  if (!target || !target.p) return { error: "This player is no longer available." };
  if (!target.offers.includes(amount)) return { error: "Unknown offer." };
  if (academy.players.length >= ACADEMY.maxPlayers) return { error: "The academy is full." };
  const lost = (academy.lostBids ?? []).find((b) => b.playerId === id && b.key === target.key);
  if (lost) lost.tried = true;
  if (rng() >= counterChance(target.theirOffer, amount)) return { signed: false };
  const p = target.p;
  const rival = aiAcademies()[target.rivalId];
  rival.players = rival.players.filter((x) => x !== p);
  p.contract = academyContract(amount);
  markJoined(p, state.career.season, amount);
  academy.players.push(p);
  const team = userTeam();
  recordDeal(state.career, dealFor(p, {
    kind: "academy", ovr: ovrOf(p), teamId: team?.id ?? state.career.userTeamId, teamName: team?.name ?? teamName(state.career.userTeamId),
    fromName: target.rivalName, salary: amount, seasons: 0, season: state.career.season,
  }));
  return { signed: true };
}

/** Jeunes qui ont dépassé l'âge de l'académie (ACADEMY.maxAge) : à signer ou à laisser partir pendant le mercato. */
export const agedOutKids = () => academyOf()?.players.filter((p) => p.age > ACADEMY.maxAge) ?? [];

/**
 * Moral d'un jeune à l'âge limite : temps de jeu sur le circuit pendant sa dernière saison (comparé au jeune
 * qui a le plus joué), et fidélité. Posé sur p.morale (fiche joueur, choix de le signer).
 * @param {Player[]} aged
 * @param {Player[]} squad toute l'académie (référence de temps de jeu)
 */
export function setAgedExitMorale(aged, squad) {
  const logs = squad.flatMap((p) => /** @type {any} */ (p).academyLog ?? []);
  const last = Math.max(0, ...logs.map((l) => l.season));
  const played = (/** @type {any} */ p) => (p.academyLog ?? []).filter((/** @type {any} */ l) => l.season === last).length;
  const most = Math.max(1, ...squad.map(played));
  const { baseMorale, play, loyalBonus } = ACADEMY.agedExit;
  for (const p of aged) {
    const loyal = traitOf(p) === "loyal" ? loyalBonus : 0;
    /** @type {any} */ (p).morale = Math.max(0, Math.min(100, Math.round(baseMorale + (play * played(p)) / most + loyal)));
  }
}

/** Chance cachée qu'un jeune à l'âge limite refuse de signer, selon son moral (nulle à partir de calmMorale). */
export function agedRefusalChance(/** @type {Player} */ p) {
  const { calmMorale, maxRefusal } = ACADEMY.agedExit;
  return Math.max(0, Math.min(1, (calmMorale - moraleOf(p)) / calmMorale)) * maxRefusal;
}

/** Libère un jeune de l'académie : il redevient un prospect libre (sortie validée s'il a passé l'âge limite). */
export function releaseFromAcademy(/** @type {string} */ id) {
  const academy = academyOf();
  const p = academy?.players.find((/** @type {Player} */ x) => x.id === id);
  if (!academy || !p) return { error: "Unknown academy player." };
  academy.players = academy.players.filter((x) => x !== p);
  addAlumnus(academy, p, state.career.season, p.age > ACADEMY.maxAge ? "aged" : "released");
  (state.career.prospects ??= []).push(asFreeProspect(p));
  return {};
}

/**
 * Monte un jeune de l'académie dans le roster principal (contrat pro à ses prétentions : finances du club et mentalité).
 * Verrou : 13 ans minimum (limite Psyonix) ; un plus jeune ne joue qu'en promotion d'urgence sur blessure.
 */
export function promoteFromAcademy(/** @type {string} */ id, rng = Math.random) {
  const academy = academyOf();
  const team = userTeam();
  const p = academy?.players.find((/** @type {Player} */ x) => x.id === id);
  if (!academy || !team || !p) return { error: "Unknown academy player." };
  if (p.age < PRO_MIN_AGE) return { error: `Too young to sign a pro contract (${PRO_MIN_AGE} minimum).` };
  // À l'âge limite, son moral décide : malheureux à l'académie, il peut refuser et partir (Gauthier 04/12/2026).
  if (p.age > ACADEMY.maxAge && rng() < agedRefusalChance(p)) {
    releaseFromAcademy(p.id);
    return { error: `${p.name} refuses to sign: unhappy with his time at the academy, he leaves as a free agent.` };
  }
  // Effectif illimité : au-delà des 3 titulaires et du remplaçant, il commence en réserve (sim/lineup.js).
  academy.players = academy.players.filter((x) => x !== p);
  addAlumnus(academy, p, state.career.season, "promoted");
  recordPromotion(academyRecordsOf(state.career), team.id, p, state.career.season, ovrOf(p)); // bilan de l'académie (fiche équipe)
  p.teamId = team.id;
  p.teamName = team.name;
  // Prétentions alignées sur les finances du club et sa mentalité (homegrownPay.js), calculées avant qu'il devienne pro.
  const { salary } = homegrownDemand(p, team);
  p.contract = { ...newContract(rng, p, team.id, true, team.region), salary };
  // Formé dans ton académie : ton équipe est son club formateur, et il y devient souvent fidèle (tirage fixe, affiché avant).
  markFirstClub(p, team.id, () => academyLoyalRoll(p), PERSONALITY.academyLoyalChance, true);
  state.players[p.id] = p;
  team.playerIds.push(p.id);
  team.rating = teamRating(team, state.players);
  return {};
}

// ---------- Sortie à 75 d'OVR : promu, prêté ou vendu (Gauthier 03/12/2026) ----------

/** Jeunes de l'utilisateur trop forts pour l'académie (ACADEMY.graduateOvr) : ils doivent la quitter pendant la fenêtre. */
export const academyGraduates = () => academyOf()?.players.filter(isGraduate) ?? [];

/** OVR du plus faible titulaire d'une équipe (0 sans titulaire). */
const weakestStarterOvr = (/** @type {any} */ team) => {
  const ovrs = lineupIds(team, state.players).map((id) => ovrOf(state.players[id]));
  return ovrs.length ? Math.min(...ovrs) : 0;
};

/**
 * Clubs IA prêts à acheter un jeune diplômé, le plus intéressé d'abord : une org qui peut payer l'indemnité et une saison
 * de salaire, avec de la place (réserve comprise) ; d'abord celles où il serait titulaire, puis les plus riches.
 * @param {Player} p
 * @returns {{ teamId: string, name: string, region: string, fee: number, salary: number, starter: boolean }[]}
 */
export function graduateBuyers(p) {
  const userId = state.career.userTeamId;
  const budgets = state.career.budgets ?? {};
  const fee = Math.round(transferFee(p) * ACADEMY.graduateSaleFactor);
  return state.teams
    .filter((t) => t.id !== userId && isOrg(t) && t.playerIds.length < rosterTarget(t) + LOANS.aiReserveMax)
    .map((t) => ({
      teamId: t.id, name: t.name, region: t.region, fee, salary: newContract(() => 0, p, t.id, true, t.region).salary,
      starter: t.playerIds.length < rosterTarget(t) || ovrOf(p) > weakestStarterOvr(t), budget: budgets[t.id] ?? 0,
    }))
    .filter((b) => b.budget >= b.fee + b.salary)
    .sort((a, b) => Number(b.starter) - Number(a.starter) || b.budget - a.budget)
    .map(({ budget, ...b }) => b);
}

/** Contrat pro que le jeune signerait chez l'utilisateur (prêt), sans toucher au joueur. */
const userProContract = (/** @type {Player} */ p, rng = Math.random) => newContract(rng, p, state.career.userTeamId, true, userTeam()?.region);

/** Clubs qui accepteraient le jeune en prêt une fois passé pro (mêmes règles qu'un prêt de la réserve, loans.js). */
export function graduateLoanHosts(/** @type {Player} */ p) {
  const userId = state.career.userTeamId;
  const kid = { ...p, teamId: userId, contract: userProContract(p, () => 0) };
  const world = { players: state.players, teams: state.teams, prospects: [] };
  return state.teams
    .filter((t) => t.id !== userId && !loanRefusal(/** @type {any} */ (world), kid, /** @type {any} */ (t), state.career.budgets ?? {}))
    .sort((a, b) => (a.region === p.region ? 0 : 1) - (b.region === p.region ? 0 : 1) || teamRating(a, state.players) - teamRating(b, state.players))
    .map((t) => ({ teamId: t.id, name: t.name, region: t.region }));
}

/**
 * Vend un jeune diplômé à un club IA (buyerId, sinon le plus intéressé) : il signe un contrat pro chez lui,
 * l'indemnité va au club de l'utilisateur. Renvoie { error } ou { fee, buyerName }.
 */
export function sellGraduate(/** @type {string} */ id, /** @type {string} */ buyerId = "", rng = Math.random) {
  const academy = academyOf();
  const p = academy?.players.find((/** @type {Player} */ x) => x.id === id);
  if (!academy || !p) return { error: "Unknown academy player." };
  if (!isGraduate(p)) return { error: `Only a young player with ${ACADEMY.graduateOvr} OVR or more can be sold from the academy.` };
  const offer = graduateBuyers(p).find((b) => !buyerId || b.teamId === buyerId);
  const buyer = offer && state.teams.find((t) => t.id === offer.teamId);
  if (!offer || !buyer) return { error: "No club wants to buy him right now." };
  const budgets = state.career.budgets;
  budgets[buyer.id] -= offer.fee;
  budgets[state.career.userTeamId] += offer.fee;
  academy.players = academy.players.filter((x) => x !== p);
  addAlumnus(academy, p, state.career.season, "sold");
  p.teamId = buyer.id;
  p.teamName = buyer.name;
  p.contract = newContract(rng, p, buyer.id, true, buyer.region);
  state.players[p.id] = p;
  buyer.playerIds.push(p.id);
  buyer.rating = teamRating(buyer, state.players);
  return { fee: offer.fee, buyerName: buyer.name };
}

/**
 * Prête un jeune diplômé : il passe pro chez l'utilisateur (contrat au prix du marché du club) et part aussitôt
 * jusqu'à la fin de la saison chez hostId (sinon le club le plus intéressé), comme un prêt de la réserve.
 */
export function loanGraduate(/** @type {string} */ id, /** @type {string} */ hostId = "", rng = Math.random) {
  const academy = academyOf();
  const p = academy?.players.find((/** @type {Player} */ x) => x.id === id);
  if (!academy || !p) return { error: "Unknown academy player." };
  if (!isGraduate(p)) return { error: `Only a young player with ${ACADEMY.graduateOvr} OVR or more can be loaned from the academy.` };
  const pick = graduateLoanHosts(p).find((h) => !hostId || h.teamId === hostId);
  const host = pick && state.teams.find((t) => t.id === pick.teamId);
  if (!host) return { error: "No club would take him on loan right now." };
  const res = promoteFromAcademy(id, rng);
  if (res.error) return res;
  const alumnus = academy.alumni?.[0];
  if (alumnus?.id === p.id) alumnus.kind = "loaned"; // parcours : prêté plutôt que promu
  startLoan(/** @type {any} */ ({ players: state.players, teams: state.teams, prospects: state.career.prospects ?? [] }), p, /** @type {any} */ (host), state.career.season);
  return { hostName: host.name };
}

/**
 * Fin du mercato (app/career.js finishUserWindow) : les jeunes diplômés encore à l'académie sont vendus au club
 * le plus intéressé, ou promus dans le roster (réserve) si personne n'en veut. Renvoie ce qui s'est passé.
 */
export function resolveGraduates(rng = Math.random) {
  /** @type {{ id: string, name: string, kind: "sold" | "promoted", team: string, fee: number }[]} */
  const done = [];
  for (const p of academyGraduates()) {
    const sold = sellGraduate(p.id, "", rng);
    if (!("error" in sold)) {
      done.push({ id: p.id, name: p.name, kind: "sold", team: sold.buyerName ?? "", fee: sold.fee ?? 0 });
      continue;
    }
    if (!promoteFromAcademy(p.id, rng).error) done.push({ id: p.id, name: p.name, kind: "promoted", team: userTeam()?.name ?? "", fee: 0 });
  }
  return done;
}

/** Fin du mercato : un jeune à l'âge limite que l'utilisateur n'a ni signé ni laissé partir quitte l'académie. */
export function resolveAgedOut() {
  const names = agedOutKids().map((p) => p.name);
  for (const p of agedOutKids()) releaseFromAcademy(p.id);
  return names;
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
  const ai = aiAcademiesOffseason(/** @type {any} */ (world), aiAcademies(), career.budgets, { season: career.season, userTeamId: career.userTeamId, revenueOf, prices: academyPrices() }, rng);
  // Jeunes promus par les IA : notés au bilan de leur académie (fiche équipe).
  for (const id of ai.promoted) {
    const p = world.players[id];
    if (p?.teamId) recordPromotion(academyRecordsOf(career), p.teamId, p, career.season, ovrOf(p));
  }
  for (const t of state.teams) t.rating = teamRating(t, state.players);
  return { left, ai };
}
