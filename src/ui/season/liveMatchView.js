// Match en direct : tableau du coach (coachBoard.js), étapes de l'action, tableau de score, fil du match,
// avancement du BO, temps morts entre les manches.
// Ne fait que rejouer les comptes rendus de match/matchEngine.js ; les passes et les déplacements viennent de matchPlays.js.
import { state, teamById } from "../../app/state.js";
import { amateurPlayer } from "../../domain/competition/season/amateurs.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { playerNameByIdHTML } from "../components/flag.js";
import { faceHTML, faceSource } from "../components/face.js";
import { isPc } from "../components/fit.js";
import { getPrefs, sideColors } from "../../shared/prefs.js";
import { playSound, startCrowd, stopCrowd } from "../components/sound.js";
import { goalLine, openingLine } from "./commentary.js";
import { liveView } from "../../app/liveSeason.js";
import { benchHTML, coachRunsMatch, readBench, STYLE_LABEL } from "./tacticsPanel.js";
import { CoachBoard } from "./coachBoard.js";
import { coachCallText, readCoachCharge } from "../club/coachCharge.js";
import { decideBetweenGames, handOverCoaching, markGameSeen, canDecide, nextSeries } from "../../app/liveSeason.js";
import { buildPlays } from "../../domain/competition/match/matchPlays.js";
import { REGULATION_SEC } from "../../domain/competition/match/matchEngine.js";

/** Secondes de jeu par seconde réelle à la vitesse x1 : les actions chaudes passent au ralenti, le reste défile. */
const PACE = { goal: 1.3, save: 2.4, shot: 2.4, rest: 8 };
/** Le ralenti commence un peu avant l'action (s de jeu). */
const PACE_LEAD = 0.8;
const SPEEDS = [1, 2, 4, 8];
/** Pauses réelles (ms) : célébration d'un but, entre deux manches. */
const GOAL_PAUSE_MS = 2500;
const BETWEEN_GAMES_MS = 3500;
/** Arrêt sur image à la fin d'un tir arrêté ou manqué, le temps de lire l'action (ms). */
const SHOT_PAUSE_MS = 600;
/** Attendre l'utilisateur entre deux manches (réglage gardé dans le navigateur). */
const WAIT_KEY = "rlManager.benchWait";
const readWait = () => {
  try {
    return localStorage.getItem(WAIT_KEY) !== "0";
  } catch {
    return true;
  }
};
/** Couleurs Rocket League : bleu pour l'équipe A (attaque vers la droite), orange pour B. */
let SIDE_COLORS = sideColors();
/** Passe assez haute pour être dite « longue » (part de la hauteur du terrain). */
const LONG_PASS_ARC = 0.2;

const playerName = (id) => state.players[id]?.name ?? state.career?.retired?.[id]?.name ?? amateurPlayer(id)?.name ?? id;
const personOf = (id) => state.players[id] ?? state.career?.retired?.[id] ?? amateurPlayer(id);

