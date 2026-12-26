// Tableau du coach : terrain vu du dessus avec les visages, passes fléchées et numérotées, courses en pointillés,
// et vue de côté pour comparer les hauteurs. Dessine seulement : tout vient de domain/competition/match/matchPlays.js.
import { alongMove, moveProgress, GOAL_HEIGHT } from "../../domain/competition/match/matchPlays.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";

const VIEW = { w: 1550, h: 932 };
/** Vue de côté : même largeur que le terrain, sol en bas, plafond en haut. */
const SIDE = { floor: 250, height: 205 };
const FACE = 44;
/** Montée à l'écran d'un joueur au plafond. */
const LIFT = 170;
/** Hors des actions chaudes, les passes restent affichées pendant ce temps de jeu (s). */
const TRACE_SEC = 7;
const DEMO_FX_MS = 900;
const GOAL_COLOR = "var(--color-accent)";
const SHOT_COLOR = "var(--color-ink)";

const X = (x) => 775 + x * 715;
const Y = (y) => 500 + y * 455;
const sideY = (z) => SIDE.floor - z * SIDE.height;
const f1 = (n) => n.toFixed(1);
const place = (el, x, y, scale = 1) => el.setAttribute("transform", `translate(${f1(x)} ${f1(y)}) scale(${scale.toFixed(3)})`);
let boards = 0;

function pitchHTML([a, b]) {
  const goal = (x, color) => `<rect x="${x}" y="385" width="46" height="230" rx="10" fill="${color}" opacity=".9"/><path d="M${x + 15} 385v230M${x + 31} 385v230M${x} 442h46M${x} 500h46M${x} 558h46" class="cb-net"/>`;
  return `${goal(14, a)}${goal(1490, b)}<rect x="60" y="45" width="1430" height="910" rx="86" class="cb-grass"/>
    <g class="cb-line"><rect x="60" y="45" width="1430" height="910" rx="86"/><path d="M775 45V955M60 290H215V710H60M1490 290H1335V710H1490"/><circle cx="775" cy="500" r="125"/></g>`;
}

function sideHTML([a, b]) {
  const top = sideY(GOAL_HEIGHT);
  const goal = (x, color) => `<rect x="${x}" y="${top}" width="46" height="${SIDE.floor - top}" rx="8" fill="${color}" opacity=".9"/>`;
  return `<path d="M60 ${SIDE.floor}V75Q60 40 95 40H1455Q1490 40 1490 75V${SIDE.floor}Z" class="cb-grass cb-wall"/>
    <path d="M62 ${sideY(0.33)}H1488M62 ${sideY(0.66)}H1488" class="cb-level"/>${goal(14, a)}${goal(1490, b)}
    <text x="84" y="76" class="cb-note">${t("Ceiling")}</text><text x="84" y="${SIDE.floor - 12}" class="cb-note">${t("Ground")}</text>`;
}

const tokenHTML = (id, clip, r, color, name) => `<g data-id="${esc(id)}"><circle r="${r + 5}" class="cb-grass"/><g>
    <clipPath id="${clip}"><circle r="${r}"/></clipPath><circle r="${r + 5}" fill="${color}"/><circle r="${r}" class="cb-locker"/>
    <image x="${-r * 1.22}" y="${-r * 1.05}" width="${r * 2.44}" height="${r * 2.44}" clip-path="url(#${clip})"/>
    ${name ? `<text y="${r + 32}" class="cb-name">${esc(name)}</text>` : ""}</g></g>`;

const polyline = (points) => points.map(([x, y], i) => `${i ? "L" : "M"}${f1(x)} ${f1(y)}`).join("");
const samples = (m, u, map) => Array.from({ length: 21 }, (_, i) => map(alongMove(m, (u * i) / 20)));
const top3d = (p) => [X(p.x), Y(p.y) - p.z * LIFT];

/** Flèche d'une passe ou d'un tir, avec son ombre au sol. */
function arrowHTML(m, u, color, width) {
  const [x, y] = top3d(alongMove(m, u));
  const [px, py] = top3d(alongMove(m, Math.max(0, u - 0.05)));
  const angle = (Math.atan2(y - py, x - px) * 180) / Math.PI;
  return `<path d="${polyline(samples(m, u, (p) => [X(p.x), Y(p.y)]))}" class="cb-shade" stroke-width="${width}"/>
    <path d="${polyline(samples(m, u, top3d))}" class="cb-stroke" stroke="${color}" stroke-width="${width}"/>
    <path d="M4 0L-22 -15L-15 0L-22 15Z" fill="${color}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(angle)})"/>`;
}

