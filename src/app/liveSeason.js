// Saison jouée match par match : couche application entre le runner (pur) et l'interface.
// L'état vit dans state.career.currentRun et se sauvegarde avec la carrière :
//   { run, seasonStats, view }
//   view = { stepId, kind, title, eventName, series, log, cursor, injuries }
//   injuries = joueurs de l'utilisateur blessés à la fin de l'étape (sim/injuries.js)
//   series = matchs de l'équipe de l'utilisateur dans l'événement (avec le compte rendu de chaque manche)
//   log = tous les matchs de cet événement, dans l'ordre où ils se jouent
import { state, teamById } from "./state.js";
import { rateTeam } from "../domain/clubs/rating.js";
import { applySeason, openMidSeasonWindow, openWorldsWindow, mustHandleMarket, mustFinishMarket, progressDuringSeason, finishUserWindow } from "./career.js";
import { coachModifier } from "../domain/clubs/coachInfluence.js";
import { lineupIds, teamRating, rememberStarters } from "../domain/clubs/lineup.js";
import { snapshotWorld } from "../infra/persistence/careerStore.js";
import { advanceInjuries, advanceIllnesses, healAll } from "../domain/players/injuries.js";
import { academyAfterStep, endAcademyCallUps } from "../domain/academy/academy.js";
import { seasonGoals } from "../domain/clubs/objectives.js";
import { advanceAdaptation } from "../domain/players/adaptation.js";
import { ADAPTATION } from "../domain/players/languages.js";
import { makeGameRecorder } from "../domain/competition/match/gameRecorder.js";
import { seriesTimeouts } from "../domain/competition/match/matchEngine.js";
import {
  SEASON_STEPS, createSeasonRun, currentStep, isRunFinished, playNextStep, seasonResult,
  openName, majorName, lcqName, WORLDS_NAME,
} from "../domain/competition/season/seasonRunner.js";

const userTeam = () => teamById(state.career.userTeamId);
export const liveRun = () => state.career?.currentRun ?? null;
export const liveView = () => liveRun()?.view ?? null;

/** Démarre la saison en cours si besoin, ou reprend celle de la sauvegarde. */
export function ensureSeason() {
  const career = state.career;
  if (!career.currentRun) {
    state.seasonStats = {};
    seasonGoals(career, state.teams, state.players); // objectifs de la saison, sur les rosters du premier match
    rememberStarters(state.teams, state.players); // titulaires du premier match : ils gardent leur place (sim/lineup.js)
    career.currentRun = { run: createSeasonRun(state.teams, career.season, career.regionSlots ?? null), seasonStats: state.seasonStats, view: null };
  }
  state.seasonStats = career.currentRun.seasonStats;
  // Détail des qualifs ouvertes gardé pour la région de l'utilisateur seulement (saison/seasonRunner.js).
  career.currentRun.run.detailRegion ??= userTeam()?.region ?? null;
  return career.currentRun;
}

/** Étape suivante à jouer (null si la saison est terminée). */
export const nextStep = () => (liveRun() ? currentStep(liveRun().run) : SEASON_STEPS[0]);
export const seasonFinished = () => Boolean(liveRun()) && isRunFinished(liveRun().run);
export const stepNumber = () => (liveRun()?.run.stepIndex ?? 0);

/** Nom de l'événement suivi par l'utilisateur pour une étape (son Open régional, le Major, etc.). */
function userEventName(step, team) {
  if (step.kind === "open") return openName(step.open, team.region);
  if (step.kind === "major") return majorName(step.split);
  if (step.kind === "lcq") return lcqName(team.region);
  if (step.kind === "worlds") return WORLDS_NAME;
  return null;
}

/** Vrai si toutes les séries de l'utilisateur de l'étape affichée ont été vues. */
export const viewDone = (view = liveView()) => !view || view.cursor >= view.series.length;
export const nextSeries = (view = liveView()) => (view && !viewDone(view) ? view.series[view.cursor] : null);

/**
 * Joue l'étape suivante. Les matchs de l'utilisateur gardent leur timeline pour le direct,
 * les autres ne gardent que le score. Renvoie la nouvelle vue.
 */
