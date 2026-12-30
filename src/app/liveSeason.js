// Saison jouée match par match : couche application entre le runner (pur) et l'interface.
// L'état vit dans state.career.currentRun et se sauvegarde avec la carrière :
//   { run, seasonStats, view, pending }
//   pending = étape simulée dont l'utilisateur n'a pas vu tous les matchs : graine et choix, pour la rejouer (absent sinon)
//   view = { stepId, kind, title, eventName, series, log, cursor, injuries }
//   injuries = joueurs de l'utilisateur blessés à la fin de l'étape (sim/injuries.js)
//   series = matchs de l'équipe de l'utilisateur dans l'événement (avec le compte rendu de chaque manche)
//   log = tous les matchs de cet événement, dans l'ordre où ils se jouent
import { ewcHolderOf } from "../domain/competition/season/ewc.js";
import { state, teamById } from "./state.js";
import { isOrg, ovrOf } from "../domain/players/players.js";
import { rateTeam } from "../domain/clubs/rating.js";
import { applySeason, openMidSeasonWindow, openWorldsWindow, mustHandleMarket, mustFinishMarket, closeCups, updatePreContracts, progressDuringSeason, finishUserWindow } from "./career.js";
import { coachModifier } from "../domain/clubs/coachInfluence.js";
import { lineupIds, teamRating, rememberStarters } from "../domain/clubs/lineup.js";
import { snapshotWorld } from "../infra/persistence/careerStore.js";
import { payPrizes } from "./seasonRewards.js";
import { leagueOf } from "./league.js";
import { PROMOTION_NAME } from "../domain/competition/season/seasonRunner.js";
import { trackAmateurTeam } from "../domain/clubs/myTeam.js";
import { officeAfterEvent, trainingEffects, hasStaff } from "../domain/clubs/clubOffice.js";
import { OFFICE } from "../domain/rules/officeRules.js";
import { eventNews, pressEffect, sendMessage } from "../domain/career/inbox.js";
import { drawDilemma } from "../domain/career/dilemmas.js";
import { recordSeries } from "../domain/history/clubRecords.js";
import { checkAfterEvent } from "../domain/career/challenges.js";
import { isComeback } from "../domain/competition/match/seriesStats.js";
import { refreshScouts } from "../domain/market/scouting.js";
import { afterEvent, fatigueMalus, recordForm, restEveryone } from "../domain/clubs/teamLife.js";
import { advanceInjuries, healAll, isInjured } from "../domain/players/injuries.js";
import { academyAfterStep, academyCircuit, endAcademyCallUps } from "../domain/academy/academy.js";
import { academyMessages } from "../domain/academy/academyNews.js";
import { academyRecordsOf } from "../domain/academy/academyRecords.js";
import { seasonGoals } from "../domain/clubs/objectives.js";
import { advanceAdaptation } from "../domain/players/adaptation.js";
import { ADAPTATION } from "../domain/players/languages.js";
import { makeGameRecorder, rerecord } from "../domain/competition/match/gameRecorder.js";
import { favouriteStyle, styleEdge, gameBonus, opponentStyle, defaultTactics, newPlan, lineupAt, styleAt } from "../domain/competition/match/tactics.js";
import { amateurPlayer } from "../domain/competition/season/amateurs.js";
import { TACTICS } from "../domain/rules/matchRules.js";
import { COACH_JOBS, coachBeforeGame, coachCalls, coachDoing, coachTactics, coachTraining, undoCoachFrom } from "../domain/clubs/headCoach.js";
import { mixSeed, seededRng, withRandom } from "../shared/random.js";
import { seriesTimeouts } from "../domain/competition/match/matchEngine.js";
import { RULES } from "../domain/competition/season/tournaments.js";
import {
  SEASON_STEPS, createSeasonRun, currentStep, isRunFinished, playNextStep, seasonResult,
  outOfWorlds, openName, majorName, KICKOFF_NAME, EWC_NAME, lcqName, CHALLENGERS_NAME, WORLDS_NAME,
} from "../domain/competition/season/seasonRunner.js";

