// @ts-check
// Yeux et sourcils. La paupière (pli, tombante, creuse, sans pli) et le sourcil font l'essentiel du regard.
import { curve, mix, inkPath } from "../svg.js";

/** @typedef {import("./stage.js").Stage} Stage */
/** @typedef {import("../svg.js").Pt} Pt */

/** Ouverture des yeux et sourcils selon l'expression. */
const MOOD = {
  neutral: { open: 1, low: 0, inner: 0, lift: 0 }, smile: { open: 0.93, low: 1.6, inner: -1, lift: -1 }, grin: { open: 0.84, low: 3, inner: -1, lift: -3 },
  smirk: { open: 0.92, low: 0.8, inner: 1, lift: -1 }, serious: { open: 0.84, low: 0.8, inner: 6, lift: 3 }, pout: { open: 1, low: 0, inner: -3, lift: -2 },
  // Humeurs d'animation (option pose)
  joy: { open: 0.72, low: 4, inner: -2, lift: -8 }, sad: { open: 0.74, low: 0, inner: -9, lift: 1 }, shock: { open: 1.3, low: -1, inner: -3, lift: -10 }, focus: { open: 0.8, low: 1, inner: 7, lift: 4 },
};
/** Sourcil : hauteur de l'arche, abaissement côté nez, abaissement côté tempe, part où se trouve le sommet. */
const BROW = { straight: [6, 0, 5, 0.6], arched: [15, 1, 11, 0.62], angled: [12, 6, 5, 0.75], soft: [9, -2, 13, 0.45] };

