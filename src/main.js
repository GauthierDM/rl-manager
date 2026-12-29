import { $ } from "./shared/dom.js";
import { state, teamById } from "./app/state.js";
import {
  saveCareer, overwriteCareer, loadCareer, openSaves, onSaveStatus, flushSaves, isSaving, sessionUser, signUp, signIn, signOut,
  saveSlots, askPasswordReset, setPassword, onPasswordRecovery, deleteAccount, isOffline,
} from "./infra/supabase/auth.js";
import { initSaveStatus, showSaveStatus, chooseSave } from "./ui/components/saveStatus.js";
import { loadData } from "./infra/persistence/loader.js";
import { snapshotWorld, restoreWorld, LATE_ORGS } from "./infra/persistence/careerStore.js";
import {
  salaryCost, lastSeason, mustWatchFirst, mustHandleMarket, startCareer,
  answerPressQuestion, replyOnSocial, replyToMessage, chooseDilemma, playCup, nationalAction, setupCareer, inventDatabase, changeDatabase, watchPlayer, observePlayer, trialPlayer, officeAction, acceptJob, declineJobs, acceptTransfer, refuseTransfer, signRecruit, bidForPlayer, pitchToPlayer, cancelTalks, acceptCounterOffer, releaseFromRoster, hireStaffCoach,
  proposeContract, proposePreContract, releaseTeamCoach, renewContract, letGo, changeSquadRole, loanPlayer,
  changeTraining, chooseCaptain, talkToPlayer, toggleListed, answerExit, finishUserWindow, toggleLoanListed, changeLinePosition, acceptLoan, refuseLoan,
} from "./app/career.js";
import { renderMarket, initMarket, focusRenewal, canTarget, focusMarketOn } from "./ui/market/marketView.js";
import { renderPreContracts, initPreContracts, preContractAlertCount } from "./ui/market/preContractView.js";
import { renderWatchlist, watchAlertCount, markWatchRead } from "./ui/market/marketExtras.js";
import { TRAIT_LABEL } from "./ui/market/marketView.js";
import { enterViewer, exitViewer, goPage, closeViewer, initViewer } from "./ui/season/viewer.js";
import { readCoachCharge } from "./ui/club/coachCharge.js";
import { initSeasonFlow, enterSeasonFlow, closeSeasonFlow, renderFlow } from "./ui/season/seasonFlow.js";
import { handOverCoaching, liveRun } from "./app/liveSeason.js";
import { allPlayersHTML, playersPageHTML, initPlayersPage, clubFiguresHTML, initAllPlayersSort } from "./ui/club/homeView.js";
import { logoHTML } from "./ui/components/logo.js";
import { mountTeamPicker } from "./ui/club/teamPicker.js";
import { t, tr, translatePage, mountLanguageSelect } from "./shared/i18n/i18n.js";
import { styleOf } from "./domain/market/recruiting.js";
import { teamGoal } from "./domain/clubs/objectives.js";
import { initFit, isTabbed } from "./ui/components/fit.js";
import { initTabs, placeSubNav, selectTab, setTabBadge, setTabLabel, onTabSelect, currentTab } from "./ui/components/tabs.js";
import { showTransferBoard } from "./ui/market/transferBoard.js";
import { lockerRoomHTML } from "./ui/club/lockerRoom.js";
import { tutorialHTML } from "./ui/club/todoView.js";
import { initNews } from "./ui/club/newsView.js";
import { isOffseason, offseasonHTML } from "./ui/club/offseasonView.js";
import { seasonYear } from "./domain/history/honours.js";
import { leagueHTML, initLeague } from "./ui/season/leagueView.js";
import { qualificationHTML, initQualification } from "./ui/season/qualificationView.js";
import { confirmRelease } from "./ui/market/releaseDialog.js";
import { releaseCost } from "./domain/market/transfers.js";
import { allRostersHTML, initRostersFilter } from "./ui/club/rostersView.js";
import { rosterHTML, rosterOffersHTML, rosterAlertCount, setSquadPage } from "./ui/club/rosterView.js";
import { renderOffice, initOffice, officeAlert, openJobs } from "./ui/club/officeView.js";
import { renderTeamLife, initTeamLife } from "./ui/club/teamLifeView.js";
import { initRestart } from "./ui/club/restartView.js";
import { renderAcademy, renderAcademyTransfers, initAcademy, academyAlertCount } from "./ui/academy/academyView.js";
import { initAcademyGuide } from "./ui/academy/academyGuide.js";
import { openBriefing } from "./ui/guide/briefingView.js";
import { showCaptainSpotlight, hideCaptainSpotlight } from "./ui/guide/captainSpotlight.js";
import { needsCaptain } from "./domain/clubs/teamLife.js";
import { initFundModal } from "./ui/academy/fundModal.js";
import { initAmbassadorModal } from "./ui/academy/ambassadorModal.js";
import * as clubProjects from "./app/career.js";
import { startingProspects, createRankedPool } from "./domain/players/regens.js";
import { RANKED_POOL } from "./domain/rules/playerRules.js";
import { REGIONS } from "./domain/rules/constants.js";
import { proProgress, startMyTeam } from "./domain/clubs/myTeam.js";
import { initTeamLinks } from "./ui/club/teamSheet.js";
import { initPlayerLinks, initSheetActions } from "./ui/players/playerSheet.js";
import { showClubEvents } from "./ui/club/clubEventModal.js";
import { showLegends } from "./ui/players/legendModal.js";
import { showRetirements } from "./ui/players/retirementModal.js";
import { showOutbids, initOutbidCounter } from "./ui/market/outbidModal.js";
import { showDeals } from "./ui/market/dealModal.js";
import { showTalksFailures } from "./ui/market/talksFailedModal.js";
import { initOffline } from "./infra/pwa.js";
import { worldIssues } from "./domain/career/worldCheck.js";
import { applyPrefs } from "./shared/prefs.js";
import { toSaveFile, fromSaveFile } from "./infra/persistence/saveFile.js";
import { exportPack } from "./domain/career/customDatabase.js";
import { initCareers, openCareers, confirmStrong } from "./ui/club/careersDialog.js";
import { openSettings } from "./ui/club/settingsDialog.js";
import { openDatabase } from "./ui/club/databaseDialog.js";
import { openMail, renderInbox, initInbox } from "./ui/club/inboxView.js";
import { findPerson } from "./domain/history/people.js";
import { unreadCount, markAllRead, waitingPlayers } from "./domain/career/inbox.js";
import { renderOffCircuit, initOffCircuit } from "./ui/season/offCircuitView.js";
import { initNational, showNational } from "./ui/season/nationalView.js";
import { openSearch, initShortcuts } from "./ui/components/searchDialog.js";
import { initDropdowns } from "./ui/components/dropdown.js";
import { openWrapped } from "./ui/season/wrappedView.js";
import { renderRecords, initRecords } from "./ui/club/recordsView.js";
import { renderManagerSetup, startLabel, readManagerSetup, readCareerOptions } from "./ui/club/managerSetup.js";
import { adoptAmateurTeam, adoptedRecord, dropAdoptedAmateur } from "./domain/clubs/amateurClub.js";
import { foundUserOrg } from "./domain/clubs/userOrg.js";
import { isOrg } from "./domain/players/players.js";
import { esc, formatMoney } from "./shared/format.js";