const userTeam = () => teamById(state.career.userTeamId);
import { liveWorld } from "./world.js";
import { closeContinental } from "../domain/competition/fifae.js";
import { closeQualification } from "../domain/competition/national.js";
export const liveRun = () => state.career?.currentRun ?? null;
export const liveView = () => liveRun()?.view ?? null;

/** Démarre la saison en cours si besoin, ou reprend celle de la sauvegarde. */
export function ensureSeason() {
  const career = state.career;
  if (!career.currentRun) {
    closeCups(); // tournois d'intersaison pas joués : ils se jouent sans l'utilisateur
    state.seasonStats = {};
    seasonGoals(career, state.teams, state.players); // objectifs de la saison, sur les rosters du premier match
    rememberStarters(state.teams, state.players); // titulaires du premier match : ils gardent leur place (sim/lineup.js)
    career.currentRun = { run: createSeasonRun(state.teams, career.season, career.regionSlots ?? null, career.slotSeeds ?? null, ewcHolderOf(career)), seasonStats: state.seasonStats, view: null };
  }
  state.seasonStats = career.currentRun.seasonStats;
  career.currentRun.run.partners ??= [...leagueOf(career).partners]; // licences de la saison (ligue des partenaires)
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
  if (step.kind === "kickoff") return KICKOFF_NAME;
  if (step.kind === "major") return majorName(step.split);
  if (step.kind === "ewc") return EWC_NAME;
  if (step.kind === "lcq") return lcqName(team.region);
  if (step.kind === "challengers") return CHALLENGERS_NAME;
  if (step.kind === "worlds") return WORLDS_NAME;
  if (step.kind === "promotion") return PROMOTION_NAME;
  return null;
}

/** Vrai si toutes les séries de l'utilisateur de l'étape affichée ont été vues. */
export const viewDone = (view = liveView()) => !view || view.cursor >= view.series.length;
export const nextSeries = (view = liveView()) => (view && !viewDone(view) ? view.series[view.cursor] : null);

/**
 * Joue l'étape suivante. Les matchs de l'utilisateur gardent leur timeline pour le direct,
 * les autres ne gardent que le score. Renvoie la nouvelle vue.
 *
 * L'événement est simulé d'avance, puis rejoué à l'identique depuis son début (même graine) à chaque choix de l'utilisateur :
 * ce qu'il a déjà vu ne change pas, la suite tient compte du choix. live.pending garde de quoi rejouer ; les effets de
 * l'étape (progression, blessures, prix...) attendent que l'utilisateur ait vu tous ses matchs (completeStep).
 */
export function playNext() {
  completeStep();
  // Mercato en 3 phases : l'écran de saison exige d'abord la validation du mercato (mustFinishMarket) ;
  // il ne reste ici que la fenêtre des Worlds, close d'elle-même au match suivant.
  finishUserWindow();
  const live = ensureSeason();
  const step = currentStep(live.run);
  if (!step) return null;
  if (step.kind === "window") openMidSeasonWindow();
  if (step.kind === "worlds") closeContinental(state.career); // FIFAe : Continental fini avant les Worlds
  if (step.kind === "lcq") closeQualification(state.career, liveWorld()); // Coupe des nations : qualifications finies avant le LCQ
  live.view = null;
  live.pending = { stepId: step.id, seed: Math.floor(Math.random() * 2 ** 32), before: snapshotStep(live), seen: 0, plans: {}, rules: RULES };
  simulateStep();
  if (viewDone()) completeStep(); // aucun match de l'utilisateur
  return live.view;
}

/** Ce qu'une étape change dans la saison, pour la rejouer depuis son début. */
function snapshotStep({ run, seasonStats }) {
  const { stepIndex, totals, majorPoints, hot, hotBoost, amateurs, slots, kickoff } = run;
  const split = run.splits[(currentStep(run)?.split ?? 1) - 1];
  return structuredClone({ slots, kickoff: kickoff ?? null, stepIndex, totals, majorPoints, hot: hot ?? null, hotBoost: hotBoost ?? null, amateurs: amateurs ?? null, splitPoints: split.splitPoints, opens: split.opens.length, worldsPrep: run.worldsPrep, seasonStats });
}

