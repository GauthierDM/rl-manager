// Fin de saison : comptes, intersaison, historique, bureau du club et changement de club.
import { state } from "./state.js";
import { isOrg, ovrOf } from "../domain/players/players.js";
import { newLegends } from "../domain/players/legends.js";
import { realWorldTitles, seasonYear } from "../domain/history/honours.js";
import { checkPromises, amateurGoalText } from "../domain/clubs/amateurTalks.js";
import { goAmateur, isRankedTeam, leaveAmateur, trackAmateurTeam } from "../domain/clubs/myTeam.js";
import { snapshotWorld } from "../infra/persistence/careerStore.js";
import { archiveOldSeasons } from "../infra/persistence/historyArchive.js";
import { MISSED_EVENT_NOTE } from "../domain/rules/playerRules.js";
import { runOffseason } from "../domain/market/offseason.js";
import { returnAllLoans } from "../domain/market/loans.js";
import { applyPreContracts, openTransferWindow, settleDues } from "../domain/market/transfers.js";
import { hireMissingCoaches, upgradeCoaches } from "../domain/clubs/coaches.js";
import { evaluateGoals, seasonGoals, teamGoal } from "../domain/clubs/objectives.js";
import {
  boardFires, ownsClub, bookBootcamp, closeAccounts, closeOfficeSeason, drawSponsorOffers, officeOf, openOffice, signSponsor, toggleStaff, upgradeFacility,
} from "../domain/clubs/clubOffice.js";
import { restoreOrgName } from "../domain/clubs/userOrg.js";
import { drawJobOffers, drawRestartOffers, restartOffers, takeJob } from "../domain/clubs/managerJobs.js";
import { localSponsor } from "../domain/clubs/proPath.js";
import { managerReputation, recordManagedLevels, recordManagedPlayers } from "../domain/clubs/reputation.js";
import { openOffCircuit } from "../domain/competition/offCircuit.js";
import { seasonNews, sendMessage } from "../domain/career/inbox.js";
import { checkSeasonEnd } from "../domain/career/challenges.js";
import { clubLegends } from "../domain/history/clubLegends.js";
import { clubRevenue, expireClubEffects } from "../domain/clubs/clubs.js";
import { reinvested, wearChampions } from "../domain/clubs/dynasty.js";
import { resumePausedClubs, returnWithdrawnOrgs, rollClubEvents, rollNewOrgs, rollOrgSales } from "../domain/economy/clubEvents.js";
import { computeRegionReview, isReviewSeason, regionIn } from "../domain/competition/season/regionReview.js";
import { ACADEMY, RICH_OUTPOST } from "../domain/rules/economy.js";
import { REGION_REVIEW } from "../domain/competition/season/config.js";
import { resolveSlots, resolveWorldsQuota } from "../domain/competition/season/slots.js";
import { drawCupSponsor } from "../domain/competition/season/cupMoney.js";
import { boostRegion } from "../domain/economy/regionBoost.js";
import { majorCitiesOffseason } from "../domain/regions/majorCities.js";
import { ewcVenueOffseason } from "../domain/regions/ewcCities.js";
import { worldsVenueOffseason } from "../domain/regions/worldsCities.js";
import { teamNationality } from "../domain/players/nationality.js";
import { computeAppeal } from "../domain/regions/attractiveness.js";
import { rollGoldenRetirement } from "../domain/regions/goldenRetirement.js";
import { goldenOffseason } from "../domain/regions/goldenAges.js";
import { runRichOutposts } from "../domain/academy/richOutposts.js";
import { academyRecordsOf, recordExit } from "../domain/academy/academyRecords.js";
import { weakRegions } from "../domain/academy/outpost.js";
import { allAcademiesCost, academyOffseason, finishAcademySeason, handOverAcademy, inAcademy, paySponsors, shutAcademy, sponsoringCost } from "../domain/academy/academy.js";
// Primes de performance retirées (Gauthier 08/12/2026) : expireBonuses efface encore celles des anciennes sauvegardes.
import { expireBonuses } from "../domain/economy/bonuses.js";
import { advanceAdaptation } from "../domain/players/adaptation.js";
import { ADAPTATION } from "../domain/players/languages.js";
import { closeLeague, repairLicences } from "./league.js";
import { keepLists, liveWorld, salaryCost } from "./world.js";
import { openWindow, windowIsOpen } from "./marketWindow.js";
import {
  creditAwards, creditMajors, creditTitle, payLeagueFee, payPrizes, payResultsSponsoring, penalizeMissed, penalizeMissedMajors, seasonAwards, squadAtWorlds, titlesOf,
} from "./seasonRewards.js";