// Sélecteur d'équipe de l'écran "New career", remonté à chaque affichage (les équipes changent après un reset).
let teamPicker = null;
// Joueurs de ranked de début de carrière (toutes les régions), tirés à l'affichage de l'écran "New career" :
// ils rejoignent les prospects de la carrière ; en mode My Team, l'utilisateur en choisit 3 dans sa région.
let setupRanked = [];
let rankedSeq = 0;
const rankedOf = (/** @type {string} */ region) => setupRanked.filter((p) => p.region === region).sort((a, b) => b.potential - a.potential);

// Affiche une seule section parmi auth, setup, game et load-error.
const show = (view) => ["auth", "setup", "game", "load-error"].forEach((v) => ($(v).style.display = v === view ? "block" : "none"));

/** Bloc de réglages de la nouvelle carrière : joueurs de ranked de la région, et équipes proposées selon le départ choisi. */
const setupOptions = (team) => ({ ranked: rankedOf(team.region), onMode: (mode) => teamPicker.browseAmateurs(mode === "open") });

/** Joueurs du club qui attendent une réponse : la saison ne reprend pas sans. */
const playersWaiting = () => waitingPlayers(state.career, teamById(state.career.userTeamId)).length;

// Rafraîchit l'accueil, ou l'écran de création de carrière.
function render() {
  closeViewer();
  closeSeasonFlow();
  if (!state.career) {
    show("setup");
    setupRanked = createRankedPool(Math.random, REGIONS, RANKED_POOL.startPerRegion, () => `ranked-start-${++rankedSeq}`);
    teamPicker?.destroy();
    teamPicker = mountTeamPicker($("team-picker"), {
      onChange: (team) => {
        $("new-career").textContent = startLabel(team);
        renderManagerSetup($("manager-setup"), team, "", setupOptions(team)); // pseudo, mode, nom de l'org ou de la team
      },
    });
    return;
  }
  // Contrôle après chaque action (render suit chacune d'elles) : une incohérence se voit tout de suite dans la console.
  const issues = worldIssues(state);
  if (issues.length) console.error("Incohérence dans la carrière", issues);
  show("game");
  $("editor").hidden = false;
  const team = teamById(state.career.userTeamId);
  const last = lastSeason();
  $("team-crest").innerHTML = logoHTML(team);
  $("team-title").textContent = team.name;
  $("team-season").textContent = String(seasonYear(state.career.season));
  // Pseudo de l'utilisateur : CEO et GM s'il a professionnalisé un roster sans org, sinon GM.
  const manager = state.career.manager;
  $("team-manager").innerHTML = manager
    ? `, ${t(state.career.userOrg?.teamId === team.id || state.career.myTeam?.teamId === team.id ? "CEO and GM" : "GM")} : <b>${esc(manager)}</b>`
    : "";
  $("team-cash").textContent = formatMoney(Math.round(state.career.budgets[team.id]));
  $("view-season").style.display = last ? "inline-block" : "none";
  // Décision en attente au mercato : le bouton y mène au lieu d'être éteint sans explication.
  $("sim").disabled = mustWatchFirst();
  $("sim").textContent = mustHandleMarket() ? t("Settle the transfers") : playersWaiting() ? t("Reply to your players") : liveRun() ? t("Continue season") : isOffseason() ? t("Start {year}", { year: seasonYear(state.career.season) }) : t("Play season");
  // Entre deux saisons, l'accueil devient le menu de fin de saison (ui/club/offseasonView.js).
  const homeTab = /** @type {HTMLElement} */ ($("sub-nav").querySelector('[data-tab="overview"]'));
  homeTab.textContent = t(isOffseason() ? "Off-season" : "Overview");
  $("overview").classList.toggle("is-off", isOffseason());
  $("cups").hidden = !isOffseason();
  renderMarket();
  renderPreContracts();
  renderWatchlist(canTarget);
  showClubEvents(); // fenêtre des événements de club de l'intersaison, une fois
  showLegends(); // 2e ou 3e titre mondial d'un joueur du club, une fois par intersaison (avant les adieux)
  showRetirements(); // adieux des joueurs et du coach du club partis à la retraite, une fois (après les événements)
  showOutbids(); // « Surenchéri ! » : une équipe IA a pris un joueur ou un jeune que vous vouliez (sim/outbids.js)
  showDeals(); // « Accord trouvé ! » : un contrat négocié par l'utilisateur vient d'être signé (sim/deals.js)
  showTalksFailures(); // « Pas d'accord » : une offre de contrat de l'utilisateur n'a pas abouti, avec la raison (sim/deals.js)
  showNational(); // la fédération appelle le sélectionneur, une fois par Coupe des nations (domain/competition/national.js)
  showTransferBoard(); // pop-up « Qui va où ? », une fois par fenêtre, si l'onglet Transfer window est affiché
  // Onglet Transfer window : panneau du marché si la fenêtre est ouverte, sinon message "fermée".
  const marketOpen = $("market").style.display !== "none" && $("market").innerHTML !== "";
  $("market-closed").hidden = marketOpen;
  setTabBadge("market", marketOpen || preContractAlertCount() > 0 || watchAlertCount() > 0);
  // Pastilles des onglets Roster (prime, offre ou demande de prêt en attente) et Academy, calculées sans dessiner les onglets.
  setTabBadge("roster", rosterAlertCount() > 0);
  setTabBadge("academy", academyAlertCount() > 0);
  setTabBadge("office", officeAlert());
  setTabLabel("office", t(proProgress() ? "Turning pro" : "Office"));
  setTabBadge("inbox", unreadCount(state.career) > 0);
  if (state.career.fired) openJobs(chooseJob); // remercié : il faut un nouveau club avant toute chose
  // Seul l'onglet affiché est redessiné ; les autres le seront à leur ouverture.
  stalePanels = new Set(Object.keys(PANELS));
  renderPanel(currentTab());
  if (state.career.briefingPending) openBriefing({ first: true, onClose: closeFirstBriefing });
}