function rewindStep(live, step) {
  if (step.kind === "promotion") { // les Worlds sont joués : seuls les barrages reviennent en arrière
    const { stepIndex, seasonStats } = structuredClone(live.pending.before);
    Object.assign(live.run, { stepIndex, promotion: null });
    live.seasonStats = state.seasonStats = seasonStats;
    return;
  }
  const { splitPoints, opens, seasonStats, ...rest } = structuredClone(live.pending.before);
  const split = live.run.splits[step.split - 1];
  Object.assign(live.run, rest, { worlds: null, ...(["ewc", "challengers"].includes(step.kind) ? { [step.kind]: null } : {}) });
  split.splitPoints = splitPoints;
  split.opens.length = opens;
  if (step.kind === "major") split.major = null;
  live.seasonStats = state.seasonStats = seasonStats;
}

const personOf = (id) => state.players[id] ?? amateurPlayer(id);

/** Simule l'étape en attente, choix de l'utilisateur compris, et refait la vue sans bouger le curseur. */
function simulateStep() {
  const live = liveRun();
  const { pending } = live;
  const step = SEASON_STEPS.find((s) => s.id === pending.stepId);
  const team = userTeam();
  const eventName = userEventName(step, team);
  const previous = live.view;
  // Tournoi commencé avant un changement de format : il se termine comme il a été simulé, sans le rejouer.
  // De même pour un Major ou un LCQ commencé avant l'arrivée des équipes amateurs.
  const { run } = live;
  const prosOnly = (step.kind === "major" && !run.splits[step.split - 1].major?.openToAmateurs) || (step.kind === "lcq" && !run.worldsPrep?.openToAmateurs);
  // Et une Utopia Cup commencée avec les invitations au niveau : la rejouer changerait les équipes engagées.
  const oldCup = step.kind === "challengers" && !run.challengers?.byPoints;
  if (previous && (pending.rules !== RULES || prosOnly || oldCup)) return;
  const cursor = previous?.cursor ?? 0;
  if (previous) rewindStep(live, step);

  const view = { stepId: step.id, kind: step.kind, title: step.title, eventName, rules: RULES, series: [], log: [], cursor };
  const isMine = (s) => s.a.id === team.id || s.b.id === team.id;
  const onSeries = (s) => {
    if (s.eventName !== eventName) return;
    const line = {
      id: s.match?.id ?? null, label: s.match?.label ?? "", round: s.match?.round ?? 0, bestOf: s.bestOf,
      a: s.a.id, b: s.b.id, scoreA: s.scoreA, scoreB: s.scoreB, winnerId: s.winnerId, mine: isMine(s),
    };
    view.log.push(line);
    if (!line.mine) return;
    const k = view.series.length;
    const plan = plans[k] ?? planOf(k);
    view.series.push({
      ...line, logIndex: view.log.length - 1, games: s.games, timeouts: timeoutsOf(s.games, plan, s.a.id === team.id ? 0 : 1), theirStyle: pending.styles[k],
      coachCalls: coachCalls(plan).filter((c) => c.game < s.games.length),
    });
  };
  pending.styles = [];
  pending.coachTactics = []; // plan de jeu du coach pour chaque série, s'il a la main
  const jobs = { tactics: Boolean(bossOf("tactics")), bench: Boolean(bossOf("bench")) };
  const boss = bossOf("tactics") ?? bossOf("bench");
  const plans = []; // plan suivi par chaque série, choix du coach compris
  let started = 0;
  // Série de l'utilisateur : manches déjà vues reprises telles quelles, les suivantes avec ses choix.
  const direct = (s) => {
    if (s.eventName !== eventName || !isMine(s)) return null;
    const k = started++;
    const side = s.a.id === team.id ? 0 : 1;
    const opponent = side === 0 ? s.b : s.a;
    const theirs = opponent.playerIds.map(personOf).filter(Boolean).slice(0, 3);
    const styleRng = seededRng(mixSeed(pending.seed, k + 1));
    const theirStyle = (pending.styles[k] = opponentStyle(opponent.amateur ? theirs : lineupIds(opponent, state.players).map(personOf), styleRng));
    const coachRng = (game) => seededRng(mixSeed(pending.seed, k + 1, 1000 + game));
    if (boss && jobs.tactics) {
      const known = hasStaff(state.career, "analyst") ? theirStyle : favouriteStyle(theirs);
      pending.coachTactics[k] = coachTactics(boss, { trio: currentLineup().map(personOf), theirStyle: known, rng: coachRng(0) });
    }
    const plan = (plans[k] = planOf(k));
    if (k === cursor) undoCoachFrom(plan, pending.seen); // manches pas encore vues : le coach les revoit
    return {
      stored: k < cursor ? previous.series[k].games : k === cursor && pending.seen ? previous.series[k].games.slice(0, pending.seen) : [],
      onStored: rerecord,
      isolate: (game, play) => withRandom(seededRng(mixSeed(pending.seed, k + 1, game + 1)), play),
      rate(games) {
        if (boss) {
          const before = lineupAt(plan.lineup, plan, games.length);
          coachBeforeGame(boss, plan, {
            games, side, bestOf: s.bestOf, big: ["kickoff", "major", "ewc", "worlds"].includes(step.kind), trio: before.map(personOf), bench: benchOf(before).filter((id) => id !== boss.id).map(personOf),
            level: (p) => ovrOf(p) - fatigueMalus(p), theirStyle, gap: () => rateTeam(team, s.pressure, before).avg - s.rate(opponent, s.pressure).avg, rng: coachRng(games.length), jobs,
          });
        }
        const lineup = lineupAt(plan.lineup, plan, games.length);
        const bonus = gameBonus({ plan: withCoachTimeout(plan, games, side), side, games, mine: lineup.map(personOf), theirs, theirStyle, rng: Math.random });
        const rated = rateTeam(team, s.pressure, lineup);
        const analyst = hasStaff(state.career, "analyst") && styleEdge(styleAt(plan, games.length), theirStyle) > 0 ? OFFICE.effects.analystEdge : 0;
        const other = s.rate(opponent, s.pressure);
        const ratings = rated.ratings.map((x) => (x.id === bonus.motivated ? { ...x, r: x.r + TACTICS.timeout.motivate } : x));
        const mine = { ...rated, ratings, avg: rated.avg + bonus.mine + analyst + pressEffect(state.career).mine + (bonus.motivated ? TACTICS.timeout.motivate / ratings.length : 0) };
        const their = { ...other, avg: other.avg + bonus.theirs + pressEffect(state.career).theirs };
        return { ra: side === 0 ? mine : their, rb: side === 0 ? their : mine, demolisher: plan.tactics.demolisher ?? null };
      },
    };
  };
  const onGame = makeGameRecorder({ withBall: isMine });
  withRandom(seededRng(pending.seed), () => playNextStep(live.run, state.teams, { rate: rateTeam, onGame, onSeries, direct }));
  live.view = view;
}

