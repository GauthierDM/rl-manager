// @ts-check
// Apparences possibles et leur répartition par pays. Chaque pays mélange plusieurs apparences : deux joueurs du même
// pays ne se ressemblent pas forcément. Les parts sont des ordres de grandeur pour un jeu, pas des statistiques.

/** Teintes de peau : base, lumière, ombre, ombre dense, rougeur, lèvres, trait. */
export const SKINS = {
  rose: { base: "#f2cbb5", light: "#fde4d6", shade: "#dfa48d", deep: "#b9766a", blush: "#e58c80", lip: "#cf8079", ink: "#50282a" },
  clair: { base: "#efc3a6", light: "#fbdcc6", shade: "#d99a7c", deep: "#b06d55", blush: "#e08f78", lip: "#c97c70", ink: "#4a231c" },
  dore: { base: "#e6b890", light: "#f7d6b3", shade: "#c98f68", deep: "#9a6448", blush: "#d6876c", lip: "#bd7566", ink: "#42221a" },
  mat: { base: "#d9a27a", light: "#efc49d", shade: "#b97b55", deep: "#8a5438", blush: "#c97a5c", lip: "#b06a5a", ink: "#3a1c13" },
  hale: { base: "#c08a60", light: "#dcac80", shade: "#9b6742", deep: "#6f442b", blush: "#b0694c", lip: "#9d5d4d", ink: "#30170f" },
  brun: { base: "#a86f49", light: "#c99067", shade: "#824f33", deep: "#5b3322", blush: "#9c5640", lip: "#8c4f43", ink: "#28120c" },
  fonce: { base: "#75482f", light: "#9b6846", shade: "#54301f", deep: "#371d14", blush: "#7a3f30", lip: "#6e3c36", ink: "#180a07" },
};

export const HAIR_COLORS = {
  noir: "#1c1514", brunNoir: "#2b1c16", brun: "#46301f", chatain: "#6b4a2f", chatainClair: "#8a6440", blond: "#c39a5c", blondFonce: "#a37c48", roux: "#a85f2f", decolore: "#dcc28c",
};

export const EYE_COLORS = { marron: "#5a3a22", fonce: "#3b2418", noisette: "#7a6034", vert: "#6d8f63", bleu: "#6f93ab", gris: "#7f8d93" };

/**
 * @typedef {object} Look
 * @property {Record<string, number>} skin
 * @property {Record<string, number>} hair
 * @property {Record<string, number>} eyes
 * @property {Record<string, number>} cut    coupes (src/draw/hair.js)
 * @property {Record<string, number>} lid    paupières : crease, hooded, deep, mono
 * @property {number[]} nose   largeur du nez, min et max
 * @property {number[]} lips   épaisseur des lèvres, min et max
 * @property {number} beard    chance d'avoir une barbe une fois adulte
 */

