import { state } from "./state.js";
import { simulateSeason } from "../domain/competition/index.js";
import { isOrg, ovrOf } from "../domain/players/players.js";
import { newLegends } from "../domain/players/legends.js";
import { realWorldTitles } from "../domain/history/honours.js";
import { ORG_PRIZE_SHARE, EVENT_PRIZES, OPEN_PRIZE_FACTOR, RESULTS_SPONSORING, MY_TEAM_PRO } from "../domain/rules/economy.js";
import { isRankedTeam, turnPro, goAmateur, leaveAmateur, amateurDepartures } from "../domain/clubs/myTeam.js";
import { contestPepites } from "../domain/academy/pepiteContest.js";
import { snapshotWorld } from "../infra/persistence/careerStore.js";
import { archiveOldSeasons } from "../infra/persistence/historyArchive.js";
import { IN_SEASON_GROWTH, MISSED_EVENT_NOTE } from "../domain/rules/playerRules.js";
import { rateTeam } from "../domain/clubs/rating.js";
import { recordGame } from "../domain/competition/match/stats.js";
import { runOffseason } from "../domain/market/offseason.js";
import { progressPlayer, seasonNote } from "../domain/players/progression.js";
import { computeAwards, worldsStats } from "../domain/players/awards.js";
import { coachingOf } from "../domain/clubs/coachInfluence.js";
import { teamRating, lineupIds, rewardedIds, squadOf, rememberStarters } from "../domain/clubs/lineup.js";
import { payrollOf, returnAllLoans, runAiLoans } from "../domain/market/loans.js";
import {
  openTransferWindow, acceptOffer, refuseOffer, signCandidate, marketIsBlocking,
  placeBid, acceptCounter, offerContract, pitchProject, releasePlayer, releaseCoach, setPosition, hireCoach,
  offerRenewal, letContractExpire, setSquadRole, loanOut,
  settleDues, advanceDeadline, openPreContracts, runAiPreContracts, applyPreContracts, offerPreContract,
  scoutListedPlayer, toggleLoanList, setLinePosition, acceptLoanOffer, refuseLoanOffer,
} from "../domain/market/transfers.js";
import { hireMissingCoaches, upgradeCoaches } from "../domain/clubs/coaches.js";
import { runAiMarket, runAiReactions, staleRosters, runDebtSales } from "../domain/market/aiMarket.js";
import { seasonGoals, evaluateGoals, lastGoalResults, refreshGoals } from "../domain/clubs/objectives.js";
import { updateMorale, listAiPlayers, answerExitRequest, toggleTransferList } from "../domain/players/morale.js";
import {
  officeOf, upgradeFacility, toggleStaff, bookBootcamp, signSponsor, drawSponsorOffers, closeOfficeSeason, closeAccounts, boardFires,
} from "../domain/clubs/clubOffice.js";
import { drawJobOffers, takeJob } from "../domain/clubs/managerJobs.js";
import { managerReputation, recordManagedPlayers } from "../domain/clubs/reputation.js";
import { openOffCircuit, playOffCircuit, closeOffCircuit } from "../domain/competition/offCircuit.js";
import { seasonNews, answerPress } from "../domain/career/inbox.js";
import { startChallenge, checkSeasonEnd } from "../domain/career/challenges.js";
import { inventEverything, applyPack } from "../domain/career/customDatabase.js";
import { retireShirts } from "../domain/history/clubRecords.js";
import { drawRumours, scoutPlayer, tryOut, toggleWatch } from "../domain/market/scouting.js";
import { setTraining, teamLifeOf, talkTo } from "../domain/clubs/teamLife.js";
import { clubRevenue, initClubs, expireClubEffects } from "../domain/clubs/clubs.js";
import { reinvested, wearChampions } from "../domain/clubs/dynasty.js";
import { rollClubEvents, resumePausedClubs, rollNewOrgs, returnWithdrawnOrgs, rollOrgSales } from "../domain/economy/clubEvents.js";
import { ROSTER } from "../domain/rules/playerRules.js";
import { computeRegionReview, isReviewSeason } from "../domain/competition/season/regionReview.js";
import { REGION_REVIEW } from "../domain/competition/season/config.js";
import { resolveSlots, resolveWorldsQuota } from "../domain/competition/season/slots.js";
import {
  academyCost, academyOffseason, foundAcademy, bidForYoung, releaseFromAcademy, promoteFromAcademy, hireAcademyCoach, releaseAcademyCoach,
  callUpFromAcademy, sendBackToAcademy, endAcademyCallUps, finishAcademySeason, setAcademyRole, resetAcademyRoles,
  moveAcademy, sellGraduate, loanGraduate, resolveGraduates, resolveAgedOut, signYoungPro, counterOfferYoung,
} from "../domain/academy/academy.js";
import { asFreeProspect, freeAcademyCoach } from "../domain/academy/academyShared.js";
import { detectFeats, expireBonuses, payBonus, declineBonus } from "../domain/economy/bonuses.js";
import { outbidsFromReactions, recordOutbid } from "../domain/market/outbids.js";
import { advanceAdaptation } from "../domain/players/adaptation.js";
import { recordDeal, dealFor, recordTalksFailure } from "../domain/market/deals.js";
import { ADAPTATION } from "../domain/players/languages.js";

// Coût annuel des salaires d'une équipe, coach et réserve compris (0 pour une équipe sans organisation).
// Prêts : le club prêteur paie 60 % du salaire, l'hôte 40 % (sim/loans.js).
export const salaryCost = (team) => payrollOf(state.players, team);

// Lance une saison complète. Remet à zéro les stats de saison avant.
export function runSeason(season) {
  state.seasonStats = {};
  if (state.career) seasonGoals(state.career, state.teams, state.players); // objectifs fixés au début de la saison
  rememberStarters(state.teams, state.players); // titulaires en place (stabilité du lineup, sim/lineup.js)
  return simulateSeason(state.teams, { season, rate: rateTeam, onGame: recordGame, regionSlots: state.career?.regionSlots ?? null });
}

// Dernière saison jouée avec le format actuel (les anciennes sauvegardes sont ignorées).
export const lastSeason = () => state.career?.history?.filter((h) => h.splits).at(-1) ?? null;

// Vrai si la saison en cours doit être regardée avant d'en simuler une autre.
export const mustWatchFirst = () => Boolean(lastSeason()) && state.career?.seenSeason !== true;

// ---------- Fenêtres de transferts (sim/transfers.js) ----------

// Monde vivant vu par les modules de simulation.
const liveWorld = () => ({
  players: state.players,
  teams: state.teams,
  prospects: (state.career.prospects ??= []),
  retired: (state.career.retired ??= {}),
  coachPool: (state.career.coachPool ??= []),
});

// Reporte dans la carrière les listes que les modules de simulation ont pu remplacer.
const keepLists = (world) => {
  state.career.prospects = world.prospects;
  state.career.coachPool = world.coachPool;
};