/** Effets de l'étape, une fois tous les matchs de l'utilisateur vus. Sans effet si c'est déjà fait. */
function completeStep() {
  const live = liveRun();
  if (!live?.pending) return;
  const { view } = live;
  const step = SEASON_STEPS.find((s) => s.id === live.pending.stepId);
  const team = userTeam();
  const before = live.pending.before.seasonStats;
  const lineup = live.pending.plans[view.series.length - 1]?.lineup ?? currentLineup();
  delete live.pending;
  // Les timelines ne servent plus : on allège la sauvegarde. La dernière série reste, pour ses statistiques.
  for (const s of view.series.slice(0, -1)) s.games = s.games.map(({ ball, events, form, ratings, ...rest }) => rest);
  // Kick-Off : un week-end en plus dans la semaine de l'Open 1. Il compte pour la forme et les stats, pas pour l'usure.
  if (step.kind === "kickoff") return completeSideEvent(view, team, before);
  // Esports World Cup : un tournoi à part, sans usure ni blessure. Ses prix sont versés tout de suite.
  if (step.kind === "ewc") {
    completeSideEvent(view, team, before);
    payPrizes(live.run);
    return snapshotWorld(state.career);
  }
  // Utopia Cup : ni usure ni blessure. Ses prix sont versés, et les Worlds repartent de stats à part (MVP des Worlds).
  if (step.kind === "challengers") {
    completeSideEvent(view, team, before);
    payPrizes(live.run);
    live.preWorldsStats = structuredClone(state.seasonStats ?? {});
    return snapshotWorld(state.career);
  }
  // Barrages de la ligue : la saison est finie, leurs stats ne changent ni les notes ni les trophées.
  if (step.kind === "promotion") {
    for (const s of view.series) {
      const won = s.winnerId === team.id;
      recordSeries(state.career, s.a === team.id ? s.b : s.a, won);
      const key = s.a === team.id
        ? won ? "Licence saved! The club stays a league partner." : "We lost our licence. The league still pays half of our fixed share next season."
        : won ? "The licence is ours! We are a league partner from next season." : "So close to a licence. We will try again next season.";
      sendMessage(state.career, { from: "board", step: step.title, key, params: {}, topic: won ? "boardHappy" : "boardAngry", open: true, tab: "league" });
    }
    live.seasonStats = state.seasonStats = before;
    return snapshotWorld(state.career);
  }
  progressDuringSeason(step.kind); // progression continue après chaque Open et Major (sim/career.js)
  // Adaptation des joueurs arrivés d'une autre région : un pas après chaque événement (pas après la fenêtre).
  if (step.kind !== "window") {
    advanceAdaptation(state.teams, state.players, ADAPTATION.gainPerEvent);
    state.career.adaptationEvents = (state.career.adaptationEvents ?? 0) + 1;
  }
  // Forme du moment de tous les joueurs, puis vie de l'équipe de l'utilisateur (domain/clubs/teamLife.js).
  if (step.kind !== "window") recordForm(state.players, state.seasonStats, before);
  const games = Object.fromEntries(team.playerIds.map((id) => [id, (state.seasonStats[id]?.games ?? 0) - (before[id]?.games ?? 0)]));
  const field = step.kind === "major" ? live.run.splits[step.split - 1].major?.field ?? null : null;
  const boss = bossOf("training");
  if (boss && step.kind !== "window") coachTraining(boss, team.playerIds.map((id) => state.players[id]).filter(Boolean));
  view.life = afterEvent(state.career, { teams: state.teams, players: state.players }, { kind: step.kind, field, games, lineup }, trainingEffects(state.career, step.id));
  refreshScouts(state.career);
  // Rivalités, succès et défi (domain/history/clubRecords.js, domain/career/challenges.js).
  const wonSeries = view.series.filter((s) => s.winnerId === team.id);
  for (const s of view.series) recordSeries(state.career, s.a === team.id ? s.b : s.a, s.winnerId === team.id);
  if (step.kind !== "window") trackAmateurTeam({ lineup });
  // Supporters, conseil et sponsor de l'org de l'utilisateur.
  if (step.kind !== "window" && isOrg(team)) {
    const event = eventData(view);
    const place = step.kind === "lcq" ? null : (event?.ranking?.indexOf(team.id) ?? -1) + 1 || null;
    officeAfterEvent(state.career, { kind: step.kind, place, played: inEvent(view) }, { goal: state.career.goals?.byTeam?.[team.id] ?? null });
  }
  if (step.kind !== "window") checkAfterEvent(state.career, { run: live.run, team, players: state.players, comeback: wonSeries.some((s) => isComeback(s.games)) });
  // Blessures : la fenêtre entre les splits ne fait que reposer les blessés ; après les Worlds, l'intersaison soigne tout.
  const injured = advanceInjuries(state.teams, state.players, { rollNew: step.kind !== "window" && step.kind !== "worlds" });
  view.injuries = injured.filter((id) => team.playerIds.includes(id));
  // Messages, presse et réseaux (domain/career/inbox.js).
  if (step.kind !== "window") {
    const ranking = step.kind === "lcq" ? [] : eventData(view)?.ranking ?? []; // LCQ : seul le vainqueur compte
    const next = currentStep(live.run);
    const best = [...team.playerIds].sort((a, b) => (state.players[b]?.recent?.at(-1) ?? 0) - (state.players[a]?.recent?.at(-1) ?? 0))[0];
    eventNews(state.career, {
      kind: step.kind, title: step.title, next, place: ranking.indexOf(team.id) + 1 || null, played: inEvent(view),
      winner: teamById(ranking[0] ?? eventData(view)?.winnerId)?.name ?? "", team, players: state.players, star: state.players[best]?.name ?? "",
      life: view.life, injuries: view.injuries, debuts: team.playerIds.filter((id) => !before[id]?.games && games[id] > 0 && state.players[id]?.proYears === 0 && state.players[id].recent?.length === 1),
    });
  }
  if (step.kind !== "window" && step.kind !== "worlds") drawDilemma(state.career, team, { teams: state.teams, players: state.players }, step.title);
  // Académies : retour des jeunes appelés si le blessé est guéri, appels des équipes IA, événement du circuit académique.
  academyAfterStep(step);
  tellAcademy(step.id);
  rememberStarters(state.teams, state.players); // titulaires de l'événement suivant (après blessures et mercato)
  for (const t of state.teams) t.rating = teamRating(t, state.players);
  updatePreContracts(outOfWorlds(live.run, state.teams), step.kind);
  snapshotWorld(state.career);
  if (step.kind === "worlds") openWorldsWindow(live.run.worlds.field); // équipe non qualifiée : mercato pendant les Worlds
}

