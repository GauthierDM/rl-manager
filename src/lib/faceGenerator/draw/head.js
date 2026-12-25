// @ts-check
// Tête, cou, oreilles, maillot et ombres du visage en aplats, lumière en haut à gauche.
import { curve, ink, mix, luma, strands } from "../svg.js";

/** @typedef {import("./stage.js").Stage} Stage */
/** @typedef {import("../svg.js").Pt} Pt */

const neckWidth = (/** @type {Stage} */ s) => 1.16 * (0.9 + 0.1 * s.J) * (1 - s.kid * 0.2);

export function neck(/** @type {Stage} */ s) {
  const n = neckWidth(s), { base, shade, deep, ink: line } = s.skin, shift = s.sin * 8, x = 400 + s.sin * 20;
  /** @type {Pt[]} */
  const shape = [[-76 * n, 510], [-78 * n, 605], [-88 * n, 665], [-150, 708], [-150, 820], [150, 820], [150, 708], [88 * n, 665], [78 * n, 605], [76 * n, 510]].map(([a, b]) => [400 + a + shift, b]);
  let out = `<path d="${curve(shape, true, 0.12)}" fill="${base}"/>`;
  out += `<path d="${curve([[x - 70 * n, 560], [x - 62, 612], [x - 10, 655], [x + 34, 664], [x + 52, 700], [x + 74 * n, 684], [x + 68 * n, 600], [x + 62 * n, 520], [x - 60, 520]], true)}" fill="${shade}"/>`;
  out += `<path d="${curve([[x - 62 * n, 565], [x - 30, 612], [x + 20, 628], [x + 60, 622], [x + 66 * n, 634], [x + 64 * n, 540], [x, 520]], true)}" fill="${deep}" opacity=".75"/>`;
  out += ink([[x - 58, 612], [x - 42, 655], [x - 20, 712]], 5, shade, 0.8 * (1 - s.kid)) + ink([[x + 60, 630], [x + 46, 680], [x + 18, 716]], 5, deep, 0.7 * (1 - s.kid * 0.7)) + ink([[x - 30, 712], [x - 80, 702], [x - 118, 692]], 4, shade, 0.8);
  for (const e of [-1, 1]) out += ink([[400 + e * 77 * n + shift, 555], [400 + e * 79 * n + shift, 612], [400 + e * 90 * n + shift, 668], [400 + e * 128 + shift, 694]], 4.2, line, 0.85);
  return out;
}

export function jersey(/** @type {Stage} */ s) {
  const { primary: a, secondary } = s.kit, dark = mix(a, "#000000", 0.35), light = mix(a, "#ffffff", 0.14);
  // Bande et col toujours visibles sur le maillot.
  const b = Math.abs(luma(a) - luma(secondary)) < 0.18 ? (luma(a) > 0.5 ? "#1a1d26" : "#eceef1") : secondary;
  const base = "M262 688C190 712 120 728 78 772C48 806 34 860 28 920H772C766 860 752 806 722 772C680 728 610 712 538 688C520 738 462 766 400 766S280 738 262 688Z";
  const shoulders = 1 - s.kid * 0.13;
  return `<g transform="translate(${400 - 400 * shoulders} 0) scale(${shoulders} 1)"><path d="${base}" fill="${a}"/><path d="M722 772C752 806 766 860 772 920H600C640 880 655 830 640 760C660 745 690 745 722 772Z" fill="${dark}"/><path d="M150 920C160 870 158 830 146 790C176 830 186 880 184 920ZM330 920C350 870 380 830 398 800C392 850 372 890 368 920ZM520 920C540 870 590 820 620 740C612 830 575 880 560 920Z" fill="${dark}" opacity=".6"/><path d="M96 772C140 738 190 726 236 712C200 740 150 752 110 792Z" fill="${light}"/><path d="M92 920L250 714L292 746L176 920ZM206 920L312 754L334 760L236 920Z" fill="${b}"/><path d="M250 692C272 760 340 786 400 786S528 760 550 692L534 686C516 734 462 760 400 760S284 734 266 686Z" fill="${b}"/><path d="M262 690C280 738 340 764 400 764S520 738 538 690" fill="none" stroke="#120c10" stroke-width="3.5" opacity=".8"/><path d="${base}" fill="none" stroke="#120c10" stroke-width="4.5"/></g>`;
}