// Mercato en 3 phases (docs/design.md, section 7) : 1. les IA recrutent ; 2. l'utilisateur recrute ;
// 3. les IA réagissent à ses achats et comblent leurs départs (finishUserWindow).
// Ouvre une fenêtre pour l'équipe de l'utilisateur et la range dans career.market (phases 1 et 2).
function openWindow(window, worldsField = []) {
  // Promotion d'urgence : les jeunes appelés rentrent à l'académie avant tout mercato (on ne peut ni les garder ni les vendre).
  endAcademyCallUps({ all: true });
  const world = liveWorld();
  const career = state.career;
  const userTeamId = career.userTeamId;
  const goalMet = lastGoalResults(career); // objectifs de la saison passée : atteints ou ratés
  const results = recentResults(window);
  // Moral et demandes de départ, puis liste des transferts des équipes IA (sim/morale.js).
  updateMorale(world, { goalMet, userTeamId });
  listAiPlayers(world, { userTeamId, stats: results.stats });
  // Rosters figés du top de chaque région : ils changent au moins un joueur après les Worlds (ROSTER_ROTATION).
  const stale = window === "postWorlds"
    ? staleRosters(world, (career.rosterSince ??= {}), { season: career.season, skipTeamIds: [userTeamId] })
    : new Set();
  // Orgs IA en dette : elles bradent leurs joueurs aux plus riches avant tout le reste (mode dette, sim/debt.js).
  const debtSales = runDebtSales(world, career.budgets, { window, season: career.season, skipTeamIds: [userTeamId, ...worldsField], sales: (career.aiSales ??= {}) });
  // Phase 1 : les équipes IA font leur mercato entre elles (sur déclencheur) : l'utilisateur voit les rosters à jour.
  const aiTransfers = runAiMarket(world, career.budgets, {
    window,
    season: career.season,
    skipTeamIds: [userTeamId],
    ...results,
    goalMet,
    sales: (career.aiSales ??= {}), // dernière fenêtre où chaque équipe a vendu
    stale,
  }).map((m) => ({ ...m, phase: 1 }));
  aiTransfers.unshift(...debtSales.map((m) => ({ ...m, phase: /** @type {const} */ (1) })));
  // Prêts entre orgs IA : leur réserve part jouer dans une équipe plus pauvre (pas les équipes qui jouent les Worlds).
  aiTransfers.push(...runAiLoans(world, career.budgets, { season: career.season, skipTeamIds: [userTeamId, ...worldsField] }).map((m) => ({ ...m, phase: 1 })));
  // Équipe amateur de l'utilisateur : ses joueurs sans salaire peuvent partir pour un vrai contrat (domain/clubs/myTeam.js).
  aiTransfers.push(...amateurDepartures(world, career.budgets).map((m) => ({ ...m, phase: /** @type {const} */ (1) })));
  // Phase 2 : la fenêtre de l'utilisateur.
  career.market = openTransferWindow(world, { window, season: career.season, userTeamId, budgets: career.budgets, worldsField });
  career.market.aiTransfers = aiTransfers;
  career.market.phase = 2;
  career.market.rumours = drawRumours(world);
  // Équipes qui ont vendu en phase 1 : elles pourront aussi réagir en phase 3.
  career.market.losses = aiTransfers.filter((m) => m.kind === "player" && m.fromTeamId).map((m) => m.fromTeamId);
  keepLists(world);
}

/**
 * Phase 3 : l'utilisateur a fini son mercato. Les IA qui ont perdu un joueur pendant la fenêtre (à son profit ou en phase 1)
 * cherchent un vrai remplaçant, puis les objectifs de toutes les équipes sont revus (achats, ventes, finances).
 * La fenêtre se ferme (windowIsOpen faux) ; les réactions s'ajoutent à la pop-up « Qui va où ? ».
 * Sans effet si la fenêtre bloque encore (offre ou renouvellement sans réponse, roster incomplet) ou est déjà close.
 * Appelée par le bouton « Finish my transfer window » ou la pop-up qui bloque le match suivant (ui/market/finishMarketDialog.js) ;
 * en dernier recours au match suivant (app/liveSeason.js), ce qui ne concerne plus que la fenêtre des Worlds.
 * @returns {boolean} vrai si la phase 3 vient de se jouer
 */
export function finishUserWindow() {
  const career = state.career;
  const market = career?.market;
  if (!market || market.phase === 3 || mustHandleMarket()) return false;
  // Jeunes à 75 d'OVR encore à l'académie : vendus au club le plus intéressé, sinon promus (Gauthier 03/12/2026).
  market.academyExits = resolveGraduates();
  market.academyAgedLeft = resolveAgedOut(); // âge limite, ni signé ni laissé partir : il quitte l'académie
  const world = liveWorld();
  // Pépites de ranked encore libres : une académie IA ou une équipe amateur IA de leur région les signe (Gauthier 04/12/2026).
  const pepites = contestPepites(world, (career.aiAcademies ??= {}), { season: career.season, userTeamId: career.userTeamId });
  market.aiTransfers = [...(market.aiTransfers ?? []), ...pepites.map((m) => ({ ...m, phase: /** @type {const} */ (3) }))];
  const reactions = runAiReactions(world, career.budgets, {
    window: market.window,
    season: market.season,
    lostTeamIds: (market.losses ?? []).filter((id) => id !== career.userTeamId),
    skipTeamIds: [career.userTeamId],
    goalMet: lastGoalResults(career),
    sales: (career.aiSales ??= {}),
  });
  market.aiTransfers = [...(market.aiTransfers ?? []), ...reactions];
  // Joueurs que l'utilisateur négociait encore et qu'une IA vient de signer : pop-up « Surenchéri » (ui/outbidModal.js).
  const outbids = outbidsFromReactions(market.bids ?? [], reactions, {
    season: market.season,
    playerOf: (id) => world.players[id],
    ovrOf,
    teamName: (id) => world.teams.find((t) => t.id === id)?.name ?? id,
  });
  for (const o of outbids) recordOutbid(career, o);
  market.phase = 3;
  market.goalChanges = refreshGoals(career, state.teams, state.players, { budgets: career.budgets, revenueOf: clubRevenue });
  keepLists(world);
  snapshotWorld(career);
  return true;
}

// Action sur son effectif possible à tout moment (onglet Roster) : rosters resauvegardés, message d'erreur ou null.
const squadAction = (action) => {
  const world = liveWorld();
  const error = action(world, windowIsOpen() ? state.career.market : null)?.error ?? null;
  keepLists(world);
  snapshotWorld(state.career);
  return error;
};

// Liste des transferts (sim/morale.js), à tout moment. Pendant la fenêtre, les IA regardent aussitôt le joueur listé.
export const toggleListed = (playerId) =>
  squadAction((w, market) => {
    const res = toggleTransferList(w, state.career.userTeamId, playerId, market);
    if (!res && market && w.players[playerId]?.transferListed) scoutListedPlayer(w, market, playerId, budgets());
    return res;
  });
// Liste des prêts (sim/transfers.js), à tout moment ; demandes des clubs aussitôt si la fenêtre est ouverte.
export const toggleLoanListed = (playerId) =>
  squadAction((w, market) => toggleLoanList(w, state.career.userTeamId, playerId, { market, budgets: budgets() }));
// Poste tenu (1er, 2e, 3e homme), à tout moment : échange avec le titulaire qui tenait ce poste.
export const changeLinePosition = (playerId, position) => squadAction((w) => setLinePosition(w, state.career.userTeamId, playerId, position));
// Demandes de prêt reçues pour les joueurs listés : accepter (il part jusqu'à la fin de la saison) ou refuser.
export const acceptLoan = (offerId) => guarded((w, m) => acceptLoanOffer(w, m, offerId, budgets()));
export const refuseLoan = (offerId) => guarded((_, m) => refuseLoanOffer(m, offerId));
export const answerExit = (playerId, accept) => guarded((w) => answerExitRequest(w, state.career.userTeamId, playerId, accept));

