// Match en direct, façon Football Manager : terrain vu du dessus, 6 joueurs et le ballon,
// tableau de score, fil des actions, avancement du BO, temps morts entre les manches.
// Ne fait que rejouer les comptes rendus produits par match/matchEngine.js : aucun tirage ici,
// sauf le petit bruit visuel des déplacements.
import { state, teamById } from "../../app/state.js";
import { amateurPlayer } from "../../domain/competition/season/amateurs.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { playerNameByIdHTML } from "../components/flag.js";
import { getPrefs, sideColors } from "../../shared/prefs.js";
import { playSound, startCrowd, stopCrowd } from "../components/sound.js";
import { goalLine, openingLine } from "./commentary.js";
import { liveView } from "../../app/liveSeason.js";
import { benchHTML, readBench, STYLE_LABEL } from "./tacticsPanel.js";
import { decideBetweenGames, markGameSeen, canDecide } from "../../app/liveSeason.js";
import { REGULATION_SEC, attackDir } from "../../domain/competition/match/matchEngine.js";

/** Durée réelle d'une manche de 5 min à la vitesse x1, en secondes. */
const REAL_SEC_PER_GAME = 45;
const GAME_SEC_PER_SEC = REGULATION_SEC / REAL_SEC_PER_GAME;
const SPEEDS = [1, 2, 4, 8];
/** Pauses réelles (ms) : célébration d'un but, entre deux manches. */
const GOAL_PAUSE_MS = 2500;
const BETWEEN_GAMES_MS = 3500;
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
const DEMO_RESPAWN_SEC = 3;
/** Durée réelle (ms) de l'effet d'explosion d'une démolition. */
const DEMO_FX_MS = 900;
/**
 * Jeu de passes entre deux actions de la timeline : une voiture porte le ballon,
 * puis passe à un coéquipier (ou se le fait chiper). Durées en secondes de jeu.
 */
const POSSESSION = { carry: [1.2, 3], passChance: 0.75, passSpeed: 1.6, leadIn: 3.5, cooldown: 2, blend: 1.5 };
/** Types d'événements où le ballon suit exactement la timeline du moteur. */
const ANCHOR_TYPES = new Set(["goal", "save", "shot", "overtime"]);
const FIELD_RATIO = 1.55;

const playerName = (id) => state.players[id]?.name ?? state.career?.retired?.[id]?.name ?? amateurPlayer(id)?.name ?? id;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (u) => u * u * (3 - 2 * u);
const lerp = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const between = ([lo, hi]) => lo + Math.random() * (hi - lo);

