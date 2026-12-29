// Fenêtres de transferts : ouverture, trois phases, fermeture, début de carrière (docs/design.md, section 7).
import { state } from "./state.js";
import { isOrg, ovrOf } from "../domain/players/players.js";
import { amateurDepartures } from "../domain/clubs/myTeam.js";
import { fillTrainees } from "../domain/academy/coachTraining.js";
import { drawYouthOffer } from "../domain/academy/youthOffers.js";
import { foundAiAcademies } from "../domain/academy/aiAcademies.js";
import { contestPepites } from "../domain/academy/pepiteContest.js";
import { snapshotWorld } from "../infra/persistence/careerStore.js";
import { runAiLoans } from "../domain/market/loans.js";
import { marketIsBlocking, openTransferWindow } from "../domain/market/transfers.js";
import { hireMissingCoaches } from "../domain/clubs/coaches.js";
import { runAiMarket, runAiReactions, runDebtSales, staleRosters } from "../domain/market/aiMarket.js";
import { lastGoalResults, refreshGoals } from "../domain/clubs/objectives.js";
import { listAiPlayers, updateMorale } from "../domain/players/morale.js";
import { drawSponsorOffers, openOffice } from "../domain/clubs/clubOffice.js";
import { drawRumours } from "../domain/market/scouting.js";
import { clubRevenue, initClubs } from "../domain/clubs/clubs.js";
import { academyPrices, eachAcademy, endAcademyCallUps, resolveAgedOut, resolveGraduates } from "../domain/academy/academy.js";
import { outbidsFromReactions, recordOutbid } from "../domain/market/outbids.js";
import { drawCupSponsor } from "../domain/competition/season/cupMoney.js";
import { ensureMajorCities } from "../domain/regions/majorCities.js";
import { ensureEwcVenues } from "../domain/regions/ewcCities.js";
import { keepLists, liveWorld } from "./world.js";

// Mercato en 3 phases (docs/design.md, section 7) : 1. les IA recrutent ; 2. l'utilisateur recrute ;
// 3. les IA réagissent à ses achats et comblent leurs départs (finishUserWindow).
// Ouvre une fenêtre pour l'équipe de l'utilisateur et la range dans career.market (phases 1 et 2).
export function openWindow(window, worldsField = []) {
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
  drawYouthOffer(); // un club riche peut vouloir un jeune de l'académie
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
  // L'écran fait d'abord décider l'utilisateur (ui/academy/youngExitModal.js) ; ce qui suit ne sert que sans interface.
  // Jeunes à 75 d'OVR encore à l'académie : vendus au club le plus intéressé, sinon promus (Gauthier 03/12/2026).
  market.academyExits = eachAcademy(() => resolveGraduates()).flat();
  market.academyAgedLeft = eachAcademy(resolveAgedOut).flat(); // âge limite, ni signé ni laissé partir : il quitte l'académie
  const world = liveWorld();
  for (const c of world.coachPool ?? []) delete /** @type {any} */ (c).reservedFor; // la priorité du club formateur s'arrête avec son mercato
  // Pépites de ranked encore libres : une académie IA ou une équipe amateur IA de leur région les signe (Gauthier 04/12/2026).
  const pepites = contestPepites(world, (career.aiAcademies ??= {}), { season: career.season, userTeamId: career.userTeamId });
  market.aiTransfers = [...(market.aiTransfers ?? []), ...pepites.map((m) => ({ ...m, phase: /** @type {const} */ (3) }))];
  const reactions = runAiReactions(world, career.budgets, {
    window: market.window,
    season: market.season,
    signedIds: (market.aiTransfers ?? []).filter((m) => m.kind === "player").map((m) => m.playerId),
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

// Début de carrière : les équipes IA sans coach en recrutent un, puis la fenêtre de pré-saison s'ouvre
// (l'utilisateur peut déjà recruter avant le premier match).
export function startCareer() {
  state.career.adaptationSince ??= state.career.season; // chacun démarre adapté à sa région d'origine (sim/adaptation.js)
  state.career.earnedPlaces = true; // places des régions : pas de bilan en plus pour une nouvelle carrière (app/seasonEnd.js)
  ensureMajorCities(state.career);
  ensureEwcVenues(state.career); // et les Worlds
  drawCupSponsor(state.career, state.career.season);
  initClubs(state.teams); // mentalités de recrutement calculées sur les rosters de départ
  const world = liveWorld();
  hireMissingCoaches(world, state.career.budgets, { season: state.career.season, skipTeamIds: [state.career.userTeamId] });
  fillTrainees(world);
  foundAiAcademies(world, (state.career.aiAcademies ??= {}), state.career.budgets, { season: state.career.season, userTeamId: state.career.userTeamId, revenueOf: clubRevenue, prices: academyPrices() });
  keepLists(world);
  const user = state.teams.find((t) => t.id === state.career.userTeamId);
  if (isOrg(user)) {
    openOffice(state.career, user).seasonStart = Math.round(state.career.budgets[user.id] ?? 0);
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