// Notes et événements joués depuis la fenêtre précédente : le Major 1 à la mi-saison ;
// le Major 2 et les Worlds après la saison (déjà rangée dans l'historique).
function recentResults(window) {
  const pick = (kind, e) => (e?.ranking?.length ? [{ kind, field: e.field, ranking: e.ranking }] : []);
  if (window === "midSeason") {
    const run = state.career.currentRun?.run;
    return { stats: state.seasonStats ?? {}, events: pick("major", run?.splits?.[0]?.major) };
  }
  if (window === "postWorlds") {
    const last = state.career.history?.at(-1);
    return { stats: last?.players ?? {}, events: [...pick("major", last?.splits?.[1]?.major), ...pick("worlds", last?.worlds)] };
  }
  return { stats: {}, events: [] };
}

// Fenêtre entre les splits : appelée par le déroulé de saison, entre le Major 1 et l'Open 4.
export const openMidSeasonWindow = () => openWindow("midSeason");

// Fenêtre pendant les Worlds : seulement si l'équipe de l'utilisateur n'est pas qualifiée.
// Appelée par le déroulé de saison une fois l'étape des Worlds jouée.
export function openWorldsWindow(field) {
  if (field.includes(state.career.userTeamId)) return;
  openWindow("worlds", field);
  snapshotWorld(state.career);
}

/** Conférence de presse (domain/career/inbox.js) et tournois hors circuit (domain/competition/offCircuit.js). */
export const answerPressQuestion = (id, answer) => answerPress(state.career, id, answer, { team: state.teams.find((t) => t.id === state.career.userTeamId), players: state.players })?.error ?? null;
export function playCup(id, picks) {
  if (state.career.currentRun) return "The season has started: this tournament is over.";
  const res = playOffCircuit(state.career, liveWorld(), id, picks);
  snapshotWorld(state.career);
  return "error" in res ? res.error : null;
}
export const closeCups = () => closeOffCircuit(state.career, liveWorld());

/**
 * Options choisies à la création : difficulté, défi, base inventée. À appeler avant startCareer.
 * @param {{ difficulty?: string, scenario?: string | null, sacking?: boolean }} options
 */
export function setupCareer({ difficulty = "normal", scenario = null, sacking = true } = {}) {
  const { career } = state;
  career.settings = { difficulty, sacking };
  startChallenge(career, state.teams.find((t) => t.id === career.userTeamId), scenario);
}
export const inventDatabase = () => inventEverything(state.career);
/** Modifications de l'éditeur ou d'un fichier : { error } ou { teams, players }. */
export function changeDatabase(pack) {
  const res = applyPack(state.career, pack);
  snapshotWorld(state.career);
  return res;
}

// Début de carrière : les équipes IA sans coach en recrutent un, puis la fenêtre de pré-saison s'ouvre
// (l'utilisateur peut déjà recruter avant le premier match).
export function startCareer() {
  state.career.adaptationSince ??= state.career.season; // chacun démarre adapté à sa région d'origine (sim/adaptation.js)
  initClubs(state.teams); // mentalités de recrutement calculées sur les rosters de départ
  const world = liveWorld();
  hireMissingCoaches(world, state.career.budgets, { season: state.career.season, skipTeamIds: [state.career.userTeamId] });
  keepLists(world);
  const user = state.teams.find((t) => t.id === state.career.userTeamId);
  if (isOrg(user)) {
    officeOf(state.career).seasonStart = Math.round(state.career.budgets[user.id] ?? 0);
    drawSponsorOffers(state.career, user);
  }
  openWindow("preseason");
  snapshotWorld(state.career);
}

// Vrai si une fenêtre de transferts est ouverte : avant le premier match de la saison
// (pré-saison ou après les Worlds), ou pendant l'étape « window » entre les splits.
export function windowIsOpen() {
  const market = state.career?.market;
  if (!market || market.phase === 3) return false; // les IA ont réagi : la fenêtre est close
  const run = state.career.currentRun;
  if (market.window === "midSeason") return run?.view?.kind === "window";
  if (market.window === "worlds") return run?.view?.kind === "worlds";
  return !run?.view;
}

// Vrai tant que l'utilisateur doit répondre à une offre ou compléter son roster.
export const mustHandleMarket = () => Boolean(state.career?.fired) || marketIsBlocking(state.career);

/**
 * Vrai tant que l'utilisateur n'a pas validé la fin de son mercato (phase 2 encore ouverte).
 * Le match suivant attend cette validation : les IA réagissent alors (phase 3) et l'utilisateur voit leurs mouvements
 * avant de jouer. La fenêtre des Worlds n'a pas de bouton de fin : elle se clôt d'elle-même au match suivant.
 */
export function mustFinishMarket() {
  const market = state.career?.market;
  return Boolean(market) && market.phase === 2 && market.window !== "worlds" && windowIsOpen();
}

// Actions de l'utilisateur sur la fenêtre en cours. Les rosters sont resauvegardés ensuite.
function onMarket(action) {
  const world = liveWorld();
  action(world, state.career.market);
  keepLists(world);
  snapshotWorld(state.career);
}
/** Accepte une offre. Renvoie un message si elle n'est plus possible, sinon null. */
export function acceptTransfer(offerId) {
  let message = null;
  onMarket((w, m) => (message = acceptOffer(w, m, offerId, state.career.budgets)?.error ?? null));
  return message;
}
// Club en dette : le conseil interdit de refuser une offre (message renvoyé, sinon null).
export function refuseTransfer(offerId) {
  let message = null;
  onMarket((_, m) => (message = refuseOffer(m, offerId, state.career.budgets)?.error ?? null));
  return message;
}
export const signRecruit = (candidateId) => onMarket((w, m) => signCandidate(w, m, candidateId));

// Accord signé chez l'utilisateur (transfert, coach, prolongation) : lu sur le contrat tout juste écrit.
function recordSignedDeal(w, m, playerId, kind, { fromName, fee }) {
  const p = w.players[playerId];
  const team = w.teams.find((x) => x.id === m.userTeamId);
  if (!p || !team) return;
  const isCoach = p.role === "coach";
  recordDeal(state.career, dealFor(p, {
    kind, ovr: isCoach ? coachingOf(p) : ovrOf(p), teamId: team.id, teamName: team.name, fromName, fee,
    salary: p.contract.salary, seasons: p.contract.seasonsLeft, position: p.contract.position ?? null,
    bench: Boolean(p.contract.benchClause), season: state.career.season,
  }));
}

// Offres de l'utilisateur aux autres équipes. Renvoient un message à afficher (erreur ou réponse), ou null.
const guarded = (action) => {
  if (!windowIsOpen()) return "The transfer window is closed.";
  let message = null;
  onMarket((w, m) => (message = action(w, m)?.error ?? null));
  return message;
};
const budgets = () => state.career.budgets;
/** value : indemnité, ou { fee, deal } avec un montage (domain/market/dealTerms.js). */
export const bidForPlayer = (playerId, value) =>
  guarded((w, m) => {
    const { fee, deal } = typeof value === "object" ? value : { fee: value, deal: null };
    const res = placeBid(w, m, playerId, fee, budgets(), deal);
    if ("error" in res) return res;
    const name = w.players[playerId]?.name ?? w.prospects.find((p) => p.id === playerId)?.name ?? w.coachPool.find((c) => c.id === playerId)?.name;
    if (res.status === "signed") return { error: `${name} joins your amateur team, without a contract.` };
    if (res.status === "pitch") return { error: `${name} plays in a trio without an org: convince him to leave his teammates first.` };
    if (res.status === "agreed") return { error: `Deal agreed with the club. Now offer ${name} a contract.` };
    if (res.status === "countered") return { error: `The club wants ${res.asking}K.` };
    return { error: "The club refused and stops talking about this player." };
  });
