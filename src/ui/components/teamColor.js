// @ts-check
// Couleur de chaque équipe dans un bracket (Gauthier, 26/12/2026) : la sienne si elle est libre, et jamais deux pareilles
// parmi les équipes affichées ensemble. Deux clubs bleus : le deuxième prend son autre couleur, ou une teinte voisine.
import { teamById } from "../../app/state.js";
import { kitOf } from "./teamKit.js";

/** @typedef {{ c: number, h: number }} Tint chroma et teinte OKLCH ; la clarté est la même pour toutes, sauf les gris */

/** Couleur connue d'un club quand son maillot du jeu n'est pas de cette couleur. */
const KNOWN = /** @type {Record<string, string>} */ ({ "gentle-mates": "#ff6cad" });
/** Écart de teinte voulu entre deux équipes, réduit quand elles sont nombreuses. */
const GAP = 25;
/** Clarté des équipes sans couleur (noir, blanc, gris) : une par équipe. */
const GREYS = [82, 62, 46, 72];

/** @returns {Tint | null} */
function tintOf(/** @type {string | undefined} */ hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459085 * b);
  const p = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * p + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * p - 0.808675766 * s;
  return { c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

const isGrey = (/** @type {Tint} */ x) => x.c < 0.05;
const apart = (/** @type {number} */ a, /** @type {number} */ b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/**
 * Couleurs CSS des équipes d'un même bracket. Chacune part de sa vraie couleur ; celles qui se ressemblent trop s'écartent
 * l'une de l'autre, juste ce qu'il faut. pinned : équipe qui garde sa couleur (celle de l'utilisateur).
 * @param {string[]} ids @param {string} [pinned]
 * @returns {Record<string, string>}
 */
export function bracketColors(ids, pinned) {
  const teams = [...new Set(ids)].sort().map((id) => {
    const team = /** @type {any} */ (teamById(id));
    const kit = team ? kitOf(team) : null;
    const own = [KNOWN[team?.logo ?? id], kit?.primary, kit?.secondary].map(tintOf).filter((x) => x !== null);
    const vivid = own.filter((x) => !isGrey(x));
    return { id, choices: vivid.length ? vivid : own.slice(0, 1), tint: vivid[0] ?? own[0] ?? { c: 0.15, h: 250 } };
  });
  const vivid = teams.filter((x) => !isGrey(x.tint));
  const gap = vivid.length > 9 ? 17 : vivid.length > 6 ? 21 : GAP;
  // Un club à deux couleurs prend celle qui le distingue le mieux des autres ; à égalité, la première.
  for (let turn = 0; turn < 3; turn++) {
    for (const x of vivid) {
      if (x.choices.length < 2 || x.id === pinned) continue;
      const clash = (/** @type {Tint} */ tint) => vivid.reduce((sum, y) => sum + (y === x ? 0 : Math.max(0, gap - apart(tint.h, y.tint.h)) ** 2), 0);
      x.tint = x.choices.reduce((best, y) => (clash(y) < clash(best) - 1 ? y : best), x.choices[0]);
    }
  }
  // free : à quel point une équipe se laisse pousser. Celle de l'utilisateur et les couleurs connues bougent à peine.
  const hues = vivid.map((x) => ({ x, h: x.tint.h, free: x.id === pinned ? 0.01 : x.id in KNOWN ? 0.05 : 1 })).sort((a, b) => a.h - b.h || (a.x.id < b.x.id ? -1 : 1));
  for (let turn = 0; turn < 400 && hues.length > 1; turn++) {
    let moved = false;
    hues.forEach((a, i) => {
      const end = i === hues.length - 1; // le dernier et le premier se touchent : la teinte est un cercle
      const b = hues[end ? 0 : i + 1];
      const lack = gap - (b.h + (end ? 360 : 0) - a.h);
      if (lack <= 0.01) return;
      moved = true;
      const left = a.free / (a.free + b.free), right = 1 - left;
      a.h -= lack * left;
      b.h += lack * right;
    });
    if (!moved) break;
  }
  /** @type {Record<string, string>} */
  const out = {};
  // Deux voisines n'ont pas non plus la même clarté.
  hues.forEach(({ x, h }, i) => (out[x.id] = `oklch(${i % 2 ? 75 : 66}% ${Math.min(0.19, Math.max(0.13, x.tint.c)).toFixed(3)} ${((h + 720) % 360).toFixed(1)})`));
  teams.filter((x) => isGrey(x.tint)).forEach((x, i) => (out[x.id] = `oklch(${GREYS[i % GREYS.length]}% 0.012 ${(250 + i).toFixed(1)})`));
  return out;
}