/** Grands moments de l'académie, dans les messages (academy/academyNews.js). stepId : étape jouée ; vide en fin de saison. */
export function tellAcademy(stepId = "") {
  const { career } = state;
  if (!career.academy) return;
  const event = academyCircuit().events.find((e) => (e.step ?? e.id) === stepId && e.ranking.includes(career.userTeamId));
  const messages = academyMessages({ event, titles: academyRecordsOf(career)[career.userTeamId]?.titles ?? [], season: career.season, kids: career.academy.players, teamId: career.userTeamId });
  for (const m of messages) sendMessage(career, { ...m, from: "academy", step: event?.title ?? "End of season", tab: "academy" });
}

/** Effets du Kick-Off, de l'Esports World Cup et de l'Utopia Cup : forme, rivalités et réactions, si le club y était. */
function completeSideEvent(view, team, before) {
  recordForm(state.players, state.seasonStats, before);
  for (const s of view.series) recordSeries(state.career, s.a === team.id ? s.b : s.a, s.winnerId === team.id);
  const ranking = eventData(view)?.ranking ?? [];
  const best = [...team.playerIds].sort((a, b) => (state.players[b]?.recent?.at(-1) ?? 0) - (state.players[a]?.recent?.at(-1) ?? 0))[0];
  eventNews(state.career, {
    kind: view.kind, title: view.title, next: currentStep(liveRun().run), place: ranking.indexOf(team.id) + 1 || null, played: view.series.length > 0,
    winner: teamById(ranking[0])?.name ?? "", team, players: state.players, star: state.players[best]?.name ?? "", life: null, injuries: [], debuts: [],
  });
}

