// @ts-check
// Coupes de cheveux : un fond sombre pour la masse, puis des mèches une par une, éclairées depuis la gauche.
import { inkPath, mix, strands } from "../svg.js";

/** @typedef {import("./stage.js").Stage} Stage */
/** @typedef {import("../svg.js").Pt} Pt */

const DOWN = Math.PI / 2;

/** Mèche effilée : part de (x, y), dans la direction `angle`, sur `length`, en se courbant de `bend`. */
function lock(/** @type {Pt} */ p, /** @type {number} */ angle, /** @type {number} */ length, /** @type {number} */ width, /** @type {number} */ bend, taper = [0.08, 1, 0.03]) {
  const go = (/** @type {number} */ a, /** @type {number} */ d) => /** @type {Pt} */ ([p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d]);
  const end = go(angle + bend / 2, length);
  return inkPath([p, go(angle, length * 0.4), go(angle + bend * 0.3, length * 0.75), [end[0] + Math.cos(angle + bend) * length * 0.1, end[1] + Math.sin(angle + bend) * length * 0.1]], width, taper, 5);
}

/** Boucle : petite spirale. */
function curl(/** @type {Stage} */ s, /** @type {Pt} */ p, /** @type {number} */ radius, /** @type {number} */ width) {
  const a0 = s.rng() * 6.3, dir = s.rng() < 0.5 ? -1 : 1;
  const pts = Array.from({ length: 5 }, (_, i) => /** @type {Pt} */ ([p[0] + Math.cos(a0 + dir * i) * radius * (1 - i * 0.08), p[1] + Math.sin(a0 + dir * i) * radius * (1 - i * 0.08)]));
  return inkPath(pts, width, [0.45, 1, 0.12], 6);
}

/** Ton d'une mèche selon sa place : reflets en haut à gauche, sombre en bas à droite. */
function tone(/** @type {Stage} */ s, /** @type {number} */ x, /** @type {number} */ y) {
  const l = -x / 150 - (y + 150) / 160 + s.jitter(0.6), h = s.hair;
  return l > 0.8 ? h.shine : l > 0.3 ? h.light : l > -0.4 ? h.base : h.mid;
}

/** Dessine n mèches triées par ordre (petit = au fond). */
function locks(/** @type {Stage} */ s, /** @type {number} */ n, /** @type {(i: number) => { order: number, d: string, color: string } | null} */ make, edge = 1.5) {
  const list = Array.from({ length: n }, (_, i) => make(i)).filter((x) => x != null).sort((a, b) => a.order - b.order);
  return `<g stroke="${s.hair.dark}" stroke-width="${edge}" stroke-linejoin="round">${list.map((k) => `<path d="${k.d}" fill="${k.color}"/>`).join("")}</g>`;
}

/** Contour de la masse de cheveux au-dessus du front, v = volume en plus du crâne. */
const cap = (/** @type {number} */ W, /** @type {number} */ v) => [[121 * W, -84], [125 * W + v * 0.2, -128], [110 * W + v * 0.5, -174], [62 * W + v * 0.5, -210 - v * 0.8], [0, -218 - v], [-62 * W - v * 0.5, -210 - v * 0.8], [-110 * W - v * 0.5, -174], [-125 * W - v * 0.2, -128], [-121 * W, -84]];
/** Hauteur du crâne (y) à l'abscisse x, avec un volume v. */
const crown = (/** @type {number} */ W, /** @type {number} */ x, /** @type {number} */ v) => -84 - Math.sqrt(Math.max(0, 1 - (Math.abs(x) / (127 * W + v * 0.4)) ** 2.3)) * (134 + v);

/** Côtés : dégradé ras, ou cheveux courts pleins. */
function sides(/** @type {Stage} */ s) {
  const { W, fill, rng, at, hair } = s, full = s.t.sides === "full";
  let out = "";
  /** @type {number[][]} */ const list = [];
  for (const e of [-1, 1]) {
    out += fill([[e * 90, -160], [e * 101 * W, -96], [e * 108 * W, -52], [e * 113 * W, full ? 2 : -14], [e * 122 * W, full ? 4 : -12], [e * 124 * W, -70], [e * 119 * W, -150]], hair.dark, full ? 0.86 : 0.42);
    for (let i = 0; i < 420; i++) {
      const y = -150 + rng() * 152;
      if (rng() < ((y + 150) / 152) * (full ? 0.35 : 0.8)) continue;
      const p = at(e * W * (103 + rng() * 19 - Math.max(0, -y - 110) * 0.25), y);
      list.push([p[0], p[1], e * 1.2, 3 + rng() * (full ? 6 : 3)]);
    }
  }
  return out + strands(list, hair.dark, 1.6, 0.75) + (full ? strands(list.filter((_, i) => i % 5 === 0), hair.light, 1.4, 0.5) : "");
}