/** Fin du briefing du premier lancement : la suite est le choix du capitaine. */
function closeFirstBriefing() {
  delete state.career.briefingPending;
  saveCareer();
  if (needsCaptain(state.career, teamById(state.career.userTeamId))) showCaptainSpotlight();
}

/**
 * Contenu de chaque onglet du club (le marché est dessiné à chaque rendu, pour sa pastille).
 * @type {Record<string, (team: any) => void>}
 */
const PANELS = {
  overview: (team) => {
    if (isOffseason()) return void ($("overview").innerHTML = offseasonHTML(team));
    // Objectif de saison pour toutes les équipes (sim/objectives.js), mentalité pour les orgs seulement.
    const style = styleOf(team);
    const ambition = { label: style ? tr(style.label) : t("No org"), goal: tr(teamGoal(team, state.teams, state.players)) };
    $("overview").innerHTML = lockerRoomHTML(team, shownStats(), clubFiguresHTML(Math.round(state.career.budgets[team.id]), salaryCost(team), ambition), tutorialHTML(team));
  },
  qualification: (team) => ($("qualification").innerHTML = qualificationHTML(team, lastSeason())),
  league: (team) => ($("league").innerHTML = leagueHTML(team)),
  // Roster et primes de performance en dessous.
  roster: (team) => {
    $("roster-offers").innerHTML = rosterOffersHTML();
    drawSquad(team);
  },
  // Académie (circuit complet en bas de l'onglet)  et recrutement (Gauthier, 26/12/2026).
  office: () => renderOffice(),
  records: () => renderRecords(),
  inbox: () => renderInbox(),
  academy: () => {
    renderAcademy();
    renderAcademyTransfers();
  },
  players: drawPlayers,
  rosters: (team) => ($("all-rosters").innerHTML = allRostersHTML(team)),
};
/** Tous les joueurs : deux tableaux par page sur ordinateur, une seule longue liste ailleurs. */
function drawPlayers(team = teamById(state.career.userTeamId)) {
  $("players-page").innerHTML = isTabbed() ? playersPageHTML(shownStats(), team) : "";
  $("all-players").innerHTML = isTabbed() ? "" : allPlayersHTML(shownStats(), team);
}
/** Cartes des joueurs et vie de l'équipe, redessinées ensemble : un réglage de l'un se voit dans l'autre. */
function drawSquad(team = teamById(state.career.userTeamId)) {
  $("roster").innerHTML = rosterHTML(team, shownStats());
  renderTeamLife();
}
/** Onglets à redessiner avant leur prochain affichage. */
let stalePanels = new Set(Object.keys(PANELS));

