// @ts-check
// Mercato entre équipes IA (docs/design.md, section 6).
// Une org n'achète que si un déclencheur le demande (titulaire qui décroche, élimination, Major raté, sponsor,
// objectif de saison raté) : elle achète alors le meilleur joueur abordable d'une équipe plus pauvre, de sa région
// ou de l'étranger (transferts internationaux directs, sans visa ni permis de travail) ; le vendeur encaisse
// et complète son roster avec un prospect. Les petites équipes (sans org, petit poucet) qui ratent leur objectif
// bougent entre elles et avec les agents libres, sur leur propre quota. Les petites équipes sont protégées du pillage
// (une vente par saison au plus, joueurs qui restent quand le projet avance, trio à convaincre) et la personnalité
// des joueurs (sim/personality.js) pèse sur leurs choix.
// L'équipe de l'utilisateur n'est ni acheteuse ni vendeuse ici : les offres pour ses joueurs passent par
// sim/transfers.js (generateOffers).
import { ovrOf, newContract, isOrg, salaryFor, regionLevel } from "../players/players.js";
import { isContestedPepite, waitsForWave } from "../players/regens.js";
import { rollDonation } from "../economy/donation.js";
import { ACADEMY, AI_MARKET, RECRUIT_TRIGGERS, MERCATO_PHASES, ROSTER_ROTATION, NEW_ORG_TARGET, DEBT } from "../rules/economy.js";
import { PRO_MIN_AGE, PERSONALITY } from "../rules/playerRules.js";
import { lineupIds, teamRating, recordSigningFee } from "../clubs/lineup.js";
import { askingPrice, releaseSurplus, pitchChance, paySellOn } from "./transfers.js";
import { fillRoster } from "./offseason.js";
import { styleOf, styleKeyOf, recruitValue, fitsProject, recruitNeed, weakLinks } from "./recruiting.js";
import { clubOf, clubRevenue } from "../clubs/clubs.js";
import { freeCoach, hireMissingCoaches } from "../clubs/coaches.js";
import { positionOf } from "../players/positions.js";
import { traitOf, acceptsAiMove, loyalStayChance, markFirstClub } from "../players/personality.js";
import { isListed, clearMood } from "../players/morale.js";
import { payrollOf, endLoan } from "./loans.js";
import { isInDebt } from "../economy/debt.js";
import { aiAcademyCost, savesForAcademy } from "../academy/aiAcademies.js";
import { isGolden } from "../regions/goldenAges.js";
import { acceptsRegion, regionPremium } from "../regions/attractiveness.js";
import { isFarewell } from "../regions/goldenRetirement.js";
import { state } from "../../app/state.js";

/** @typedef {import("./offseason.js").World} World */
/** @typedef {import("./offseason.js").Team} Team */
/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./recruiting.js").PlayedEvent} PlayedEvent */
/**
 * @typedef {{
 *   kind?: "player" | "coach" | "loan", playerId: string, fromTeamId: string | null, toTeamId: string, fee: number, total: number,
 *   reason?: string | null, international?: boolean, phase?: 1 | 3, clash?: { outId: string, byIds: string[] }
 * }} AiTransfer kind "coach" : changement de coach (playerId = nouveau coach, fromTeamId = toTeamId) ;
 *   fromTeamId null : agent libre ; phase 3 : réaction après le mercato de l'utilisateur (runAiReactions) ;
 *   kind "loan" : prêt jusqu'à la fin de la saison (sim/loans.js)
 * @typedef {{
 *   goalMet: Record<string, boolean>, stays: Set<string>, small: boolean,
 *   gap?: number, anySeller?: boolean, onlySellers?: Set<string> | null, salaryFactor?: number
 * }} TargetContext
 *   goalMet : objectifs de la saison passée ; stays : joueurs qui refusent tout départ pendant cette fenêtre ;
 *   small : l'acheteur est une petite équipe (il regarde aussi les agents libres) ;
 *   gap : écart minimum avec le titulaire visé (sinon celui de la mentalité) ; anySeller : l'acheteur peut prendre
 *   à une équipe plus riche ou plus forte, sans écart en plus pour l'étranger (roster figé, nouvelle org qui vise un top 3) ;
 *   onlySellers : vendeurs permis ;
 *   salaryFactor : prime de salaire demandée par la recrue
 * @typedef {{ p: Player, seller: Team | null, price: { fee: number, salaryLeft: number, total: number }, value: number, abroad: boolean, salary: number }} TargetOption
 */

// Salaires annuels d'une équipe, coach compris (prêts comptés à leur part, sim/loans.js).
const payroll = (/** @type {World} */ world, /** @type {Team} */ team) => payrollOf(world.players, team);