/** Mèches qui tombent du sommet jusqu'à une ligne `end(x)`. */
function falling(/** @type {Stage} */ s, /** @type {number} */ n, /** @type {{ end: (x: number) => number, lean?: number, width?: number, v?: number, spread?: number, ragged?: number, wave?: number }} */ o) {
  const { W, rng, jitter, at } = s, v = o.v ?? 12, m = s.t.part;
  return locks(s, n, () => {
    const x = jitter(1) * 119 * W, k = Math.sqrt(rng()), top = crown(W, x, v), end = o.end(x) + jitter(o.ragged ?? 8);
    const y = top + (1 - k) * Math.max(0, end - top - 30), edge = Math.max(0, Math.abs(x) / W - 88) / 31, length = Math.max(20, Math.min(78, end - y)) * (1 - edge * 0.42);
    const angle = DOWN - x * (o.spread ?? 0.0035) * (1 - edge * 0.9) - m * (o.lean ?? 0.25) * (1 - edge * 0.8) + jitter(0.16);
    return { order: k + rng() * 0.25, d: lock(at(x, y), angle, length, (o.width ?? 11) * (0.7 + rng() * 0.6), (m * (o.lean ?? 0.25) * 0.8 + jitter(o.wave ?? 0.35)) * (1 - edge * 0.7)), color: tone(s, x, y) };
  });
}

/** Nuage de boucles. */
function curlCloud(/** @type {Stage} */ s, /** @type {number} */ n, /** @type {number} */ v, /** @type {number} */ front, /** @type {number[]} */ radius, /** @type {number} */ width) {
  const { W, rng, jitter, at } = s;
  return locks(s, n, () => {
    const x = jitter(1) * (124 * W + v * 0.5), top = crown(W, x, v), y = top + rng() * Math.max(6, front + Math.abs(x) * 0.12 - top);
    return { order: rng(), d: curl(s, at(x, y), radius[0] + rng() * radius[1], width), color: tone(s, x, y + 20) };
  }, 2.4);
}

/** Cheveux ras : pointillés serrés, ligne de front nette, qui recule avec l'âge. */
function buzz(/** @type {Stage} */ s) {
  const { W, fill, rng, jitter, at, hair, skin } = s, back = s.t.recede * 34;
  const edge = [[-116 * W, -8], [-106 * W, -70], [-92 * W, -124 - back], [-56, -142 - back * 1.3], [0, -148 - back * 0.5], [56, -142 - back * 1.3], [92 * W, -124 - back], [106 * W, -70], [116 * W, -8]];
  /** @type {number[][]} */ const list = [];
  for (let i = 0; i < 2300; i++) {
    const x = jitter(125) * W, a = Math.abs(x) / W, y = -220 + rng() * 212;
    const line = a < 56 ? -147 - back * (0.5 + a / 70) : -142 - back * 1.3 + (a - 56) * (0.5 + back * 0.012) + Math.max(0, a - 90) * 3.6;
    if (y > line + jitter(5) || y < crown(W, x, 0)) continue;
    const p = at(x, y);
    list.push([p[0], p[1], x * 0.012 + jitter(1), 3 + rng() * 2]);
  }
  return fill([[122 * W, -20], [126 * W, -84], ...cap(W, 1).slice(1, -1), [-126 * W, -84], [-122 * W, -20], ...edge], mix(skin.shade, hair.dark, 0.74), 0.95) + strands(list, hair.dark, 1.7, 0.65) + strands(list.filter((_, i) => i % 5 === 0), hair.light, 1.5, 0.45);
}

/** Mèches qui partent de la raie et retombent de chaque côté. */
function parted(/** @type {Stage} */ s, /** @type {number} */ n, /** @type {number} */ length, /** @type {number} */ v) {
  const { W, rng, jitter, at } = s, part = s.t.part * 12;
  return locks(s, n, () => {
    const e = rng() < 0.5 ? -1 : 1, u = rng(), x = part + e * (2 + u * (116 * W - part * e)), top = crown(W, x, v), k = rng();
    const y = top + k * (30 + u * 74), slope = 0.98 - u * 0.95;
    return { order: k * 0.9 + u * 0.35 + rng() * 0.2, d: lock(at(x, y), DOWN - e * slope, length * (0.62 + u * 0.35 + rng() * 0.25), 9 + rng() * 7, e * (slope * 0.85 + 0.1 + jitter(0.12))), color: tone(s, x, y) };
  });
}