/** Dessine un onglet s'il n'est plus à jour. */
function renderPanel(/** @type {string} */ id) {
  if (!state.career || !stalePanels.has(id)) return;
  stalePanels.delete(id);
  PANELS[id](teamById(state.career.userTeamId));
}

// Stats affichées (notes, buts...) : celles de la saison en cours dès qu'elle a commencé, sinon la dernière jouée.
function shownStats() {
  return liveRun()?.seasonStats ?? lastSeason()?.players ?? {};
}

// ---------- Events ----------
$("signup").onclick = async () => {
  if ($("password").value.length < 8) return void ($("msg").textContent = t("Choose a password of at least 8 characters."));
  const { data, error } = await signUp($("email").value, $("password").value);
  if (error) $("msg").textContent = error.message;
  else if (data.session) start();
  else $("msg").textContent = t("Account created. Confirm your email, then log in.");
};

$("login").onclick = async () => {
  const { error } = await signIn($("email").value, $("password").value);
  if (error) $("msg").textContent = error.message;
  else start();
};

// Mot de passe oublié : lien envoyé par e-mail, puis nouveau mot de passe au retour sur le jeu.
$("forgot").onclick = async () => {
  const email = $("email").value.trim();
  if (!email) return void ($("msg").textContent = t("Type your email first."));
  const { error } = await askPasswordReset(email);
  $("msg").textContent = error ? error.message : t("If this account exists, an email is on its way with a link to choose a new password.");
};
onPasswordRecovery(() => ($("recovery").hidden = false));
$("recovery").onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await setPassword($("new-password").value);
  if (error) $("recovery-msg").textContent = error.message;
  else $("recovery").hidden = true;
};

$("logout").onclick = async () => {
  // Dernière action envoyée avant de quitter le compte ; sinon elle ne reste que dans ce navigateur.
  if (!(await flushSaves()) && !confirm(t("Your last actions are not saved online. Log out anyway?"))) return;
  await signOut();
  location.reload();
};

$("new-career").onclick = async () => {
  const picked = teamPicker.getSelected();
  let team = picked.amateur ? picked : teamById(picked.id);
  // Pseudo de l'utilisateur ; roster sans org : il le professionnalise sous son nom ou un nouveau (domain/clubs/userOrg.js).
  const setup = readManagerSetup(team);
  const ranked = setupOptions(team);
  if (setup.error) return renderManagerSetup($("manager-setup"), team, setup.error, ranked);
  // Équipe amateur des qualifs : elle devient une vraie équipe sans org, avec 3 joueurs tirés (domain/clubs/amateurClub.js).
  const adopted = picked.amateur ? adoptAmateurTeam(picked.id) : null;
  if (adopted) team = adopted;
  state.career = {
    season: 1,
    userTeamId: team.id,
    budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
    worlds: {},
    history: [],
    seenSeason: true,
    prospects: [...startingProspects(Math.random, state.teams), ...setupRanked], // régens de 11-12 ans et joueurs de ranked
    retired: {},
    starPlayersRemoved: true, // ses pépites restent (domain/players/starNames.js)
    lateOrgs: [...LATE_ORGS], // déjà des orgs au départ (infra/persistence/careerStore.js)
    decemberRosters: true, // noms d'équipes de décembre 2026 (infra/persistence/careerStore.js)
    briefingPending: true, // briefing d'avant-saison au premier lancement (ui/guide/briefingView.js)
    captainRequired: true, // pas de match sans capitaine (domain/clubs/teamLife.js)
    ...(setup.manager ? { manager: setup.manager } : {}),
    nation: setup.nation,
    ...(adopted ? { adoptedAmateur: adoptedRecord(adopted) } : {}),
  };
  const options = readCareerOptions();
  if (options.invented) inventDatabase(); // noms, logos et rosters inventés, avant le choix du nom de l'équipe
  // My Team : le roster est remplacé par 3 joueurs de ranked, sans org ni argent (domain/clubs/myTeam.js).
  if (setup.mode === "myTeam") {
    const res = startMyTeam(team, { name: setup.teamName, playerIds: setup.picked });
    if (res.error) {
      state.career = null; // refusé avant tout changement de roster
      dropAdoptedAmateur(adopted);
      return renderManagerSetup($("manager-setup"), team, res.error, ranked);
    }
  } else if (!isOrg(team)) {
    const res = foundUserOrg(team, { orgName: setup.orgName });
    if (res.error) {
      state.career = null;
      dropAdoptedAmateur(adopted);
      return renderManagerSetup($("manager-setup"), team, res.error);
    }
  }
  setupCareer(options);
  snapshotWorld(state.career);
  startCareer(); // coachs des équipes IA + fenêtre de pré-saison
  saveCareer();
  render();
};