/** Matchs du club dans le tournoi lui-même, sans le barrage joué juste avant (season/tiebreak.js). */
const inEvent = (view) => view.series.some((s) => !s.id?.startsWith("tb"));

// ---------- Choix de l'utilisateur pendant l'événement (domain/competition/match/tactics.js) ----------

/** Réglages gardés d'un match à l'autre : style de jeu et consignes. */
export const userTactics = () => (state.career.tactics ??= defaultTactics());

const currentLineup = () => lineupIds(userTeam(), state.players);

/** Le coach si l'utilisateur lui confie ce travail (tactics, bench ou training), ou null. */
export const bossOf = (/** @type {import("../domain/clubs/headCoach.js").CoachJob} */ job) => coachDoing(job, state.career, userTeam(), state.players);

/** Plan de jeu du prochain match : celui du coach s'il a la main. */
export const tacticsNow = () => (liveRun()?.pending && !viewDone() ? planOf(liveView().cursor).tactics : userTactics());

/**
 * Confie un travail au coach (ou tous, « all »), ou reprend la main. À tout moment : les manches déjà vues ne changent pas, la suite est rejouée.
 * @returns {string | null} message d'erreur
 */
export function handOverCoaching(/** @type {import("../domain/clubs/headCoach.js").CoachJob | "all"} */ job, /** @type {boolean} */ on) {
  const team = userTeam();
  const coach = team.coachId ? state.players[team.coachId] : null;
  if (on && !coach) return "Your team has no coach.";
  const jobs = job === "all" ? COACH_JOBS : [job];
  state.career.coachJobs = { ...state.career.coachJobs, ...Object.fromEntries(jobs.map((j) => [j, on])) };
  if (on && jobs.includes("training")) coachTraining(coach, team.playerIds.map((id) => state.players[id]).filter(Boolean));
  const { pending } = liveRun() ?? {};
  if (pending && !viewDone() && job !== "training") {
    if (!pending.seen) delete pending.plans[liveView().cursor]; // série pas commencée : nouveau plan de jeu
    simulateStep();
  }
  return null;
}