/** @type {Record<string, Look>} */
export const LOOKS = {
  nord: {
    skin: { rose: 5, clair: 5 }, hair: { blond: 3, blondFonce: 3, chatainClair: 4, chatain: 4, brun: 2, roux: 1.3 },
    eyes: { bleu: 5, gris: 2, vert: 2, noisette: 2, marron: 2 },
    cut: { swept: 4, choppy: 2.5, wavy: 1.5, crop: 3, fringe: 3, quiff: 3, curtain: 2, curls: 1.5, buzz: 1.5, long: 0.8 },
    lid: { crease: 5, hooded: 3, deep: 3 }, nose: [0.86, 1.08], lips: [0.75, 1.1], beard: 0.4,
  },
  sud: {
    skin: { clair: 5, dore: 3, mat: 3 }, hair: { brunNoir: 4, brun: 5, chatain: 3, noir: 2, decolore: 0.3 },
    eyes: { marron: 5, fonce: 3, noisette: 2, vert: 1, bleu: 0.5 },
    cut: { crop: 4, choppy: 2.5, wavy: 2.5, swept: 3, curls: 3, quiff: 3, fringe: 2, curtain: 2, buzz: 1.5, long: 0.8 },
    lid: { crease: 5, hooded: 2, deep: 3 }, nose: [0.9, 1.15], lips: [0.85, 1.2], beard: 0.55,
  },
  maghrebOrient: {
    skin: { mat: 5, dore: 4, hale: 3, clair: 1.5, brun: 1 }, hair: { noir: 6, brunNoir: 5, brun: 1.5 },
    eyes: { fonce: 5, marron: 5, noisette: 1 },
    cut: { curls: 4, wavy: 2, crop: 4, quiff: 2, swept: 2, buzz: 2, curtain: 1, fringe: 1 },
    lid: { crease: 6, deep: 3, hooded: 1.5 }, nose: [0.95, 1.2], lips: [0.9, 1.25], beard: 0.68,
  },
  afro: {
    skin: { fonce: 5, brun: 5, hale: 1 }, hair: { noir: 8, brunNoir: 3, decolore: 0.4 },
    eyes: { fonce: 7, marron: 3 },
    cut: { buzz: 4, afro: 3, curls: 3, locs: 3 },
    lid: { crease: 6, hooded: 2, deep: 1 }, nose: [1.12, 1.35], lips: [1.2, 1.55], beard: 0.45,
  },
  asieEst: {
    skin: { clair: 5, dore: 5, rose: 1 }, hair: { noir: 8, brunNoir: 4, chatain: 1, decolore: 0.6 },
    eyes: { fonce: 7, marron: 3 },
    cut: { fringe: 5, choppy: 2, curtain: 4, swept: 3, crop: 2, quiff: 1.5, long: 0.8, buzz: 0.6 },
    lid: { mono: 4, hooded: 4, crease: 3 }, nose: [0.92, 1.12], lips: [0.85, 1.15], beard: 0.12,
  },
  asieSudEst: {
    skin: { dore: 3, mat: 5, hale: 5, brun: 1 }, hair: { noir: 8, brunNoir: 4 },
    eyes: { fonce: 7, marron: 3 },
    cut: { fringe: 4, choppy: 1.5, crop: 4, swept: 3, curtain: 2, quiff: 2, buzz: 1 },
    lid: { hooded: 4, crease: 4, mono: 2 }, nose: [1.02, 1.24], lips: [1, 1.3], beard: 0.2,
  },
  asieSud: {
    skin: { hale: 5, brun: 5, mat: 3, fonce: 1 }, hair: { noir: 9, brunNoir: 3 },
    eyes: { fonce: 7, marron: 3 },
    cut: { crop: 4, wavy: 2, quiff: 4, swept: 3, curls: 2, fringe: 1.5, buzz: 1 },
    lid: { crease: 6, deep: 3, hooded: 1 }, nose: [0.98, 1.2], lips: [0.95, 1.25], beard: 0.6,
  },
  latin: {
    skin: { mat: 5, dore: 3, hale: 4, clair: 2, brun: 1 }, hair: { noir: 5, brunNoir: 5, brun: 3, decolore: 0.6 },
    eyes: { marron: 5, fonce: 5, noisette: 1.5, vert: 0.5 },
    cut: { crop: 4, wavy: 2, choppy: 1.5, curls: 3, swept: 3, quiff: 2, buzz: 2.5, fringe: 2, curtain: 1, long: 0.7 },
    lid: { crease: 5, hooded: 3, deep: 2 }, nose: [0.98, 1.22], lips: [0.95, 1.3], beard: 0.42,
  },
  pacifique: {
    skin: { hale: 5, brun: 5, mat: 2 }, hair: { noir: 7, brunNoir: 4 },
    eyes: { fonce: 6, marron: 4 },
    cut: { curls: 4, crop: 3, buzz: 3, long: 2, swept: 1 },
    lid: { crease: 5, hooded: 3 }, nose: [1.12, 1.32], lips: [1.1, 1.4], beard: 0.45,
  },
};

const NORTH = { nord: 88, sud: 5, afro: 4, maghrebOrient: 3 };
const GULF = { maghrebOrient: 88, afro: 8, asieSud: 4 };
const BRITAIN = { nord: 74, asieSud: 11, afro: 9, sud: 6 };
const SPANISH_AMERICA = { latin: 62, sud: 33, afro: 5 };
const SEA = { asieSudEst: 85, asieEst: 12, asieSud: 3 };