/** "m:ss" pour un nombre de secondes. */
export function clockText(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Position du ballon à l'instant t, interpolée entre les images clés. */
function ballAt(keys, t) {
  if (!keys?.length) return { x: 0, y: 0 };
  let lo = 0;
  let hi = keys.length - 1;
  if (t <= keys[0].t) return keys[0];
  if (t >= keys[hi].t) return keys[hi];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (keys[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = keys[lo];
  const b = keys[hi];
  const u = smooth((t - a.t) / Math.max(0.001, b.t - a.t));
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

/** Positions de coup d'envoi (diagonales et arrière), côté gauche pour A. */
const KICKOFF = [
  { x: -0.55, y: -0.4 },
  { x: -0.55, y: 0.4 },
  { x: -0.88, y: 0 },
];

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
    this.onResize = () => this.resize();
    this.build();
    this.loadGame(0);
    this.addFeed("", openingLine(series, liveView()), "is-section");
    this.showInterlude(this.introText(), BETWEEN_GAMES_MS * 0.6);
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame((now) => this.frame(now));
    window.addEventListener("resize", this.onResize);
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
        <div class="live-pitch"><canvas aria-label="${t("Match field")}"></canvas><div class="live-overlay" data-k="overlay"></div></div>
        <aside class="live-side">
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
    this.canvas = this.root.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.root.querySelector(".live-controls").addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act) this[act]();
    });
    this.el.bench.addEventListener("click", (e) => this.onBench(e.target.closest("button[data-bench], button[data-bench-next]")));
    this.el.bench.addEventListener("change", (e) => {
      if (e.target.matches("[data-bench-wait]")) this.setWait(e.target.checked);
      else if (e.target.matches('select[data-bench="style"]')) this.onBench(e.target);
    });
    this.resize();
  }

  // ---------- Entre deux manches ----------
  /** Ouvre le banc : temps mort, changement de joueur, style. Le match attend si l'utilisateur l'a choisi. */
  openBench(message = "") {
    const seen = this.gameIndex + 1;
    if (!canDecide(seen)) return;
    this.waiting = this.waitBetween || Boolean(message);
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

  setWait(on) {
    this.waitBetween = on;
    this.waiting = on;
    try {
      localStorage.setItem(WAIT_KEY, on ? "1" : "0");
    } catch {
      /* stockage bloqué : le réglage vaut pour ce match */
    }
  }

  resize() {
    // Le terrain tient dans la largeur disponible et dans ~55 % de la hauteur de la fenêtre.
    const box = this.canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const h = Math.min(Math.max(240, box.width) / FIELD_RATIO, Math.max(200, window.innerHeight * 0.55));
    const w = h * FIELD_RATIO;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.size = { w, h };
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
    this.dead = {};
    this.positions = {};
    this.effects = [];
    this.poss = null;
    this.anchors = this.game.events.filter((e) => ANCHOR_TYPES.has(e.type)).map((e) => e.t);
    this.game.rosters.forEach((ids, side) => ids.forEach((id) => (this.lines[id] = { side, g: 0, a: 0, s: 0, d: 0 })));
    this.resetKickoff();
    const timeout = this.series.timeouts?.find((x) => x.beforeGame === i);
    if (timeout) this.addTimeout(timeout);
    this.addFeed(t("Game {n}", { n: i + 1 }), t("Kickoff"), "is-section");
    this.renderBoard();
    this.renderLines();
  }

  resetKickoff() {
    this.game.rosters.forEach((ids, side) =>
      ids.forEach((id, k) => {
        const spot = KICKOFF[k % KICKOFF.length];
        this.positions[id] = { x: spot.x * attackDir(/** @type {0|1} */ (side)), y: spot.y };
      })
    );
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
        this.flash(`<b style="color:${SIDE_COLORS[e.side]}">${t("Goal!")}</b><small>${name(e.playerId)} · ${team}</small>`);
        this.hold = GOAL_PAUSE_MS;
        playSound("goal");
      }
      this.resetKickoff();
    } else if (e.type === "save") {
      if (!quiet) playSound("save");
      this.lines[e.playerId].s++;
      if (!quiet) this.addFeed(when, t("Save by {player} on {shooter}", { player: name(e.playerId), shooter: name(e.victimId) }), "is-minor");
    } else if (e.type === "demo") {
      this.lines[e.playerId].d++;
      this.dead[e.victimId] = e.t + DEMO_RESPAWN_SEC;
      const pos = this.positions[e.victimId];
      if (!quiet) playSound("demo");
      if (!quiet && pos) this.effects.push({ x: pos.x, y: pos.y, born: performance.now() });
      if (!quiet) this.addFeed(when, t("{player} demolishes {victim}", { player: name(e.playerId), victim: name(e.victimId) }), "is-minor");
    } else if (e.type === "overtime") {
      this.addFeed("5:00", t("<b>Overtime!</b> Next goal wins."), "is-section");
      if (!quiet) {
        this.flash(t("<b>Overtime</b><small>Next goal wins</small>"));
        this.hold = GOAL_PAUSE_MS;
      }
      this.resetKickoff();
    } else if (e.type === "end") {
      this.endGame(quiet);
    }
    this.renderBoard();
    this.renderLines();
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
    this.draw();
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
    const dt = realDt * GAME_SEC_PER_SEC * SPEEDS[this.speedIndex];
    this.t = Math.min(this.game.duration, this.t + dt);
    const events = this.game.events;
    while (this.evIndex < events.length && events[this.evIndex].t <= this.t && !(this.hold > 0)) {
      this.fire(events[this.evIndex++]);
    }
    this.moveCars(dt);
    this.el.clock.textContent = this.t > REGULATION_SEC ? `+${clockText(this.t - REGULATION_SEC)}` : clockText(REGULATION_SEC - this.t);
  }

  /**
   * Poids du jeu de passes (0 à 1) : nul autour des actions de la timeline (buts, arrêts, tirs),
   * pour que le ballon rejoigne exactement la trajectoire du moteur à ces moments-là.
   */
  freeWeight() {
    const next = this.anchors.find((a) => a > this.t);
    const prev = [...this.anchors].reverse().find((a) => a <= this.t) ?? 0;
    const before = next === undefined ? Infinity : next - this.t;
    const after = this.t - prev;
    const P = POSSESSION;
    return clamp((before - P.leadIn) / P.blend, 0, 1) * clamp((after - P.cooldown) / P.blend, 0, 1);
  }

  isDead(id) {
    return Boolean(this.dead[id] && this.t < this.dead[id]);
  }

  /** Porteur, passe, réception : purement visuel, le résultat ne change pas. */
  updatePossession(dt, weight, fallbackBall) {
    if (weight <= 0) return (this.poss = null);
    const alive = Object.keys(this.positions).filter((id) => !this.isDead(id));
    if (!this.poss || this.isDead(this.poss.carrierId) || (this.poss.toId && this.isDead(this.poss.toId))) {
      const from = this.ball ?? fallbackBall;
      const carrierId = alive.reduce((best, id) => (dist(this.positions[id], from) < dist(this.positions[best], from) ? id : best), alive[0]);
      this.poss = { phase: "carry", carrierId, timer: between(POSSESSION.carry), ball: { ...from } };
    }
    const p = this.poss;
    p.timer -= dt;
    if (p.phase === "carry") {
      const side = this.lines[p.carrierId].side;
      const car = this.positions[p.carrierId];
      p.ball = { x: car.x + attackDir(side) * 0.035, y: car.y };
      if (p.timer > 0) return;
      // Passe à un coéquipier, sinon le ballon est récupéré par l'adversaire le plus proche.
      const mates = alive.filter((id) => id !== p.carrierId && this.lines[id].side === side);
      const opps = alive.filter((id) => this.lines[id].side !== side);
      const pool = mates.length && (Math.random() < POSSESSION.passChance || !opps.length) ? mates : opps;
      if (!pool.length) return (p.timer = between(POSSESSION.carry));
      const toId = pool === mates
        ? pool[Math.floor(Math.random() * pool.length)]
        : pool.reduce((best, id) => (dist(this.positions[id], car) < dist(this.positions[best], car) ? id : best), pool[0]);
      const dur = 0.4 + dist(car, this.positions[toId]) / POSSESSION.passSpeed;
      Object.assign(p, { phase: "pass", from: { ...p.ball }, toId, dur, timer: dur });
    } else {
      const u = clamp(1 - p.timer / p.dur, 0, 1);
      p.ball = lerp(p.from, this.positions[p.toId], smooth(u));
      if (p.timer <= 0) Object.assign(p, { phase: "carry", carrierId: p.toId, toId: null, timer: between(POSSESSION.carry) });
    }
  }

  /** Rotation à trois : le premier va au ballon, le deuxième soutient, le troisième reste derrière. */
  moveCars(dt) {
    const engineBall = ballAt(this.game.ball, this.t);
    const weight = this.freeWeight();
    this.updatePossession(dt, weight, engineBall);
    const ball = this.poss ? lerp(engineBall, this.poss.ball, weight) : engineBall;
    const carrierId = this.poss?.phase === "carry" && weight > 0.5 ? this.poss.carrierId : null;
    const receiverId = this.poss?.phase === "pass" ? this.poss.toId : null;
    // Suivi doux : les voitures rejoignent leur cible en ~1 s de jeu, sans à-coups.
    const follow = 1 - Math.exp(-dt * 1.2);
    this.game.rosters.forEach((ids, side) => {
      const dir = attackDir(/** @type {0|1} */ (side));
      const shift = Math.floor(this.t / 12 + side * 1.5) % 3;
      ids.forEach((id, k) => {
        const p = this.positions[id];
        if (this.isDead(id)) {
          p.x = -dir * 0.95;
          p.y = 0;
          return;
        }
        const role = (k + shift) % 3;
        const wobble = Math.sin(this.t * 0.6 + k * 2.1 + side) * 0.03;
        let target;
        if (id === carrierId) target = { x: p.x + dir * 0.12, y: p.y + wobble }; // conduit le ballon vers l'avant
        else if (id === receiverId) target = { x: p.x + dir * 0.03, y: p.y }; // attend la passe
        else if (role === 0) target = { x: ball.x - dir * 0.07, y: ball.y + wobble };
        else if (role === 1) target = { x: ball.x - dir * 0.35, y: -ball.y * 0.5 + (k % 2 ? 0.3 : -0.3) + wobble };
        else target = { x: -dir * 0.9 + (ball.x + dir * 0.9) * 0.3, y: ball.y * 0.3 + wobble };
        p.x += (clamp(target.x, -0.96, 0.96) - p.x) * follow;
        p.y += (clamp(target.y, -0.9, 0.9) - p.y) * follow;
      });
    });
    this.ball = ball;
  }

  /** Explosion d'une démolition : flash, onde de choc et éclats, en temps réel. */
  drawEffects(fx, fy) {
    const { ctx } = this;
    const now = performance.now();
    this.effects = this.effects.filter((e) => now - e.born < DEMO_FX_MS);
    for (const e of this.effects) {
      const k = (now - e.born) / DEMO_FX_MS;
      const x = fx(e.x);
      const y = fy(e.y);
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(x, y, 6 + 10 * (1 - k), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ff5a1f";
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(x, y, 8 + 30 * smooth(k), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "#ffe8a3";
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        const r1 = 10 + 18 * k;
        const r2 = r1 + 8 * (1 - k);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
        ctx.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ---------- Dessin ----------
  draw() {
    const { ctx } = this;
    const { w, h } = this.size;
    const pad = 18;
    const fx = (x) => pad + ((x + 1) / 2) * (w - pad * 2);
    const fy = (y) => pad + ((y + 1) / 2) * (h - pad * 2);
    ctx.clearRect(0, 0, w, h);

    // Terrain : pelouse sombre, lignes, cages aux couleurs des équipes.
    ctx.fillStyle = "#0f2a1f";
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, 28);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w / 2, pad);
    ctx.lineTo(w / 2, h - pad);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, h * 0.14, 0, Math.PI * 2);
    ctx.stroke();
    const goalH = (h - pad * 2) * 0.26;
    [0, 1].forEach((side) => {
      const x = side === 0 ? pad - 10 : w - pad;
      ctx.fillStyle = SIDE_COLORS[side];
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, h / 2 - goalH / 2, 10, goalH);
      ctx.globalAlpha = 0.12;
      const boxW = (w - pad * 2) * 0.12;
      ctx.fillRect(side === 0 ? pad : w - pad - boxW, h / 2 - goalH, boxW, goalH * 2);
      ctx.globalAlpha = 1;
    });

    // Joueurs : un point par voiture, nom en dessous.
    ctx.font = "600 10px 'Albert Sans', sans-serif";
    ctx.textAlign = "center";
    for (const [id, p] of Object.entries(this.positions)) {
      const side = this.lines[id]?.side ?? 0;
      const dead = this.isDead(id);
      ctx.globalAlpha = dead ? 0.25 : 1;
      ctx.beginPath();
      ctx.arc(fx(p.x), fy(p.y), 7, 0, Math.PI * 2);
      ctx.fillStyle = SIDE_COLORS[side];
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#0b1220";
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(playerName(id), fx(p.x), fy(p.y) + 19);
      ctx.globalAlpha = 1;
    }

    this.drawEffects(fx, fy);

    // Ballon.
    const b = this.ball ?? { x: 0, y: 0 };
    ctx.beginPath();
    ctx.arc(fx(b.x), fy(b.y), 5, 0, Math.PI * 2);
    ctx.fillStyle = "#f4f4f0";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#0b1220";
    ctx.stroke();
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

  renderLines() {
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

  flash(html) {
    this.el.overlay.innerHTML = html;
    this.el.overlay.classList.add("is-on");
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
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("keydown", this.onKey);
    stopCrowd();
  }
}