export function playNext() {
  // Mercato en 3 phases : l'écran de saison exige d'abord la validation du mercato (mustFinishMarket) ;
  // il ne reste ici que la fenêtre des Worlds, close d'elle-même au match suivant.
  finishUserWindow();
  const live = ensureSeason();
  const step = currentStep(live.run);
  if (!step) return null;
  const team = userTeam();
  const eventName = userEventName(step, team);
  const mine = (s) => s.a.id === team.id || s.b.id === team.id;

  // Les timelines de l'étape précédente ne servent plus : on allège la sauvegarde.
  for (const s of live.view?.series ?? []) s.games = s.games.map(({ ball, events, ...rest }) => rest);

  const view = { stepId: step.id, kind: step.kind, title: step.title, eventName, series: [], log: [], cursor: 0 };
  const onSeries = (s) => {
    if (s.eventName !== eventName) return;
    const line = {
      id: s.match?.id ?? null, label: s.match?.label ?? "", round: s.match?.round ?? 0, bestOf: s.bestOf,
      a: s.a.id, b: s.b.id, scoreA: s.scoreA, scoreB: s.scoreB, winnerId: s.winnerId, mine: mine(s),
    };
    view.log.push(line);
    if (line.mine) view.series.push({ ...line, logIndex: view.log.length - 1, games: s.games, timeouts: seriesTimeouts(s.games) });
  };

  if (step.kind === "window") openMidSeasonWindow();
  const onGame = makeGameRecorder({ withBall: (g) => g.a.id === team.id || g.b.id === team.id });
  playNextStep(live.run, state.teams, { rate: rateTeam, onGame, onSeries });
  progressDuringSeason(step.kind); // progression continue après chaque Open et Major (sim/career.js)
  // Adaptation des joueurs arrivés d'une autre région : un pas après chaque événement (pas après la fenêtre).
  if (step.kind !== "window") {
    advanceAdaptation(state.teams, state.players, ADAPTATION.gainPerEvent);
    state.career.adaptationEvents = (state.career.adaptationEvents ?? 0) + 1;
  }
  // Blessures : la fenêtre entre les splits ne fait que reposer les blessés ; après les Worlds, l'intersaison soigne tout.
  const injured = advanceInjuries(state.teams, state.players, { rollNew: step.kind !== "window" && step.kind !== "worlds" });
  view.injuries = injured.filter((id) => team.playerIds.includes(id));
  // Académies : retour des jeunes appelés si le blessé est guéri, appels des équipes IA, événement du circuit académique.
  academyAfterStep(step);
  // Maladies longues (section 7) : celles des joueurs de l'utilisateur s'annoncent dans la fenêtre d'événements.
  const illness = advanceIllnesses(state.teams, state.players, { rollNew: step.kind !== "window" && step.kind !== "worlds" });
  queueDramas([
    ...illness.fallen.filter((x) => team.playerIds.includes(x.id)).map((x) => ({ kind: "illness", id: x.id, params: { events: x.events } })),
    ...illness.recovered.filter((x) => team.playerIds.includes(x.id)).map((x) => ({ kind: "illnessReturn", id: x.id, params: { loss: x.ovrLoss } })),
  ], team.id, step.id);
  rememberStarters(state.teams, state.players); // titulaires de l'événement suivant (après blessures et mercato)
  for (const t of state.teams) t.rating = teamRating(t, state.players);
  snapshotWorld(state.career);
  if (step.kind === "worlds") openWorldsWindow(live.run.worlds.field); // équipe non qualifiée : mercato pendant les Worlds
  live.view = view;
  return view;
}

/** Nombre de drames gardés en mémoire (les plus anciens, déjà vus, partent). */
const MAX_DRAMAS = 20;

/**
 * Ajoute des drames du club de l'utilisateur à career.dramas (montrés par ui/clubEventModal.js, une fois).
 * @param {{ kind: string, id: string, params: Record<string, number> }[]} items
 * @param {string} teamId
 * @param {string} stepId
 */