export function ears(/** @type {Stage} */ s) {
  const { base, shade, deep, ink: line } = s.skin, out = s.t.ear, big = 1 + s.t.wrinkles * 0.06;
  let svg = "";
  for (const e of [-1, 1]) {
    const x0 = s.at(e * 118 * s.W, 0)[0];
    const E = (/** @type {number} */ x, /** @type {number} */ y) => /** @type {Pt} */ ([x0 + e * x * (1 - e * s.sin * 1.3) * 0.86, 424 + y * big]);
    const rim = [E(-4, -36), E(12, -48), E(28 + out, -40), E(33 + out, -14), E(26 + out, 20), E(16, 48), E(2, 58)];
    svg += `<path d="${curve([...rim, E(-8, 44)], true)}" fill="${e > 0 ? shade : base}"/><path d="${curve([E(2, -28), E(16, -36), E(24 + out, -20), E(19 + out, 8), E(8, 28), E(2, 10)], true)}" fill="${e > 0 ? deep : shade}" opacity=".8"/>`;
    svg += ink([E(4, -28), E(18, -33), E(22 + out, -14), E(14, 12), E(6, 22)], 3, line, 0.6) + ink(rim, 4, line, 0.9);
  }
  return svg;
}

export function faceShades(/** @type {Stage} */ s) {
  const { base, light, shade, deep, blush } = s.skin, { fill, soft, mild, t, kid } = s, g = t.gaunt * (1 - kid), j = s.J * s.W;
  const jawTint = ["none", "fuzz"].includes(t.beard) ? 0.12 * (1 - kid) : 0.32;
  let out = soft([[-105, 20], [-60, 25], [-45, 60], [-70, 95], [-110, 80]], blush, 0.34 + kid * 0.2) + soft([[105, 20], [60, 25], [45, 60], [70, 95], [110, 80]], blush, 0.42 + kid * 0.15) + soft([[-22, 30], [22, 30], [28, 75], [-28, 75]], blush, 0.36);
  out += soft([[-90, 150], [0, 165], [90, 150], [60, 240], [-60, 240]], mix(base, "#7f8a92", 0.5), jawTint);
  // Côté à l'ombre, creux des joues
  out += fill([[140, -190], [96, -120], [101, -60], [97, -22], [107, 14], [98, 44], [84 - g * 26, 86], [80 * j - g * 12, 120], [70 * j, 158], [40, 204], [10, 240], [150, 250]], shade, 0.9);
  out += fill([[140, -120], [116, -60], [113, 0], [115, 40], [104, 92], [96 * j, 134], [70 * j, 186], [34, 224], [60, 250], [160, 200]], deep, 0.5);
  out += fill([[-140, 40], [-116, 48], [-104 + g * 12, 86], [-94 * j, 130], [-68 * j, 182], [-34, 216], [-60, 250], [-150, 200]], shade, 0.5);
  // Lumières : front, pommettes, menton
  out += soft([[-80, -140], [-20, -150], [24, -138], [18, -90], [-22, -74], [-74, -84]], light, 0.75) + mild([[-108, 24], [-72, 34], [-46, 44], [-58, 58], [-90, 56]], light, 0.7) + fill([[62, 38], [84, 30], [92, 36], [74, 50]], mix(base, light, 0.4), 0.6);
  out += mild([[-26, 184], [-6, 180], [4, 190], [-12, 199]], light, 0.8) + fill([[-6, 224], [-20, 212], [8, 217], [30, 204], [40, 226], [0, 240]], shade, 0.6);
  if (t.chin > 1.12 && !kid) out += s.line([[1, 198], [-1, 207], [1, 216]], 3, 0.35);
  return out;
}

export function skinMarks(/** @type {Stage} */ s) {
  const { t, rng, jitter, at, skin } = s;
  let out = "";
  if (t.freckles) out += strands(Array.from({ length: 80 }, () => { const x = jitter(86), p = at(x, 24 + jitter(27) - Math.abs(x) * 0.05, 10); return [p[0], p[1], 0.1, 0.1]; }), skin.deep, 2.5, 0.42);
  for (let i = 0; i < t.spots; i++) {
    const p = at(jitter(95), 20 + rng() * 160);
    out += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(1.3 + rng() * 1.6).toFixed(1)}" fill="${rng() < 0.5 ? skin.blush : skin.deep}" opacity=".6"/>`;
  }
  const w = t.wrinkles;
  if (w > 0.2) out += s.line([[-60, -112], [-10, -116], [50, -111]], 2, w * 0.45) + s.line([[-48, -94], [0, -97], [42, -94]], 2, w * 0.4);
  if (w > 0.45) for (const e of [-1, 1]) out += s.line([[e * 92, 0], [e * 101, -5]], 2, w * 0.5) + s.line([[e * 92, 6], [e * 103, 8]], 2, w * 0.5);
  return out;
}

export function faceContour(/** @type {Stage} */ s) {
  const side = [...s.half.slice(1), [0, 228]];
  return s.line(s.mirror(side), 4, 0.95, s.skin.ink, [0.3, 1, 0.7]) + s.line(side, 5, 0.95, s.skin.ink, [0.3, 1, 0.7]);
}