/** "m:ss" pour un nombre de secondes. */
export function clockText(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const keyHTML = () => {
  const item = (path, label) => `<span><svg viewBox="0 0 40 12" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">${path}</svg>${label}</span>`;
  return `<p class="live-key">${item('<path d="M3 6H37" stroke-width="4"/>', t("Pass"))}${item('<path d="M3 6H38" stroke-width="3" stroke-dasharray="1 7"/>', t("Run"))}${item('<path d="M4 6H36" stroke="var(--color-accent)" stroke-width="8"/>', t("Goal"))}${item('<path d="M20 9V1" stroke-width="3"/><ellipse cx="20" cy="9" rx="12" ry="2.5" stroke-width="2"/>', t("In the air, above their shadow"))}</p>`;
};

/** Étapes d'une action, dans l'ordre : passes, tir, arrêt. at : instant où l'étape s'affiche (le tir attend son résultat, pour garder le suspense). */
function moveSteps(moves, chance) {
  const list = moves.filter((m) => m.t0 >= chance.from - 0.001 && m.t1 <= chance.to + 0.001);
  const passes = list.filter((m) => m.kind === "pass");
  const shot = list.find((m) => m.kind === "shot");
  const steps = passes.map((m, i) => {
    const text = m === passes.at(-1) && chance.event.assistId === m.from ? "Assist to {player}" : m.arc > LONG_PASS_ARC ? "Long pass to {player}" : "Pass to {player}";
    return { id: m.from, side: m.side, at: m.t0, n: i + 1, text: t(text, { player: esc(playerName(m.to)) }) };
  });
  if (!passes.length && list[0]?.kind === "carry") steps.push({ id: list[0].from, side: chance.side, at: chance.from, text: t("Goes alone") });
  if (!shot) return steps;
  const goal = chance.type === "goal";
  steps.push({ id: shot.from, side: shot.side, at: shot.t1, n: passes.length + 1, goal, text: t(goal ? "Goal" : chance.type === "save" ? "Shot on target" : "Shot off target") });
  if (chance.type === "save") steps.push({ id: chance.event.playerId, side: chance.event.side, at: chance.to, text: t("Save") });
  return steps;
}

export class LiveSeriesView {
  /**
   * @param {HTMLElement} root
   * @param {object} series série de l'utilisateur (season/liveSeason.js) : a, b, bestOf, label, games, timeouts
   * @param {{ onFinish: () => void, onBracket?: (resume: () => void) => void }} callbacks
   *   onDecide : un choix vient d'être fait entre deux manches (sauvegarde)
   */
  constructor(root, series, { onFinish, onBracket, onDecide }) {
    this.root = root;
    this.series = series;
    this.onFinish = onFinish;
    this.onBracket = onBracket;
    this.onDecide = onDecide;
    this.waitBetween = readWait();
    this.waiting = false;
    this.teams = [teamById(series.a), teamById(series.b)];
    SIDE_COLORS = sideColors();
    this.speedIndex = Math.max(0, SPEEDS.indexOf(getPrefs().speed));
    this.paused = false;
    this.gameIndex = 0;
    this.wins = [0, 0];
    this.raf = 0;
    this.destroyed = false;
    this.build();
    this.loadGame(0);
    this.addFeed("", openingLine(series, liveView()), "is-section");
    this.showInterlude(this.introText(), BETWEEN_GAMES_MS * 0.6);
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame((now) => this.frame(now));
    // Clavier : espace met en pause, S change la vitesse (sauf dans un champ ou un bouton).
    this.onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, select, textarea, button, dialog")) return;
      if (e.key === " ") {
        e.preventDefault();
        this.pause();
      } else if (e.key.toLowerCase() === "s") this.speed();
    };
    document.addEventListener("keydown", this.onKey);
    startCrowd();
  }

  // ---------- Construction ----------
  build() {
    const s = this.series;
    const side = (t, i) => `<div class="live-team live-team--${i ? "b" : "a"}">
        <i class="live-swatch" style="background:${SIDE_COLORS[i]}"></i>${logoHTML(t)}<span>${teamLinkHTML(t)}</span>
      </div>`;
    this.root.innerHTML = `<div class="live">
      <div class="live-board">
        ${side(this.teams[0], 0)}
        <div class="live-score"><span data-k="sa">0</span><div class="live-clock"><b data-k="clock">5:00</b><small data-k="game"></small></div><span data-k="sb">0</span></div>
        ${side(this.teams[1], 1)}
      </div>
      <div class="live-series"><span>${esc(tr(s.label))} · Bo${s.bestOf}</span><ol data-k="pips"></ol></div>
      <section class="live-bench" data-k="bench" aria-live="polite" hidden></section>
      <div class="live-main">
        <div><div class="live-pitch"><div data-k="board"></div><div class="live-overlay" data-k="overlay"></div></div>${keyHTML()}</div>
        <aside class="live-side">
          <section class="live-move" data-k="move"></section>
          <h3>${t("Match feed")}</h3>
          <ol class="live-feed" data-k="feed" aria-live="polite"></ol>
        </aside>
      </div>
      <div class="live-lines" data-k="lines"></div>
      <div class="live-controls actions">
        <button class="btn btn--secondary" data-act="pause">${t("Pause")}</button>
        <button class="btn btn--quiet" data-act="speed">${t("Speed x{n}", { n: SPEEDS[this.speedIndex] })}</button>
        <button class="btn btn--quiet" data-act="skipGame">${t("Skip game")}</button>
        <button class="btn btn--primary" data-act="skipSeries">${t("Skip to final score")}</button>
        <button class="btn btn--quiet" data-act="bracket">Bracket</button>
      </div>
    </div>`;
    this.el = Object.fromEntries([...this.root.querySelectorAll("[data-k]")].map((e) => [e.dataset.k, e]));
    this.board = new CoachBoard(this.el.board, { colors: SIDE_COLORS, nameOf: playerName, faceOf: (id) => faceSource(personOf(id)) });
    this.root.querySelector(".live-controls").addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act) this[act]();
    });
    this.el.bench.addEventListener("click", (e) => this.onBench(e.target.closest("button[data-bench], button[data-bench-next], button[data-coach-all]")));
    this.el.bench.addEventListener("change", (e) => {
      if (e.target.matches("[data-bench-wait]")) this.setWait(e.target.checked);
      else if (e.target.matches('select[data-bench="style"], input[data-coach-job]')) this.onBench(e.target);
    });
  }

  // ---------- Entre deux manches ----------
  /** Ouvre le banc : temps mort, changement de joueur, style. Le match attend si l'utilisateur l'a choisi. */
  openBench(message = "") {
    const seen = this.gameIndex + 1;
    if (!canDecide(seen)) return;
    this.waiting = (this.waitBetween && !coachRunsMatch()) || Boolean(message);
    this.el.bench.hidden = false;
    this.el.bench.innerHTML = `<div class="live-bench-head"><h3>${t("Before game {n}", { n: seen + 1 })}</h3>
        <label><input type="checkbox" data-bench-wait${this.waitBetween ? " checked" : ""}> ${t("Wait for me between games")}</label>
        <button type="button" class="btn btn--primary" data-bench-next>${t("Next game")}</button></div>
      ${message ? `<p class="summary-why" role="status">${message}</p>` : ""}${benchHTML(this.series, seen)}`;
  }

  closeBench() {
    this.waiting = false;
    this.el.bench.hidden = true;
  }

  onBench(el) {
    if (!el || el.disabled) return;
    if (el.hasAttribute("data-bench-next")) {
      this.hold = 1; // l'image suivante charge la manche
      return this.closeBench();
    }
    if (el.matches("[data-coach-all], [data-coach-job]")) return this.onCoach(el);
    const choice = readBench(this.el.bench, el);
    const res = decideBetweenGames(this.gameIndex + 1, choice);
    if ("error" in res) return this.openBench(esc(tr(res.error)));
    this.series = res.series;
    this.onDecide?.();
    const name = (id) => esc(playerName(id));
    const done = {
      style: () => t("New style: {style}.", { style: t(STYLE_LABEL[choice.style]) }),
      calm: () => t("Timeout: the team calms down."),
      motivate: () => t("Timeout: {player} is fired up.", { player: name(choice.playerId) }),
      sub: () => t("{in} comes in for {out}.", { in: name(choice.inId), out: name(choice.outId) }),
      allIn: () => t("Game plan changed for the deciding game."),
    };
    this.openBench(done[choice.type]());
  }

  /** Coaching confié au coach, ou repris, pendant le match. */
  onCoach(el) {
    for (const [job, on] of readCoachCharge(el)) handOverCoaching(job, on);
    this.series = nextSeries();
    this.onDecide?.();
    this.openBench();
  }

  setWait(on) {
    this.waitBetween = on;
    this.waiting = on;
    try {
      localStorage.setItem(WAIT_KEY, on ? "1" : "0");
    } catch {
      /* stockage bloqué : le réglage vaut pour ce match */
    }
  }

  introText() {
    const [a, b] = this.teams;
    return `<b>${esc(a.name)}</b> vs <b>${esc(b.name)}</b><small>${esc(tr(this.series.label))} · ${t("Best of {n}", { n: this.series.bestOf })}</small>`;
  }

  // ---------- Manche ----------
  loadGame(i) {
    this.closeBench();
    this.gameIndex = i;
    this.game = this.series.games[i];
    this.t = 0;
    this.evIndex = 0;
    this.score = [0, 0];
    this.lines = {};
    this.pace = PACE.rest;
    this.moveKey = "";
    this.plays = buildPlays(this.game);
    this.board.setGame(this.game.rosters, this.plays);
    this.game.rosters.forEach((ids, side) => ids.forEach((id) => (this.lines[id] = { side, g: 0, a: 0, s: 0, d: 0 })));
    const timeout = this.series.timeouts?.find((x) => x.beforeGame === i);
    if (timeout) this.addTimeout(timeout);
    for (const c of this.series.coachCalls ?? []) {
      if (c.game === i && ["style", "sub", "allIn"].includes(c.type)) this.addFeed(t("Coach"), coachCallText(c), "is-timeout");
    }
    this.addFeed(t("Game {n}", { n: i + 1 }), t("Kickoff"), "is-section");
    this.renderBoard();
    this.renderLines();
  }

  addTimeout({ side, chosen, kind, playerId }) {
    const team = this.teams[side];
    if (chosen) {
      const text = kind === "motivate" ? t("Timeout: {player} is fired up.", { player: esc(playerName(playerId)) }) : t("Timeout: the team calms down.");
      return this.addFeed(t("Timeout"), text, "is-timeout");
    }
    const coach = team.coachId ? playerName(team.coachId) : null;
    this.addFeed(t("Timeout"), t("{team} calls a timeout after two lost games.", { team: `${esc(team.name)}${coach ? ` (coach ${esc(coach)})` : ""}` }), "is-timeout");
  }

  /** Applique un événement de la timeline (fil, score, overlay). quiet = pas d'overlay ni de pause. */
  fire(e, quiet = false) {
    const name = (id) => esc(playerName(id));
    // Même horloge que le tableau de score : temps restant, puis +m:ss en prolongation.
    const when = e.t > REGULATION_SEC ? `${t("OT")} +${clockText(e.t - REGULATION_SEC)}` : clockText(REGULATION_SEC - e.t);
    if (e.type === "goal") {
      this.score = [e.scoreA, e.scoreB];
      this.lines[e.playerId].g++;
      if (e.assistId) this.lines[e.assistId].a++;
      const team = esc(this.teams[e.side].name);
      const assist = e.assistId ? `, ${t("assist")} ${name(e.assistId)}` : "";
      this.addFeed(when, `<b>${t("Goal {team}", { team })}</b> ${name(e.playerId)}${assist} <span class="live-feed-score">${e.scoreA}-${e.scoreB}</span> <em>${goalLine(e, { regulation: REGULATION_SEC })}</em>`, `is-goal is-side-${e.side}`);
      if (!quiet) {
        this.flash(`<b style="color:${SIDE_COLORS[e.side]}">${t("Goal!")}</b><small>${name(e.playerId)} · ${team}</small>`, "is-goal");
        this.freeze(e.t, GOAL_PAUSE_MS);
        playSound("goal");
      }
    } else if (e.type === "save") {
      if (!quiet) playSound("save");
      this.lines[e.playerId].s++;
      if (!quiet) this.addFeed(when, t("Save by {player} on {shooter}", { player: name(e.playerId), shooter: name(e.victimId) }), "is-minor");
      if (!quiet) this.freezeShot(e);
    } else if (e.type === "shot") {
      if (!quiet) this.freezeShot(e);
    } else if (e.type === "demo") {
      this.lines[e.playerId].d++;
      if (!quiet) playSound("demo");
      if (!quiet) this.board.blast(e.victimId, e.t);
      if (!quiet) this.addFeed(when, t("{player} demolishes {victim}", { player: name(e.playerId), victim: name(e.victimId) }), "is-minor");
    } else if (e.type === "overtime") {
      this.addFeed("5:00", t("<b>Overtime!</b> Next goal wins."), "is-section");
      if (!quiet) {
        this.flash(t("<b>Overtime</b><small>Next goal wins</small>"));
        this.freeze(e.t, GOAL_PAUSE_MS);
      }
    } else if (e.type === "end") {
      this.endGame(quiet);
    }
    this.renderBoard();
    this.renderLines();
  }

  /** Arrête le chrono à l'instant exact de l'action, pour montrer son schéma complet. */
  freeze(time, ms) {
    this.t = time;
    this.hold = ms;
  }

  freezeShot(e) {
    if (this.plays.chances.some((c) => c.event === e)) this.freeze(e.t, SHOT_PAUSE_MS / SPEEDS[this.speedIndex]);
  }

  endGame(quiet) {
    if (!quiet) playSound("horn");
    const g = this.game;
    const side = g.aWins ? 0 : 1;
    this.wins[side]++;
    const mvp = esc(playerName(g.mvpId));
    this.addFeed(t("End"), t("{team} win game {n} {score}. MVP: {mvp}", { team: `<b>${esc(this.teams[side].name)}</b>`, n: this.gameIndex + 1, score: `${g.scoreA}-${g.scoreB}${g.overtime ? ` ${t("(OT)")}` : ""}`, mvp }), "is-section");
    this.renderPips();
    markGameSeen(this.gameIndex + 1);
    if (this.gameIndex + 1 >= this.series.games.length) {
      this.finished = true;
      if (!quiet) this.showInterlude(this.finalText(), BETWEEN_GAMES_MS);
      return;
    }
    if (!quiet) this.showInterlude(`${t("{team} take game {n}", { team: `<b>${esc(this.teams[side].name)}</b>`, n: this.gameIndex + 1 })}<small>${t("Series {score}", { score: `${this.wins[0]}-${this.wins[1]}` })} · MVP ${mvp}</small>`, BETWEEN_GAMES_MS);
    this.pendingNext = true;
    if (!quiet || !this.skipping) this.openBench();
  }

  finalText() {
    const side = this.wins[0] > this.wins[1] ? 0 : 1;
    return `${t("{team} win the series", { team: `<b>${esc(this.teams[side].name)}</b>` })}<small>${this.wins[0]}-${this.wins[1]}</small>`;
  }

  // ---------- Boucle d'animation ----------
  frame(now) {
    if (this.destroyed) return;
    const realDt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (!this.paused) this.step(realDt);
    if (!this.finished || this.hold > 0) this.draw();
    this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  step(realDt) {
    // Pause d'un but ou d'un entracte : le chrono est arrêté.
    if (this.waiting) return;
    if (this.hold > 0) {
      this.hold -= realDt * 1000;
      if (this.hold <= 0) {
        this.el.overlay.classList.remove("is-on");
        if (this.finished) return this.complete();
        if (this.pendingNext) {
          this.pendingNext = false;
          this.loadGame(this.gameIndex + 1);
        }
      }
      return;
    }
    if (this.finished) return this.complete();
    const hot = this.plays.chances.find((c) => this.t + PACE_LEAD >= c.from && this.t < c.to);
    this.pace += ((hot ? PACE[hot.type] : PACE.rest) - this.pace) * Math.min(1, realDt * 8);
    const dt = realDt * this.pace * SPEEDS[this.speedIndex];
    this.t = Math.min(this.game.duration, this.t + dt);
    const events = this.game.events;
    while (this.evIndex < events.length && events[this.evIndex].t <= this.t && !(this.hold > 0)) {
      this.fire(events[this.evIndex++]);
    }
    this.el.clock.textContent = this.t > REGULATION_SEC ? `+${clockText(this.t - REGULATION_SEC)}` : clockText(REGULATION_SEC - this.t);
  }

  // ---------- Dessin ----------
  /** Action chaude à l'écran : de sa première touche à la fin du tir. */
  chanceNow() {
    return this.plays.chances.find((c) => this.t >= c.from && this.t <= c.to + 0.001) ?? null;
  }

  draw() {
    const chance = this.chanceNow();
    this.board.draw(this.t, chance);
    this.renderMove(chance);
  }

  /** Étapes de l'action : les numéros sont ceux des flèches du terrain. La dernière action reste affichée. */
  renderMove(chance) {
    const shown = chance ?? this.plays.chances.filter((c) => c.to <= this.t).at(-1);
    const steps = shown ? moveSteps(this.plays.moves, shown) : [];
    const done = steps.filter((x) => x.at <= this.t + 0.001);
    const key = `${shown?.from ?? ""}|${done.length}`;
    if (key === this.moveKey) return;
    const rows = done.map((x) => `<li class="${x.goal ? "is-goal" : ""}" style="--c:${SIDE_COLORS[x.side]}">
        <i>${x.n ?? ""}</i>${faceHTML(personOf(x.id))}<div><b>${esc(playerName(x.id))}</b><small>${x.text}</small></div></li>`).join("");
    this.moveKey = key;
    this.el.move.innerHTML = `<h3>${t("The play")}</h3><ol>${rows || `<li class="is-next"><i></i><span></span><small>${t("Waiting for the first chance.")}</small></li>`}</ol>`;
  }

  // ---------- Panneaux ----------
  renderBoard() {
    this.el.sa.textContent = this.score[0];
    this.el.sb.textContent = this.score[1];
    this.el.game.textContent = t("Game {n}", { n: this.gameIndex + 1 });
    this.renderPips();
  }

  renderPips() {
    const need = Math.floor(this.series.bestOf / 2) + 1;
    const pip = (side, k) => `<li class="${k < this.wins[side] ? "is-won" : ""}" style="--c:${SIDE_COLORS[side]}"></li>`;
    const row = (side) => Array.from({ length: need }, (_, k) => pip(side, k)).join("");
    this.el.pips.innerHTML = `${row(0)}<li class="live-pips-gap">${this.wins[0]}-${this.wins[1]}</li>${row(1)}`;
  }

  /** Ordinateur : une carte par joueur, de chaque côté du terrain. */
  renderCards() {
    const words = (l) => [["g", "{n} goal", "{n} goals"], ["a", "{n} assist", "{n} assists"], ["s", "{n} save", "{n} saves"], ["d", "{n} demo", "{n} demos"]].filter(([k]) => l[k]).slice(0, 2).map(([k, one, many]) => t(l[k] > 1 ? many : one, { n: l[k] })).join(", ");
    this.cardsKey ??= "";
    const key = this.game.rosters.flat().join();
    if (key !== this.cardsKey) {
      this.cardsKey = key;
      this.el.lines.innerHTML = this.game.rosters.map((ids, side) => `<div class="live-men live-men--${side ? "b" : "a"}" style="--c:${SIDE_COLORS[side]}">${ids.map((id) => `<article><span class="fx">${faceHTML(personOf(id), "xl")}</span><div><b>${playerNameByIdHTML(id)}</b><small data-line="${esc(id)}"></small></div></article>`).join("")}</div>`).join("");
    }
    for (const el of this.el.lines.querySelectorAll("[data-line]")) el.textContent = words(this.lines[el.dataset.line]) || t("Nothing yet");
  }

  renderLines() {
    if (isPc()) return this.renderCards();
    const table = (side) => {
      const rows = this.game.rosters[side]
        .map((id) => {
          const l = this.lines[id];
          return `<tr><td>${playerNameByIdHTML(id)}</td><td class="num">${l.g}</td><td class="num">${l.a}</td><td class="num">${l.s}</td><td class="num">${l.d}</td></tr>`;
        })
        .join("");
      return `<table class="sheet"><thead><tr><th><i class="live-swatch" style="background:${SIDE_COLORS[side]}"></i>${esc(this.teams[side].name)}</th><th class="num" title="${t("Goals")}">${t("G")}</th><th class="num" title="${t("Assists")}">${t("A")}</th><th class="num" title="${t("Saves")}">${t("Sv")}</th><th class="num" title="${t("Demolitions")}">${t("D")}</th></tr></thead><tbody>${rows}</tbody></table>`;
    };
    this.el.lines.innerHTML = table(0) + table(1);
  }

  addFeed(when, html, cls = "") {
    const li = document.createElement("li");
    li.className = cls;
    li.innerHTML = `<span class="live-feed-t">${esc(when)}</span><span>${html}</span>`;
    this.el.feed.prepend(li);
  }

  flash(html, kind = "") {
    this.el.overlay.innerHTML = html;
    this.el.overlay.className = `live-overlay is-on ${kind}`;
  }

  showInterlude(html, ms) {
    this.flash(html);
    this.hold = ms;
  }

  // ---------- Commandes ----------
  pause() {
    this.paused = !this.paused;
    this.root.querySelector('[data-act="pause"]').textContent = t(this.paused ? "Resume" : "Pause");
  }

  speed() {
    this.speedIndex = (this.speedIndex + 1) % SPEEDS.length;
    this.root.querySelector('[data-act="speed"]').textContent = t("Speed x{n}", { n: SPEEDS[this.speedIndex] });
  }

  /** Termine la manche en cours sans animation (les buts restent dans le fil). */
  skipGame() {
    if (this.finished) return this.complete();
    if (this.pendingNext) {
      this.pendingNext = false;
      this.hold = 0;
      this.el.overlay.classList.remove("is-on");
      this.loadGame(this.gameIndex + 1);
    }
    const events = this.game.events;
    while (this.evIndex < events.length) this.fire(events[this.evIndex++], true);
    this.t = this.game.duration;
    this.el.clock.textContent = this.game.overtime ? `+${clockText(this.t - REGULATION_SEC)}` : "0:00";
    if (this.finished) this.showInterlude(this.finalText(), BETWEEN_GAMES_MS);
    else this.showInterlude(`${t("{team} take game {n}", { team: `<b>${esc(this.teams[this.game.aWins ? 0 : 1].name)}</b>`, n: this.gameIndex + 1 })}<small>${t("Series {score}", { score: `${this.wins[0]}-${this.wins[1]}` })}</small>`, BETWEEN_GAMES_MS * 0.5);
  }

  /** Ouvre le bracket : le match est mis en pause, puis reprend à la fermeture. */
  bracket() {
    if (!this.onBracket) return;
    const wasPaused = this.paused;
    if (!wasPaused) this.pause();
    this.onBracket(() => {
      if (!wasPaused && this.paused && !this.destroyed) this.pause();
    });
  }

  /** Passe directement au score final de la série. */
  skipSeries() {
    this.skipping = true;
    while (!this.finished) {
      if (this.pendingNext) {
        this.pendingNext = false;
        this.loadGame(this.gameIndex + 1);
      }
      const events = this.game.events;
      while (this.evIndex < events.length) this.fire(events[this.evIndex++], true);
    }
    this.complete();
  }

  complete() {
    if (this.destroyed) return;
    this.destroy();
    this.onFinish();
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    document.removeEventListener("keydown", this.onKey);
    stopCrowd();
  }
}