/**
 * Salaire d'un joueur qui signe dans une région : jamais moins que chez lui (un joueur d'EU ne baisse pas son salaire
 * pour jouer en APAC), et au moins le barème de sa nouvelle région. Il demande plus dans une région moins attractive que la sienne.
 */
export const salaryIn = (/** @type {Player} */ p, /** @type {string} */ region) =>
  Math.round(Math.max(salaryFor(ovrOf(p), p.region), salaryFor(ovrOf(p), region)) * (1 + regionPremium(p, region)));

/** Petite équipe : sans org, petit poucet ou projet jeune. Elle vend au plus un joueur par saison. */
export const isSmallTeam = (/** @type {Team} */ team) => !isOrg(team) || ["underdog", "youthProject"].includes(styleKeyOf(team) ?? "");

/** Acheteur au quota des petites équipes : sans org ou petit poucet. */
const isSmallBuyer = (/** @type {Team} */ team) => !isOrg(team) || styleKeyOf(team) === "underdog";

/** Réglages de recrutement : la mentalité de l'org, ou ceux d'un trio sans org. */
const buyingStyle = (/** @type {Team} */ team) => styleOf(team) ?? (isOrg(team) ? null : AI_MARKET.small.trio);

/** Numéro de la fenêtre (deux par saison) : sert à savoir si une équipe a vendu à la fenêtre précédente. */
export const windowIndex = (/** @type {number} */ season, /** @type {string} */ window) => season * 2 + (window === "midSeason" ? 1 : 0);

/**
 * Cibles abordables pour un acheteur, la meilleure d'abord, selon sa mentalité : un joueur sous contrat d'une équipe
 * plus pauvre, de la région ou d'ailleurs (une recrue étrangère doit valoir AI_MARKET.foreignExtraGap points de plus),
 * qui vaut au moins floor + upgradeGap et accepte de venir (pas d'équipe nettement plus faible que la sienne, trait du joueur).
 * Une équipe sans org ne prend qu'à une autre équipe sans org ; une petite équipe regarde aussi les agents libres de sa région.
 * @param {World} world
 * @param {Team} buyer
 * @param {Record<string, number>} budgets
 * @param {Set<string>} closed équipes qui ne vendent plus pendant cette fenêtre (déjà acheteuses ou vendeuses, ou à ne pas toucher)
 * @param {number} floor valeur du titulaire à remplacer
 * @param {TargetContext} ctx
 * @returns {TargetOption[]}
 */
