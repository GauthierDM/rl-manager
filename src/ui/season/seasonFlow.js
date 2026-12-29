// Écran de la saison en cours : étape suivante, prochain match, direct, résultats de l'événement.
// Toute la logique de saison est dans season/liveSeason.js ; ce module ne fait qu'afficher et router.
import { isContinental, isQualifying } from "../../domain/competition/national.js";
import { nationalLabel } from "./nationalView.js";
import { $ } from "../../shared/dom.js";
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney, ordinal, rangeText, topText } from "../../shared/format.js";
import { EVENT_PRIZES } from "../../domain/rules/economy.js";
import { eventRange } from "../../domain/competition/placeRange.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { saveCareer } from "../../infra/supabase/auth.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML, ratingPill } from "../components/teamLink.js";
import { playerNameHTML } from "../components/flag.js";
import { matchCardHTML } from "../components/matchCard.js";
import { LiveSeriesView } from "./liveMatchView.js";
import { scoutReportHTML, tacticsHTML, gamePlanHTML, applyTactic, seriesStatsHTML } from "./tacticsPanel.js";
import { matchupHTML, eventEndHTML } from "./matchup.js";
import { coachChargeHTML } from "../club/coachCharge.js";
import { isTabbed, markScreen } from "../components/fit.js";
import { pickTab } from "../components/miniTabs.js";
import { setPref } from "../../shared/prefs.js";
import { openBracket, bracketPanelHTML, pastGroupsHTML } from "./bracketModal.js";
import { SEASON_STEPS } from "../../domain/competition/season/seasonRunner.js";
import { PRESSURE, WORLDS_BONUS_SLOTS } from "../../domain/competition/season/config.js";
import { lineupIds, teamRating, squadOf } from "../../domain/clubs/lineup.js";
import { overall } from "../../infra/persistence/loader.js";
import { seasonYear } from "../../domain/history/honours.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { injuryEventsLeft, absenceLabel } from "../../domain/players/injuries.js";
import { showOutbids } from "../market/outbidModal.js";
import { showClubEvents } from "../club/clubEventModal.js";
import { confirmFinishMarket } from "../market/finishMarketDialog.js";
import { showAcademySeason } from "../academy/academyView.js";
import { settleYoungExits } from "../academy/youngExitModal.js";
import { askSurpriseOffer } from "../market/surpriseModal.js";
import { showMarketRecap } from "../market/transferBoard.js";
import { preContractAlertCount } from "../market/preContractView.js";
import { showTitle } from "./titleModal.js";
import { cupEndHTML } from "./cupView.js";
import { showZone } from "./zoneModal.js";
import { placedName, placedNameHTML } from "./eventPlace.js";
import { lifeReportHTML } from "../club/teamLifeView.js";
import { selectTab } from "../components/tabs.js";
import { needsCaptain } from "../../domain/clubs/teamLife.js";
import { showCaptainSpotlight } from "../guide/captainSpotlight.js";
import { waitingPlayers } from "../../domain/career/inbox.js";
import { betweenHTML } from "./betweenView.js";
import { academyEventOf, mondayHTML, mondayTitle } from "./mondayView.js";
import { openWrapped } from "./wrappedView.js";
import { lastSeason } from "../../app/world.js";
import { assignedPosition } from "../../domain/players/positions.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { moraleMalus } from "../../domain/clubs/clubs.js";
import {
  liveRun,
  ensureSeason, liveView, playedLines, upcomingLines, nextStep, nextSeries, viewDone, seasonFinished, stepNumber, playNext,
  startSeries, markSeriesSeen, skipStep, resultsSince, eventData, finishSeason,
  transferWindowBlocking, transferWindowUnfinished, finishTransferWindow, coachImpact,
} from "../../app/liveSeason.js";
import { withFace } from "../components/face.js";
import { worldsBonusRegion, kickoffTeam, majorRace, worldsRace, qualifyingZone } from "../../domain/competition/season/qualification.js";


let live = null; // LiveSeriesView en cours
let shownLast = null; // dernier résultat déjà montré en premier (matchup.js)
let lastSeen = null; // dernière série terminée, rappelée en haut de l'écran suivant
let showResults = false; // lundi quitté pour le classement et le bracket de l'événement
let exitFlow = () => {};
let seasonEnd = () => {};
let busy = false;