// Joueur d'un trio sans org : une tentative par fenêtre pour le convaincre de quitter son projet.
export const pitchToPlayer = (bidId) =>
  guarded((w, m) => {
    const res = pitchProject(w, m, bidId);
    if ("error" in res) return res;
    return { error: res.status === "agreed" ? "He is convinced by your project. Now offer him a contract." : "He stays with his teammates. Try again next window." };
  });
export const acceptCounterOffer = (bidId) => guarded((w, m) => {
  const res = acceptCounter(w, m, bidId, budgets());
  return "error" in res ? res : { error: "Deal agreed with the club. Now offer a contract." };
});
// Négociation ratée : pop-up avec la raison (ui/market/talksFailedModal.js, Gauthier 03/12/2026).
function noteTalksFailure(p, kind, res, terms) {
  lastTalks = { playerId: p?.id ?? null, status: "error" in res ? "error" : res.status, demand: "error" in res ? 0 : res.demand, terms };
  // Contre-offre : pas un échec, la pop-up de contrat se rouvre avec son prix (ui/market/marketView.js).
  if (!p || lastTalks.status === "countered") return;
  recordTalksFailure(state.career, {
    kind, playerId: p.id, name: p.name, nationality: p.nationality, region: p.region, isCoach: p.role === "coach",
    status: "error" in res ? "error" : res.status, offer: Math.max(0, Math.round(Number(terms?.salary) || 0)),
    demand: "error" in res ? 0 : res.demand, message: "error" in res ? res.error : "", season: state.career.season,
  });
}
const personIn = (w, id) => w.players[id] ?? w.prospects.find((p) => p.id === id) ?? w.coachPool.find((c) => c.id === id) ?? null;

/** Réponse à la dernière offre de contrat (lue par la pop-up : contre-offre), remise à zéro par takeLastTalks. */
let lastTalks = null;
export const takeLastTalks = () => {
  const res = lastTalks;
  lastTalks = null;
  return res;
};

// Contrat proposé au joueur ou au coach (durée, salaire, poste) après l'accord avec le club.
export const proposeContract = (bidId, terms) =>
  guarded((w, m) => {
    const bid = m.bids?.find((b) => b.id === bidId);
    const seller = bid?.fromTeamId ? w.teams.find((x) => x.id === bid.fromTeamId) : null;
    const person = bid ? personIn(w, bid.playerId) : null;
    const res = offerContract(w, m, bidId, terms, budgets());
    if ("error" in res || res.status !== "signed") noteTalksFailure(person, "transfer", res, terms);
    if ("error" in res) return res;
    if (res.status === "signed") {
      // Pop-up « Accord trouvé » (ui/dealModal.js) : indemnité payée au club vendeur, contrat signé par le joueur.
      recordSignedDeal(w, m, bid.playerId, bid.kind === "coach" ? "coach" : "transfer", { fromName: seller?.name ?? null, fee: seller ? bid.fee : 0 });
      return { error: "Contract signed. Welcome to the team!" };
    }
    if (res.status === "refusesBench") return { error: "He would be a starter in your team: he refuses the bench clause. Offer a contract without it." };
    if (res.bluff) return { error: `His agent says another club offers more: he now wants ${res.demand}K per season.` };
    if (res.status === "countered") return { error: `Not enough: asks for ${res.demand}K per season.` };
    if (res.status === "tooLow") return { error: "Far from what he expects. Raise your offer (or change the terms)." };
    return { error: "Offer too low: talks are over for this window." };
  });
export const releaseFromRoster = (playerId) => guarded((w, m) => releasePlayer(w, m, playerId, budgets()));
export const releaseTeamCoach = () => guarded((w, m) => releaseCoach(w, m, budgets()));
export const changePosition = (playerId, position) => guarded((w, m) => setPosition(w, m, playerId, position));
// Rôle dans l'effectif (titulaire, remplaçant, réserve, ou "" = automatique) : à tout moment, même fenêtre fermée.
export function changeSquadRole(playerId, role) {
  const world = liveWorld();
  const error = setSquadRole(world, state.career.userTeamId, playerId, role)?.error ?? null;
  snapshotWorld(state.career);
  return error;
}
// Prêt d'un joueur de la réserve jusqu'à la fin de la saison (fenêtre ouverte).
export const loanPlayer = (playerId, hostId) => guarded((w, m) => loanOut(w, m, playerId, hostId, budgets()));
export const hireStaffCoach = (coachId) => guarded((w, m) => hireCoach(w, m, coachId, budgets()));
// Fin de contrat de ses propres joueurs : prolonger (durée, salaire, poste) ou laisser partir.
export const renewContract = (playerId, terms) =>
  guarded((w, m) => {
    const person = w.players[playerId] ?? null;
    const res = offerRenewal(w, m, playerId, terms);
    if ("error" in res || res.status !== "signed") noteTalksFailure(person, "renewal", res, terms);
    if ("error" in res) return res;
    if (res.status === "signed") {
      recordSignedDeal(w, m, playerId, "renewal", { fromName: null, fee: 0 });
      return { error: "Contract extended." };
    }
    if (res.status === "refusesBench") return { error: "He is one of your 3 best players: he refuses the bench clause. Offer a contract without it." };
    if (res.status === "countered") return { error: `Not enough: asks for ${res.demand}K per season to stay.` };
    if (res.status === "tooLow") return { error: "Far from what he expects. Raise your offer (or change the terms)." };
    return { error: "He felt undervalued and left as a free agent." };
  });