/** Code pays (ISO 3166-1 en minuscules) → parts des apparences. @type {Record<string, Record<string, number>>} */
export const COUNTRIES = {
  fr: { sud: 42, nord: 26, maghrebOrient: 16, afro: 16 }, be: { nord: 58, sud: 17, maghrebOrient: 15, afro: 10 }, ch: { nord: 60, sud: 32, afro: 5, maghrebOrient: 3 },
  de: { nord: 74, sud: 8, maghrebOrient: 14, afro: 4 }, nl: { nord: 74, maghrebOrient: 11, afro: 9, asieSudEst: 6 }, at: NORTH, lu: NORTH,
  "gb-eng": BRITAIN, gb: BRITAIN, "gb-sct": NORTH, "gb-wls": NORTH, "gb-nir": NORTH, ie: NORTH,
  dk: NORTH, se: NORTH, no: NORTH, fi: NORTH, is: NORTH, ee: NORTH, lv: NORTH, lt: NORTH, pl: NORTH, cz: NORTH, sk: NORTH, by: NORTH, ua: NORTH, ru: NORTH,
  es: { sud: 86, latin: 7, maghrebOrient: 5, afro: 2 }, pt: { sud: 84, afro: 9, latin: 7 }, it: { sud: 90, nord: 6, afro: 4 }, gr: { sud: 100 },
  hu: { nord: 55, sud: 45 }, ro: { sud: 72, nord: 28 }, bg: { sud: 75, nord: 25 }, hr: { sud: 60, nord: 40 }, rs: { sud: 65, nord: 35 }, si: { nord: 55, sud: 45 }, eu: { nord: 55, sud: 35, afro: 5, maghrebOrient: 5 },
  tr: { sud: 55, maghrebOrient: 45 }, il: { sud: 50, maghrebOrient: 45, afro: 5 },
  us: { nord: 52, latin: 17, afro: 16, sud: 8, asieEst: 4, asieSud: 3 }, ca: { nord: 60, asieEst: 11, asieSud: 10, sud: 9, afro: 6, maghrebOrient: 4 },
  mx: { latin: 82, sud: 18 }, pr: { latin: 60, afro: 22, sud: 18 }, do: { latin: 50, afro: 50 }, cu: { latin: 45, afro: 30, sud: 25 },
  br: { latin: 42, sud: 30, afro: 24, asieEst: 2, nord: 2 }, ar: { sud: 66, latin: 34 }, uy: { sud: 72, latin: 24, afro: 4 }, cl: SPANISH_AMERICA, pe: { latin: 86, sud: 12, asieEst: 2 },
  co: { latin: 62, sud: 24, afro: 14 }, ve: SPANISH_AMERICA, ec: SPANISH_AMERICA, bo: { latin: 90, sud: 10 }, py: SPANISH_AMERICA, cr: SPANISH_AMERICA,
  sa: GULF, kw: GULF, ae: GULF, qa: GULF, bh: GULF, om: GULF, ye: GULF, iq: { maghrebOrient: 100 }, jo: { maghrebOrient: 100 }, lb: { maghrebOrient: 75, sud: 25 }, sy: { maghrebOrient: 100 }, ps: { maghrebOrient: 100 },
  ma: { maghrebOrient: 88, afro: 12 }, dz: { maghrebOrient: 92, afro: 8 }, tn: { maghrebOrient: 94, afro: 6 }, eg: { maghrebOrient: 90, afro: 10 }, ly: { maghrebOrient: 88, afro: 12 }, ir: { maghrebOrient: 100 },
  au: { nord: 68, sud: 13, asieEst: 8, asieSud: 5, maghrebOrient: 3, pacifique: 3 }, nz: { nord: 62, pacifique: 24, asieEst: 8, asieSud: 6 },
  jp: { asieEst: 98, latin: 2 }, kr: { asieEst: 100 }, cn: { asieEst: 100 }, hk: { asieEst: 97, asieSud: 3 }, tw: { asieEst: 100 },
  sg: { asieEst: 74, asieSudEst: 15, asieSud: 11 }, my: { asieSudEst: 64, asieEst: 25, asieSud: 11 }, th: SEA, ph: SEA, id: SEA, vn: { asieEst: 55, asieSudEst: 45 },
  in: { asieSud: 100 }, pk: { asieSud: 85, maghrebOrient: 15 }, bd: { asieSud: 100 }, lk: { asieSud: 100 }, mv: { asieSud: 100 },
  za: { afro: 46, nord: 36, latin: 10, asieSud: 8 }, na: { afro: 72, nord: 28 }, zw: { afro: 92, nord: 8 }, ke: { afro: 97, asieSud: 3 }, ng: { afro: 100 }, gh: { afro: 100 }, sn: { afro: 100 }, ci: { afro: 100 }, cm: { afro: 100 },
  re: { latin: 35, afro: 30, asieSud: 20, sud: 15 },
};

/** Pays inconnu : mélange large. */
export const DEFAULT_COUNTRY = { nord: 30, sud: 25, latin: 15, afro: 12, maghrebOrient: 8, asieEst: 6, asieSud: 4 };