const userTeam = () => teamById(state.career.userTeamId);
const STEP_TEXT = {
  open: "Regional online tournament: double elimination, Swiss stage, groups, then playoffs.",
  kickoff: "The 4 best teams of Open 1 in Europe and North America. The winning region gets one more place at both Majors and the Worlds.",
  major: "International LAN: 16 teams, groups then double-elimination playoffs.",
  window: "Transfer window between the two splits. Offers for your players arrive here.",
  ewc: "16 teams: the best of each region, the title holder and the winner of an 8-team LCQ. Two groups of 8, then single elimination. The biggest first prize of the season.",
  lcq: "Last Chance Qualifier: same format as an Open, and only the winner goes to the Worlds play-in.",
  challengers: "The Worlds of the teams that did not qualify: 32 teams in one Swiss stage of 5 rounds, then the first 8 in single elimination.",
  worlds: "World Championship: play-in, groups and playoffs.",
  promotion: "The last partners of each region defend their licence in a best of 7, against a club that has more points.",
};

// ---------- Entrée / sortie ----------
export function initSeasonFlow({ onExit, onSeasonEnd }) {
  exitFlow = onExit;
  seasonEnd = onSeasonEnd;
  $("f-content").addEventListener("click", onAction);
  $("f-content").addEventListener("change", (e) => {
    if (!e.target.matches("[data-tactic]")) return;
    applyTactic(e.target);
    saveCareer();
  });
}

export function enterSeasonFlow() {
  ensureSeason();
  $("home").style.display = "none";
  $("viewer").style.display = "none";
  $("season-flow").style.display = "block";
  renderFlow();
}

export function closeSeasonFlow() {
  live?.destroy();
  live = null;
  const flow = $("season-flow");
  if (flow) flow.style.display = "none";
}

function leaveFlow() {
  closeSeasonFlow();
  exitFlow();
}

// ---------- Actions (délégation sur le contenu) ----------
async function onAction(e) {
  const layout = e.target.closest("[data-match-layout]")?.dataset.matchLayout;
  if (layout) {
    setPref("matchLayout", layout);
    renderFlow();
    $("f-content").querySelector(`[data-match-layout="${layout}"]`)?.focus();
    return;
  }
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (!act || busy) return;
  busy = true;
  try {
    await ACTIONS[act]?.();
  } finally {
    busy = false;
  }
}

/**
 * Mercato pas encore validé (pré-saison, entre les splits) : rien ne se joue avant la réponse à la pop-up.
 * Validé, les autres clubs réagissent, le récapitulatif montre qui est parti où, puis le match suivant s'enchaîne.
 * @returns {Promise<boolean>} vrai si la saison doit attendre
 */
async function waitForMarket() {
  if (!transferWindowUnfinished()) return false;
  if (transferWindowBlocking()) {
    renderFlow();
    return true;
  }
  if (!(await confirmFinishMarket())) return true;
  // Jeune sur le point de quitter l'académie : la saison attend une décision pour chacun.
  const settled = await settleYoungExits();
  saveCareer();
  if (!settled) return true;
  await askSurpriseOffer();
  // Joueur vendu à la dernière minute : l'effectif est à compléter avant de fermer le mercato.
  if (!finishTransferWindow()) {
    saveCareer();
    selectTab("market");
    leaveFlow();
    return true;
  }
  showOutbids();
  await showMarketRecap({ always: true });
  saveCareer();
  return false;
}

/** Capitaine vendu ou parti pendant un mercato : retour à l'effectif pour en choisir un avant de jouer. */
function captainMissing() {
  if (!needsCaptain(state.career, userTeam())) return false;
  leaveFlow();
  showCaptainSpotlight();
  return true;
}

/** Joueurs du club qui attendent une réponse. */
const waiting = () => waitingPlayers(state.career, userTeam()).length;