function targetOptions(world, buyer, budgets, closed, floor, ctx) {
  const key = styleKeyOf(buyer);
  const style = buyingStyle(buyer);
  if (!style) return [];
  const org = isOrg(buyer);
  const starters = lineupIds(buyer, world.players).map((id) => world.players[id]);
  const buyerRating = teamRating(buyer, world.players);
  const budget = org ? budgets[buyer.id] ?? 0 : 0;
  const buyerRevenue = org ? clubRevenue(buyer) : 0;
  // Un petit poucet ne met qu'une partie de son budget dans un transfert.
  // Une org qui veut rouvrir son académie aussi : le reste est mis de côté.
  const share = Math.min("maxBudgetShare" in style ? Number(style.maxBudgetShare) : 1, savesForAcademy(state.career, buyer.id) ? ACADEMY.ai.reopen.saving.spendShare : 1);
  const maxSpend = budget * share;
  const salaryOf = (/** @type {Player} */ p) =>
    org ? Math.round(salaryIn(p, buyer.region) * (traitOf(p) === "money" ? PERSONALITY.ai.moneySalary : 1) * (ctx.salaryFactor ?? 1)) : 0;
  const gap = ctx.gap ?? style.upgradeGap;
  const academyCost = org ? aiAcademyCost(state.career, buyer) : 0;
  // L'acheteur paie l'indemnité et le salaire restant, puis doit pouvoir tenir la saison suivante.
  const affordable = (/** @type {number} */ total, /** @type {number} */ salary) =>
    !org || (total <= maxSpend && budget - total + buyerRevenue - payroll(world, buyer) - academyCost - salary >= 0);
  /** @type {TargetOption[]} */
  const options = [];
  for (const seller of world.teams) {
    if (seller.id === buyer.id || closed.has(seller.id)) continue;
    if (ctx.onlySellers && !ctx.onlySellers.has(seller.id)) continue;
    // Une équipe sans org ne paie pas de salaire : un joueur sous contrat avec une org ne la rejoint pas.
    if (!org && isOrg(seller)) continue;
    const abroad = seller.region !== buyer.region;
    // Les orgs riches achètent aux plus pauvres ; une équipe sans org n'a rien pour retenir ses joueurs.
    // Une équipe plus riche ne vend que ses joueurs listés (sauf roster figé ou nouvelle org qui vise un top 3).
    const richer = isOrg(seller) && (budgets[seller.id] ?? 0) >= budget && !ctx.anySeller;
    const sellerRating = teamRating(seller, world.players);
    const failed = ctx.goalMet[seller.id] === false;
    // Un joueur refuse une équipe nettement plus faible, sauf si c'est une plus grosse org (projet, salaire, visibilité).
    const joinsWeaker = sellerRating - buyerRating >= AI_MARKET.weakerTeamGap;
    const refusesWeaker = isOrg(seller) && joinsWeaker && buyerRevenue <= clubRevenue(seller) && !ctx.anySeller;
    // Entre deux trios sans org : on ne rejoint qu'un trio plus fort, ou à peine plus faible si le sien a raté son objectif.
    if (!org && !(buyerRating > sellerRating || (failed && !joinsWeaker))) continue;
    const sellerRevenue = isOrg(seller) ? clubRevenue(seller) : 0;
    for (const id of seller.playerIds) {
      const p = world.players[id];
      // Un joueur prêté appartient à un autre club : il n'est pas à vendre chez son hôte.
      if (p.role === "coach" || /** @type {any} */ (p).loan || /** @type {any} */ (p).preContract || p.contract.seasonsLeft <= 0 || ctx.stays.has(p.id) || (richer && !isListed(p)) || (abroad && !acceptsRegion(p, buyer.region, seller.region))) continue;
      // Champion qui veut un nouveau défi (clubs/dynasty.js) : il accepte une équipe plus faible ou moins riche.
      const challenge = Boolean(/** @type {any} */ (p).newChallenge);
      if (refusesWeaker && !challenge) continue;
      // Chasseur de trophées dans une équipe qui a raté son objectif : il veut partir, son club le cède moins cher.
      const unhappy = failed && traitOf(p) === "trophies";
      if (!challenge && !acceptsAiMove(p, { buyerIsOrg: org, buyerRevenue, sellerRevenue, buyerRating, sellerRating, unhappy })) continue;
      const value = recruitValue(p, key);
      if (value < floor + gap + (abroad && !ctx.anySeller ? AI_MARKET.foreignExtraGap : 0) || !fitsProject(p, key, starters)) continue;
      const base = askingPrice(world, p, null, budgets); // vendeur en dette : indemnité soldée
      const fee = unhappy ? Math.round(base.fee * PERSONALITY.ai.unhappyDiscount) : base.fee;
      const price = { fee, salaryLeft: base.salaryLeft, total: fee + base.salaryLeft };
      const salary = salaryOf(p);
      if (affordable(price.total, salary)) options.push({ p, seller, price, value, abroad, salary });
    }
  }
  // Petites équipes : agents libres prêts de la région (rien à racheter, seulement le salaire pour une org).
  if (ctx.small && !ctx.onlySellers) {
    for (const p of world.prospects) {
      if (p.region !== buyer.region || p.age < PRO_MIN_AGE || ovrOf(p) < regionLevel(buyer.region) - AI_MARKET.small.freeAgentGap) continue;
      if (waitsForWave(p)) continue; // il signe avec sa génération (regions/goldenAges.js)
      if (isContestedPepite(p)) continue; // disputée en fin de fenêtre (academy/pepiteContest.js)
      if (traitOf(p) === "money" && !org) continue; // il attend une org qui le paie
      const value = recruitValue(p, key);
      if (value < floor + gap || !fitsProject(p, key, starters)) continue;
      const salary = salaryOf(p);
      if (affordable(0, salary)) options.push({ p, seller: null, price: { fee: 0, salaryLeft: 0, total: 0 }, value, abroad: false, salary });
    }
  }
  // Petit poucet : meilleur rapport gain / prix ; les autres : la meilleure valeur, puis le moins cher.
  // Une recrue étrangère est comptée foreignExtraGap points sous sa valeur : l'org ne va chercher à l'étranger
  // que ce qu'elle ne trouve pas chez elle. À score égal, un joueur de la région passe avant.
  const score = (/** @type {TargetOption} */ o) => {
    const value = o.value - (o.abroad ? AI_MARKET.foreignExtraGap : 0);
    return key === "underdog" ? (value - floor) / (o.price.total + 50) : value;
  };
  return options.sort((a, b) => score(b) - score(a) || Number(a.abroad) - Number(b.abroad) || a.price.total - b.price.total);
}