/** Tige entre le joueur en l'air et son ombre au sol. */
const stemHTML = (x, y, rise, color, r) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${r}" ry="${r / 2}" class="cb-ground" stroke="${color}"/><path d="M${f1(x)} ${f1(y)}V${f1(y - rise)}" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`;

function blastHTML(x, y, k) {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2 + 0.3;
    const [r1, r2] = [34 + 50 * k, 54 + 54 * k];
    return `M${f1(x + Math.cos(angle) * r1)} ${f1(y + Math.sin(angle) * r1)}L${f1(x + Math.cos(angle) * r2)} ${f1(y + Math.sin(angle) * r2)}`;
  }).join("");
  return `<g opacity="${f1(1 - k)}"><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(36 * (1 - k))}" fill="var(--color-gold)"/><path d="${rays}" stroke="var(--color-gold)" stroke-width="8" stroke-linecap="round"/></g>`;
}

/** Image d'un visage réduite une fois pour toutes : le navigateur ne redessine pas le portrait à chaque image. */
async function shrink(src, size = 200) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  canvas.getContext("2d").drawImage(img, 0, 0, size, size);
  return canvas.toDataURL("image/webp", 0.9);
}
const faces = new Map();

export class CoachBoard {
  /**
   * @param {HTMLElement} host
   * @param {{ colors: string[], nameOf: (id: string) => string, faceOf: (id: string) => string }} options
   */
  constructor(host, { colors, nameOf, faceOf }) {
    this.host = host;
    this.colors = colors;
    this.nameOf = nameOf;
    this.faceOf = faceOf;
    this.key = `cb${++boards}`;
    this.blasts = [];
    host.innerHTML = `<svg class="coach-board" viewBox="0 5 ${VIEW.w} ${VIEW.h}" role="img" aria-label="${t("Pitch from above with the passes, then from the side with the heights")}">
      <g transform="translate(0 -25)">${pitchHTML(colors)}<g data-l="under"></g><g data-l="stems"></g><g data-l="players"></g><g data-l="over"></g><circle data-l="ball" r="16" class="cb-ball"/></g></svg>
      <svg class="coach-board coach-heights" viewBox="0 30 ${VIEW.w} ${SIDE.floor - 20}" aria-hidden="true"><g>${sideHTML(colors)}<g data-l="sideUnder"></g><g data-l="sidePlayers"></g><circle data-l="sideBall" r="13" class="cb-ball"/></g></svg>`;
    this.layer = Object.fromEntries([...host.querySelectorAll("[data-l]")].map((e) => [e.dataset.l, e]));
  }

  /** Nouvelle manche : les six joueurs peuvent avoir changé. */
  setGame(rosters, plays) {
    this.plays = plays;
    this.rosters = rosters;
    this.sideOf = Object.fromEntries(rosters.flatMap((ids, side) => ids.map((id) => [id, side])));
    const ids = Object.keys(this.sideOf);
    const tokens = (kind, r, named) => ids.map((id, i) => tokenHTML(id, `${this.key}${kind}${i}`, r, this.colors[this.sideOf[id]], named ? this.nameOf(id) : "")).join("");
    this.layer.players.innerHTML = tokens("p", FACE, true);
    this.layer.sidePlayers.innerHTML = tokens("s", 25, false);
    this.blasts = [];
    for (const id of ids) {
      const src = this.faceOf(id);
      if (!src) continue;
      if (!faces.has(src)) faces.set(src, shrink(src).catch(() => src));
      faces.get(src).then((href) => {
        for (const g of this.host.querySelectorAll("g[data-id]")) if (g.dataset.id === id) g.querySelector("image").setAttribute("href", href);
      });
    }
  }

  /** Explosion à l'endroit où le joueur vient d'être démoli. */
  blast(id, time) {
    const p = this.plays.playerAt(id, time - 0.05);
    this.blasts.push({ x: X(p.x), y: Y(p.y) - p.z * LIFT, born: performance.now() });
  }

