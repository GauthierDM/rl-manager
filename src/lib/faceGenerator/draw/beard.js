// @ts-check
// Barbe : zone de pousse, fond doux, puis poils courts regroupés en un seul tracé.
import { strands } from "../svg.js";

/** @typedef {import("./stage.js").Stage} Stage */

/** Densité de pousse de 0 à 1 en un point du visage. */
function density(/** @type {string} */ kind, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ mouthY) {
  const a = Math.abs(x);
  const lip = Math.max(0, 1 - Math.abs(y - (mouthY - 20 + a * 0.17)) / 9) * (a < 48 && a > 2 ? 1 : 0);
  if (kind === "fuzz") return lip * 0.55;
  if (kind === "moustache") return lip;
  if (kind === "chin" || kind === "goatee") {
    const chin = a < 30 && y > 168 && y < 232 ? 1 : a < 7 && y > mouthY + 26 ? 0.8 : 0;
    return kind === "chin" ? chin : Math.max(chin, lip, a > 42 && a < 54 && y > mouthY - 12 && y < 200 ? 0.75 : 0);
  }
  const edge = 72 + Math.max(0, 95 - a) * 0.62;
  let v = y > edge && !(a < 50 && y > mouthY - 14 && y < mouthY + 24) ? Math.min(1, (y - edge + 30) / 45) : 0;
  if (a > 98 && y > -10) v = Math.max(v, 0.7);
  return Math.max(v, lip);
}

export function beard(/** @type {Stage} */ s) {
  const { t, faceHair: hair, mild, rng, jitter, at } = s, kind = t.beard, y0 = 123 + t.mouthY;
  if (kind === "none") return "";
  const full = kind === "full", stubble = kind === "stubble";
  let out = "";
  if (full) out += mild([[-126, 10], [-108, 74], [-78, 112], [-44, 100], [0, 94], [44, 100], [78, 112], [108, 74], [126, 10], [136, 150], [60, 245], [-60, 245], [-136, 150]], hair.dark, 0.55);
  if (kind === "goatee" || kind === "chin") out += mild([[-26, 172], [0, 156], [26, 172], [30, 205], [14, 226], [-14, 226], [-30, 205]], hair.dark, 0.45);
  if (kind === "goatee" || kind === "moustache") out += mild([[-46, y0 - 14], [-20, y0 - 23], [0, y0 - 20], [20, y0 - 23], [46, y0 - 14], [30, y0 - 11], [0, y0 - 14], [-30, y0 - 11]], hair.dark, 0.5);
  /** @type {number[][]} */ const dark = [];
  /** @type {number[][]} */ const light = [];
  for (let i = 0, n = full ? 3600 : stubble ? 3000 : 4600; i < n; i++) {
    const x = jitter(128), y = -10 + rng() * 245;
    if (rng() > density(kind, x, y, y0)) continue;
    const p = at(x, y, 8), L = full ? 7 + rng() * 7 : stubble || kind === "fuzz" ? 1.2 + rng() * 1.8 : 4 + rng() * 5, a = Math.PI / 2 + x * 0.006 + jitter(0.35);
    (rng() < 0.8 ? dark : light).push([p[0], p[1], Math.cos(a) * L, Math.sin(a) * L]);
  }
  const [w, o] = full ? [1.9, 0.8] : stubble ? [1.2, 0.42] : kind === "fuzz" ? [1.1, 0.4] : [1.4, 0.62];
  return out + strands(dark, hair.dark, w, o) + strands(light, hair.base, w, o);
}