/** Places de chaque région pour la prochaine saison : celles de la carrière, sinon le règlement. */
function regionSlotsOf(career) {
  const regions = [...new Set(state.teams.map((t) => t.region))];
  return career.regionSlots ?? { major: resolveSlots(regions), worlds: resolveWorldsQuota(regions) };
}

/** Région de chaque équipe, y compris celles dont une nouvelle structure a repris le roster. */
const teamRegions = () => Object.fromEntries([...state.formerTeams, ...state.teams].map((t) => [t.id, t.region]));

/**
 * Bilan des régions (season/regionReview.js) sur les dernières saisons jouées : enregistre la nouvelle répartition
 * dans career.regionSlots (lue par la saison suivante) et renvoie le bilan, gardé dans l'historique.
 */
function runRegionReview(career) {
  const review = computeRegionReview({
    history: career.history.filter((h) => h.splits).slice(-REGION_REVIEW.every),
    current: regionSlotsOf(career),
    regionOfTeam: teamRegions(),
  });
  career.regionSlots = review.after;
  return review;
}

/** L'org de l'utilisateur se retire : l'académie ferme, ses jeunes redeviennent des prospects libres, son coach un coach libre. */
function closeUserAcademy(career, world) {
  if (!career.academy) return;
  keepLists(world);
  inAcademy("outpost", shutAcademy);
  shutAcademy();
  Object.assign(world, { prospects: career.prospects, coachPool: career.coachPool });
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
  const writers = drawRestartOffers(career, liveWorld());
  if (writers.length) career.restart = { season: career.season, teamIds: writers };
}

/** Accepte le poste d'un autre club : la fenêtre d'après-Worlds se rouvre pour lui. */
export function acceptJob(teamId) {
  if (!windowIsOpen() || state.career.market.window !== "postWorlds") return "You can only change clubs during the post-Worlds window.";
  const career = state.career;
  const world = liveWorld();
  if (career.jobOffers?.includes(teamId) || restartOffers(career).includes(teamId)) settleDues(career, false); // l'ancien club solde ses transferts
  const error = takeJob(career, world, teamId)?.error ?? null;
  if (error) return error;
  const { aiTransfers, losses } = career.market;
  career.market = openTransferWindow(world, { window: "postWorlds", season: career.season, userTeamId: teamId, budgets: career.budgets, worldsField: [] });
  Object.assign(career.market, { aiTransfers, losses, phase: 2 });
  keepLists(world);
  const team = state.teams.find((t) => t.id === teamId);
  openOffice(career, team).seasonStart = Math.round(career.budgets[teamId] ?? 0);
  if (isOrg(team)) drawSponsorOffers(career, team);
  snapshotWorld(career);
  return null;
}

export const declineJobs = () => {
  if (state.career.fired) return "You no longer have a club: choose a new one.";
  state.career.jobOffers = [];
  return null;
};

/** Actions du bureau : installations, staff, sponsor, stage. */
const OFFICE_ACTIONS = { facility: upgradeFacility, staff: toggleStaff, sponsor: signSponsor, bootcamp: bookBootcamp, orgName: restoreOrgName };

export const officeAction = (kind, id) => (isOrg(state.teams.find((t) => t.id === state.career.userTeamId))
  ? OFFICE_ACTIONS[kind]?.(state.career, id)?.error ?? null
  : "A team without an org has no office.");