/** @type {Record<string, (s: Stage) => string>} */
const CUTS = {
  crop: (s) => sides(s) + s.fill([...cap(s.W, 6), [-100 * s.W, -112], [-60, -128], [0, -126], [60, -128], [100 * s.W, -112]], s.hair.dark) + falling(s, 300, { end: (x) => -112 - Math.abs(x) * 0.06, lean: 0.22, spread: 0.0012, width: 9, v: 9 * s.t.volume, ragged: 9 }),
  fringe: (s) => sides({ ...s, t: { ...s.t, sides: "full" } }) + s.fill([...cap(s.W, 10), [-112 * s.W, -40], [-88, -82], [-30, -86], [30, -86], [88, -82], [112 * s.W, -40]], s.hair.dark) + falling(s, 330, { end: (x) => -64 + Math.max(0, Math.abs(x) - 70) * 0.9, lean: 0.12, width: 11, v: 14 * s.t.volume, spread: 0.002, ragged: 13 }),
  // Mèches hachées, en bataille, plus courtes sur les côtés
  choppy: (s) => sides(s) + s.fill([...cap(s.W, 14), [-108 * s.W, -96], [-70, -112], [-20, -108], [30, -112], [70, -108], [108 * s.W, -96]], s.hair.dark) + falling(s, 250, { end: (x) => -88 - (x * s.t.part) * 0.16, lean: 0.55, width: 13, v: 21 * s.t.volume, spread: 0.0022, ragged: 20, wave: 0.6 }),
  // Ondulations épaisses
  wavy: (s) => sides({ ...s, t: { ...s.t, sides: "full" } }) + s.fill([...cap(s.W, 18), [-112 * s.W, -70], [-80, -104], [-20, -100], [30, -106], [80, -102], [112 * s.W, -70]], s.hair.dark) + falling(s, 230, { end: (x) => -84 + Math.max(0, Math.abs(x) - 80) * 0.6, lean: 0.4, width: 15, v: 24 * s.t.volume, spread: 0.003, ragged: 16, wave: 1.7 }),
  swept(s) {
    const { W, rng, jitter, at } = s, m = s.t.part, v = 14 * s.t.volume, flip = (/** @type {number} */ a) => (m > 0 ? a : Math.PI - a);
    return sides(s) + s.fill([...cap(W, v), [-m * 112 * W, -96], [-m * 86, -124], [-m * 30, -146], [m * 30, -132], [m * 76, -108], [m * 110 * W, -78]], s.hair.dark) + locks(s, 280, () => {
      const u = rng(), k = rng(), x = -122 + u * 224, top = crown(W, x * W, v), y = top + k * (-122 + u * 20 - top);
      return { order: k + u * 0.15, d: lock(at(m * x * W, y), flip(0.1 + u * 0.75 - (1 - k) * 0.3 + jitter(0.2)), (52 + rng() * 40) * (1 - Math.max(0, u - 0.7)), 9 + rng() * 7, m * (0.5 + jitter(0.25))), color: tone(s, m * x, y) };
    });
  },
  quiff(s) {
    const { W, rng, jitter, at } = s, m = s.t.part, v = 26 * s.t.volume;
    return sides(s) + s.fill([...cap(W, v * 0.7), [-108 * W, -112], [-70, -138], [0, -146], [70, -138], [108 * W, -112]], s.hair.dark) + locks(s, 260, () => {
      const x = jitter(112) * W, k = rng(), top = crown(W, x, v * 0.6), base = -132 + Math.abs(x) * 0.12, y = base + (top - base) * k * 0.75;
      return { order: -k + rng() * 0.15, d: lock(at(x, y), -DOWN + m * 0.55 + x * 0.006 + jitter(0.18), (44 + rng() * 26) * (1 - Math.abs(x) / 330), 10 + rng() * 7, m * (0.75 + jitter(0.25))), color: tone(s, x, y - 15) };
    });
  },
  curtain: (s) => sides({ ...s, t: { ...s.t, sides: "full" } }) + s.fill([...cap(s.W, 12), [-114 * s.W, -14], [-104 * s.W, -64], [-66, -118], [s.t.part * 12, -168], [66, -118], [104 * s.W, -64], [114 * s.W, -14]], s.hair.dark) + parted(s, 300, 96, 15 * s.t.volume),
  long(s) {
    const { W, rng, jitter, at } = s;
    const hang = locks(s, 120, () => {
      const e = rng() < 0.5 ? -1 : 1, x = e * (108 + rng() * 26) * W, y = -120 + rng() * 120;
      return { order: rng(), d: lock(at(x, y), DOWN - e * 0.05 + jitter(0.06), 130 + rng() * 80, 11 + rng() * 8, e * 0.12 + jitter(0.2)), color: tone(s, x, y + 60) };
    });
    return s.fill([...cap(W, 14), [-110 * W, -40], [-104 * W, -64], [-66, -118], [s.t.part * 12, -168], [66, -118], [104 * W, -64], [110 * W, -40]], s.hair.dark) + hang + parted(s, 280, 104, 17 * s.t.volume);
  },
  curls: (s) => sides(s) + s.fill([...cap(s.W, 15 * s.t.volume), [-108 * s.W, -100], [-60, -118], [0, -120], [60, -118], [108 * s.W, -100]], s.hair.dark) + curlCloud(s, 330, 26 * s.t.volume, -112, [5, 7], 7),
  afro: (s) => s.fill([[118 * s.W, 6], [142 * s.W, -60], ...cap(s.W * 1.1, 36 * s.t.volume).slice(1, -1), [-142 * s.W, -60], [-118 * s.W, 6], [-108 * s.W, -70], [-80, -124], [0, -134], [80, -124], [108 * s.W, -70]], s.hair.dark) + curlCloud(s, 420, 48 * s.t.volume, -122, [3, 4], 5) + locks(s, 90, () => { const e = s.rng() < 0.5 ? -1 : 1, y = -100 + s.rng() * 100; return { order: 0, d: curl(s, s.at(e * s.W * (118 + s.rng() * 24 * (1 - (y + 100) / 130)), y), 4 + s.rng() * 3, 5), color: tone(s, e * 120, y) }; }, 2.4),
  locs(s) {
    const { W, rng, jitter, at } = s, v = 14 * s.t.volume, length = 95 + s.t.volume * 70;
    return s.fill([...cap(W, v), [-112 * W, -20], [-104 * W, -72], [-70, -122], [0, -140], [70, -122], [104 * W, -72], [112 * W, -20]], s.hair.dark) + locks(s, 86, (i) => {
      const e = i % 2 ? 1 : -1, u = rng(), x = e * (6 + u * 116) * W, k = rng(), y = crown(W, x, v) + k * (18 + u * 70), slope = (1 - u) * 1.05;
      return { order: k + u * 0.4, d: lock(at(x, y), DOWN - e * slope, length * (0.75 + u * 0.55 + rng() * 0.15), 12 + rng() * 3, e * slope * 0.95 + jitter(0.12), [0.7, 1, 0.55]), color: tone(s, x, y + 30) };
    }, 2.6);
  },
  buzz,
  /** Crâne rasé : un reflet et l'ombre des cheveux coupés à blanc. */
  bald: (s) => s.fill([[121 * s.W, -40], [124 * s.W, -84], ...cap(s.W, 0).slice(1, -1), [-124 * s.W, -84], [-121 * s.W, -40], [-108 * s.W, -90], [-70, -140], [0, -150], [70, -140], [108 * s.W, -90]], s.skin.base) + s.soft([[-116 * s.W, -60], [-112 * s.W, -150], [0, -204], [112 * s.W, -150], [116 * s.W, -60], [90, -140], [0, -168], [-90, -140]], mix(s.skin.shade, s.hair.dark, 0.25), 0.4) + s.fill([[122 * s.W, -70], [122 * s.W, -128], [106 * s.W, -172], [62 * s.W, -206], [88 * s.W, -160], [100 * s.W, -100]], s.skin.shade, 0.8) + s.mild([[-70, -178], [-20, -200], [14, -192], [-10, -170], [-56, -156]], s.skin.light, 0.8) + s.line([[-121 * s.W, -60], [-125 * s.W, -128], [-110 * s.W, -174], [-62 * s.W, -210], [0, -218], [62 * s.W, -210], [110 * s.W, -174], [125 * s.W, -128], [121 * s.W, -60]], 4, 0.95, s.skin.ink, [0.6, 1, 0.6]),
};