// Pré-contrats (domain/market/preContracts.js) : ouverts dès que des équipes sont éliminées de la course aux Worlds.
export function updatePreContracts(outIds, round) {
  if (!outIds) return;
  openPreContracts(state.career, outIds);
  if (round === "lcq" || round === "worlds") runAiPreContracts(liveWorld(), state.career, round);
}
/** Pré-contrat ou prolongation anticipée : message à afficher ; la réponse détaillée se lit avec takeLastTalks. */
export function proposePreContract(playerId, terms) {
  const p = state.players[playerId];
  const own = p?.teamId === state.career.userTeamId;
  const res = offerPreContract(liveWorld(), state.career, playerId, terms);
  if ("error" in res || res.status !== "signed") noteTalksFailure(p, own ? "renewal" : "transfer", res, terms);
  snapshotWorld(state.career);
  if ("error" in res) return res.error;
  if (res.status === "signed") return own ? "Contract extended." : "Pre-contract signed: he joins you after the Worlds.";
  if (res.status === "refusesBench") return "He would be a starter in your team: he refuses the bench clause. Offer a contract without it.";
  if (res.status === "countered") return `Not enough: asks for ${res.demand}K per season.`;
  if (res.status === "tooLow") return "Far from what he expects. Raise your offer (or change the terms).";
  return "Offer too low: he will not talk again before the next transfer window.";
}
// Vie de l'équipe (domain/clubs/teamLife.js) : entraînement, capitaine, discussions. À tout moment.
const ownPlayer = (id) => (state.teams.find((t) => t.id === state.career.userTeamId)?.playerIds.includes(id) ? state.players[id] : null);
export function changeTraining(playerId, change) {
  const p = ownPlayer(playerId);
  return p ? setTraining(p, change)?.error ?? null : "Only your own players can be trained.";
}
export function chooseCaptain(playerId) {
  if (playerId && !ownPlayer(playerId)) return "Only your own players can be captain.";
  teamLifeOf(state.career).captainId = playerId || null;
  return null;
}
/** Discussion : { error } ou { result, delta }. */
export function talkToPlayer(playerId, kind) {
  const p = ownPlayer(playerId);
  return p ? talkTo(state.career, p, kind) : { error: "This player is not in your team." };
}
// Recruteurs, joueurs suivis, essais et dernier jour du mercato (domain/market/scouting.js, deadline.js).
const anyone = (id) => state.players[id] ?? state.career.prospects?.find((p) => p.id === id) ?? null;
export function watchPlayer(id) {
  const p = anyone(id) ?? state.career.watchlist?.find((w) => w.id === id);
  if (p) toggleWatch(state.career, p);
  return null;
}
export const observePlayer = (id) => {
  const p = anyone(id);
  return p ? scoutPlayer(state.career, p)?.error ?? null : "Unknown player.";
};
/** Essai d'un joueur libre : { error } ou { note, trait }. */
export function trialPlayer(id) {
  if (!windowIsOpen()) return { error: "The transfer window is closed." };
  const p = anyone(id);
  return p ? tryOut(state.career, p, { org: isOrg(state.teams.find((t) => t.id === state.career.userTeamId)) }) : { error: "Unknown player." };
}
export const nextDeadlineHour = () => guarded((w, m) => void advanceDeadline(w, m, budgets()));
export const letGo = (playerId) => guarded((w, m) => letContractExpire(w, m, playerId));

// ---------- Académie et primes de performance (sim/academy.js, sim/bonuses.js) ----------

// Une action qui renvoie { error } ; les rosters sont resauvegardés ensuite. Renvoie le message d'erreur, ou null.
const clubAction = (action) => {
  const res = action();
  snapshotWorld(state.career);
  return res?.error ?? null;
};
// region : région où l'académie recrute (absente : celle de l'équipe).
export const createAcademy = (region) => clubAction(() => foundAcademy(region));
// Passage pro de l'équipe My Team (domain/clubs/myTeam.js).
export const turnProAction = () => clubAction(() => turnPro());
// Recruter ou promouvoir change l'effectif : seulement pendant une fenêtre de transferts. Libérer un jeune, tout le temps.
// Offre pour un jeune (prospect de moins de 13 ans ou jeune de 13 ans et plus) : contrat d'attente de `salary` par saison.
export const bidAcademyPlayer = (id, salary) => (windowIsOpen() ? clubAction(() => bidForYoung(id, salary)) : "The transfer window is closed.");
export const releaseAcademyPlayer = (id) => clubAction(() => releaseFromAcademy(id));
export const hireAcademyCoachAction = (id) => (windowIsOpen() ? clubAction(() => hireAcademyCoach(id)) : "The transfer window is closed.");
export const releaseAcademyCoachAction = () => clubAction(() => releaseAcademyCoach());
// Promotion d'urgence : seulement pendant la saison (hors fenêtre), pour un titulaire blessé (verrou dans sim/academyShared.js).
export const callUpAcademyPlayer = (id) =>
  windowIsOpen() ? "During a transfer window, promote or sign a player instead." : clubAction(() => callUpFromAcademy(id));
export const sendBackAcademyPlayer = (id) => clubAction(() => sendBackToAcademy(id));
// Titulaires / banc au circuit académique, à tout moment : value = "id|rôle" (rôle vide = automatique).
export const setAcademyRoleAction = (value) => {
  const [id, role] = value.split("|");
  return clubAction(() => setAcademyRole(id, role ?? ""));
};
export const resetAcademyRolesAction = () => clubAction(() => resetAcademyRoles());
export function promoteAcademyPlayer(id) {
  if (!windowIsOpen()) return "The transfer window is closed.";
  return clubAction(() => {
    const res = promoteFromAcademy(id);
    // Roster complet : plus besoin des recrues proposées par la fenêtre (elles bloqueraient la saison).
    const team = state.teams.find((t) => t.id === state.career.userTeamId);
    if (!res.error && state.career.market && team.playerIds.length >= ROSTER.starters) state.career.market.candidates = [];
    return res;
  });
}
// Jeune pro d'un autre club envoyé dans l'académie (une tentative par fenêtre, il peut refuser).
export const signYoungProAction = (id) => (windowIsOpen() ? clubAction(() => signYoungPro(id)) : "The transfer window is closed.");
/**
 * Contre-proposition à un jeune qui vient de signer dans une académie IA (Gauthier 04/12/2026) : value = "id|montant".
 * Renvoie { signed } (true : il rejoint votre académie) ou { error }.
 */
export function counterYoungAction(/** @type {string} */ value) {
  if (!windowIsOpen()) return { error: "The transfer window is closed." };
  const [id, amount] = value.split("|");
  const res = counterOfferYoung(id, Number(amount));
  snapshotWorld(state.career);
  return res;
}
// Déménager l'académie (une fois par saison, pendant une fenêtre) : région d'arrivée.
export const moveAcademyAction = (region) => (windowIsOpen() ? clubAction(() => moveAcademy(region)) : "The transfer window is closed.");
// Jeune à 75 d'OVR : value = "id|sell|club" (vente) ou "id|loan|club" (prêt), pendant une fenêtre.
export function academyExitAction(value) {
  if (!windowIsOpen()) return "The transfer window is closed.";
  const [id, kind, teamId] = value.split("|");
  return clubAction(() => (kind === "loan" ? loanGraduate(id, teamId) : kind === "sell" ? sellGraduate(id, teamId) : { error: "Unknown action." }));
}
export const payPerformanceBonus = (id) => clubAction(() => payBonus(id));
export const declinePerformanceBonus = (id) => clubAction(() => declineBonus(id));

// ---------- Palmarès : Worlds et Majors gagnés ----------

/** Titres gagnés par joueur (et coach) : career.titles[id] = { worlds, majors }. */
export const titlesOf = (id) => state.career?.titles?.[id] ?? { worlds: 0, majors: 0 };

// Crédite un titre aux membres récompensés du vainqueur : 3 titulaires, 1 remplaçant et le coach
// (ni la réserve ni un joueur prêté, sim/lineup.js rewardedIds).
function creditTitle(teamId, kind) {
  const team = state.teams.find((t) => t.id === teamId);
  if (!team) return;
  const titles = (state.career.titles ??= {});
  for (const id of rewardedIds(team, state.players)) {
    titles[id] ??= { worlds: 0, majors: 0 };
    titles[id][kind]++;
  }
}

// Majors joués et pas encore crédités (marqués titleCounted), au fil de la saison ou à la fin.
function creditMajors(splits) {
  for (const major of (splits ?? []).map((s) => s.major).filter((m) => m?.ranking?.length && !m.titleCounted)) {
    creditTitle(major.ranking[0], "majors");
    major.titleCounted = true;
    // Nom du vainqueur au moment du titre, pour le classement des orgs (data/honours.js).
    major.winnerName = state.teams.find((t) => t.id === major.ranking[0])?.name;
  }
}

