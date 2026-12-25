// @ts-check
// Briques de dessin : courbes lissées, trait de plume, couleurs, poils regroupés.

/** @typedef {[number, number]} Pt */

export const num = (/** @type {number} */ n) => String(Math.round(n * 10) / 10);

/** Courbe de Catmull-Rom convertie en Bézier. @param {Pt[]} p */
export function curve(p, closed = false, k = 1 / 6) {
  const n = p.length;
  const at = (/** @type {number} */ i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${num(p[0][0])} ${num(p[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${num(b[0] + (c[0] - a[0]) * k)} ${num(b[1] + (c[1] - a[1]) * k)} ${num(c[0] - (e[0] - b[0]) * k)} ${num(c[1] - (e[1] - b[1]) * k)} ${num(c[0])} ${num(c[1])}`;
  }
  return d + (closed ? "Z" : "");
}

/**
 * Contour d'un trait à épaisseur variable, comme à la plume.
 * @param {Pt[]} p points de passage
 * @param {number} width
 * @param {number[]} taper épaisseur relative au début, au milieu, à la fin
 * @param {number} steps
 */
export function inkPath(p, width, taper = [0.15, 1, 0.15], steps = 9) {
  const at = (/** @type {number} */ t) => {
    const u = t * (p.length - 1), i = Math.min(p.length - 2, Math.floor(u)), v = u - i;
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    const axis = (/** @type {0 | 1} */ k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * v + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * v * v + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * v ** 3);
    return [axis(0), axis(1)];
  };
  /** @type {Pt[]} */ const left = [];
  /** @type {Pt[]} */ const right = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, c = at(t), a = at(Math.max(0, t - 0.02)), b = at(Math.min(1, t + 0.02));
    const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1, s = Math.sin(t * Math.PI);
    const h = (width / 2) * (t < 0.5 ? taper[0] + (taper[1] - taper[0]) * s : taper[2] + (taper[1] - taper[2]) * s);
    left.push([c[0] - (dy / m) * h, c[1] + (dx / m) * h]);
    right.unshift([c[0] + (dy / m) * h, c[1] - (dx / m) * h]);
  }
  return curve([...left, ...right], true);
}

/** @param {Pt[]} p @param {number} width @param {string} color */
export const ink = (p, width, color, opacity = 1, /** @type {number[] | undefined} */ taper = undefined) =>
  `<path d="${inkPath(p, width, taper)}" fill="${color}"${opacity < 1 ? ` opacity="${opacity.toFixed(2)}"` : ""}/>`;

const rgb = (/** @type {string} */ h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Mélange de deux couleurs #rrggbb. */
export const mix = (/** @type {string} */ a, /** @type {string} */ b, /** @type {number} */ t) => {
  const [x, y] = [rgb(a), rgb(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
};

/** Luminance perçue, de 0 à 1. */
export const luma = (/** @type {string} */ h) => {
  const [r, g, b] = rgb(h);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

/** Poils courts regroupés en un seul tracé : des centaines de traits pour quelques Ko. */
export function strands(/** @type {number[][]} */ list, /** @type {string} */ color, /** @type {number} */ width, /** @type {number} */ opacity) {
  if (!list.length) return "";
  return `<path d="${list.map(([x, y, dx, dy]) => `M${num(x)} ${num(y)}l${num(dx)} ${num(dy)}`).join("")}" stroke="${color}" stroke-width="${width}" opacity="${opacity}" stroke-linecap="round" fill="none"/>`;
}