const ACTIONS = {
  // Un joueur attend une réponse : la page Messages d'abord.
  replies() {
    selectTab("inbox");
    leaveFlow();
  },
  async playStep() {
    if (await waitForMarket() || waiting() || captainMissing()) return;
    lastSeen = null;
    showResults = false;
    playNext();
    await showMarketRecap(); // fenêtre des Worlds : elle se ferme d'elle-même ici
    saveCareer();
    renderFlow();
  },
  watch() {
    startSeries();
    startLive(nextSeries());
  },
  async result() {
    startSeries();
    lastSeen = nextSeries();
    markSeriesSeen();
    saveCareer();
    renderFlow();
  },
  async skipStep() {
    lastSeen = null;
    skipStep();
    saveCareer();
    renderFlow();
  },
  // Simule le reste de la saison sans regarder, en s'arrêtant à la fenêtre entre les splits tant qu'elle n'est pas validée.
  async simRest() {
    if (await waitForMarket() || waiting() || captainMissing()) return;
    lastSeen = null;
    skipStep();
    while (!seasonFinished()) {
      playNext();
      skipStep();
      if (transferWindowUnfinished() || waiting()) break; // un choix de mercato ou un joueur qui écrit : l'utilisateur décide
    }
    await showMarketRecap();
    saveCareer();
    renderFlow();
  },
  async finish() {
    if (waiting()) return;
    finishSeason();
    saveCareer();
    await openWrapped(lastSeason());
    seasonEnd();
    selectTab("overview"); // le menu de fin de saison
    leaveFlow();
  },
  club() {
    leaveFlow();
  },
  // Le lundi : aller voir le tournoi et en revenir, ou la saison des jeunes.
  results() {
    showResults = !showResults;
    renderFlow();
  },
  academySeason() {
    selectTab("academy");
    leaveFlow();
    showAcademySeason();
  },
  roster() {
    selectTab("roster");
    leaveFlow();
  },
  preContracts() {
    selectTab("market");
    leaveFlow();
  },
  bracket() {
    openBracket(liveView(), playedLines(), userTeam().id, undefined, viewDone() ? [] : upcomingLines());
  },
};

function startLive(series) {
  $("f-title").innerHTML = placedNameHTML(liveView().eventName ?? liveView().title);
  $("f-content").innerHTML = `<div id="live-root"></div>`;
  $("season-flow").classList.add("is-live");
  markScreen("live");
  live = new LiveSeriesView($("live-root"), series, {
    onBracket: (resume) => openBracket(liveView(), playedLines(), userTeam().id, resume, upcomingLines()),
    onDecide: () => saveCareer(),
    onFinish: async () => {
      live = null;
      lastSeen = nextSeries();
      markSeriesSeen();
      saveCareer();
      renderFlow();
    },
  });
}

// ---------- Rendu ----------
export function renderFlow() {
  $("season-flow").classList.remove("is-live");
  const view = liveView();
  // Sans défilement (fit.css) sur ordinateur, y compris l'ouverture de saison et le mercato (betweenView.js).
  markScreen(isTabbed() || (view && view.kind !== "window") ? "event" : "flow");
  // Majors et Worlds : plusieurs régions, la région de chaque structure s'affiche à côté de son nom (teamLink.js).
  $("season-flow").classList.toggle("show-regions", ["kickoff", "major", "ewc", "challengers", "worlds"].includes(view?.kind));
  renderBar();
  if (!view) renderIntro();
  else if (!viewDone(view)) renderPreview(view);
  else renderEventEnd(view);
  if (view && viewDone(view)) showTitle(view, eventData(view)?.ranking?.[0]); // Major ou Worlds gagné : cérémonie, une fois
  showClubEvents(); // maladie longue d'un de ses joueurs : fenêtre d'événement (une fois)
  if (view && !viewDone(view)) showZone(view); // son équipe est dans la zone : pop-up, une fois par événement
}