/**
 * Effectif champion du monde, lu juste après les Worlds : nom de l'équipe au moment du titre,
 * titulaires (les 3 qui ont joué le plus de manches aux Worlds), remplaçants entrés en jeu,
 * remplaçants restés sur le banc, coach. Le coach peut figurer chez les titulaires ou les entrés s'il a joué.
 * Sans instantané d'avant-Worlds (ancienne sauvegarde), titulaires = composition du moment, personne d'entré.
 */
function squadAtWorlds(teamId) {
  const team = state.teams.find((t) => t.id === teamId);
  if (!team) return null;
  const before = state.career.currentRun?.preWorldsStats;
  const played = before ? worldsStats(state.seasonStats ?? {}, before) : null;
  const games = (id) => played?.[id]?.games ?? 0;
  const members = [...team.playerIds, ...(team.coachId ? [team.coachId] : [])];
  const starters = played
    ? members.filter((id) => games(id) > 0).sort((a, b) => games(b) - games(a)).slice(0, 3)
    : lineupIds(team, state.players);
  const subbedIn = members.filter((id) => !starters.includes(id) && games(id) > 0);
  // Banc : le remplaçant de l'effectif s'il n'est pas entré (la réserve n'est pas sur la feuille de match).
  const bench = squadOf(team, state.players).bench.filter((id) => !starters.includes(id) && !subbedIn.includes(id));
  return { name: team.name, starters, subbedIn, bench, coach: team.coachId ?? null };
}

// ---------- Trophées individuels (docs/design.md, section 1) ----------

/** Trophées individuels gagnés : career.awards[id] = { seasonMvp: 2, bestStriker: 1, ... }. */
export const awardsOf = (id) => state.career?.awards?.[id] ?? {};

/** Nombre total de trophées individuels d'un joueur. */
export const awardCount = (id) => Object.values(awardsOf(id)).reduce((n, v) => n + v, 0);

// Trophées de la saison : candidats = joueurs des équipes qualifiées pour les Worlds.
function seasonAwards(result) {
  const field = new Set(result.worlds?.field ?? []);
  const candidates = state.teams
    .filter((t) => field.has(t.id))
    .flatMap((t) => t.playerIds.map((id) => ({ id, teamId: t.id, proYears: state.players[id]?.proYears })));
  const before = state.career.currentRun?.preWorldsStats;
  return computeAwards({
    candidates,
    seasonStats: state.seasonStats ?? {},
    worldsStats: before ? worldsStats(state.seasonStats ?? {}, before) : null,
    championId: result.worlds.ranking[0],
  });
}

function creditAwards(awards) {
  const all = (state.career.awards ??= {});
  for (const a of awards) {
    all[a.playerId] ??= {};
    all[a.playerId][a.kind] = (all[a.playerId][a.kind] ?? 0) + 1;
  }
}

// ---------- Cash prizes et sponsoring (docs/design.md, section 4) ----------

/** Cash prize ($K) d'une place (0 = 1re) dans un Open, un Major ou les Worlds. */
export function eventPrize(kind, place, region) {
  const base = EVENT_PRIZES[kind]?.[place] ?? 0;
  return kind === "open" ? base * (OPEN_PRIZE_FACTOR[region] ?? 0) : base;
}

// Recette de l'utilisateur déjà versée au budget : notée dans les comptes de la saison (clubs/clubOffice.js).
const noteLedger = (line, amount) => {
  const { ledger } = officeOf(state.career);
  ledger[line] = (ledger[line] ?? 0) + amount;
};

// Verse les cash prizes d'un événement terminé (une fois, marqué prizePaid).
// Org : elle garde ORG_PRIZE_SHARE, le reste est partagé entre les membres récompensés (3 titulaires, remplaçant, coach ;
// ni réserve ni joueur prêté). Sans org : tout pour eux.
function payEvent(event, kind) {
  if (!event?.ranking?.length || event.prizePaid) return;
  event.ranking.forEach((teamId, place) => {
    const team = state.teams.find((t) => t.id === teamId);
    const prize = eventPrize(kind, place, event.region ?? team?.region);
    if (!team || prize <= 0) return;
    // Équipe My Team en ranked : elle garde ses cash prizes pour passer pro (domain/clubs/myTeam.js).
    const orgShare = isRankedTeam(team.id) ? prize * MY_TEAM_PRO.prizeShare : isOrg(team) ? prize * ORG_PRIZE_SHARE : 0;
    state.career.budgets[team.id] = (state.career.budgets[team.id] ?? 0) + orgShare;
    if (team.id === state.career.userTeamId) noteLedger("prizes", orgShare);
    const members = rewardedIds(team, state.players);
    for (const id of members) {
      state.players[id].careerEarnings = (state.players[id].careerEarnings ?? 0) + (prize - orgShare) / members.length;
    }
  });
  event.prizePaid = true;
}

// Tous les événements terminés et pas encore payés : au fil de la saison, puis en fin de saison.
function payPrizes(run) {
  for (const split of run?.splits ?? []) {
    (split.opens ?? []).forEach((open) => payEvent(open, "open"));
    payEvent(split.major, "major");
  }
  payEvent(run?.worlds, "worlds");
}

// Les sponsors suivent les résultats : prime de fin de saison selon les Worlds et les Majors.
function payResultsSponsoring(result) {
  const bonus = {};
  const add = (id, amount) => (bonus[id] = (bonus[id] ?? 0) + amount);
  (result.worlds?.ranking ?? []).forEach((id, i) => add(id, RESULTS_SPONSORING.worlds.find((r) => i + 1 <= r.maxPlace)?.bonus ?? 0));
  for (const major of (result.splits ?? []).map((s) => s.major).filter(Boolean)) {
    for (const id of major.field ?? []) add(id, RESULTS_SPONSORING.majorPlayed);
    if (major.ranking?.[0]) add(major.ranking[0], RESULTS_SPONSORING.majorWon);
  }
  for (const [id, amount] of Object.entries(bonus)) {
    if (!isOrg(state.teams.find((t) => t.id === id))) continue;
    state.career.budgets[id] += amount;
    if (id === state.career.userTeamId) noteLedger("results", amount);
  }
}

// ---------- Note de saison : Major ou Worlds manqués ----------

// Baisse la note de saison des joueurs des équipes absentes de l'événement (une fois par événement).
// La note est score / games : retirer drop × games la fait baisser de drop tout de suite.
function penalizeMissed(event, drop) {
  if (!event?.field?.length || event.notePenalized) return;
  const field = new Set(event.field);
  for (const team of state.teams.filter((t) => !field.has(t.id))) {
    for (const id of team.playerIds) {
      const s = state.seasonStats?.[id];
      if (s?.games) s.score = Math.max(0, s.score - drop * s.games);
    }
  }
  event.notePenalized = true;
}
const penalizeMissedMajors = (splits) => (splits ?? []).forEach((s) => penalizeMissed(s.major, MISSED_EVENT_NOTE.major));

// ---------- Progression continue (docs/design.md, section 1) ----------

/**
 * Après chaque Open et chaque Major : tous les joueurs sous contrat gagnent une petite part de leur
 * progression annuelle, selon leur âge, leur potentiel, leur note depuis le début de saison et leur coach.
 * La part appliquée est retenue dans career.seasonGrowth et déduite à l'intersaison.
 */