export const CUT_NAMES = Object.keys(CUTS);

/** Longueurs qui passent derrière le cou. */
export function hairBack(/** @type {Stage} */ s) {
  if (s.t.hatColor && s.t.cut !== "long") return "";
  if (s.t.cut !== "long" && s.t.cut !== "locs") return "";
  const low = s.t.cut === "long" ? 230 : 150;
  return s.fill([[118 * s.W, -90], [136 * s.W, 20], [140 * s.W, low * 0.7], [112 * s.W, low], [0, low - 30], [-112 * s.W, low], [-140 * s.W, low * 0.7], [-136 * s.W, 20], [-118 * s.W, -90]], s.hair.dark);
}

/** Casquette de face : calotte, visière, coutures. */
function ballCap(/** @type {Stage} */ s) {
  const { W, fill, line } = s, c = s.t.hatColor, dark = mix(c, "#000000", 0.45), light = mix(c, "#ffffff", 0.16);
  let out = sides(s) + fill([[122 * W, -92], [128 * W, -140], [106 * W, -196], [58 * W, -232], [0, -242], [-58 * W, -232], [-106 * W, -196], [-128 * W, -140], [-122 * W, -92], [-60, -108], [0, -112], [60, -108]], c);
  out += fill([[122 * W, -92], [128 * W, -140], [106 * W, -196], [62 * W, -226], [84 * W, -160], [80 * W, -104]], dark, 0.6) + fill([[-92 * W, -196], [-50 * W, -226], [-30, -218], [-70, -180], [-96 * W, -130]], light, 0.7);
  out += line([[0, -240], [2, -180], [0, -116]], 2, 0.5, "#0b0b0d", [1, 1, 1]) + line([[-58 * W, -230], [-86 * W, -170], [-84 * W, -108]], 2, 0.35, "#0b0b0d", [1, 1, 1]) + line([[58 * W, -230], [86 * W, -170], [84 * W, -108]], 2, 0.35, "#0b0b0d", [1, 1, 1]);
  // Visière bombée vers nous, et son ombre sur le front
  const brim = [[-118 * W, -92], [-72 * W, -122, 10], [0, -132, 16], [72 * W, -122, 10], [118 * W, -92], [104 * W, -70, 20], [56 * W, -58, 44], [0, -54, 52], [-56 * W, -58, 44], [-104 * W, -70, 20]];
  out = s.mild([[-108 * W, -84], [0, -70], [108 * W, -84], [100 * W, -50], [0, -38], [-100 * W, -50]], s.skin.deep, 0.55) + out + fill(brim, mix(c, "#ffffff", 0.06)) + fill([[118 * W, -92], [104 * W, -70, 20], [56 * W, -58, 44], [0, -54, 52], [-56 * W, -58, 44], [-104 * W, -70, 20], [-60 * W, -70, 40], [0, -68, 46], [60 * W, -72, 40]], dark, 0.8) + fill([[-90 * W, -104, 8], [-40 * W, -120, 14], [-20, -112, 24], [-64 * W, -92, 24]], light, 0.6);
  out += line([...brim, brim[0]], 3.4, 0.9, "#0b0b0d", [1, 1, 1]);
  return out + line([[122 * W, -88], [128 * W, -140], [106 * W, -196], [58 * W, -232], [0, -242], [-58 * W, -232], [-106 * W, -196], [-128 * W, -140], [-122 * W, -88]], 4, 0.9, "#0b0b0d", [1, 1, 1]);
}