// ---------- Mes carrières (infra/persistence/saveSlots.js) ----------
const userTeamName = () => teamById(state.career.userTeamId)?.name ?? "";
/** Range la carrière en cours avant d'en ouvrir une autre : rien n'est perdu. */
const putAway = async () => {
  if (state.career) await saveSlots.store(state.career, userTeamName());
};
/** Remplace la carrière affichée (null : écran « Nouvelle carrière »). Les données de base sont rechargées avant tout. */
async function switchTo(career) {
  try {
    await loadData();
  } catch {
    throw new Error("Loading failed. Check your connection, then try again."); // carrière intacte
  }
  state.career = career;
  if (career) restoreWorld(career);
  saveCareer();
  render();
}
/** Propose un fichier au téléchargement. */
function download(name, content, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const fileName = (kind) => `rl-manager-${kind}-${seasonYear(state.career.season)}.json`;
initCareers({
  list: saveSlots.list,
  where: saveSlots.where,
  remove: saveSlots.remove,
  async open(slot) {
    const career = await saveSlots.open(slot);
    await putAway();
    await switchTo(career);
  },
  exportFile: async () => download(fileName("save"), await toSaveFile(state.career)),
  async importFile(text) {
    const career = await fromSaveFile(text);
    delete career.slotId; // nouvelle place : la carrière d'origine n'est pas remplacée
    await putAway();
    await switchTo(career);
  },
  async startNew() {
    await putAway();
    await switchTo(null);
  },
  async deleteAccount() {
    await deleteAccount();
    await signOut().catch(() => {});
    location.reload();
  },
});
$("careers").onclick = () => openCareers();
const showSettings = () => openSettings((change) => {
  state.career.settings = { ...state.career.settings, ...change };
  saveCareer();
});
$("settings").onclick = showSettings;
$("search").onclick = openSearch;
initShortcuts({ onSettings: showSettings });
initDropdowns();
// Messages : réponse à la presse. Tournois hors circuit. Accueil : jouer, fermer le guide. Bilan : image de la saison.
const answered = (/** @type {string | null} */ error) => {
  saveCareer();
  render();
  if (error) alert(tr(error));
};
initRecords();
initInbox((id, answer) => answered(answerPressQuestion(id, answer)), (id, tone) => answered(replyOnSocial(id, tone)), (id, text) => answered(replyToMessage(id, text)), {
  onChoice: (id, choice) => answered(chooseDilemma(id, choice)), onResume: () => $("sim").click(),
});
initNational((kind, value) => {
  const error = nationalAction(kind, value);
  saveCareer();
  render();
  return error;
});
initOffCircuit((id, picks) => {
  const error = playCup(id, picks);
  saveCareer();
  render();
  return error;
});
$("overview").addEventListener("click", (e) => {
  if (e.target.closest("[data-play]")) $("sim").click();
  if (!e.target.closest("[data-close-tutorial]")) return;
  state.career.tutorialClosed = true;
  saveCareer();
  render();
});
// Menu de fin de saison et panthéon : revoir le bilan animé, tournois d'été, répondre à un message précis, prolonger, accepter une offre.
document.addEventListener("click", (e) => {
  const el = /** @type {HTMLElement} */ (e.target);
  if (el.closest?.("[data-rewind]")) openWrapped(lastSeason());
  if (el.closest?.("[data-cups]")) {
    renderOffCircuit();
    /** @type {any} */ ($("cups")).showModal();
  }
  const mail = /** @type {HTMLElement | null} */ (el.closest?.("[data-write]"));
  if (!mail) return;
  /** @type {any} */ (mail.closest("dialog[open]"))?.close();
  openMail(mail.dataset.write);
  stalePanels.add("inbox");
  selectTab("inbox");
});
$("overview").addEventListener("click", (e) => {
  const renew = /** @type {HTMLElement} */ (e.target).closest?.("[data-renew]")?.getAttribute("data-renew");
  if (renew) focusRenewal(renew);
});
initNews();
$("editor").onclick = () => openDatabase({
  onApply: (pack) => {
    const res = changeDatabase(pack);
    saveCareer();
    render();
    return res;
  },
  onExport: () => download("rl-manager-database.json", JSON.stringify(exportPack(state.career), null, 1)),
});

$("reset").onclick = async () => {
  const sure = await confirmStrong({
    title: t("Start over with a new career?"), text: t("Your current career is put away in “My careers”: you can come back to it."),
    check: t("Yes, start a new career."), action: t("Start over"),
  });
  if (!sure) return;
  try {
    await putAway();
    await switchTo(null);
  } catch (e) {
    alert(tr(e.message));
  }
};

$("view-season").onclick = () => enterViewer(0);
$("v-back").onclick = () => exitViewer();
$("v-prev").onclick = () => goPage(state.viewerIndex - 1);
$("v-next").onclick = () =>
  state.viewerIndex === state.viewerPages.length - 1 ? exitViewer() : goPage(state.viewerIndex + 1);

// Fenêtre de transferts : chaque décision de l'utilisateur est sauvegardée aussitôt.
const MARKET_ACTIONS = {
  accept: acceptTransfer,
  refuse: refuseTransfer,
  sign: signRecruit,
  bid: bidForPlayer,
  counter: acceptCounterOffer,
  cancelBid: cancelTalks,
  pitch: pitchToPlayer,
  hire: hireStaffCoach,
  contract: proposeContract,
  renew: renewContract,
  letGo,
  exitAccept: (id) => answerExit(id, true),
  exitRefuse: (id) => answerExit(id, false),
  youngWaiting: () => "A young player of your academy is waiting for your decision: settle it before you finish your transfer window.",
  finish: () => (finishUserWindow() ? null : "Answer every offer, settle ending contracts and complete your roster before the next matches."),
};
initMarket(async (kind, id, value) => {
  const error = MARKET_ACTIONS[kind]?.(id, value) ?? null;
  saveCareer();
  render();
  return error;
}, saveCareer);

// Onglet Bureau : actions du club, et postes proposés par d'autres clubs.
function chooseJob(value) {
  const error = value === "stay" ? declineJobs() : acceptJob(value);
  saveCareer();
  render();
  if (error) alert(tr(error));
}
initOffice((kind, id) => {
  if (kind === "jobs") {
    openJobs(chooseJob);
    return null;
  }
  const error = kind === "turnPro" ? clubProjects.turnProAction(id) : officeAction(kind, id);
  saveCareer();
  render();
  return error;
});

initRestart(chooseJob);

initPreContracts(async (id, terms) => {
  const message = proposePreContract(id, terms);
  saveCareer();
  render();
  return message;
});

// Onglet Roster : rôle dans l'effectif (automatique, titulaire, remplaçant, réserve) et poste tenu, à tout moment.
$("roster").addEventListener("change", async (e) => {
  const role = e.target.closest?.("select[data-squad-role]");
  const position = e.target.closest?.("select[data-line-position]");
  if (!role && !position) return;
  const error = role ? changeSquadRole(role.dataset.squadRole, role.value) : changeLinePosition(position.dataset.linePosition, position.value);
  saveCareer();
  render();
  if (error) alert(tr(error));
});

// Onglet Roster : entraînement, capitaine et discussions (domain/clubs/teamLife.js).
// Le projecteur ne reste pas sur un autre onglet (raccourci clavier, recherche).
onTabSelect((id) => void (id !== "roster" && hideCaptainSpotlight()));
$("briefing-open").onclick = $("briefing-menu").onclick = () => openBriefing();

initTeamLife((kind, id, value) => {
  const error = kind === "captain" ? chooseCaptain(value) : kind === "talk" ? null : changeTraining(id, { [kind]: value || null });
  const res = kind === "talk" ? talkToPlayer(id, value) : { error };
  saveCareer();
  if (kind === "captain" && value) hideCaptainSpotlight();
  return res;
}, drawSquad);

// Coaching confié au coach (ui/club/coachCharge.js) : dans l'effectif et avant un match. Le direct gère son propre banc,
// déjà redessiné quand le clic arrive ici : c'est le chemin du clic qui dit d'où il vient.
const onCoachCharge = (/** @type {Event} */ e, /** @type {string} */ selector) => {
  const el = /** @type {any} */ (e.target).closest(selector);
  if (!el || e.composedPath().some((x) => x instanceof Element && x.matches(".live-bench"))) return;
  const errors = readCoachCharge(el).map(([job, on]) => handOverCoaching(job, on));
  if (!errors.length) return;
  saveCareer();
  const again = el.dataset.coachJob ? `[data-coach-job="${el.dataset.coachJob}"]` : "[data-coach-all]";
  const panel = $("season-flow").contains(el) ? $("season-flow") : $("home");
  if (panel === $("home")) render();
  else renderFlow();
  /** @type {HTMLElement | null} */ (panel.querySelector(again))?.focus();
  if (errors[0]) alert(tr(errors[0]));
};
document.addEventListener("change", (e) => onCoachCharge(e, "[data-coach-job]"));
document.addEventListener("click", (e) => onCoachCharge(e, "[data-coach-all]"));

// Onglet Roster : listes des transferts et des prêts, offres et demandes de prêt reçues (accepter / refuser).
const ROSTER_ACTIONS = {
  list: toggleListed,
  loanList: toggleLoanListed,
  accept: acceptTransfer,
  refuse: refuseTransfer,
  acceptLoan,
  refuseLoan,
  // Prêt direct : le club vient de la liste de la carte.
  loanTo: (id) => loanPlayer(id, $("roster").querySelector(`[data-loan-to="${CSS.escape(id)}"]`)?.value ?? ""),
};
const onRosterAction = async (e) => {
  const btn = e.target.closest("button[data-roster]");
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  const error = ROSTER_ACTIONS[btn.dataset.roster]?.(btn.dataset.id) ?? null;
  saveCareer();
  render();
  if (error) alert(tr(error));
};
$("roster").addEventListener("click", onRosterAction);
// Ordinateur : joueurs suivants de l'effectif.
$("roster").addEventListener("click", (e) => {
  const n = /** @type {HTMLElement} */ (e.target).closest?.("[data-squad-page]")?.getAttribute("data-squad-page");
  if (n == null) return;
  setSquadPage(Number(n));
  drawSquad();
  /** @type {HTMLElement | null} */ ($("roster").querySelector(`[data-squad-page="${n}"]`))?.focus();
});
$("roster-offers").addEventListener("click", onRosterAction);
$("overview").addEventListener("click", onRosterAction); // offres du menu de fin de saison

// Onglet Roster : bouton « Libérer » -> modale avec le coût, puis libération (sim/transfers.js) si confirmée.
$("roster").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-release]");
  if (!btn || btn.disabled) return;
  const coach = btn.hasAttribute("data-coach");
  const p = state.players[btn.dataset.release];
  const market = state.career.market;
  if (!p || !market) return;
  const budget = state.career.budgets[state.career.userTeamId] ?? 0;
  if (!(await confirmRelease({ name: p.name, coach, cost: releaseCost(p, market.window), budget }))) return;
  const error = coach ? releaseTeamCoach() : releaseFromRoster(p.id);
  saveCareer();
  render();
  if (error) alert(tr(error));
});

