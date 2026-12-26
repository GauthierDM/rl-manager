// @ts-check
// Repère du visage : centre entre les yeux, y vers le bas, profondeur approchée pour tourner un peu la tête.
import { curve, ink, mix, luma } from "../svg.js";

/** @typedef {import("../svg.js").Pt} Pt */
/** @typedef {number[]} Spot  x, y et profondeur facultative */
/** @typedef {ReturnType<typeof createStage>} Stage */

/** @param {{ traits: import("../traits.js").Traits, skin: import("../data/looks.js").SKINS["rose"], kit: { primary: string, secondary: string }, rng: () => number, id: string, pose?: import("../faceGenerator.js").Pose }} o */
export function createStage({ traits: t, skin, kit, rng, id, pose = {} }) {
  const angle = (t.turn * Math.PI) / 180, cos = Math.cos(angle), sin = Math.sin(angle), kid = t.child;
  const W = t.width * 1.07 * (1 - kid * 0.03), J = t.jaw * (1 - kid * 0.14), C = t.chin * (1 - kid * 0.15), stretch = t.length * (1 - kid * 0.1);
  /** Point du visage → point de l'image. @returns {Pt} */
  const at = (/** @type {number} */ x, /** @type {number} */ y, z = 0) => {
    const depth = z + 58 - (Math.abs(x) / 125) ** 2.2 * 70;
    return [400 + x * cos + depth * sin, 424 + (y > 0 ? y * stretch : y) + x * t.asym * 0.012];
  };
  const all = (/** @type {Spot[]} */ list) => list.map(([x, y, z]) => at(x, y, z));
  const cheek = t.cheek * (1 - kid) * 3 + kid * 4;
  /** Moitié du contour, de la tempe au menton. @type {Spot[]} */
  const half = [[116 * W, -95], [123 * W, -35], [123 * W + cheek * 0.6, 18], [118 * W * (0.6 + 0.4 * J) + cheek, 72], [110 * W * (0.25 + 0.75 * J) + cheek * 0.5, 122], [95 * W * (0.15 + 0.85 * J), 160], [64 * W * (0.4 + 0.35 * J + 0.25 * C), 196], [36 * W * C, 219], [14 * C, 227]];
  const mirror = (/** @type {Spot[]} */ l) => l.map(([x, y, z]) => [-x, y, z]);
  const outline = [[0, 228], ...[...half].reverse(), [104 * W, -150], [70 * W, -196], [0, -212], [-70 * W, -196], [-104 * W, -150], ...mirror(half)];
  const g = t.grey, hair = mix(t.hair, "#b4b3b4", g * 0.88), bright = luma(hair);
  // Cheveux gris : reflets blancs et ombres grises, pas de brun
  const black = mix("#0a0608", "#4a4a50", g), tan = mix("#d9a878", "#dedede", g), glint = mix("#f0cfa0", "#f6f6f6", g);
  const face = t.browHair ? mix(t.browHair, "#b4b3b4", g * 0.88) : hair;
  const fill = (/** @type {Spot[]} */ p, /** @type {string} */ color, opacity = 1, extra = "") => `<path d="${curve(all(p), true)}" fill="${color}"${opacity < 1 ? ` opacity="${opacity.toFixed(2)}"` : ""}${extra}/>`;
  return {
    t, skin, kit, id, rng, pose, W, J, C, kid, cos, sin, at, all, half, mirror, fill,
    jitter: (a = 1) => (rng() - 0.5) * 2 * a,
    facePath: curve(all(outline), true),
    /** Sourcils et barbe : plus foncés que des cheveux décolorés. */
    faceHair: { base: face, dark: mix(face, black, 0.55) },
    hair: { base: hair, dark: mix(hair, black, 0.55), mid: mix(hair, black, 0.3), light: mix(hair, tan, 0.1 + bright * 0.3), shine: mix(hair, glint, 0.18 + bright * 0.45) },
    /** Aplat aux bords très doux. */
    soft: (/** @type {Spot[]} */ p, /** @type {string} */ c, /** @type {number} */ o) => fill(p, c, o, ` filter="url(#${id}b)"`),
    /** Aplat aux bords un peu doux. */
    mild: (/** @type {Spot[]} */ p, /** @type {string} */ c, /** @type {number} */ o) => fill(p, c, o, ` filter="url(#${id}c)"`),
    line: (/** @type {Spot[]} */ p, /** @type {number} */ w, o = 0.9, c = skin.ink, /** @type {number[] | undefined} */ taper = undefined) => ink(all(p), w, c, o, taper),
  };
}
