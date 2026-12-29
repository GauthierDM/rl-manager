// @ts-check
// Recrutement des jeunes : prospects, jeunes pros, enchères contre les académies IA, contre-propositions.
import { state } from "../../app/state.js";
import { ACADEMY } from "../rules/economy.js";
import { PRO_MIN_AGE } from "../rules/playerRules.js";
import { ovrOf, regionLevel, statsForOvr } from "../players/players.js";
import { randInt } from "../../shared/random.js";
import { createReplacement, drawNormalPotential } from "../players/regens.js";
import { lineupIds, teamRating } from "../clubs/lineup.js";
import { isOrg } from "../players/players.js";
import { academyRoom } from "./academyLoans.js";
import { academyContract, fitsAcademy, markJoined, rivalMaxBid } from "./academyShared.js";
import { transferFee } from "../market/marketShared.js";
import { aiSignProspect, rivalAcademyFor, signableProspects } from "./aiAcademies.js";
import { recordOutbid } from "../market/outbids.js";
import { dealFor, recordDeal } from "../market/deals.js";
import { academyOf, academyRegion, inOutpost, aiAcademies, budgetOf, keepLists, liveWorld, teamName, userTeam } from "./academyCore.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./academyShared.js").Academy} Academy */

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
    .filter((t) => t.id !== userId && (!inOutpost() || t.region === region))
    .flatMap((t) => {
      const starters = new Set(lineupIds(t, state.players));
      return t.playerIds
        .map((id) => state.players[id])
        .filter((/** @type {any} */ p) => p && !starters.has(p.id) && p.role !== "coach" && !p.loan && !p.callUp && p.age >= PRO_MIN_AGE && p.age <= ACADEMY.maxAge && fitsAcademy(p) && (!inOutpost() || p.region === region))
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
  if (!academyRoom()) return { error: "The academy is full." };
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

/** Académie IA qui s'intéresse aussi à ce prospect (la plus riche de sa région avec de la place), ou null. Sans org, on ne peut pas surenchérir. */
export function rivalFor(/** @type {Player} */ p) {
  const bidders = Object.fromEntries(Object.entries(aiAcademies()).filter(([id]) => isOrg(state.teams.find((t) => t.id === id))));
  const rival = rivalAcademyFor(p, bidders, state.career.budgets);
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
  if (!academyRoom()) return { error: "The academy is full." };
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
  if (!academyRoom()) return { error: "The academy is full." };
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
