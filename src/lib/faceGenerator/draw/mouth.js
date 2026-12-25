// @ts-check
// Bouche et expression : coins relevés ou baissés, sourire fermé, sourire ouvert, moue.
import { mix, curve } from "../svg.js";

/** @typedef {import("./stage.js").Stage} Stage */

/** Coin gauche, coin droit (positif = vers le bas), largeur, épaisseur, ouverture. */
const SHAPES = {
  neutral: [1, 1, 1, 1, 0], smile: [-5, -5, 1.1, 0.88, 0], grin: [-10, -10, 1.2, 0.75, 13], smirk: [2, -7, 1.03, 0.92, 0], serious: [4, 4, 0.97, 0.88, 0], pout: [3, 3, 0.85, 1.18, 0],
  // Formes d'animation (option pose) : parole, joie, cri, déception
  talkA: [0, 0, 0.92, 0.85, 19], talkE: [-3, -3, 1.05, 0.85, 8], talkO: [1, 1, 0.58, 1.05, 16], joy: [-13, -13, 1.22, 0.72, 25], shout: [-3, -3, 1.05, 0.8, 34], sad: [9, 9, 0.95, 0.9, 0], focus: [2, 2, 0.94, 0.8, 0], shock: [2, 2, 0.6, 0.95, 18],
};

export function mouth(/** @type {Stage} */ s) {
  const { t, skin, fill, line, kid } = s, [left, right, wide, plump, open] = /** @type {Record<string, number[]>} */ (SHAPES)[s.pose.mouth ?? s.pose.mood ?? t.expression] ?? SHAPES.neutral;
  const w = 44 * t.mouthWidth * wide * (1 - kid * 0.08), up = 8 * t.lipUp * plump, low = 12 * t.lipLow * plump, y0 = 123 + t.mouthY - kid * 5;
  const M = (/** @type {number} */ x, /** @type {number} */ y, z = 4) => [x, y + y0, z];
  const round = open && wide < 0.7, bow = 1 + t.bow * 2.6, lip = mix(skin.lip, skin.blush, t.warmth * 0.35), dark = mix(lip, skin.deep, 0.45);
  const seam = open
    ? [M(-w, left), M(-w * 0.55, left * 0.25), M(0, round ? -5 : 2, 11), M(w * 0.55, right * 0.25), M(w, right)]
    : [M(-w, left), M(-w * 0.5, 1.5), M(-7, -1, 10), M(0, 1, 11), M(7, -1, 10), M(w * 0.5, 1.5), M(w, right)];
  const top = [M(w * 0.55, right * 0.25 - up * 0.72), M(7, -up - 1, 10), M(0, -up - 1 + bow, 11), M(-7, -up - 1, 10), M(-w * 0.55, left * 0.25 - up * 0.72)];
  let out = "";
  if (open) {
    const gape = open, side = round ? 0.9 : gape > 14 ? 0.72 : 0.6, bottom = [M(w * 0.62, gape * side), M(0, gape + 3, 8), M(-w * 0.62, gape * side)], teeth = round ? 0 : Math.min(gape * 0.8, 11);
    const inside = curve(s.all([...seam, ...bottom]), true), id = `${s.id}m`;
    out += fill([M(-w * 0.9, left * 0.7), ...[...bottom].reverse(), M(w * 0.9, right * 0.7), M(w * 0.6, gape * side + low * 0.7), M(0, gape + 3 + low, 8), M(-w * 0.6, gape * side + low * 0.7)], lip);
    out += `<clipPath id="${id}"><path d="${inside}"/></clipPath><path d="${inside}" fill="#4a1a1a"/><g clip-path="url(#${id})">` + (round ? "" : fill([M(-w * 0.86, left - 2), M(0, -4, 11), M(w * 0.86, right - 2), M(w * 0.6, teeth * 0.52), M(0, teeth, 10), M(-w * 0.6, teeth * 0.52)], "#f1ebe4")) + (gape > 14 && !round ? fill([M(-w * 0.45, gape), M(0, gape * 0.62, 9), M(w * 0.45, gape), M(0, gape + 6, 9)], "#b5564f") : "");
    for (const x of [-22, -13, -4.5, 4.5, 13, 22].filter((v) => !round && Math.abs(v) < w * 0.7)) out += line([M(x, -4, 9), M(x * 0.98, teeth * 0.9, 9)], 1.1, 0.22, "#6b4a44", [1, 1, 1]);
    out += fill([M(w * 0.35, -6), M(w, -10), M(w, 10), M(w * 0.5, 9)], "#2b1210", 0.35) + "</g>" + fill([...seam, ...top], dark) + line(bottom, 2.2, 0.6) + line(seam, 2.6, 0.9);
  } else {
    out += fill([...seam, M(w * 0.6, low * 0.75), M(w * 0.22, low + 1), M(0, low + 1.5, 8), M(-w * 0.22, low + 1), M(-w * 0.6, low * 0.75)], lip) + fill([...seam, ...top], dark);
    out += fill([M(-w * 0.42, low * 0.45), M(-4, low * 0.35), M(8, low * 0.5), M(-4, low * 0.75), M(-w * 0.36, low * 0.7)], mix(lip, "#ffffff", 0.38), 0.6) + fill([M(w * 0.25, 3), M(w * 0.88, 2 + right * 0.5), M(w * 0.5, low * 0.8), M(w * 0.2, low)], skin.deep, 0.3);
    out += line(seam, 3.4, 0.95, skin.ink, [0.5, 1, 0.5]);
  }
  const under = open ? open + 3 + low : low;
  out += fill([M(-22, under + 11), M(0, under + 15, 6), M(25, under + 10), M(18, under + 21), M(-14, under + 21)], skin.shade, 0.75) + line([M(-13, under + 4), M(2, under + 6), M(16, under + 4)], 2.2, 0.45);
  for (const [e, c] of [[-1, left], [1, right]]) out += line([M(e * (w + 3), c - 4), M(e * (w + 2), c + 1), M(e * (w - 3), c + 3)], 2.8, 0.6);
  // Plis du nez à la bouche : sourire et âge
  const fold = 0.06 + t.wrinkles * 0.4 * (1 - kid) + (left < -3 ? 0.22 : 0) + (open && left < -5 ? 0.22 : 0), wideOpen = open && left < -5 ? 1 : 0;
  for (const [e, c] of [[-1, left], [1, right]]) out += line([[e * 31, 76 + t.noseLength], [e * (45 + wideOpen * 7), 95], [e * (w + 9 + wideOpen * 3), 113 + c * 0.4]], 2.7, fold + (c < -3 && !open ? 0.08 : 0));
  return out;
}
