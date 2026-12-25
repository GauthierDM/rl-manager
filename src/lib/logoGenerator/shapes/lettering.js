// @ts-check
// Lettrages dessinés à partir des squelettes de glyphs.js : graffiti (rond, à étages), métal (lames et épines), droit et en arc.
import { seededRng } from "../random.js";
import { GLYPHS, glyphWidth } from "./glyphs.js";

/** @typedef {import("./glyphs.js").Stroke} Stroke */
/** @typedef {{ cx: number, cy: number, w: number, h: number }} Box */
/** @typedef {{ x: number, w: number, strokes: readonly Stroke[] }} Placed */

const INK = "#0b0e14";
const WHITE = "#ffffff";
const SPACE_WIDTH = 3;
const f = (/** @type {number} */ v) => v.toFixed(2);
const points = (/** @type {readonly number[]} */ p) => p.map(f).join(" ");

/** Place les caractères d'un texte sur la grille ; les caractères inconnus sont ignorés. */
function place(/** @type {string} */ text, /** @type {number} */ gap) {
  let x = 0;
  /** @type {Placed[]} */ const glyphs = [];
  for (const ch of text) {
    if (ch === " ") x += SPACE_WIDTH;
    const strokes = GLYPHS[ch];
    if (!strokes) continue;
    glyphs.push({ x, w: glyphWidth(ch), strokes });
    x += glyphWidth(ch) + gap;
  }
  return { glyphs, width: Math.max(0, x - gap) };
}

const straight = (/** @type {readonly Stroke[]} */ strokes) => strokes.map((s) => `M${s.map(points).join(" L")}`).join(" ");

/** Trait aux coins arrondis (courbe à chaque angle). */
function rounded(/** @type {Stroke} */ stroke) {
  const last = stroke[stroke.length - 1];
  const closed = stroke.length > 3 && stroke[0][0] === last[0] && stroke[0][1] === last[1];
  const pts = closed ? stroke.slice(0, -1) : stroke;
  const n = pts.length;
  const toward = (/** @type {number[]} */ a, /** @type {number[]} */ b) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const k = Math.min(1.1, length / 2) / length;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  let d = "";
  pts.forEach((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) d += `${i ? " L" : "M"}${points(p)}`;
    else d += `${d ? " L" : "M"}${points(toward(p, pts[(i - 1 + n) % n]))} Q${points(p)} ${points(toward(p, pts[(i + 1) % n]))}`;
  });
  return d + (closed ? " Z" : "");
}

/** Lettres rondes qui se chevauchent : liseré blanc, ombre portée, contour sombre, reflets. */
export function graffiti(/** @type {string} */ text, /** @type {string} */ seed, /** @type {Box} */ box, /** @type {string} */ color, /** @type {string} */ shade) {
  const rng = seededRng(`${seed}:graffiti`);
  const { glyphs, width } = place(text, 2.3);
  const weight = 2.5;
  const unit = Math.min(box.w / (width * 1.06 + weight + 5), box.h / (10.6 + weight + 3));
  const letters = glyphs.map((g, i) => {
    const turn = (rng() - 0.5) * 11;
    const scale = 1 + (rng() - 0.5) * 0.14 + (i === 0 || i === glyphs.length - 1 ? 0.14 : 0);
    const drop = (rng() - 0.5) * 1.4;
    const at = `translate(${f(box.cx + (g.x + g.w / 2 - width / 2) * unit)} ${f(box.cy + drop * unit)}) rotate(${f(turn)}) scale(${f(unit * scale)}) translate(${f(-g.w / 2)} -4)`;
    return { d: g.strokes.map(rounded).join(" "), at };
  });
  const layer = (/** @type {string} */ stroke, /** @type {number} */ size, dx = 0, dy = 0, extra = "") =>
    letters.map((l) => `<path d="${l.d}" transform="translate(${f(dx * unit)} ${f(dy * unit)}) ${l.at}" fill="none" stroke="${stroke}" stroke-width="${size}" stroke-linejoin="round" stroke-linecap="round"${extra}/>`);
  const outline = layer(INK, weight + 1.3);
  const body = layer(color, weight);
  const shine = layer(WHITE, 0.42, -0.62, -0.7, ' stroke-dasharray="2.4 1 .01 60"');
  return [
    ...layer(WHITE, weight + 2.7), ...layer(WHITE, weight + 2.7, 0.9, 1.1), ...layer(shade, weight + 1.3, 0.9, 1.1),
    ...letters.map((_, i) => outline[i] + body[i] + shine[i]),
  ].join("");
}