function queueDramas(items, teamId, stepId) {
  if (!items.length) return;
  const career = state.career;
  const list = (career.dramas ??= []);
  for (const x of items) {
    list.push({ key: `${career.season}-${stepId}-${x.kind}-${x.id}`, kind: x.kind, teamId, params: { ...x.params, name: state.players[x.id]?.name ?? x.id }, seen: false });
  }
  career.dramas = list.slice(-MAX_DRAMAS);
}

/** Marque la série en cours comme vue (regardée en direct ou résultat affiché directement). */
export function markSeriesSeen() {
  const view = liveView();
  if (view && !viewDone(view)) view.cursor++;
}

/** Passe tous les matchs restants de l'étape affichée. */
export function skipStep() {
  const view = liveView();
  if (view) view.cursor = view.series.length;
}

/** Matchs de l'événement joués depuis le match précédent de l'utilisateur jusqu'à celui-ci (exclus). */
export function resultsSince(view, seriesIndex) {
  const from = seriesIndex > 0 ? view.series[seriesIndex - 1].logIndex + 1 : 0;
  const to = seriesIndex < view.series.length ? view.series[seriesIndex].logIndex : view.log.length;
  return view.log.slice(from, to);
}

/** Matchs de l'événement déjà joués du point de vue de l'utilisateur (aucun résultat à venir dévoilé). */
export function playedLines(view = liveView()) {
  if (!view) return [];
  return viewDone(view) ? view.log : view.log.slice(0, view.series[view.cursor].logIndex);
}

/**
 * Matchs du même tour que le prochain match de l'utilisateur, à partir de celui-ci.
 * Les affiches sont déjà connues : l'interface les montre sans score.
 */
export function upcomingLines(view = liveView()) {
  const next = nextSeries(view);
  if (!next) return [];
  const out = [];
  for (const l of view.log.slice(next.logIndex)) {
    if (l.round !== next.round) break;
    out.push(l);
  }
  return out;
}

/** Données complètes de l'événement de la vue (pour les tableaux de fin d'étape). */
export function eventData(view = liveView()) {
  const run = liveRun()?.run;
  if (!run || !view) return null;
  const step = SEASON_STEPS.find((s) => s.id === view.stepId);
  if (step.kind === "open") return run.splits[step.split - 1].opens.find((o) => o.name === view.eventName) ?? null;
  if (step.kind === "major") return run.splits[step.split - 1].major;
  if (step.kind === "lcq") return run.worldsPrep?.lcq.find((l) => lcqName(l.region) === view.eventName) ?? null;
  if (step.kind === "worlds") return run.worlds;
  return null;
}

/** Points de la saison en cours (pour le classement régional affiché entre les étapes). */
export const liveTotals = () => liveRun()?.run.totals ?? {};

/** Clôt la saison : budgets, intersaison, historique. La saison a été vue en direct. */
export function finishSeason() {
  const live = liveRun();
  endAcademyCallUps({ all: true }); // les jeunes appelés en urgence rentrent à l'académie
  healAll(state.players); // intersaison : tout le monde revient en forme
  applySeason(seasonResult(live.run));
  state.career.currentRun = null;
  state.career.seenSeason = true;
}

// ---------- Fenêtre de transferts et coach (sim/career.js, sim/coach.js) ----------

/** Vrai si l'utilisateur doit encore répondre à des offres ou compléter son roster avant de reprendre la saison. */
export const transferWindowBlocking = () => mustHandleMarket();

/** Vrai si l'utilisateur doit valider la fin de son mercato avant le match suivant (les IA réagissent alors). */
export const transferWindowUnfinished = () => mustFinishMarket();

/** Valide la fin du mercato de l'utilisateur (phase 3 : réactions des IA). Vrai si la fenêtre vient d'être close. */
export const finishTransferWindow = () => finishUserWindow();

/** Impact du coach sur la note d'équipe pour un niveau de pression donné. */
export const coachImpact = (team, pressure) => coachModifier(team, state.players, pressure, lineupIds(team, state.players));