/** Plan d'une série : celui déjà fixé, sinon le plan du coach s'il a la main, sinon les réglages ; et le trio du moment. */
function planOf(k) {
  const { plans, coachTactics: byCoach } = liveRun().pending;
  return plans[k] ?? { ...newPlan(byCoach?.[k] ?? userTactics()), lineup: currentLineup() };
}

/** Le coach demande le temps mort à la place de l'utilisateur, après deux manches perdues, s'il ne l'a pas encore pris. */
function withCoachTimeout(plan, games, side) {
  if (plan.timeout || games.length < 2) return plan;
  const auto = seriesTimeouts([...games, { aWins: true }]).find((x) => x.side === side && x.beforeGame === games.length);
  return auto ? { ...plan, timeout: { kind: "calm", beforeGame: games.length } } : plan;
}

/** Temps morts affichés : ceux du coach adverse, et celui de l'utilisateur (le sien, sinon celui de son coach). */
function timeoutsOf(games, plan, side) {
  const auto = seriesTimeouts(games);
  const mine = plan.timeout && plan.timeout.beforeGame < games.length ? [{ beforeGame: plan.timeout.beforeGame, side, kind: plan.timeout.kind, playerId: plan.timeout.playerId ?? null, chosen: true }] : null;
  return [...auto.filter((x) => x.side !== side), ...(mine ?? auto.filter((x) => x.side === side))];
}

/** Avant une série : fixe le plan (trio, style, consignes du moment) et rejoue la suite avec. */
export function startSeries() {
  const live = liveRun();
  const k = live?.view?.cursor;
  if (!live?.pending || viewDone() || live.pending.plans[k]) return;
  live.pending.plans[k] = planOf(k);
  simulateStep();
}

/**
 * Choix entre deux manches de la série en cours. seen : manches déjà vues, jamais rejouées.
 * @param {number} seen
 * @param {{ type: "calm" | "motivate" | "style" | "sub" | "allIn", playerId?: string, style?: string, outId?: string, inId?: string, timeout?: boolean }} choice
 *   timeout : le changement de style passe par le temps mort (sinon il est réglé avant la manche)
 * @returns {{ error: string } | { series: any }}
 */
export function decideBetweenGames(seen, choice) {
  const live = liveRun();
  const view = liveView();
  if (!live?.pending || viewDone(view) || seen >= view.series[view.cursor].games.length) return { error: "The series is over." };
  if (seen < live.pending.seen) return { error: "This game has already been played." };
  const k = view.cursor;
  const plan = (live.pending.plans[k] ??= planOf(k));
  const series = view.series[k];
  if (choice.type === "style") plan.styleFrom.push({ game: seen, style: choice.style });
  else if (choice.type === "sub") {
    const lineup = lineupAt(plan.lineup, plan, seen);
    if (!lineup.includes(choice.outId) || !availableSubs(seen).includes(choice.inId)) return { error: "This player cannot come in." };
    plan.subs.push({ beforeGame: seen, outId: choice.outId, inId: choice.inId });
  } else if (choice.type === "allIn") {
    if (!canGoAllIn(series, seen)) return { error: "Only before the deciding game of a Major or the Worlds." };
    plan.allInGame = plan.allInGame === seen ? null : seen;
  } else {
    if (timeoutUsed(seen)) return { error: "Your timeout is already used in this series." };
    plan.timeout = { kind: choice.type, beforeGame: seen, ...(choice.playerId ? { playerId: choice.playerId } : {}) };
  }
  live.pending.seen = seen;
  simulateStep();
  return { series: nextSeries() };
}