  /**
   * @param {number} time instant de la manche (s)
   * @param {import("../../domain/competition/match/matchPlays.js").Chance | null} chance action chaude en cours : toutes ses passes restent dessinées
   */
  draw(time, chance) {
    const { plays, colors, sideOf, layer } = this;
    const move = plays.moveAt(time);
    const side = chance ? chance.side : move.side;
    const zoom = this.host.clientWidth < 600 ? 1.55 : 1;
    const at = Object.fromEntries(Object.keys(sideOf).map((id) => [id, plays.playerAt(id, time)]));
    let under = "", over = "", stems = "", sideUnder = "";

    if (side !== null) {
      const shape = this.rosters[side].filter((id) => !at[id].dead).map((id) => `${f1(X(at[id].x))},${f1(Y(at[id].y))}`);
      if (shape.length > 2) under += `<polygon points="${shape.join(" ")}" fill="${colors[side]}" stroke="${colors[side]}" class="cb-shape"/>`;
    }
    if (chance) {
      const until = Math.min(time, chance.to);
      for (const id of this.rosters[chance.side]) {
        const run = Array.from({ length: 31 }, (_, i) => plays.playerAt(id, chance.from + ((until - chance.from) * i) / 30));
        under += `<path d="${polyline(run.filter((p) => !p.dead).map((p) => [X(p.x), Y(p.y)]))}" class="cb-run"/>`;
      }
    }
    let n = 0;
    for (const m of plays.moves) {
      if (m.t0 > time) break;
      if (m.kind !== "pass" && m.kind !== "shot") continue;
      const inChance = chance && m.t0 >= chance.from - 0.001 && m.t1 <= chance.to + 0.001;
      if (chance ? !inChance : m.side !== side || m.t1 < time - TRACE_SEC) continue;
      n++;
      const u = moveProgress(m, time);
      if (u < 0.04) continue;
      const shot = m.kind === "shot";
      const color = !shot ? colors[m.side] : m.b.kind === "goal" && u >= 1 ? GOAL_COLOR : SHOT_COLOR;
      const opacity = chance ? 1 : 0.55 * Math.min(1, 1 - (time - m.t1) / TRACE_SEC);
      under += `<g opacity="${opacity.toFixed(2)}">${arrowHTML(m, u, color, shot ? 15 : 9)}</g>`;
      sideUnder += `<path d="${polyline(samples(m, u, (p) => [X(p.x), sideY(p.z + 0.06)]))}" class="cb-stroke" stroke="${color}" stroke-width="${shot ? 11 : 7}" opacity="${opacity.toFixed(2)}"/>`;
      if (chance && u >= 1) {
        const [x, y] = top3d(alongMove(m, 0.45));
        over += `<g transform="translate(${f1(x)} ${f1(y)}) scale(${zoom})"><circle r="22" class="cb-badge" ${m.b.kind === "goal" ? `style="fill:${GOAL_COLOR}"` : ""}/><text y="9" class="cb-number">${n}</text></g>`;
      }
    }

    for (const g of layer.players.children) {
      const p = at[g.dataset.id];
      const own = sideOf[g.dataset.id] === side;
      const color = colors[sideOf[g.dataset.id]];
      if (p.z > 0.03) stems += stemHTML(X(p.x), Y(p.y) + 30, p.z * LIFT + 30, color, 30);
      place(g, X(p.x), Y(p.y) - p.z * LIFT, zoom * (own ? 1 : 0.85) * (1 + p.z * 0.25));
      g.lastElementChild.setAttribute("opacity", p.dead ? 0.2 : own || p.z > 0.1 ? 1 : 0.7);
    }
    for (const g of layer.sidePlayers.children) {
      const p = at[g.dataset.id];
      if (p.z > 0.03) sideUnder += `<path d="M${f1(X(p.x))} ${SIDE.floor}V${f1(sideY(p.z) - 25)}" stroke="${colors[sideOf[g.dataset.id]]}" class="cb-drop"/>`;
      place(g, X(p.x), sideY(p.z) - 29, zoom > 1 ? 1.3 : 0.95);
      g.lastElementChild.setAttribute("opacity", p.dead ? 0.2 : sideOf[g.dataset.id] === side || p.z > 0.1 ? 1 : 0.7);
    }
    const ball = plays.ballAt(time);
    if (ball.z > 0.03) stems += stemHTML(X(ball.x), Y(ball.y), ball.z * LIFT, SHOT_COLOR, 14);
    place(layer.ball, X(ball.x), Y(ball.y) - ball.z * LIFT, zoom * (1 + ball.z * 0.4));
    place(layer.sideBall, X(ball.x), sideY(ball.z + 0.06));

    const clock = performance.now();
    this.blasts = this.blasts.filter((b) => clock - b.born < DEMO_FX_MS);
    for (const b of this.blasts) over += blastHTML(b.x, b.y, (clock - b.born) / DEMO_FX_MS);
    layer.under.innerHTML = under;
    layer.over.innerHTML = over;
    layer.stems.innerHTML = stems;
    layer.sideUnder.innerHTML = sideUnder;
  }
}
