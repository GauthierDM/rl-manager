// @ts-check
// Marques abstraites générées (boîte 0 0 100 100), dans l'esprit des vraies orgs : formes pleines,
// symétrie miroir ou rotation, découpes nettes. Chaque générateur reçoit le rng et renvoie des chemins.
import { randInt } from "../random.js";

/** @typedef {import("../random.js").Rng} Rng */
/**
 * @typedef {object} MarkShape
 * @property {string} main   forme principale (fill-rule evenodd)
 * @property {string} [accent] pièce de couleur secondaire
 * @property {string} [cut]  traits évidés (stroke) qui coupent la forme
 */

const n = (/** @type {number} */ v) => v.toFixed(2);
/** Polygone à partir de points. */
const poly = (/** @type {[number, number][]} */ pts) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(" L")} Z`;
/** Symétrique d'un polygone par l'axe vertical x = 50. */
const mirror = (/** @type {[number, number][]} */ pts) => /** @type {[number, number][]} */ (pts.map(([x, y]) => [100 - x, y]));
/** Rotation d'un polygone autour du centre. */
const rotate = (/** @type {[number, number][]} */ pts, /** @type {number} */ deg) => {
  const a = (deg * Math.PI) / 180;
  return /** @type {[number, number][]} */ (pts.map(([x, y]) => [50 + (x - 50) * Math.cos(a) - (y - 50) * Math.sin(a), 50 + (x - 50) * Math.sin(a) + (y - 50) * Math.cos(a)]));
};

/** @type {Readonly<Record<string, (rng: Rng) => MarkShape>>} */
export const MARKS = Object.freeze({
  // Deux lames en V qui se rejoignent en pointe, écartées au centre.
  vwing: (rng) => {
    const top = randInt(rng, 6, 16), width = randInt(rng, 16, 24), notch = randInt(rng, 44, 60), gap = randInt(rng, 3, 6);
    const blade = /** @type {[number, number][]} */ ([[50 - gap, 94], [4, top], [4 + width, top], [50 - gap, notch]]);
    const core = poly([[50, notch - 30], [50 + gap + 6, notch - 14], [50, 94 - 8], [50 - gap - 6, notch - 14]]);
    return { main: poly(blade) + " " + poly(mirror(blade)), accent: rng() < 0.6 ? core : undefined };
  },
  // Chevrons empilés pointe en bas.
  chevrons: (rng) => {
    const count = randInt(rng, 2, 3), thick = randInt(rng, 12, 16), step = thick + randInt(rng, 5, 8);
    const start = 50 - ((count - 1) * step) / 2 - 18;
    const paths = Array.from({ length: count }, (_, i) => {
      const y = start + i * step;
      return poly([[8, y], [50, y + 36], [92, y], [92, y + thick], [50, y + 36 + thick], [8, y + thick]]);
    });
    return { main: paths.slice(1).join(" ") || paths[0], accent: paths.length > 1 ? paths[0] : undefined };
  },
  // Lames en hélice autour du centre (3 ou 4).
  blades: (rng) => {
    const count = rng() < 0.5 ? 3 : 4, reach = randInt(rng, 44, 48), bend = randInt(rng, 14, 24);
    const blade = /** @type {[number, number][]} */ ([[54, 44], [50 + bend, 50 - reach], [50 + bend + 14, 50 - reach + 4], [60, 52]]);
    const parts = Array.from({ length: count }, (_, i) => poly(rotate(blade, (360 / count) * i)));
    return { main: parts.join(" "), accent: rng() < 0.4 ? "M50 42 A8 8 0 1 1 49.99 42 Z" : undefined };
  },
  // Croissant : disque entamé par un second disque, avec un point.
  crescent: (rng) => {
    const r = randInt(rng, 40, 44), cut = randInt(rng, 26, 32), dx = randInt(rng, 10, 18), dy = randInt(rng, -12, -4);
    return {
      main: `M${50 - r} 50 A${r} ${r} 0 1 0 ${50 + r} 50 A${r} ${r} 0 1 0 ${50 - r} 50 Z M${50 + dx - cut} ${50 + dy} A${cut} ${cut} 0 1 1 ${50 + dx + cut} ${50 + dy} A${cut} ${cut} 0 1 1 ${50 + dx - cut} ${50 + dy} Z`,
      accent: `M${50 + dx - 7} ${50 + dy} A7 7 0 1 1 ${50 + dx + 7} ${50 + dy} A7 7 0 1 1 ${50 + dx - 7} ${50 + dy} Z`,
    };
  },
  // Fer de lance tranché en diagonale.
  spear: (rng) => {
    const shoulder = randInt(rng, 30, 42), tip = randInt(rng, 92, 96);
    return {
      main: poly([[50, 4], [90, shoulder], [78, 72], [50, tip], [22, 72], [10, shoulder]]),
      cut: `M${randInt(rng, 6, 20)} ${randInt(rng, 70, 84)} L${randInt(rng, 80, 94)} ${randInt(rng, 16, 30)}`,
    };
  },
  // Losange en éclats séparés par des découpes.
  shards: (rng) => {
    const cx = randInt(rng, 42, 58);
    return {
      main: poly([[50, 2], [98, 50], [50, 98], [2, 50]]),
      cut: `M${cx} 0 L${100 - cx} 100 M0 ${randInt(rng, 40, 60)} L100 ${randInt(rng, 40, 60)}`,
      accent: rng() < 0.5 ? poly([[50, 34], [66, 50], [50, 66], [34, 50]]) : undefined,
    };
  },
  // Étoile à 4 branches effilées.
  spark: (rng) => {
    const inner = randInt(rng, 8, 13);
    const pts = /** @type {[number, number][]} */ ([]);
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? 48 : inner;
      const a = (Math.PI / 4) * i - Math.PI / 2;
      pts.push([50 + r * Math.cos(a), 50 + r * Math.sin(a)]);
    }
    return { main: poly(pts), cut: rng() < 0.5 ? "M10 90 L90 10" : undefined };
  },
});

export const MARK_NAMES = Object.freeze(Object.keys(MARKS));