/** Libère un joueur de l'équipe : il devient agent libre. */
function releasePlayer(/** @type {World} */ world, /** @type {Team} */ team, /** @type {string} */ id) {
  const p = world.players[id];
  if (!p || p.role === "coach") return;
  team.playerIds = team.playerIds.filter((x) => x !== id);
  delete world.players[id];
  world.prospects.push({ ...p, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
}

/** Libère tous les joueurs d'une équipe sauf keepId : ils deviennent agents libres. */
function releaseAllBut(/** @type {World} */ world, /** @type {Team} */ team, /** @type {string} */ keepId) {
  for (const id of team.playerIds.filter((x) => x !== keepId)) {
    const p = world.players[id];
    // Un joueur prêté rentre dans son club au lieu d'être libéré.
    if (/** @type {any} */ (p).loan) {
      endLoan(world, p);
      continue;
    }
    delete world.players[id];
    world.prospects.push({ ...p, teamId: null, teamName: "", contract: { teamId: null, salary: 0, seasonsLeft: 0 } });
  }
  team.playerIds = [keepId];
}

/**
 * Joueurs qui refusent tout départ pendant la fenêtre, tirés une fois : les fidèles (sim/personality.js), une génération dorée,
 * et les titulaires d'une petite équipe qui a atteint son objectif (le projet avance, AI_MARKET.protect.metGoalStay).
 * @param {World} world
 * @param {Record<string, boolean>} goalMet
 * @param {import("../../shared/random.js").Rng} rng
 */
function playersWhoStay(world, goalMet, rng) {
  const stays = new Set();
  for (const team of world.teams) {
    const momentum = goalMet[team.id] === true && isSmallTeam(team);
    const starters = momentum ? new Set(lineupIds(team, world.players)) : new Set();
    for (const id of team.playerIds) {
      const p = world.players[id];
      if (!p || p.role === "coach") continue;
      const loyal = loyalStayChance(p);
      if (isGolden(p, state.career?.season ?? 0) || isFarewell(p) || (loyal && rng() < loyal) || (starters.has(id) && rng() < AI_MARKET.protect.metGoalStay)) stays.add(id);
    }
  }
  return stays;
}

/**
 * Fait le transfert choisi : l'acheteur paie, le joueur signe (salaire de l'option), le vendeur complète son roster
 * et ne vend plus pendant la fenêtre.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {Team} buyer
 * @param {TargetOption} pick
 * @param {{ closed: Set<string>, sales: Record<string, number>, index: number, nextId: () => string, reason: string | null }} ctx
 * @param {import("../../shared/random.js").Rng} rng
 * @returns {AiTransfer}
 */
function makeMove(world, budgets, buyer, pick, { closed, sales, index, nextId, reason }, rng) {
  const { p, seller } = pick;
  let { price } = pick;
  // Roster sans org : rien à racheter, mais une org peut lui faire un don (roulette, economy/donation.js).
  if (seller && !isOrg(seller) && isOrg(buyer)) {
    const gift = rollDonation(p, (budgets[buyer.id] ?? 0) - price.total, rng);
    price = { ...price, fee: price.fee + gift, total: price.total + gift };
  }
  if (price.total) budgets[buyer.id] -= price.total;
  if (seller) budgets[seller.id] = (budgets[seller.id] ?? 0) + (isOrg(seller) ? price.total : price.fee);
  if (seller && isOrg(seller)) paySellOn(p, price.fee, seller.id, budgets);
  if (seller) seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
  else world.prospects = world.prospects.filter((x) => x.id !== p.id);
  world.players[p.id] = p;
  buyer.playerIds.push(p.id);
  p.teamId = buyer.id;
  p.teamName = buyer.name;
  p.contract = { ...newContract(rng, p, buyer.id, isOrg(buyer)), salary: pick.salary, position: positionOf(p) };
  recordSigningFee(p, buyer.id, price.fee); // recrue payée cher : pas mise au banc pour un point d'OVR (sim/lineup.js)
  clearMood(p); // nouveau club : plus de liste ni de demande de départ
  if (!seller) markFirstClub(p, buyer.id, rng); // un jeune agent libre signe son premier contrat pro
  // Le vendeur complète son roster (prospect ou joueur libéré) ; il ne vend ni n'achète plus pendant la fenêtre.
  if (seller) {
    fillRoster(world, seller, nextId, rng);
    closed.add(seller.id);
    sales[seller.id] = index;
  }
  return {
    kind: "player", playerId: p.id, fromTeamId: seller?.id ?? null, toTeamId: buyer.id, fee: price.fee, total: price.total, reason,
    ...(pick.abroad ? { international: true } : {}),
  };
}

/** Équipes du top `rank` de la région (note d'équipe). */
const topOfRegion = (/** @type {World} */ world, /** @type {string} */ region, /** @type {number} */ rank) =>
  new Set(world.teams.filter((t) => t.region === region)
    .sort((a, b) => teamRating(b, world.players) - teamRating(a, world.players))
    .slice(0, rank).map((t) => t.id));

/**
 * Orgs du top de leur région dont le trio n'a pas bougé depuis ROSTER_ROTATION.staleSeasons saisons, tirées avec
 * ROSTER_ROTATION.chance : elles changeront au moins un joueur au mercato d'après-Worlds (raison « stale »).
 * Met à jour rosterSince (career.rosterSince : trio actuel et saison depuis laquelle il est en place).
 * @param {World} world
 * @param {Record<string, { key: string, since: number }>} rosterSince
 * @param {{ season: number, skipTeamIds?: string[] }} ctx
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {Set<string>}
 */
export function staleRosters(world, rosterSince, { season, skipTeamIds = [] }, rng = Math.random) {
  const R = ROSTER_ROTATION;
  /** @type {Set<string>} */
  const stale = new Set();
  const tops = new Set([...new Set(world.teams.map((t) => t.region))].flatMap((r) => [...topOfRegion(world, r, R.topRank)]));
  for (const team of world.teams) {
    const key = lineupIds(team, world.players).filter((id) => world.players[id]?.role !== "coach").sort().join("|");
    const known = rosterSince[team.id];
    if (!known || known.key !== key) rosterSince[team.id] = { key, since: season };
    else if (isOrg(team) && tops.has(team.id) && !skipTeamIds.includes(team.id) && season - known.since >= R.staleSeasons && !key.split("|").some((id) => isGolden(world.players[id], season)) && rng() < R.chance) stale.add(team.id);
  }
  return stale;
}

/**
 * Phase 1 du mercato : une fenêtre de mercato entre équipes IA. Les orgs passent de la plus riche à la plus pauvre et
 * n'agissent que sur déclencheur (recruitNeed) ; une équipe vend au plus un joueur par fenêtre, et une petite équipe
 * qui a vendu à la fenêtre précédente ne vend pas (sales, mis à jour ici).
 * Une nouvelle org riche (club.targetTop3) prend sa première recrue dans le top 3 de sa région.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{
 *   window: import("./transfers.js").TransferWindow, season: number, skipTeamIds?: string[],
 *   stats?: Record<string, { games: number, score: number }>, events?: PlayedEvent[],
 *   goalMet?: Record<string, boolean>, sales?: Record<string, number>, stale?: Set<string>
 * }} ctx stats : notes de la saison ; events : Majors et Worlds joués depuis la fenêtre précédente ;
 *   goalMet : objectifs de la saison passée (atteint / raté) ; sales : dernière fenêtre où chaque équipe a vendu (windowIndex) ;
 *   stale : orgs au roster figé qui doivent changer un joueur (staleRosters)
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {AiTransfer[]}
 */
export function runAiMarket(world, budgets, { window, season, skipTeamIds = [], stats = {}, events = [], goalMet = {}, sales = {}, stale = new Set() }, rng = Math.random) {
  const limit = AI_MARKET.maxPerWindow[window] ?? 0;
  const smallLimit = AI_MARKET.small.maxPerWindow[window] ?? 0;
  /** @type {AiTransfer[]} */
  const done = [];
  if (!limit && !smallLimit) return done;
  const index = windowIndex(season, window);
  const closed = new Set(skipTeamIds); // ni achat ni vente
  const sellersClosed = new Set(world.teams.filter((t) => isSmallTeam(t) && sales[t.id] === index - 1).map((t) => t.id));
  const buyersOfWindow = new Set(); // acheteurs de la fenêtre : ils ne revendent pas
  const perRegion = /** @type {Record<string, number>} */ ({});
  const smallPerRegion = /** @type {Record<string, number>} */ ({});
  const stays = playersWhoStay(world, goalMet, rng);
  // L'objectif raté ne déclenche un achat qu'après la saison (fenêtre d'après-Worlds).
  const needGoals = window === "postWorlds" ? goalMet : {};
  let seq = 0;
  const nextId = () => `ai-${season}-${window}-${++seq}`;
  // Un joueur pris pour compléter un roster vient de signer : il ne repart pas dans la même fenêtre.
  const refill = (/** @type {Team} */ team) => {
    const before = new Set(team.playerIds);
    fillRoster(world, team, nextId, rng);
    for (const id of team.playerIds) if (!before.has(id)) stays.add(id);
  };
  // Ordre de passage tiré au sort, pondéré par le budget : un club riche passe souvent avant, mais plus toujours
  // (23/12/2026 : les deux plus riches prenaient à chaque fenêtre les meilleurs joueurs).
  const turn = Object.fromEntries(world.teams.map((t) => [t.id, Math.max(1, budgets[t.id] ?? 0) * rng()]));
  const buyers = world.teams.filter((t) => !closed.has(t.id) && (isOrg(t) || needGoals[t.id] === false))
    .sort((a, b) => turn[b.id] - turn[a.id]);

  for (const buyer of buyers) {
    const club = isOrg(buyer) ? clubOf(buyer) : null;
    const top3 = Boolean(club?.targetTop3);
    const found = recruitNeed(buyer, { players: world.players, stats, events, goalMet: needGoals, stale });
    // Nouvelle org riche sans autre besoin : elle vient quand même chercher un joueur du top 3.
    const need = top3 && !found.count ? { count: 1, reason: /** @type {const} */ ("newOrgTop3") } : found;
    const style = buyingStyle(buyer);
    const rebuild = need.reason === "rebuild";
    const small = isSmallBuyer(buyer);
    const counter = small ? smallPerRegion : perRegion;
    const max = small ? smallLimit : limit;
    if (!need.count || !style || closed.has(buyer.id)) continue;
    // Roster figé : la chance a déjà été tirée (staleRosters) ; reconstruction et nouvelle org agissent toujours.
    const forced = rebuild || top3 || need.reason === "stale";
    if (!forced && ((counter[buyer.region] ?? 0) >= max || rng() >= style.buyChance * (savesForAcademy(state.career, buyer.id) ? ACADEMY.ai.reopen.saving.buyChance : 1))) continue;
    if (club) {
      club.rebuild = null;
      club.targetTop3 = false;
    }

    // Contender qui rate un Major : parfois, c'est le coach qui saute.
    if (need.reason === "missedMajor" && buyer.coachId && rng() < RECRUIT_TRIGGERS.contenderCoachChance) {
      freeCoach(world, buyer);
      hireMissingCoaches(world, budgets, { season, onlyTeamIds: [buyer.id], force: true }, rng);
      refill(buyer);
      if (buyer.coachId) done.push({ kind: "coach", playerId: buyer.coachId, fromTeamId: buyer.id, toTeamId: buyer.id, fee: 0, total: 0, reason: need.reason });
      continue;
    }

    // Très gros sponsor : l'org garde son meilleur joueur, prend un coach, puis deux joueurs bien plus forts.
    if (rebuild) {
      const best = buyer.playerIds.filter((id) => !(/** @type {any} */ (world.players[id])).loan).sort((a, b) => ovrOf(world.players[b]) - ovrOf(world.players[a]))[0];
      releaseAllBut(world, buyer, best);
      freeCoach(world, buyer);
      hireMissingCoaches(world, budgets, { season, onlyTeamIds: [buyer.id], force: true }, rng);
    }

    for (let i = 0; i < need.count; i++) {
      if (!forced && (counter[buyer.region] ?? 0) >= max) break;
      // Le titulaire visé : celui qui décroche, sinon le plus faible (n'importe qui plus fort en reconstruction).
      const starters = lineupIds(buyer, world.players).map((id) => world.players[id]);
      const key = styleKeyOf(buyer);
      const target = need.reason === "weakLink" ? weakLinks(buyer, world.players, stats)[0] : null;
      const floor = rebuild ? 0 : recruitValue(target ?? starters.reduce((a, b) => (recruitValue(a, key) <= recruitValue(b, key) ? a : b)), key);
      const shut = new Set([...closed, ...sellersClosed, ...buyersOfWindow]);
      /** @type {TargetContext} */
      const base = { goalMet, stays, small };
      // Nouvelle org riche : sa première recrue vient d'une équipe du top 3 de la région (même plus riche qu'elle).
      const top3Ctx = top3 && i === 0
        ? { ...base, anySeller: true, onlySellers: topOfRegion(world, buyer.region, NEW_ORG_TARGET.topRank), salaryFactor: NEW_ORG_TARGET.salaryPremium, gap: 0 }
        : null;
      // Roster figé : la recrue peut venir d'une équipe plus riche, il suffit qu'elle apporte un peu.
      const ctxFor = need.reason === "stale" ? { ...base, anySeller: true, gap: ROSTER_ROTATION.upgradeGap } : base;
      const options = [
        ...(top3Ctx ? targetOptions(world, buyer, budgets, shut, floor, top3Ctx) : []),
        ...targetOptions(world, buyer, budgets, shut, floor, ctxFor),
      ];
      // Roster figé sans cible : l'org élargit sa recherche (joueur un peu moins bon, ROSTER_ROTATION.fallbackGap).
      if (!options.length && need.reason === "stale") options.push(...targetOptions(world, buyer, budgets, shut, floor, { ...ctxFor, gap: ROSTER_ROTATION.fallbackGap }));
      // Un joueur d'un trio sans org doit être convaincu de quitter ses coéquipiers (une tentative par fenêtre).
      const pick = options.find((o) => {
        if (!o.seller || isOrg(o.seller)) return true;
        if (rng() < pitchChance(world, o.p, buyer)) return true;
        stays.add(o.p.id);
        return false;
      });
      if (!pick) break;
      const reason = top3Ctx && pick.seller && top3Ctx.onlySellers.has(pick.seller.id) ? "newOrgTop3" : need.reason;
      const move = makeMove(world, budgets, buyer, pick, { closed, sales, index, nextId, reason }, rng);
      done.push(move);
      // Roster figé : embrouille dans le trio, les deux autres virent un titulaire (celui que la recrue remplace, sinon le plus faible), qui part en agent libre.
      if (need.reason === "stale") {
        const now = lineupIds(buyer, world.players);
        const outId = now.includes(pick.p.id) ? starters.find((p) => !now.includes(p.id))?.id : now.at(-1);
        if (outId) {
          releasePlayer(world, buyer, outId);
          move.clash = { outId, byIds: starters.map((p) => p.id).filter((id) => id !== outId) };
        }
      }
      buyersOfWindow.add(buyer.id);
      counter[buyer.region] = (counter[buyer.region] ?? 0) + 1;
    }
    // L'acheteur libère son joueur en trop, ou complète son roster après une reconstruction.
    releaseSurplus(world, buyer);
    refill(buyer);
    buyer.rating = teamRating(buyer, world.players);
  }
  return done;
}

/**
 * Phase 3 du mercato : les équipes IA qui ont perdu un titulaire pendant la fenêtre (vendu à l'utilisateur ou à une autre
 * IA, lostTeamIds) cherchent un vrai remplaçant (au moins MERCATO_PHASES.reactionGap points de mieux que leur plus faible
 * titulaire) au lieu du prospect qui a bouché le trou. Mêmes règles d'achat que la phase 1 (budget, équipe plus pauvre,
 * trio à convaincre, joueurs qui restent) ; au plus MERCATO_PHASES.reactionsPerWindow réactions par région.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{
 *   window: import("./transfers.js").TransferWindow, season: number, lostTeamIds: string[], skipTeamIds?: string[],
 *   goalMet?: Record<string, boolean>, sales?: Record<string, number>, signedIds?: string[]
 * }} ctx signedIds : joueurs déjà recrutés pendant la fenêtre, ils ne rebougent pas (sinon leur club reprenait celui qu'il venait de virer)
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {AiTransfer[]}
 */
export function runAiReactions(world, budgets, { window, season, lostTeamIds, skipTeamIds = [], goalMet = {}, sales = {}, signedIds = [] }, rng = Math.random) {
  const max = MERCATO_PHASES.reactionsPerWindow[window] ?? 0;
  /** @type {AiTransfer[]} */
  const done = [];
  if (!max || !lostTeamIds.length) return done;
  const index = windowIndex(season, window);
  const closed = new Set(skipTeamIds);
  const perRegion = /** @type {Record<string, number>} */ ({});
  const stays = new Set([...playersWhoStay(world, goalMet, rng), ...signedIds]);
  let seq = 0;
  const nextId = () => `ai3-${season}-${window}-${++seq}`;
  const buyers = [...new Set(lostTeamIds)]
    .map((id) => world.teams.find((t) => t.id === id))
    .filter((t) => t && !closed.has(t.id) && buyingStyle(t))
    .sort((a, b) => (budgets[/** @type {Team} */ (b).id] ?? 0) - (budgets[/** @type {Team} */ (a).id] ?? 0));
  // Les vendeurs de la phase 1 et les équipes qui réagissent ne vendent plus (pas de réaction en chaîne).
  for (const t of world.teams) if (sales[t.id] === index) closed.add(t.id);
  for (const t of buyers) closed.add(/** @type {Team} */ (t).id);
  for (const b of buyers) {
    const buyer = /** @type {Team} */ (b);
    if ((perRegion[buyer.region] ?? 0) >= max) continue;
    const key = styleKeyOf(buyer);
    const starters = lineupIds(buyer, world.players).map((id) => world.players[id]);
    const floor = recruitValue(starters.reduce((a, c) => (recruitValue(a, key) <= recruitValue(c, key) ? a : c)), key);
    const options = targetOptions(world, buyer, budgets, closed, floor, { goalMet, stays, small: true, gap: MERCATO_PHASES.reactionGap });
    const pick = options.find((o) => {
      if (!o.seller || isOrg(o.seller)) return true;
      if (rng() < pitchChance(world, o.p, buyer)) return true;
      stays.add(o.p.id);
      return false;
    });
    if (!pick) continue;
    const move = makeMove(world, budgets, buyer, pick, { closed, sales, index, nextId, reason: "reaction" }, rng);
    done.push({ ...move, phase: 3 });
    perRegion[buyer.region] = (perRegion[buyer.region] ?? 0) + 1;
    releaseSurplus(world, buyer);
    fillRoster(world, buyer, nextId, rng);
    buyer.rating = teamRating(buyer, world.players);
  }
  return done;
}

/**
 * Ventes forcées des orgs IA en dette (docs/design.md, section 4 « Mode dette ») : avant le mercato de la fenêtre,
 * chaque org dans le rouge vend son joueur le plus cher (indemnité soldée, askingPrice) à l'org la plus riche qui peut
 * le payer et tenir la saison, et pour qui c'est au moins un renfort égal (DEBT.aiMinUpgrade), de sa région d'abord.
 * Elle recommence tant qu'elle reste dans le rouge, DEBT.aiMaxSales fois au plus, et complète son roster avec des jeunes.
 * @param {World} world
 * @param {Record<string, number>} budgets
 * @param {{ window: import("./transfers.js").TransferWindow, season: number, skipTeamIds?: string[], sales?: Record<string, number> }} ctx
 * @param {import("../../shared/random.js").Rng} [rng]
 * @returns {AiTransfer[]}
 */
export function runDebtSales(world, budgets, { window, season, skipTeamIds = [], sales = {} }, rng = Math.random) {
  /** @type {AiTransfer[]} */
  const done = [];
  const skip = new Set(skipTeamIds);
  const index = windowIndex(season, window);
  let seq = 0;
  const nextId = () => `debt-${season}-${window}-${++seq}`;
  const debtors = world.teams.filter((t) => isOrg(t) && !skip.has(t.id) && isInDebt(budgets, t.id))
    .sort((a, b) => (budgets[a.id] ?? 0) - (budgets[b.id] ?? 0)); // les plus endettées d'abord
  const weakest = (/** @type {Team} */ t) => Math.min(...lineupIds(t, world.players).map((id) => ovrOf(world.players[id])));
  for (const seller of debtors) {
    for (let n = 0; n < DEBT.aiMaxSales && isInDebt(budgets, seller.id); n++) {
      const forSale = seller.playerIds.map((id) => world.players[id])
        .filter((p) => p && p.role !== "coach" && !(/** @type {any} */ (p).loan) && !(/** @type {any} */ (p).preContract) && !isFarewell(p) && p.contract.seasonsLeft > 0)
        .map((p) => ({ p, price: askingPrice(world, p, null, budgets) }))
        .sort((a, b) => b.price.total - a.price.total);
      /** @type {{ buyer: Team, pick: TargetOption } | null} */
      let deal = null;
      for (const { p, price } of forSale) {
        const buyers = world.teams
          .filter((b) => b.id !== seller.id && isOrg(b) && !skip.has(b.id) && !isInDebt(budgets, b.id))
          .filter((b) => ovrOf(p) - weakest(b) >= DEBT.aiMinUpgrade && acceptsRegion(p, b.region, seller.region))
          .map((b) => ({ b, salary: salaryIn(p, b.region) }))
          .filter(({ b, salary }) => (budgets[b.id] ?? 0) - price.total + clubRevenue(b) - payroll(world, b) - salary >= 0 && (budgets[b.id] ?? 0) >= price.total)
          .sort((x, y) => Number(x.b.region !== seller.region) - Number(y.b.region !== seller.region) || (budgets[y.b.id] ?? 0) - (budgets[x.b.id] ?? 0));
        if (!buyers.length) continue;
        const { b, salary } = buyers[0];
        deal = { buyer: b, pick: { p, seller, price, value: ovrOf(p), abroad: b.region !== seller.region, salary } };
        break;
      }
      if (!deal) break;
      const move = makeMove(world, budgets, deal.buyer, deal.pick, { closed: new Set(), sales, index, nextId, reason: "debtSale" }, rng);
      releaseSurplus(world, deal.buyer);
      deal.buyer.rating = teamRating(deal.buyer, world.players);
      seller.rating = teamRating(seller, world.players);
      done.push(move);
    }
  }
  return done;
}