// Applique au career les effets d'une saison : budgets, prix, apparitions, MVP, historique, intersaison.
export function applySeason(result) {
  const career = state.career;
  career.slotSeeds = result.slotSeeds ?? null; // têtes de série des Majors de la saison suivante (season/regionSlots.js)
  // Circuit académique : les jeunes appelés rentrent, les événements pas encore joués (saison simulée d'un coup) se jouent.
  const academyCircuit = finishAcademySeason();

  const userTeam = state.teams.find((t) => t.id === career.userTeamId);
  const userMoney = { structure: clubRevenue(userTeam), salaries: -salaryCost(userTeam), academy: -allAcademiesCost() - sponsoringCost(), sponsor: localSponsor(career) }; // comptes de la saison
  // Budgets : revenus de structure (événements financiers compris) moins salaires, cash prizes pas encore versés,
  // prime des sponsors. Une org en pause revient ensuite, en petit poucet.
  for (const t of state.teams) {
    career.budgets[t.id] += clubRevenue(t) - salaryCost(t);
  }
  career.budgets[career.userTeamId] += userMoney.sponsor; // sponsor local d'une équipe semi-pro (domain/clubs/proPath.js)
  career.budgets[career.userTeamId] -= allAcademiesCost(); // fonctionnement, salaires des jeunes et du coach d'académie
  paySponsors(); // académies de petites équipes payées par un autre club
  // Objectifs de saison de toutes les équipes, mesurés avant que les rosters ne bougent (sim/objectives.js).
  const objectives = evaluateGoals(seasonGoals(career, state.teams, state.players), result, state.teams);
  // Équipe amateur : objectifs promis aux joueurs de ranked (domain/clubs/amateurTalks.js). Raté, le joueur quitte le roster.
  const promises = userTeam && isRankedTeam(userTeam.id) ? checkPromises(liveWorld(), userTeam, result, state.teams, career.season) : { kept: [], broken: [] };
  const promiseEvents = promises.broken.map((b) => ({ teamId: career.userTeamId, kind: "promiseBroken", params: { name: b.name, goal: amateurGoalText(b.goal), user: 1 } }));
  // Avis du conseil, pour le bilan de saison : confiance avant et après, objectif jugé.
  const trust = isOrg(userTeam) ? { from: officeOf(career).confidence, goal: teamGoal(userTeam, state.teams, state.players), met: objectives.met[userTeam.id] !== false } : null;
  payPrizes(result);
  payResultsSponsoring(result);
  const league = closeLeague(career, result, payLeagueFee); // cachets, puis licences gagnées en barrage
  closeOfficeSeason(career, userTeam, state.players, { goalMet: objectives.met[career.userTeamId] });
  // Un club trop riche remet l'excédent en jeu (clubs/dynasty.js) ; celui de l'utilisateur est affiché dans le bilan de saison.
  let userReinvested = 0;
  for (const t of state.teams.filter(isOrg)) {
    const amount = reinvested(career.budgets[t.id]);
    career.budgets[t.id] -= amount;
    if (t.id === career.userTeamId) userReinvested = amount;
  }
  // Un club IA encore trop riche doit ouvrir une antenne, qui aide les clubs d'une région à développer (academy/richOutposts.js).
  const { openings, closed, userHelp } = runRichOutposts({ world: liveWorld(), budgets: career.budgets, outposts: (career.richOutposts ??= {}), weakRegions: weakRegions(), userTeamId: career.userTeamId, season: career.season });
  for (const { id, p, kind } of closed) recordExit(academyRecordsOf(career), id, p, { season: career.season, kind, ovr: ovrOf(p) });
  settleDues(career, Boolean(result.worlds?.field?.includes(career.userTeamId))); // transferts payés en deux fois, primes promises
  closeAccounts(career, { ...userMoney, reinvested: -userReinvested, outposts: userHelp });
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
  // Effectif sacré (avant l'intersaison), pour l'historique des champions du monde affiché en jeu.
  const championRoster = [...(state.teams.find((t) => t.id === result.worlds.ranking[0])?.playerIds ?? [])];
  const championSquad = squadAtWorlds(result.worlds.ranking[0]);
  // Réputation du manager : une saison de plus pour ses joueurs, meilleur OVR de ceux passés chez lui (domain/clubs/reputation.js).
  recordManagedPlayers(career, liveWorld());
  trackAmateurTeam({ ended: true });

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
  clubEvents.push(...promiseEvents, ...orgSales);
  for (const o of openings) clubEvents.push({ teamId: o.teamId, kind: "richOutpost", params: { region: o.region, seasons: RICH_OUTPOST.seasons, cost: RICH_OUTPOST.foundingCost, n: o.helped, cash: o.share } });
  // Arrivée éventuelle d'une nouvelle structure (Solary, BIG, BLG...), qui reprend une équipe sans org.
  clubEvents.push(...rollNewOrgs(world, career.budgets, { season: career.season, userTeamId: career.userTeamId, arrived: (career.newOrgs ??= {}), formerTeams: (state.formerTeams ??= []) }));
  for (const [oldId, org] of Object.entries(career.newOrgs)) handOverAcademy(oldId, org.id); // académie d'une équipe reprise
  // Titre mondial : une petite région attire l'argent.
  const championId = result.worlds.ranking[0];
  const championRegion = regionIn(teamRegions(), championId);
  const boost = boostRegion(world, career, { championId, region: championRegion, places: regionSlotsOf(career).worlds[championRegion] ?? 0 });
  clubEvents.push(...boost);
  // Titre de l'utilisateur : il peut payer l'académie d'une autre équipe. L'annonce de l'élan le dit déjà.
  if (championId === career.userTeamId && isOrg(userTeam) && !boost.length) {
    clubEvents.push({ teamId: championId, kind: "academyFunding", params: { year: seasonYear(career.season + ACADEMY.funding.titleSeasons) } });
  }
  // Académies (utilisateur et IA) : entraînement, départs à 19 ans, fondations et recrutement des orgs IA.
  // Après les événements des clubs : une org qui se retire ou fait faillite ferme son académie dès cette intersaison.
  const { left: academyLeft, ai: aiAcademies, graduate } = academyOffseason(world, clubRevenue);
  for (const [list, kind] of /** @type {const} */ ([[aiAcademies.forced, "academyClosed"], [aiAcademies.reopened, "academyReopened"]])) for (const teamId of list) clubEvents.push({ teamId, kind });
  keepLists(world);

  career.history.push({
    season: career.season,
    userTeamId: career.userTeamId, // club dirigé cette saison (réputation du manager)
    champion: result.worlds.ranking[0],
    championRoster,
    championSquad,
    slots: result.slots,
    kickoff: result.kickoff ?? null,
    splits: result.splits,
    totals: result.totals,
    majorPoints: result.majorPoints,
    worlds: result.worlds,
    ewc: result.ewc ?? null,
    challengers: result.challengers ?? null,
    players: state.seasonStats,
    mvp: awards.find((a) => a.kind === "seasonMvp")?.playerId ?? null,
    awards,
    league,
    offseason: { ...offseason, coachesHired, academyLeft, aiAcademies, loansEnded },
    academyCircuit,
    clubEvents,
    objectives,
    reinvested: userReinvested,
    legends,
    ...(career.seasonRivals?.season === career.season ? { rivals: career.seasonRivals.by } : {}),
    ...(trust ? { board: { ...trust, to: officeOf(career).confidence, fired: boardFires(career, userTeam), owner: ownsClub(career) } } : {}),
  });
  delete career.seasonRivals;
  repairLicences(career); // clubs retirés ou repris pendant l'intersaison
  // Âges d'or par pays (regions/goldenAges.js) : déclics de la saison, génération qui grandit et signe, nouvelle vague.
  const regions = teamRegions();
  clubEvents.push(...drawCupSponsor(career, career.season + 1)); // Utopia Cup de la saison suivante
  clubEvents.push(...majorCitiesOffseason(career, result.splits, (id) => {
    const team = [...state.teams, ...state.formerTeams].find((t) => t.id === id);
    return team ? teamNationality(team, state.players) : null;
  }), ...worldsVenueOffseason(career), ...ewcVenueOffseason(career));
  clubEvents.push(...goldenOffseason(world, career, { championIds: championSquad ? [...championSquad.starters, ...championSquad.subbedIn] : championRoster, championRegions: career.history.map((h) => regionIn(regions, h.champion)) }));
  career.regionAppeal = computeAppeal(career.history, regions);
  clubEvents.push(...rollGoldenRetirement(world, career));
  keepLists(world);
  wearChampions(world, career.history, career.userTeamId);
  // Nouvelles légendes du club, une fois la saison rangée : une carte chacune, avec celles des titres mondiaux (legendModal.js).
  const clubHall = clubLegends(career, userTeam.id);
  for (const l of clubHall.filter((x) => x.since === career.season && state.seasonStats[x.id]?.teamIds?.includes(userTeam.id))) {
    const p = state.players[l.id] ?? career.retired[l.id];
    const known = legends.find((x) => x.id === l.id);
    if (known) known.reasons = l.reasons;
    else if (p) {
      legends.push({
        id: l.id, name: p.name, nationality: p.nationality, region: p.region, age: p.age, ovr: Math.round(state.players[l.id] ? ovrOf(p) : p.ovr ?? 0),
        titles: 0, teamId: userTeam.id, teamName: userTeam.name, reasons: l.reasons,
      });
    }
  }
  checkSeasonEnd(career, { team: userTeam, legends: clubHall.length });
  // Bilan des régions toutes les REGION_REVIEW.every saisons : slots de Major et quota Worlds redistribués dès la saison suivante.
  // Carrière d'avant les places gagnées par équipe (28/12/2026, sans earnedPlaces) : un bilan de plus, une seule fois, à sa première
  // fin de saison, même si l'ancien calcul (equalPlaces) lui en a déjà donné un.
  const onTime = isReviewSeason(career.season);
  if (onTime || !career.earnedPlaces) career.history.at(-1).regionReview = { ...runRegionReview(career), ...(onTime ? {} : { once: true }) };
  career.earnedPlaces = true;
  delete career.equalPlaces;
  // Sauvegarde légère : seule la saison qui vient de se jouer garde le détail des matchs (data/historyArchive.js).
  archiveOldSeasons(career.history);
  // Niveau de chaque joueur à la fin de la saison : courbe d'évolution de sa fiche.
  for (const p of Object.values(state.players)) if (p.role !== "coach") p.track = [...(p.track ?? []), [career.season, Math.round(ovrOf(p))]].slice(-15);
  recordManagedLevels(career, state.players);
  career.season++;
  delete career.sportIncome; // gains sportifs de la saison finie, lus par les académies IA
  expireClubEffects(career.season);
  expireBonuses(career.season);
  // Fenêtre d'après-Worlds : offres pour les joueurs de l'utilisateur, recrues s'il manque du monde.
  openWindow("postWorlds");
  renewOfficeOffers(career);
  openOffCircuit(career, result.worlds.ranking);
  seasonNews(career, { team: state.teams.find((t) => t.id === career.userTeamId), goalMet: objectives.met[career.userTeamId], players: state.players,
    worldsPlace: result.worlds.ranking.indexOf(career.userTeamId) + 1, clubName: (id) => state.teams.find((t) => t.id === id)?.name ?? id });
  if (graduate) sendMessage(career, { from: "academy", step: "End of season", key: "{coach} has his coaching diploma and leaves the academy. You can hire him for your first team before anyone else, until the end of the transfer window.", params: { coach: graduate.name }, tab: "academy" });
  career.market.aiTransfers.unshift(...preMoves.map((m) => ({ ...m, phase: 1 })));
  snapshotWorld(career);
  // Une nouvelle saison ne se simule qu'après avoir été regardée.
  career.seenSeason = false;
}