export function progressDuringSeason(stepKind) {
  const run = state.career.currentRun?.run;
  payPrizes(run);
  detectFeats(run, state.career.season); // exploits de l'équipe de l'utilisateur : primes proposées
  // Stats juste avant les Worlds, pour isoler celles des Worlds (MVP des Worlds, sim/awards.js).
  if (stepKind === "lcq" && state.career.currentRun) state.career.currentRun.preWorldsStats = structuredClone(state.seasonStats ?? {});
  if (stepKind === "worlds") penalizeMissed(run?.worlds, MISSED_EVENT_NOTE.worlds);
  if (stepKind !== "open" && stepKind !== "major") return;
  // Un Major gagné compte tout de suite dans le palmarès ; les équipes non qualifiées voient leur note baisser.
  if (stepKind === "major") {
    creditMajors(run?.splits);
    penalizeMissedMajors(run?.splits);
  }
  const share = IN_SEASON_GROWTH.perEvent;
  for (const team of state.teams) {
    const coaching = team.coachId ? coachingOf(state.players[team.coachId]) : null;
    for (const id of team.playerIds) {
      const note = seasonNote(state.seasonStats?.[id], IN_SEASON_GROWTH.minGames);
      progressPlayer(state.players[id], { note, worldsPlace: null, coaching, share, inSeason: true }, Math.random);
    }
    team.rating = teamRating(team, state.players);
  }
  state.career.seasonGrowth = (state.career.seasonGrowth ?? 0) + share;
  snapshotWorld(state.career);
}

// Applique au career les effets d'une saison : budgets, prix, apparitions, MVP, historique, intersaison.
/**
 * Bilan des régions (season/regionReview.js) sur les dernières saisons jouées : enregistre la nouvelle répartition
 * dans career.regionSlots (lue par la saison suivante) et renvoie le bilan, gardé dans l'historique.
 */
function runRegionReview(career) {
  const regions = [...new Set(state.teams.map((t) => t.region))];
  const current = career.regionSlots ?? { major: resolveSlots(regions), worlds: resolveWorldsQuota(regions) };
  const review = computeRegionReview({
    teams: state.teams.map((t) => ({ ...t, rating: teamRating(t, state.players) })),
    history: career.history.filter((h) => h.splits).slice(-REGION_REVIEW.every),
    revenueOf: clubRevenue,
    current,
  });
  career.regionSlots = review.after;
  return review;
}

/** L'org de l'utilisateur se retire : l'académie ferme, ses jeunes redeviennent des prospects libres, son coach un coach libre. */
function closeUserAcademy(career, world) {
  if (!career.academy) return;
  world.prospects.push(...career.academy.players.map(asFreeProspect));
  freeAcademyCoach(world, career.academy);
  career.academy = null;
}

/** Intersaison du bureau : offres de sponsor, licenciement éventuel, offres d'autres clubs au manager. */
function renewOfficeOffers(career) {
  const team = state.teams.find((t) => t.id === career.userTeamId);
  delete career.fired;
  if (!isOrg(team)) {
    career.jobOffers = [];
    return;
  }
  if (!officeOf(career).sponsor) drawSponsorOffers(career, team);
  const fired = boardFires(career, team);
  if (fired) career.fired = { teamId: team.id, season: career.season - 1 };
  career.jobOffers = drawJobOffers(career, liveWorld(), managerReputation().total, { fired });
}

/** Accepte le poste d'un autre club : la fenêtre d'après-Worlds se rouvre pour lui. */
export function acceptJob(teamId) {
  if (!windowIsOpen() || state.career.market.window !== "postWorlds") return "You can only change clubs during the post-Worlds window.";
  const career = state.career;
  const world = liveWorld();
  if (career.jobOffers?.includes(teamId)) settleDues(career, false); // l'ancien club solde ses transferts
  const error = takeJob(career, world, teamId)?.error ?? null;
  if (error) return error;
  const { aiTransfers, losses } = career.market;
  career.market = openTransferWindow(world, { window: "postWorlds", season: career.season, userTeamId: teamId, budgets: career.budgets, worldsField: [] });
  Object.assign(career.market, { aiTransfers, losses, phase: 2 });
  keepLists(world);
  const team = state.teams.find((t) => t.id === teamId);
  officeOf(career).seasonStart = Math.round(career.budgets[teamId] ?? 0);
  drawSponsorOffers(career, team);
  snapshotWorld(career);
  return null;
}
export const declineJobs = () => {
  if (state.career.fired) return "You no longer have a club: choose a new one.";
  state.career.jobOffers = [];
  return null;
};
/** Actions du bureau : installations, staff, sponsor, stage. */
const OFFICE_ACTIONS = { facility: upgradeFacility, staff: toggleStaff, sponsor: signSponsor, bootcamp: bookBootcamp };
export const officeAction = (kind, id) => (isOrg(state.teams.find((t) => t.id === state.career.userTeamId))
  ? OFFICE_ACTIONS[kind]?.(state.career, id)?.error ?? null
  : "A team without an org has no office.");