/** Durag : tissu tendu sur le crâne, plis et nœud derrière. */
function durag(/** @type {Stage} */ s) {
  const { W, fill, line } = s, c = s.t.hatColor, light = mix(c, "#ffffff", 0.24), edge = [[-120 * W, -44], [-104 * W, -96], [-60, -122], [0, -128], [60, -122], [104 * W, -96], [120 * W, -44]];
  const shape = [...edge, [126 * W, -90], [116 * W, -160], [66 * W, -212], [0, -224], [-66 * W, -212], [-116 * W, -160], [-126 * W, -90]];
  let out = fill(shape, c) + fill([[-92 * W, -170], [-40, -206], [-24, -190], [-74, -140]], light, 0.6);
  for (const x of [-70, -35, 35, 70]) out += line([[x * 0.3, -222], [x * W, -170], [x * 1.25 * W, -112]], 2.4, 0.5, light, [0.4, 1, 0.4]);
  return out + line([[0, -223], [2, -170], [0, -128]], 3, 0.6, "#0b0b0d", [1, 1, 1]) + line(edge, 5, 0.9, "#0b0b0d", [1, 1, 1]) + line([...shape.slice(6), shape[0]], 4, 0.9, "#0b0b0d", [1, 1, 1]);
}

/** Cheveux de devant. Front très dégarni : coupe rase. */
export const hairFront = (/** @type {Stage} */ s) => (s.t.hatColor ? (s.t.hat === "durag" ? durag(s) : ballCap(s)) : s.t.recede > 0.35 && s.t.cut !== "bald" ? buzz(s) : (CUTS[s.t.cut] ?? CUTS.crop)(s));