// Menu de la barre du haut : se ferme après un choix, un clic ailleurs ou Échap.
const moreMenu = /** @type {HTMLDetailsElement} */ ($("more-menu"));
document.addEventListener("click", (e) => {
  const inside = moreMenu.contains(/** @type {Node} */ (e.target));
  if (!inside || /** @type {HTMLElement} */ (e.target).closest("button:not(select > button)")) moreMenu.open = false;
});
document.addEventListener("keydown", (e) => {
  // Échap dans la liste des langues ne ferme que cette liste.
  if (e.key !== "Escape" || !moreMenu.open || /** @type {HTMLElement} */ (e.target).closest?.("option")) return;
  moreMenu.open = false;
  moreMenu.querySelector("summary")?.focus();
});

// La saison se joue match par match dans l'écran de saison (ui/seasonFlow.js).
$("sim").onclick = () => {
  if (mustWatchFirst()) return;
  if (mustHandleMarket()) return selectTab("market");
  if (playersWaiting()) return selectTab("inbox");
  if (needsCaptain(state.career, teamById(state.career.userTeamId))) return showCaptainSpotlight();
  if (location.hash) location.hash = "";
  enterSeasonFlow();
};

// ---------- Start ----------
// Une panne (Supabase, données du jeu, sauvegarde illisible) affiche l'écran « Chargement impossible » :
// les sauvegardes restent fermées (openSaves) et « Nouvelle carrière » n'est jamais proposée à la place d'une carrière existante.
async function start() {
  try {
    state.user = await sessionUser();
    $("logout").style.display = state.user ? "inline-block" : "none";
    if (!state.user) return show("auth");
    await loadData();
    const { career, fromLocal } = await loadCareer(chooseSave);
    state.career = career;
    if (career) restoreWorld(career);
    render(); // avant d'ouvrir les sauvegardes : un écran qui plante ne peut rien écrire par-dessus la carrière
    openSaves();
    if (fromLocal) saveCareer(); // progression jamais arrivée en ligne : envoyée maintenant
  } catch (e) {
    console.error("Chargement impossible", e);
    if (!isOffline(e)) $("load-error-text").textContent = t("Your career is safe: nothing was changed. The game could not start: {error}", { error: String(e?.message ?? e) });
    state.career = null;
    return show("load-error");
  }
  // Réouvre la visionneuse à la même page après un rechargement (ex. "#p3").
  const m = location.hash.match(/^#p(\d+)$/);
  if (m) enterViewer(+m[1]);
}
$("load-retry").onclick = () => location.reload();
initSaveStatus({ onRetry: saveCareer, onKeepMine: overwriteCareer });
onSaveStatus(showSaveStatus);
window.addEventListener("online", () => isSaving() && saveCareer()); // réseau revenu : nouvel essai tout de suite

// Tri du tableau de tous les joueurs : seul le tableau est redessiné.
initAllPlayersSort($("all-players"), () => drawPlayers());
initAllPlayersSort($("players-page"), () => drawPlayers());
initPlayersPage($("players-page"), () => drawPlayers());
initQualification($("qualification"), () => PANELS.qualification(teamById(state.career.userTeamId)));
initLeague($("league"), () => PANELS.league(teamById(state.career.userTeamId)));

// Fenêtre agrandie, réduite ou texte agrandi : la disposition change, l'écran affiché est redessiné.
initFit(() => {
  placeSubNav();
  if (!state.career) return;
  if ($("season-flow").style.display === "block") return $("season-flow").classList.contains("is-live") ? undefined : renderFlow();
  if ($("home").style.display !== "none") render();
});

// Textes fixes de index.html et choix de la langue, avant le premier rendu.
applyPrefs();
translatePage();
mountLanguageSelect($("lang"));

// Onglet All rosters : filtre de région ; noms d'équipe cliquables partout -> fiche équipe (ui/teamSheet.js).
initRostersFilter($("all-rosters"), () => ($("all-rosters").innerHTML = allRostersHTML(teamById(state.career.userTeamId))));

// Onglet Roster : académie (recruter, coach d'académie, promouvoir, promotion d'urgence, libérer) et primes de performance (verser, refuser).
const CLUB_ACTIONS = {
  // Offre de contrat d'attente : data-id = "id|montant" (enchère face aux académies IA).
  bidYoung: (value) => {
    const [id, salary] = value.split("|");
    return clubProjects.bidAcademyPlayer(id, Number(salary));
  },
  hireAcademyCoach: clubProjects.hireAcademyCoachAction,
  hireRetiree: clubProjects.hireRetireeAction,
  releaseAcademyCoach: clubProjects.releaseAcademyCoachAction,
  callUp: clubProjects.callUpAcademyPlayer,
  sendBack: clubProjects.sendBackAcademyPlayer,
  academyRole: clubProjects.setAcademyRoleAction,
  resetAcademyRoles: clubProjects.resetAcademyRolesAction,
  moveAcademy: clubProjects.moveAcademyAction, // région d'arrivée
  openOutpost: clubProjects.openOutpostAction, // région à développer
  closeAcademy: clubProjects.closeAcademyAction, // sort de chaque jeune
  fundAcademy: clubProjects.fundAcademyAction, // équipe de la région
  sendAmbassador: clubProjects.sendAmbassadorAction, // pays
  stopSponsoring: clubProjects.stopSponsoringAction, // équipe dont on payait l'académie
  youngPro: clubProjects.signYoungProAction, // jeune pro d'un autre club vers l'académie
  // Contre-proposition après une enchère perdue : "id|montant" ; refus = message, réussite = pop-up « Accord trouvé ».
  counterYoung: (value) => {
    const res = clubProjects.counterYoungAction(value);
    return "error" in res ? res.error : res.signed ? null : "He turned down your counter-offer and stays in his academy.";
  },
  bidAcademyKid: (value) => {
    const res = clubProjects.bidAcademyKidAction(value);
    return "error" in res ? res.error : res.signed ? null : "His club turns down your offer: he stays in his academy.";
  },
  academyExit: clubProjects.academyExitAction, // "id|promote", "id|keep", "id|loan|club", "id|sell|club" ou "id|release"
};
/** Action de club (académie ou primes) : sauvegarde puis réaffichage ; renvoie le message d'erreur éventuel. */
const runClubAction = async (/** @type {string} */ kind, /** @type {string} */ id) => {
  const error = CLUB_ACTIONS[kind]?.(id) ?? null;
  saveCareer();
  render();
  return error;
};
initAcademy(runClubAction);
initFundModal((teamId) => runClubAction("fundAcademy", teamId));
initAmbassadorModal((country) => runClubAction("sendAmbassador", country));
// Contre-proposition depuis la pop-up « Surenchéri ! » (ui/market/outbidModal.js).
initOutbidCounter(async (id, amount) => {
  const res = clubProjects.counterYoungAction(`${id}|${amount}`);
  saveCareer();
  render();
  return res;
});
// Tuto de l'académie : fonder depuis la fenêtre du tuto, dans la région choisie.
initAcademyGuide(async (region) => {
  const error = clubProjects.createAcademy(region);
  saveCareer();
  render();
  return error;
});
initTeamLinks();
// Pseudos cliquables partout -> fiche joueur avec bouton Négocier (ui/playerSheet.js).
initPlayerLinks();
// Fiche joueur : suivre, observer, essai. Renvoie le message affiché dans la fiche.
initSheetActions((kind, id) => {
  const res = kind === "trial" ? trialPlayer(id) : { error: kind === "watch" ? watchPlayer(id) : observePlayer(id) };
  saveCareer();
  render();
  if (res.error) return tr(res.error);
  if (kind === "trial") return t("Trial: {note} / 10. Personality: {trait}.", { note: res.note, trait: t(TRAIT_LABEL[res.trait]) });
  return kind === "scout" ? t("Your scout sends his report.") : "";
});
// Joueurs suivis : retirer de la liste ; quitter l'onglet marque les nouvelles comme lues.
$("watchlist").addEventListener("click", (e) => {
  const talk = findPerson(e.target.closest("[data-watch-talk]")?.dataset.watchTalk ?? "")?.person;
  if (talk) return focusMarketOn(talk);
  const id = e.target.closest("[data-unwatch]")?.dataset.unwatch;
  if (!id) return;
  watchPlayer(id);
  saveCareer();
  render();
});
let tabBefore = currentTab();
onTabSelect((id) => {
  if (tabBefore === "inbox" && id !== "inbox" && unreadCount(state.career)) {
    markAllRead(state.career);
    saveCareer();
  }
  if (tabBefore === "market" && id !== "market" && watchAlertCount()) {
    markWatchRead();
    saveCareer();
  }
  tabBefore = id;
});
// Onglet ouvert : dessiné à ce moment s'il a changé depuis le dernier rendu.
onTabSelect((id) => renderPanel(id));
// Fermeture de l'onglet du navigateur avec une action pas encore enregistrée : le navigateur demande confirmation.
window.addEventListener("beforeunload", (e) => {
  if (isSaving()) e.preventDefault();
});
// Arrivée sur l'onglet Transfer window : pop-up « Qui va où ? » si elle n'a pas encore été vue pour cette fenêtre.
onTabSelect((id) => id === "market" && showTransferBoard());
// Onglets du bandeau : depuis la saison en direct ou la visionneuse, un clic ramène au club.
initTabs($("main-nav"), $("sub-nav"), $("home"), {
  onLeave: () => {
    if (location.hash) location.hash = "";
    render();
  },
});
initViewer();
initSeasonFlow({
  onExit: render,
  // Fin de saison : copie automatique (les trois dernières sont gardées). Un échec ne bloque pas le jeu.
  onSeasonEnd: () => saveSlots.backup(state.career, userTeamName()).catch((e) => console.warn("Copie de fin de saison impossible", e)),
});
start().then(initOffline);