/** Lettres en lames, hérissées d'épines, avec un halo de couleur. */
export function metal(/** @type {string} */ text, /** @type {string} */ seed, /** @type {Box} */ box, /** @type {string} */ color, /** @type {string} */ halo) {
  const rng = seededRng(`${seed}:metal`);
  const { glyphs, width } = place(text, 1.7);
  const unit = Math.min(box.w / (width + 9.5), box.h / 17);
  /** @type {string[]} */ const blades = [];
  const blade = (/** @type {number[][]} */ pts) => blades.push(`M${pts.map(([x, y]) => points([box.cx + (x - width / 2) * unit, box.cy + (y - 4) * unit * 1.05])).join(" L")} Z`);
  for (const g of glyphs)
    for (const s of g.strokes)
      for (let i = 0; i < s.length - 1; i++) {
        const [ax, ay] = [s[i][0] + g.x, s[i][1]];
        const [dx, dy] = [s[i + 1][0] - s[i][0], s[i + 1][1] - s[i][1]];
        const length = Math.hypot(dx, dy);
        const [ux, uy] = [dx / length, dy / length];
        const at = (/** @type {number} */ along, /** @type {number} */ side) => [ax + ux * along - uy * side, ay + uy * along + ux * side];
        // Les montants sont plus épais que les traverses ; les bouts libres finissent en pointe longue
        const t = Math.abs(uy) > 0.7 ? 1 : 0.62;
        const start = i === 0 ? 1.7 : 0.75;
        const end = i === s.length - 2 ? 1.9 : 0.75;
        blade([
          at(-start, (rng() - 0.5) * 0.8), at(length * 0.12, t), at(length * 0.5, t * 0.72), at(length * 0.88, t),
          at(length + end, (rng() - 0.5) * 0.8), at(length * 0.88, -t), at(length * 0.5, -t * 0.72), at(length * 0.12, -t),
        ]);
        if (length > 3) {
          const k = length * (0.3 + rng() * 0.4);
          const side = rng() < 0.5 ? 1 : -1;
          blade([at(k - 0.8, side * 0.4), at(k + 0.5, side * (t + 1.15)), at(k + 0.7, side * 0.4)]);
        }
      }
  // Grandes épines autour du mot, en miroir
  for (const side of [-1, 1]) {
    const x = side < 0 ? -0.4 : width + 0.4;
    for (const [y, reach, lift] of [[0.6, 3.2, -2.4], [4.2, 2.2, 0.2], [7.4, 3.4, 2.6]]) blade([[x, y - 0.7], [x + side * reach, y + lift], [x, y + 0.8]]);
  }
  for (const [share, tip] of [[0.25, 10.6], [0.5, 12], [0.75, 10.6]]) blade([[width * share - 0.6, 8], [width * share, tip], [width * share + 0.6, 8]]);
  blade([[width / 2 - 0.6, 0], [width / 2, -3.6], [width / 2 + 0.6, 0]]);
  const d = blades.join(" ");
  const edge = (/** @type {string} */ c, /** @type {number} */ size) => `<path d="${d}" fill="${c}" stroke="${c}" stroke-width="${f(unit * size)}" stroke-linejoin="miter" stroke-miterlimit="3"/>`;
  return `${edge(halo, 1.5)}${edge(INK, 0.8)}<path d="${d}" fill="${color}"/>`;
}

/** Texte droit, centré, qui tient dans la boîte. */
export function plainText(/** @type {string} */ text, /** @type {Box} */ box, /** @type {string} */ color) {
  const weight = 1.9;
  const { glyphs, width } = place(text, 1.7);
  const unit = Math.min(box.w / (width + weight), box.h / (8 + weight));
  return `<g transform="translate(${f(box.cx)} ${f(box.cy)}) scale(${f(unit)}) translate(${f(-width / 2)} -4)" fill="none" stroke="${color}" stroke-width="${weight}" stroke-linecap="square">${glyphs.map((g) => `<path transform="translate(${f(g.x)} 0)" d="${straight(g.strokes)}"/>`).join("")}</g>`;
}

/** Texte sur un cercle centré en (60, 60) : en haut, ou en bas lisible à l'endroit. `spread` : angle maximum, en radians. */
export function arcText(/** @type {string} */ text, /** @type {{ radius: number, unit: number, spread: number, bottom?: boolean }} */ o, /** @type {string} */ color) {
  const { glyphs, width } = place(text, 2.1);
  const unit = Math.min(o.unit, (o.spread * o.radius) / Math.max(1, width));
  return glyphs.map((g) => {
    const angle = ((((g.x + g.w / 2 - width / 2) * unit) / o.radius) * 180 * (o.bottom ? -1 : 1)) / Math.PI;
    return `<g transform="translate(60 60) rotate(${f(angle)}) translate(0 ${o.bottom ? o.radius : -o.radius}) scale(${f(unit)}) translate(${f(-g.w / 2)} -4)" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="square"><path d="${straight(g.strokes)}"/></g>`;
  }).join("");
}
