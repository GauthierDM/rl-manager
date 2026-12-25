// @ts-check
// Nez : largeur, longueur, arête (droite, bosse, déviée), bout rond ou pointu.

/** @typedef {import("./stage.js").Stage} Stage */

/** Repère du nez : la largeur suit la base, la courbure l'arête. */
function frame(/** @type {Stage} */ s) {
  const { t, kid } = s, w = t.noseWidth * (1 - kid * 0.12), len = t.noseLength - kid * 9, bump = t.noseBump * (1 - kid), bridge = t.noseBridge, bend = t.noseBend * (1 - kid);
  return { w, len, bump, bridge, tip: t.noseTip, N: (/** @type {number} */ x, /** @type {number} */ y, z = 0) => [x * w + bend * Math.sin((Math.max(0, y + 20) / 110) * Math.PI), y + len * Math.max(0, Math.min(1, (y + 20) / 80)), z] };
}

export const nose = {
  shades(/** @type {Stage} */ s) {
    const { N, w, bump, bridge, tip } = frame(s), { shade, deep, light } = s.skin, { fill } = s, b = 9 * bridge / w;
    let out = fill([[13, -26, 8], N(b + bump, 6, 22), N(b + bump * 0.7, 36, 32), N(12 + tip * 4, 58, 34), N(27, 68, 14), N(29, 80, 12), N(18, 86, 14), [34, 60, 4], [27, 20, 4], [24, -8, 2]], shade, 0.92);
    if (bridge > 1.1) out += fill([[-14, -20, 8], N(-b - 2, 10, 20), N(-b, 40, 26), N(-19, 62, 14), N(-15, 30, 8)], shade, 0.4);
    out += fill([N(-24, 79, 12), N(-12, 82, 24), N(0, 87, 32), N(12, 83, 26), N(27, 79, 12), N(24, 91, 8), N(8, 101, 4), N(-10, 98, 4)], deep, 0.55);
    out += fill([N(3, 97, 8), N(8, 99, 8), [9, 112, 8], [3, 112, 8]], shade, 0.55) + fill([[-26, 104], [-14, 107], [-20, 113], [-34, 115]], light, 0.45);
    out += fill([[-5, -22, 14], [1, -20, 16], N(1 + bump, 20, 28), N(2, 52, 36), N(-5, 50, 34), N(-5 + bump, 16, 26)], light, 0.6);
    return out + fill([N(-8 - tip * 3, 57, 34), N(1, 54, 38), N(4 + tip * 2, 64, 38), N(-5, 71, 36)], light, 0.8);
  },
  lines(/** @type {Stage} */ s) {
    const { N, tip, bump, bridge, w } = frame(s), { line, fill } = s, dark = s.skin.ink, open = 0.75 + (1 - tip) * 0.35, b = 9 * bridge / w;
    let out = line([N(-22, 63, 10), N(-29, 73, 8), N(-26, 83, 10), N(-17, 84, 16)], 3, 0.85) + line([N(23, 61, 10), N(30, 73, 8), N(27, 84, 10), N(17, 85, 16)], 3.4, 0.9);
    out += line([N(-12, 86, 26), N(0, 89 + tip * 2, 32), N(12, 86, 26)], 2.6, 0.65) + line([[12, -14, 8], N(b + bump, 10, 22), N(b + 2, 30, 30)], 1.8 + bump * 0.15, 0.3 + bump * 0.04);
    if (tip > 0.55) out += line([N(-12, 64, 26), N(-15, 71, 24), N(-12, 77, 24)], 1.8, 0.35) + line([N(12, 63, 26), N(15, 71, 24), N(12, 77, 24)], 2, 0.45);
    return out + fill([N(-19, 81, 18), N(-12, 81 - 3 * open, 24), N(-6, 82, 26), N(-12, 82 + 3.4 * open, 24)], dark, 0.9) + fill([N(19, 82, 18), N(12, 82 - 3 * open, 24), N(6, 83, 26), N(12, 83 + 3.4 * open, 24)], dark, 0.95);
  },
};