function renderBar() {
  // Étape affichée : la dernière jouée (en cours ou ses résultats), sinon la première.
  const current = liveView() ? stepNumber() - 1 : 0;
  $("f-progress").textContent = t("{year} · step {step} / {total}", { year: seasonYear(state.career.season), step: current + 1, total: SEASON_STEPS.length });
  $("f-timeline").innerHTML = SEASON_STEPS.map((s, i) => {
    const cls = i < current ? " is-done" : "";
    const aria = i === current ? ` aria-current="step"` : "";
    return `<li><span class="tl-step${cls}"${aria}><small>${t("Split {n}", { n: s.split })}</small><span>${esc(tr(s.title))}</span></span></li>`;
  }).join("");
  $("f-timeline").querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

const button = (act, label, cls = "btn--primary", disabled = false) =>
  `<button class="btn ${cls}" data-act="${act}"${disabled ? " disabled" : ""}>${esc(label)}</button>`;

/** Libellé de l'étape suivante, avec l'Open de la région de l'utilisateur. */
function stepLabel(step) {
  return step.kind === "open" ? `${tr(step.title)} (${userTeam().region})` : placedName(step.title);
}

function renderIntro() {
  const step = nextStep();
  $("f-title").textContent = String(seasonYear(state.career.season));
  if (isTabbed()) {
    const actions = `${button("playStep", t("Start {event}", { event: stepLabel(step) }))}${button("simRest", t("Simulate whole season"), "btn--quiet")}`;
    return void ($("f-content").innerHTML = betweenHTML({ team: userTeam(), next: step, title: stepLabel(step), text: t(STEP_TEXT[step.kind]), actions }));
  }
  $("f-content").innerHTML = `<section class="flow-card">
      <p class="flow-kicker">${t("Next up")}</p>
      <h3>${esc(stepLabel(step))}</h3>
      <p>${esc(t(STEP_TEXT[step.kind]))}</p>
      <p class="hint">${t("Your matches are played live, one by one. Every other match of the event is simulated instantly.")}</p>
      <div class="actions">${button("playStep", t("Start {event}", { event: stepLabel(step) }))}${button("simRest", t("Simulate whole season"), "btn--quiet")}</div>
    </section>`;
}

function renderPreview(view) {
  const s = nextSeries(view);
  const team = userTeam();
  const [a, b] = [teamById(s.a), teamById(s.b)];
  const meanwhile = resultsSince(view, view.cursor);
  const pressure = PRESSURE[view.kind] ?? 0;
  const title = placedName(view.eventName ?? view.title);
  const actions = `<div class="actions">${button("watch", t("Watch live"))}${button("result", t("Show result"), "btn--secondary")}${button("skipStep", t("Skip to end of event"), "btn--quiet")}</div>`;
  const opponent = a.id === team.id ? b : a;
  $("f-title").innerHTML = placedNameHTML(view.eventName ?? view.title);
  if (isTabbed()) {
    if (lastSeen && lastSeen !== shownLast) pickTab("match", "last"); // résultat montré une fois, puis l'onglet choisi reste
    else if (!lastSeen) pickTab("match", view.kind === "ewc" ? "bracket" : "plan"); // soir de match : le bracket et l'enjeu d'abord
    shownLast = lastSeen;
    $("f-content").innerHTML = matchupHTML({
      mine: team, theirs: opponent, pressure, actions, hot: isHot,
      label: `${esc(title)}, ${esc(tr(s.label))}, ${t("Best of {n}", { n: s.bestOf })}`,
      plan: gamePlanHTML(team), report: scoutReportHTML(opponent, team, s.theirStyle), coach: coachChargeHTML(), roster: rosterPanelHTML(pressure),
      bracket: bracketPanelHTML(view, playedLines(view), upcomingLines(view), team.id), standings: liveStandingsHTML(view, team.id), last: lastSeenHTML(),
      groups: view.kind === "ewc" ? pastGroupsHTML(view, playedLines(view), upcomingLines(view), team.id) : "",
    });
    return;
  }
  $("f-content").innerHTML = layoutHTML({
    top: `<section class="flow-card flow-match">
      <p class="flow-kicker">${t("Your next match")} · ${esc(tr(s.label))} · ${t("Best of {n}", { n: s.bestOf })}</p>
      <div class="flow-versus">
        ${sideHTML(a, team.id, pressure)}
        <span class="flow-vs">vs</span>
        ${sideHTML(b, team.id, pressure)}
      </div>
      ${actions}
    </section>`,
    side: lastSeenHTML(),
    main: `<div class="tac-prep">${tacticsHTML(team)}${scoutReportHTML(opponent, team, s.theirStyle)}</div>`,
    bracket: bracketPanelHTML(view, playedLines(view), upcomingLines(view), team.id) + foldedResultsHTML(t("Meanwhile"), meanwhile),
    below: liveStandingsHTML(view, team.id),
  }, pressure);
}

/** Autres résultats de l'événement, repliés : le bracket à côté montre déjà les scores. */
const foldedResultsHTML = (title, lines) =>
  lines.length ? `<details class="flow-results"><summary>${title} (${lines.length})</summary>${resultsHTML(lines)}</details>` : "";

/**
 * Écran d'événement : l'action en haut sur toute la largeur, puis trois colonnes égales (dernier match et roster,
 * plan de jeu ou classement, bracket), et les classements de la région en bas. Petit écran : les blocs s'empilent (liveMatch.css).
 */
const layoutHTML = ({ top, side = "", main, bracket, below = "" }, pressure) =>
  `<div class="flow-layout"><div class="flow-top">${top}</div><div class="flow-main">${main}</div><div class="flow-side-col">${side}${rosterPanelHTML(pressure)}</div><div class="flow-bracket-col">${bracket}</div></div>${below}`;

/**
 * État du roster pendant la saison : titulaires, remplaçants, coach, blessures et note moyenne de la saison en cours.
 * Les titulaires sont ceux qui joueront le prochain match (sim/lineup.js : un blessé sort du trio).
 */
function rosterPanelHTML(pressure) {
  const team = userTeam();
  const players = state.players;
  const stats = liveRun()?.seasonStats ?? {};
  const starters = lineupIds(team, players);
  // Réserve : sous contrat mais hors des 3 + 1 (sim/lineup.js) ; elle ne joue qu'en dernier recours.
  const reserve = squadOf(team, players).reserve.filter((id) => !starters.includes(id));
  const bench = team.playerIds.filter((id) => !starters.includes(id) && !reserve.includes(id));
  const coachId = team.coachId && players[team.coachId] ? team.coachId : null;
  const impact = coachImpact(team, pressure);
  const morale = moraleMalus(team);

  const injury = (p) => {
    const left = injuryEventsLeft(p);
    return left ? ` <span class="injury" title="${t("Out for {n} more event(s)", { n: left })}">${t(absenceLabel(p))} · ${left}</span>` : "";
  };
  const row = (id, role) => {
    const p = players[id];
    const s = stats[id];
    const ovr = ratingPill(overall(p));
    const pos = role === "coach" ? t("Coach") : t(POSITIONS.short[assignedPosition(p)]);
    return `<tr class="fr-row--${role}"><td>${withFace(p, `<b>${playerNameHTML(p)}</b>${injury(p)}`)}</td><td class="dim">${esc(pos)}</td><td class="num">${ovr}</td><td class="num">${s?.games ?? 0}</td><td class="num">${noteOf(s)}</td></tr>`;
  };
  const group = (label, rows) => (rows ? `<tr class="fr-group"><th colspan="5">${esc(label)}</th></tr>${rows}` : "");

  // Le coach qui dépanne apparaît dans les titulaires ; sa ligne de coach reste pour sa note de coaching.
  const coachLine = coachId
    ? `<p class="fr-coach">${esc(starters.includes(coachId) ? t("Coach (plays) · {value} coaching, half effect", { value: Math.round(coachingOf(players[coachId])) }) : t("Coach · {value} coaching", { value: Math.round(coachingOf(players[coachId])) }))} · <b>${playerNameHTML(players[coachId])}</b>
        <span class="flow-coach${impact < 0 ? " is-neg" : ""}">${t("Coach impact {value}", { value: `${impact >= 0 ? "+" : ""}${impact.toFixed(1)}` })}</span></p>`
    : `<p class="fr-coach dim">${t("No coach")}</p>`;
  const moraleLine = morale ? `<p class="flow-alert fr-morale">${t("Morale malus {value}", { value: `-${morale}` })}</p>` : "";

  return `<aside class="flow-roster">
      <div class="fb-head"><div><p class="flow-kicker">${esc(team.name)}</p><h3>${t("Your roster")}</h3></div>
        <span class="fr-rating">${t("Team rating {value}", { value: Math.round(teamRating(team, players)) })}</span></div>
      <table class="sheet fr-table"><thead><tr><th>${t("Player")}</th><th>${t("Pos.")}</th><th class="num">OVR</th><th class="num" title="${t("Games")}">${t("Games")}</th><th class="num">${t("Note")}</th></tr></thead>
        <tbody>${group(t("Starters"), starters.map((id) => row(id, id === coachId ? "coach" : "starter")).join(""))}${group(t("Bench"), bench.map((id) => row(id, "bench")).join(""))}${group(t("Reserve"), reserve.map((id) => row(id, "reserve")).join(""))}</tbody></table>
      ${coachLine}${moraleLine}
    </aside>`;
}

/** Équipe « en état de grâce » pendant l'événement affiché (exploits rares, season/series.js drawEventForm). */
const isHot = (id) => Boolean(liveRun()?.run.hot?.[liveView()?.eventName]?.includes(id));

// Carte d'une équipe avant le match. L'impact du coach dépend de la pression de l'événement (plus fort en LAN).
function sideHTML(team, uid, pressure) {
  const coach = team.coachId ? state.players[team.coachId]?.name : null;
  const impact = coachImpact(team, pressure);
  return `<div class="flow-side${team.id === uid ? " mine" : ""}">
    ${logoHTML(team)}
    <b>${esc(team.name)}</b>
    <span>${t("Team rating {value}", { value: Math.round(team.rating) })}</span>
    <span>${coach ? `${t("Coach")} ${esc(coach)}` : t("No coach")}</span>
    <span class="flow-coach${impact < 0 ? " is-neg" : ""}">${t("Coach impact {value}", { value: `${impact >= 0 ? "+" : ""}${impact.toFixed(1)}` })}</span>
    ${isHot(team.id) ? `<span class="flow-hot" title="${esc(t("This team plays well above its level during this event."))}">${t("In the zone")}</span>` : ""}
  </div>`;
}

/** Rappel du match qui vient de se terminer. */
function lastSeenHTML() {
  if (!lastSeen) return "";
  const uid = userTeam().id;
  const won = lastSeen.winnerId === uid;
  const games = lastSeen.games
    .map((g, i) => `<li>${t("Game {n}", { n: i + 1 })}: ${g.scoreA}-${g.scoreB}${g.overtime ? ` ${t("(OT)")}` : ""}</li>`)
    .join("");
  return `<section class="flow-last ${won ? "is-win" : "is-loss"}">
      <p class="flow-kicker">${t(won ? "Victory" : "Defeat")}</p>
      ${matchCardHTML({ ...lastSeen, teamA: lastSeen.a, teamB: lastSeen.b }, uid)}
      <ol class="flow-games">${games}</ol>
      ${seriesStatsHTML(lastSeen)}
    </section>`;
}

function resultsHTML(lines) {
  const uid = userTeam().id;
  return `<div class="cards">${lines.map((l) => matchCardHTML({ ...l, teamA: l.a, teamB: l.b }, uid)).join("")}</div>`;
}

function renderEventEnd(view) {
  const uid = userTeam().id;
  const next = nextStep();
  const finished = seasonFinished();
  const blocking = view.kind === "window" && !finished && transferWindowBlocking();
  const meanwhile = view.series.length ? resultsSince(view, view.series.length) : [];

  let body;
  /** @type {{ news: string, ranking: string } | null} */ let end = null;
  if (view.kind === "window") {
    body = `<section class="flow-card"><p>${esc(t(STEP_TEXT.window))}</p>
      ${blocking ? `<p class="flow-alert">${t("You have offers or roster decisions waiting. Answer them on the club page before the season resumes.")}</p>` : `<p class="hint">${t(transferWindowUnfinished() ? "Finish your transfer window to resume the season." : "Nothing waiting. The season can resume.")}</p>`}
    </section>`;
  } else {
    const data = eventData(view);
    const absent = !view.series.length;
    const intro = absent ? `<p class="flow-note">${t("Your team is not in this event. Here are the results.")}</p>` : "";
    // Équipe non qualifiée : le mercato est ouvert pendant les Worlds (sim/career.js, openWorldsWindow).
    const worldsWindow = absent && view.kind === "worlds" ? `<p class="flow-note">${t("Transfer window open during the Worlds: go back to the club page to buy, sell or release.")}</p>` : "";
    const atRisk = finished ? 0 : preContractAlertCount();
    const preContracts = atRisk ? `<div class="callout"><p>${t("{n} of your players can sign elsewhere for next season.", { n: atRisk })}</p>${button("preContracts", t("Open pre-contracts"), "btn--secondary")}</div>` : "";
    const extraSlot = view.kind === "kickoff" && data ? `<p>${t("{team} win the Kick-Off: {region} gets one more place at both Majors and the Worlds.", { team: teamLinkHTML(teamById(data.ranking[0])), region: esc(data.region) })}</p>` : "";
    end = { news: `${extraSlot}${intro}${worldsWindow}${preContracts}${lifeReportHTML(view.life)}`, ranking: `<h3>${t(view.kind === "promotion" ? "Licences for next season" : "Final ranking")}</h3>${rankingHTML(view, data, uid)}` };
    body = `${end.news}<section class="flow-event">${end.ranking}</section>`;
  }

  // Avant le LCQ : la sélection nationale (qualifications de la Coupe des nations) se rouvre d'ici.
  const called = isQualifying(state.career) || isContinental(state.career) ? nationalLabel() : "";
  const national = called ? `<button type="button" class="btn btn--secondary" data-national>${esc(called)}</button>` : "";
  const actions = national + (waiting() ? button("replies", t("Reply to your players ({n})", { n: waiting() }))
    : finished
    ? button("finish", t("Finish season"))
    : `${button("playStep", next.kind === "worlds" ? t("Play the Worlds") : next.kind === "promotion" ? t("Play the play-offs") : t("Play {event}", { event: stepLabel(next) }), "btn--primary", blocking)}${button("simRest", t("Simulate rest of season"), "btn--quiet", blocking)}`);
  $("f-title").innerHTML = placedNameHTML(view.eventName ?? view.title);
  // Panneau du bracket aussi en fin d'événement, y compris quand l'équipe n'y joue pas (ex. Worlds sans qualification).
  const top = `<div class="flow-next actions">${actions}</div>`;
  if (view.kind === "window" && isTabbed()) return void ($("f-content").innerHTML = betweenHTML({ team: userTeam(), next, title: stepLabel(next), text: t(blocking ? "You have offers or roster decisions waiting. Answer them on the club page before the season resumes." : STEP_TEXT[next.kind]), actions }));
  if (end && isTabbed()) {
    const pressure = PRESSURE[view.kind] ?? 0;
    if (view.kind === "challengers") {
      $("f-content").innerHTML = cupEndHTML({ data: eventData(view), lines: view.log, uid, title: esc(tr(view.title)), actions: `<div class="actions">${actions}</div>`, news: end.news, bracket: bracketPanelHTML(view, playedLines(view), [], uid), last: view.series.at(-1) });
      return;
    }
    const academy = academyEventOf(view);
    if (academy && !showResults) {
      const after = `<p><b>${t(finished ? "The season is over" : "Next event")}</b><span>${finished ? t("The recap comes next.") : esc(stepLabel(next))}</span></p><div class="actions">${button("results", t("See the event"), "btn--quiet")}${button("roster", t("Prepare the team"), "btn--quiet")}</div>`;
      $("f-content").innerHTML = mondayHTML({ view, team: userTeam(), event: academy, title: esc(mondayTitle(view)), actions: `<div class="actions">${actions}</div>`, next: after });
      return;
    }
    const back = academy ? button("results", t("Back to Monday"), "btn--quiet") : "";
    pickTab("eventEnd", lastSeen ? "last" : "news");
    $("f-content").innerHTML = eventEndHTML({
      title: placedNameHTML(view.eventName ?? view.title), actions: `<div class="actions">${back}${actions}</div>`, ranking: end.ranking,
      bracket: bracketPanelHTML(view, playedLines(view), [], uid),
      tabs: [
        { key: "last", label: t("Last match"), html: lastSeenHTML() }, { key: "news", label: t("This week"), html: end.news },
        { key: "standings", label: t("Standings"), html: standingsHTML(uid) }, { key: "roster", label: t("Roster"), html: rosterPanelHTML(pressure) },
      ],
    });
    return;
  }
  $("f-content").innerHTML = view.kind === "window" ? `${top}${body}${standingsHTML(uid)}` : layoutHTML({
    top, side: lastSeenHTML(), main: body, below: standingsHTML(uid),
    bracket: bracketPanelHTML(view, playedLines(view), [], uid) + foldedResultsHTML(t("Other results"), meanwhile),
  }, PRESSURE[view.kind] ?? 0);
}

/** Barrages de la ligue : chaque match, et à qui va la licence. */
const promotionTiesHTML = (data, uid) => `<ol class="lg-ties">${data.ties.map((x) => `<li>${matchCardHTML({ ...x, bestOf: 7, teamA: x.partner, teamB: x.challenger }, uid)}<p>${x.region} · ${t(x.winnerId === x.partner ? "{team} keep their licence" : "{team} take the licence", { team: esc(teamById(x.winnerId).name) })}</p></li>`).join("")}</ol>`;

/** Classement final compact de l'événement ; le détail est dans la fenêtre « Full bracket ». */
function rankingHTML(view, data, uid) {
  if (!data) return `<p class="hint">${t("No event for your region.")}</p>`;
  if (view.kind === "promotion") return promotionTiesHTML(data, uid);
  if (view.kind === "lcq" && !data.ranking) {
    const w = teamById(data.winnerId);
    return `<ol class="flow-ranking"><li class="${data.winnerId === uid ? "mine" : ""}"><span>1.</span>${logoHTML(w)}<span>${teamLinkHTML(w)}</span><span class="pts">${t("Worlds play-in")}</span></li></ol>`;
  }
  const items = (data.ranking ?? [])
    .map((id, i) => {
      const t = teamById(id);
      const pts = data.points && view.kind !== "challengers" ? `${data.points[id] ?? 0} pts` : view.kind === "lcq" ? (id === data.winnerId ? tr("Worlds play-in") : "") : view.kind === "ewc" ? formatMoney(EVENT_PRIZES.ewc[i] ?? 0) : i || view.kind === "kickoff" ? "" : topText([1, 1]);
      return `<li class="${id === uid ? "mine" : ""}"><span>${rangeText(eventRange(view.kind === "lcq" ? "open" : view.kind, data, i + 1))}</span>${logoHTML(t)}<span>${teamLinkHTML(t)}</span><span class="pts">${pts}</span></li>`;
    })
    .join("");
  return `<ol class="flow-ranking">${items}</ol>`;
}

/**
 * Les deux classements de la région de l'utilisateur (top 8 et l'équipe de l'utilisateur) :
 * classement Major (points des Opens du split en cours, remis à zéro à chaque split) et classement Worlds (total de la saison).
 */
function standingsHTML(uid) {
  const run = liveRun()?.run;
  if (!run) return "";
  const team = userTeam();
  const split = run.splits.find((s) => !s.major);
  const byRegion = Object.fromEntries(run.regions.map((r) => [r, state.teams.filter((x) => x.region === r)]));
  const major = split
    ? raceTableHTML(t("Major {n} ranking", { n: split.split }), majorRace(run, split, state.teams), run.slots?.[team.region] ?? 0, uid, kickoffTeam(run, split.split, team.region))
    : "";
  const worlds = raceTableHTML(t("Worlds ranking"), worldsRace(run, state.teams), (run.worldsQuota?.[team.region] ?? 0) + (worldsBonusRegion(run, byRegion) === team.region ? WORLDS_BONUS_SLOTS : 0), uid);
  return `<div class="flow-races">${major}${worlds}</div>`;
}

/**
 * Classements de qualification pendant un Open ou un Major (Gauthier 03/12/2026 : « voir le classement pour la
 * qualification Major et Worlds quand on joue l'Open ou le Major ») : avant les points de l'événement en cours.
 */
function liveStandingsHTML(view, uid) {
  if (view.kind !== "open" && view.kind !== "major") return "";
  return `<section class="flow-live-races"><h3>${t("Qualification standings")}</h3>
    <p class="hint">${t("Before this event: its points are added when it ends. Highlighted: in the qualifying zone right now. Every region in the Qualification tab.")}</p>
    ${standingsHTML(uid)}</section>`;
}

function raceTableHTML(title, { teams, points }, slots, uid, first = null) {
  const team = userTeam();
  const list = teams.filter((t) => t.region === team.region).sort((x, y) => (points[y.id] ?? 0) - (points[x.id] ?? 0) || y.rating - x.rating);
  const zone = qualifyingZone(list, slots, first);
  const rank = list.findIndex((t) => t.id === uid);
  const shown = list.slice(0, 8);
  if (rank >= 8) shown.push(list[rank]);
  const rows = shown
    .map((t) => {
      const i = list.indexOf(t);
      const cls = [t.id === uid && "mine", zone.has(t.id) && "qualified"].filter(Boolean).join(" ");
      return `<tr${cls ? ` class="${cls}"` : ""}><td>${ordinal(i + 1)}</td><td><span class="cell-team">${logoHTML(t)} ${teamLinkHTML(t)}</span></td><td class="num">${points[t.id] ?? 0}</td></tr>`;
    })
    .join("");
  return `<section class="flow-standings qualif-race"><h3>${esc(title)} · ${esc(team.region)}</h3>
    <table class="sheet"><thead><tr><th>#</th><th>${t("Team")}</th><th class="num">${t("Points")}</th></tr></thead><tbody>${rows}</tbody></table></section>`;
}
