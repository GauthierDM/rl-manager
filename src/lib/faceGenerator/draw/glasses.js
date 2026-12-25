// @ts-check
import { curve, ink } from "../svg.js";

/** @typedef {import("./stage.js").Stage} Stage */

const FRAMES = {
  rect: { w: 5.5, color: "#17171b", pts: [[25, -20], [60, -24], [96, -20], [97, 8], [84, 27], [56, 31], [32, 24], [24, 4]] },
  round: { w: 4, color: "#4a3a24", pts: [[60, -31], [82, -23], [92, -1], [82, 22], [60, 31], [38, 22], [28, -1], [38, -23]] },
  square: { w: 3.2, color: "#2a2a2e", pts: [[26, -24], [60, -27], [95, -24], [96, 12], [86, 29], [58, 33], [34, 28], [26, 8]] },
  thin: { w: 2.6, color: "#5c6068", pts: [[26, -16], [60, -19], [95, -16], [94, 10], [80, 23], [54, 25], [32, 19], [25, 4]] },
};

export function glasses(/** @type {Stage} */ s) {
  const frame = /** @type {Record<string, typeof FRAMES["rect"]>} */ (FRAMES)[s.t.glasses];
  if (!frame) return "";
  const { at } = s, y = s.t.eyeY + 2, dx = s.t.eyeGap;
  let out = "";
  for (const e of [-1, 1]) {
    out += `<path d="${curve(frame.pts.map(([a, b]) => at(e * (a + dx), b + y, 14)), true)}" fill="#cfe4f2" fill-opacity=".1" stroke="${frame.color}" stroke-width="${frame.w}"/>`;
    out += `<path d="${curve([at(e * 50 - 14, -14 + y, 14), at(e * 50, -14 + y, 14), at(e * 50 - 14, 18 + y, 14), at(e * 50 - 22, 14 + y, 14)], true, 0.05)}" fill="#fff" opacity=".12"/>`;
    out += ink([at(e * (95 + dx), -8 + y, 12), at(e * 114 * s.W, -11 + y), at(e * 126 * s.W, -13 + y)], frame.w + 0.5, frame.color, 1, [0.9, 1, 0.9]);
  }
  return out + ink([at(-26 - dx, -5 + y, 18), at(0, -11 + y, 26), at(26 + dx, -5 + y, 18)], frame.w, frame.color, 1, [0.9, 1, 0.9]);
}