export function applySeason(result) {
  const career = state.career;
  // Circuit académique : les jeunes appelés rentrent, les événements pas encore joués (saison simulée d'un coup) se jouent.
  const academyCircuit = finishAcademySeason();

  const userTeam = state.teams.find((t) => t.id === career.userTeamId);
  const userMoney = { structure: clubRevenue(userTeam), salaries: -salaryCost(userTeam), academy: -academyCost() }; // comptes de la saison
  // Budgets : revenus de structure (événements financiers compris) moins salaires, cash prizes pas encore versés,
  // prime des sponsors. Une org en pause revient ensuite, en petit poucet.
  for (const t of state.teams) {
    career.budgets[t.id] += clubRevenue(t) - salaryCost(t);
  }
  career.budgets[career.userTeamId] -= academyCost(); // fonctionnement, salaires des jeunes et du coach d'académie
  // Objectifs de saison de toutes les équipes, mesurés avant que les rosters ne bougent (sim/objectives.js).
  const objectives = evaluateGoals(seasonGoals(career, state.teams, state.players), result, state.teams);
  payPrizes(result);
  payResultsSponsoring(result);
  closeOfficeSeason(career, userTeam, state.players, { goalMet: objectives.met[career.userTeamId] });
  // Un club trop riche remet l'excédent en jeu (clubs/dynasty.js) ; celui de l'utilisateur est affiché dans le bilan de saison.
  let userReinvested = 0;
  for (const t of state.teams.filter(isOrg)) {
    const amount = reinvested(career.budgets[t.id]);
    career.budgets[t.id] -= amount;
    if (t.id === career.userTeamId) userReinvested = amount;
  }
  settleDues(career, Boolean(result.worlds?.field?.includes(career.userTeamId))); // transferts payés en deux fois, primes promises
  closeAccounts(career, { ...userMoney, reinvested: -userReinvested });
  // Org vendue et retirée de l'esport : un Major ou les Worlds gagnés sans org la font revenir (cash prizes déjà versés).
  const ceoReturns = returnWithdrawnOrgs(liveWorld(), career.budgets, { result, withdrawn: (career.withdrawnOrgs ??= {}), userTeamId: career.userTeamId });
  // L'org de l'utilisateur revient : son équipe n'est plus amateur.
  if (ceoReturns.some((e) => e.teamId === career.userTeamId)) leaveAmateur(state.teams.find((t) => t.id === career.userTeamId));

  // Notes : baisse pour les Majors et les Worlds manqués, si elle n'a pas déjà été appliquée pendant la saison.
  penalizeMissedMajors(result.splits);
  penalizeMissed(result.worlds, MISSED_EVENT_NOTE.worlds);

  // Palmarès : Worlds gagnés (vainqueur de la finale) et Majors pas encore crédités pendant la saison.
  creditTitle(result.worlds.ranking[0], "worlds");
  const champions = state.teams.find((t) => t.id === result.worlds.ranking[0]);
  const legends = champions?.id === career.userTeamId
    ? newLegends(champions, state.players, { worldTitles: (p) => realWorldTitles(p.name) + titlesOf(p.id).worlds, ovr: ovrOf })
    : [];
  creditMajors(result.splits);
  detectFeats(result, career.season); // exploits pas encore vus pendant la saison (simulation d'un coup)
  // Effectif sacré (avant l'intersaison), pour l'historique des champions du monde affiché en jeu.
  const championRoster = [...(state.teams.find((t) => t.id === result.worlds.ranking[0])?.playerIds ?? [])];
  const championSquad = squadAtWorlds(result.worlds.ranking[0]);
  // Réputation du manager : une saison de plus pour ses joueurs, meilleur OVR de ceux passés chez lui (domain/clubs/reputation.js).
  recordManagedPlayers(career, liveWorld());

  // Trophées individuels (MVP, meilleur attaquant...) : avant l'intersaison, rosters des Worlds intacts.
  const awards = seasonAwards(result);
  creditAwards(awards);
  // Retour des orgs en pause, une fois la saison sans org soldée (cash prizes, titres, trophées) :
  // elles rachètent leur trio ou un autre roster sans org (sim/clubEvents.js).
  const comebacks = [...ceoReturns, ...resumePausedClubs(liveWorld(), career.budgets, career.season, career.userTeamId)];

  // Intersaison : progression, potentiel, retraites, régens. Les rosters peuvent changer.
  // Les prêts se terminent d'abord : chaque joueur rentre dans la réserve de son club (contrat, retraite gérés chez lui).
  const world = liveWorld();
  // Adaptation : événements pas encore comptés (saison simulée d'un coup), plus le pas de l'intersaison.
  // Avant la fin des prêts : un prêté s'est adapté à la région de son club d'accueil.
  const missedEvents = Math.max(0, ADAPTATION.eventsPerSeason - (career.adaptationEvents ?? 0));
  advanceAdaptation(state.teams, state.players, missedEvents * ADAPTATION.gainPerEvent + ADAPTATION.gainPerOffseason);
  career.adaptationEvents = 0;
  const loansEnded = returnAllLoans(world);
  const offseason = runOffseason(world, {
    season: career.season,
    seasonStats: state.seasonStats,
    worldsRanking: result.worlds.ranking,
    protectedTeamIds: [career.userTeamId],
    inSeasonShare: career.seasonGrowth ?? 0,
    budgets: career.budgets,
  });
  career.seasonGrowth = 0;
  // Pré-contrats signés pendant la saison : les joueurs changent de club maintenant, sans indemnité.
  const preMoves = applyPreContracts(world, career);
  // Rare : une org est vendue et ses nouveaux propriétaires quittent l'esport (l'utilisateur perd son argent et son académie).
  // Tiré avant les académies : celle d'une org IA retirée ferme dans aiAcademiesOffseason.
  const orgSales = rollOrgSales(world, career.budgets, { season: career.season, userTeamId: career.userTeamId, withdrawn: (career.withdrawnOrgs ??= {}) });
  if (orgSales.some((e) => e.teamId === career.userTeamId)) {
    closeUserAcademy(career, world);
    // Son équipe repasse en amateur : remplaçant et réserve libres, liés au roster (domain/clubs/myTeam.js).
    goAmateur(world, state.teams.find((t) => t.id === career.userTeamId), career.season + 1);
  }
  keepLists(world);
  // Début de la saison suivante : les équipes IA sans coach en recrutent un si elles en ont les moyens.
  const skip = { season: career.season + 1, skipTeamIds: [career.userTeamId] };
  const coachesHired = [...upgradeCoaches(world, career.budgets, skip), ...hireMissingCoaches(world, career.budgets, skip)];
  // Événements financiers des clubs (sponsors, slot de ligue, banqueroute...), affichés à la fenêtre d'après-Worlds.
  const clubEvents = [...comebacks, ...rollClubEvents(world, career.budgets, { season: career.season, userTeamId: career.userTeamId })];
  clubEvents.push(...orgSales);
  // Arrivée éventuelle d'une nouvelle structure (Solary, BIG, BLG...), qui reprend une équipe sans org.
  clubEvents.push(...rollNewOrgs(world, career.budgets, { season: career.season, userTeamId: career.userTeamId, arrived: (career.newOrgs ??= {}), formerTeams: (state.formerTeams ??= []) }));
  // Académies (utilisateur et IA) : entraînement, départs à 19 ans, fondations et recrutement des orgs IA.
  // Après les événements des clubs : une org qui se retire ou fait faillite ferme son académie dès cette intersaison.
  const { left: academyLeft, ai: aiAcademies } = academyOffseason(world, clubRevenue);
  keepLists(world);

  career.history.push({
    season: career.season,
    userTeamId: career.userTeamId, // club dirigé cette saison (réputation du manager)
    champion: result.worlds.ranking[0],
    championRoster,
    championSquad,
    slots: result.slots,
    splits: result.splits,
    totals: result.totals,
    majorPoints: result.majorPoints,
    worlds: result.worlds,
    players: state.seasonStats,
    mvp: awards.find((a) => a.kind === "seasonMvp")?.playerId ?? null,
    awards,
    offseason: { ...offseason, coachesHired, academyLeft, aiAcademies, loansEnded },
    academyCircuit,
    clubEvents,
    objectives,
    reinvested: userReinvested,
    legends,
  });
  wearChampions(world, career.history, career.userTeamId);
  retireShirts(career, offseason.retired);
  checkSeasonEnd(career, { team: userTeam, legends: legends.length });
  // Bilan des régions toutes les 5 saisons : slots de Major et quota Worlds redistribués dès la saison suivante.
  if (isReviewSeason(career.season)) career.history.at(-1).regionReview = runRegionReview(career);
  // Sauvegarde légère : seule la saison qui vient de se jouer garde le détail des matchs (data/historyArchive.js).
  archiveOldSeasons(career.history);
  // Niveau de chaque joueur à la fin de la saison : courbe d'évolution de sa fiche.
  for (const p of Object.values(state.players)) if (p.role !== "coach") p.track = [...(p.track ?? []), [career.season, Math.round(ovrOf(p))]].slice(-15);
  career.season++;
  expireClubEffects(career.season);
  expireBonuses(career.season);
  // Fenêtre d'après-Worlds : offres pour les joueurs de l'utilisateur, recrues s'il manque du monde.
  openWindow("postWorlds");
  renewOfficeOffers(career);
  openOffCircuit(career, result.worlds.ranking);
  seasonNews(career, { team: state.teams.find((t) => t.id === career.userTeamId), goalMet: objectives.met[career.userTeamId] });
  career.market.aiTransfers.unshift(...preMoves.map((m) => ({ ...m, phase: 1 })));
  snapshotWorld(career);
  // Une nouvelle saison ne se simule qu'après avoir été regardée.
  career.seenSeason = false;
}