export function eyes(/** @type {Stage} */ s) {
  const { t, skin, fill, line, at, all, rng, jitter, kid } = s;
  const mood = /** @type {Record<string, typeof MOOD["neutral"]>} */ (MOOD)[s.pose.mood ?? t.expression] ?? MOOD.neutral, shut = s.pose.eyes === "closed";
  const size = t.eyeSize * (1 + kid * 0.12), gap = 58 + t.eyeGap, open = t.eyeOpen * mood.open * (1 + kid * 0.1) * (s.pose.eyes === "half" ? 0.42 : 1), down = s.pose.mood === "sad" ? 2.5 : 0;
  let out = "";
  for (const e of [-1, 1]) {
    const o = open * (1 + e * 0.05 * t.asym), dy = e * t.asym * 1.1 + t.eyeY;
    // Repère de l'œil : u de −1 (coin interne) à 1 (coin externe)
    const E = (/** @type {number} */ x, /** @type {number} */ y, z = 0) => [e * (gap + (x - 58) * size), y * size + dy - (x - 58) * t.eyeTilt * 0.12, z];
    const hood = t.lid === "hooded" ? 2.6 : t.lid === "mono" ? 1.6 : 0;
    const upper = [E(32, 5), E(42, -5.4 * o), E(57, -11 * o), E(73, (-8.2 + hood) * o), E(86, hood * 0.5)];
    const low = mood.low, lower = [E(86, hood * 0.5), E(74, 7 - low), E(58, 9.5 - low), E(43, 8.5 - low * 0.6), E(32, 5)];
    // Orbite : plus creuse avec des yeux enfoncés
    const socket = t.lid === "deep" ? 1 : t.lid === "mono" ? 0.45 : 0.75;
    out += fill([E(100, -24), E(70, -34), E(28, -30), E(14, -8), E(21, 7), E(50, -13), E(87, -8)], e > 0 ? skin.deep : skin.shade, socket * (e > 0 ? 0.62 : 0.85));
    if (t.lid === "mono") out += s.mild([E(40, -20), E(62, -25), E(84, -17), E(76, -13), E(56, -17)], skin.light, 0.5);
    const bag = 0.22 + t.tired * 0.45 * (1 - kid);
    out += fill([E(33, 9 - low), E(52, 17 - low), E(80, 12 - low), E(75, 22), E(50, 27), E(34, 19)], mix(skin.shade, "#6a4a68", 0.27), bag);
    if (shut) {
      // Paupière fermée : peau pleine, cils en arc vers le bas
      const lash = [E(31, 5), E(43, 9 - low), E(58, 11 - low), E(74, 8 - low), E(88, 1)];
      out += fill([E(31, 4), E(42, -8), E(58, -14), E(75, -10), E(88, 0), E(74, 8 - low), E(58, 11 - low), E(43, 9 - low)], e > 0 ? mix(skin.base, skin.shade, 0.55) : mix(skin.base, skin.shade, 0.3)) + line(lash, 4.6, 1, "#1c0e0c", [0.3, 1, 0.45]) + line([E(38, -4), E(58, -11), E(80, -6)], 2, 0.35);
    } else {
    const shape = curve(all([...upper, ...lower.slice(1, -1)]), true, 0.15), id = `${s.id}e${e > 0 ? "r" : "l"}`;
    const [ix, iy] = at(e * gap + t.gaze, dy - 2 * size + down, 2), r = 12.2 * size;
    const n = (/** @type {number} */ v) => v.toFixed(1);
    out += `<clipPath id="${id}"><path d="${shape}"/></clipPath><path d="${shape}" fill="${e > 0 ? "#d6cbc7" : "#ece4df"}"/><g clip-path="url(#${id})">`;
    out += `<ellipse cx="${n(ix)}" cy="${n(iy)}" rx="${n(r * s.cos)}" ry="${n(r)}" fill="${mix(t.eyes, "#000000", 0.55)}"/><ellipse cx="${n(ix)}" cy="${n(iy + 1.5)}" rx="${n(r * 0.82)}" ry="${n(r * 0.79)}" fill="${t.eyes}"/><path d="M${n(ix - 7)} ${n(iy + 4)}a8 7 0 0 0 14 0" fill="${mix(t.eyes, "#ffffff", 0.3)}" opacity=".7"/><circle cx="${n(ix)}" cy="${n(iy)}" r="${n(r * 0.43)}" fill="#0d0807"/>`;
    out += fill([E(28, -22), E(90, -24), E(90, -1 + hood * 0.5), E(73, (-3.6 + hood) * o), E(57, -6 * o), E(42, -1 * o), E(30, 6)], "#241214", 0.42);
    out += `<circle cx="${n(ix - 4)}" cy="${n(iy - 3.8)}" r="2.3" fill="#fff" opacity=".95"/>` + fill([E(30, 3), E(38, 3), E(39, 7), E(30, 8)], skin.blush) + "</g>";
    out += line([E(31, 6), E(42, -5.8 * o), E(57, -11.6 * o), E(74, (-8.8 + hood) * o), E(89, 1.5 + hood * 0.5)], 5, 1, "#1c0e0c", [0.3, 1, 0.45]) + line([E(84, 2), E(74, 8 - low), E(58, 10.5 - low), E(44, 9.5 - low * 0.6)], 1.9, 0.7);
    }
    // Pli de la paupière
    if (!shut && t.lid === "crease") out += line([E(35, -5 * o - 3), E(46, -12 * o - 5), E(60, -14 * o - 6), E(78, -10 * o - 4), E(91, -2)], 2.4, 0.65);
    if (!shut && t.lid === "deep") out += line([E(33, -7 * o - 5), E(46, -13 * o - 9), E(62, -15 * o - 10), E(80, -11 * o - 7), E(94, -2)], 3.2, 0.7);
    if (!shut && t.lid === "hooded") out += line([E(44, -9 * o - 4), E(60, -13 * o - 3), E(78, -9 * o), E(93, 3)], 3, 0.75);
    if (!shut && t.lid === "mono") out += line([E(62, -13 * o - 2), E(77, -9 * o - 1), E(88, -2)], 1.6, 0.3);
    out += line([E(36, 14), E(50, 20), E(66, 20)], 1.8, 0.12 + t.tired * 0.3 * (1 - kid) + t.wrinkles * 0.2);
    // Sourcils poil par poil
    const [arch, inner, outer, top] = /** @type {Record<string, number[]>} */ (BROW)[t.brow];
    const thick = t.browThick * (1 - kid * 0.28), y0 = -31 + t.browY + dy * 1.3 + mood.lift + (!s.pose.mood && t.expression === "smirk" && e > 0 ? -4 : 0);
    const B = (/** @type {number} */ u) => { const k = u < top ? u / top : (1 - u) / (1 - top); return [25 + t.eyeGap + u * 71, y0 - Math.sin((k * Math.PI) / 2) * arch * 0.75 + (1 - u) ** 2 * (inner + mood.inner) + u ** 3 * outer * 0.55]; };
    const upEdge = [], downEdge = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6, b = B(u), h = (5.6 - 4.2 * u * u) * thick; upEdge.push([e * b[0], b[1] - h]); downEdge.unshift([e * b[0], b[1] + h * 0.8]); }
    out += fill([...upEdge, ...downEdge], s.faceHair.dark, 0.6);
    let hairs = "";
    for (let i = 0; i < 70; i++) {
      const u = rng(), b = B(u), h = (6 - 4.6 * u * u) * thick, L = 8 + rng() * 7, a = -1.15 + u * 1.35 + jitter(0.2), p = at(e * b[0], b[1] + jitter(h), 2);
      hairs += inkPath([p, [p[0] + e * Math.cos(a) * L * 0.5, p[1] + Math.sin(a) * L * 0.55], [p[0] + e * Math.cos(a) * L, p[1] + Math.sin(a) * L * 0.8]], 2.1, [0.8, 1, 0.1], 2);
    }
    out += `<path d="${hairs}" fill="${s.faceHair.dark}" opacity=".8"/>`;
  }
  if ((s.pose.mood ?? t.expression) === "serious" || s.pose.mood === "focus") out += line([[-8, -46], [-10, -34], [-7, -24]], 2, 0.45) + line([[9, -45], [11, -34], [8, -26]], 2, 0.45);
  return out;
}