/** Manche vue en direct : elle ne sera plus jamais rejouée, même après un rechargement de la page. */
export function markGameSeen(count) {
  const pending = liveRun()?.pending;
  if (pending) pending.seen = Math.max(pending.seen, count);
}

/** Peut-on encore choisir quelque chose avant la manche qui suit les `seen` premières ? */
export const canDecide = (seen) => Boolean(liveRun()?.pending) && seen >= liveRun().pending.seen;

/** Le temps mort de la série est-il déjà pris (par l'utilisateur ou son coach) avant cette manche ? */
export function timeoutUsed(seen) {
  const view = liveView();
  const series = nextSeries(view);
  const side = series?.a === userTeam().id ? 0 : 1;
  return Boolean(liveRun().pending?.plans[view.cursor]?.timeout) || Boolean(series?.timeouts.some((x) => x.side === side && x.beforeGame < seen));
}

/** Trio de l'utilisateur à une manche de la série en cours. */
export const lineupNow = (seen) => {
  const plan = planOf(liveView().cursor);
  return lineupAt(plan.lineup, plan, seen);
};

/** Style de l'utilisateur à une manche de la série en cours. */
export const styleNow = (seen) => styleAt(planOf(liveView().cursor), seen);
export const allInNow = (seen) => planOf(liveView().cursor).allInGame === seen;

/** Joueurs qui peuvent entrer : remplaçant, réserve et coach, valides et pas sur le terrain. */
export function availableSubs(seen) {
  return benchOf(lineupNow(seen));
}

function benchOf(on) {
  const team = userTeam();
  return [...team.playerIds, ...(team.coachId ? [team.coachId] : [])].filter((id) => !on.includes(id) && state.players[id] && !isInjured(state.players[id]));
}

/** Tout tenter : seulement avant la manche décisive d'une série de Major ou de Worlds. */
export const canGoAllIn = (series, seen) => ["major", "ewc", "worlds"].includes(liveView().kind) && seen === series.bestOf - 1;

/** Marque la série en cours comme vue (regardée en direct ou résultat affiché directement). */
export function markSeriesSeen() {
  const live = liveRun();
  const view = liveView();
  if (!view || viewDone(view)) return;
  view.cursor++;
  if (live.pending) live.pending.seen = 0;
  if (viewDone(view)) completeStep();
}

/** Passe tous les matchs restants de l'étape affichée. */
export function skipStep() {
  startSeries(); // trio et réglages du moment
  const view = liveView();
  if (view) view.cursor = view.series.length;
  completeStep();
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
  if (step.kind === "kickoff") return run.kickoff ?? null;
  if (step.kind === "major") return run.splits[step.split - 1].major;
  if (step.kind === "ewc") return run.ewc;
  if (step.kind === "lcq") return run.worldsPrep?.lcq.find((l) => lcqName(l.region) === view.eventName) ?? null;
  if (step.kind === "challengers") return run.challengers;
  if (step.kind === "worlds") return run.worlds;
  if (step.kind === "promotion") return run.promotion;
  return null;
}

/** Clôt la saison : budgets, intersaison, historique. La saison a été vue en direct. */
export function finishSeason() {
  completeStep();
  const live = liveRun();
  endAcademyCallUps({ all: true }); // les jeunes appelés en urgence rentrent à l'académie
  restEveryone(state.players);
  healAll(state.players); // intersaison : tout le monde revient en forme
  applySeason(seasonResult(live.run));
  tellAcademy(); // après l'entraînement de l'intersaison : un jeune peut être prêt pour les pros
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
