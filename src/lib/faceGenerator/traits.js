// @ts-check
// Tirage des traits d'un visage. Tout est tiré dans le même ordre quel que soit l'âge : le même personnage garde ses
// traits toute sa vie, seuls les effets de l'âge (enfance, barbe, rides, cheveux gris) changent.
import { seededRng, pickWeighted, pick } from "./random.js";
import { LOOKS, COUNTRIES, DEFAULT_COUNTRY, SKINS, HAIR_COLORS, EYE_COLORS } from "./data/looks.js";
import { mix } from "./svg.js";

/** Expressions du portrait et leurs parts. */
export const EXPRESSIONS = { neutral: 4, smile: 3, grin: 2, smirk: 2, serious: 2.5, pout: 1 };
const BROWS = { straight: 3, arched: 3, angled: 3, soft: 3 };
const BEARDS = { stubble: 5, goatee: 1.6, moustache: 1.2, full: 2.6, chin: 0.8 };
const GLASSES = { none: 86, rect: 7, round: 4, thin: 3 };

/**
 * @typedef {object} FaceOptions
 * @property {string | number} seed        graine stable (l'id du personnage)
 * @property {string} [nationality]        code pays ISO en minuscules (« fr », « gb-eng »)
 * @property {number} [age]                âge en années (20 par défaut)
 * @property {{ primary?: string, secondary?: string }} [kit]  couleurs du maillot
 * @property {string} [background]         couleur du fond, ou "none"
 * @property {Partial<Traits>} [traits]    traits imposés
 * @property {string} [idPrefix]           à changer si plusieurs SVG sont insérés tels quels dans la même page
 */
/** @typedef {ReturnType<typeof drawTraits>} Traits */

const clamp = (/** @type {number} */ v, /** @type {number} */ a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** @param {FaceOptions} options */
export function drawTraits({ seed, nationality = "", age = 20 }) {
  const rng = seededRng(`visage:${seed}`);
  const between = (/** @type {number} */ a, /** @type {number} */ b) => a + rng() * (b - a);
  // Tirage en cloche : la plupart des visages restent près de la moyenne, quelques-uns s'en écartent.
  const bell = (/** @type {number} */ a, /** @type {number} */ b) => a + ((rng() + rng()) / 2) * (b - a);
  const look = pickWeighted(rng, COUNTRIES[nationality] ?? DEFAULT_COUNTRY);
  const L = LOOKS[look];
  const skin = /** @type {keyof typeof SKINS} */ (pickWeighted(rng, L.skin));
  const hairName = /** @type {keyof typeof HAIR_COLORS} */ (pickWeighted(rng, L.hair));
  const eyeName = /** @type {keyof typeof EYE_COLORS} */ (pickWeighted(rng, L.eyes));
  const cut = pickWeighted(rng, L.cut);
  const lid = pickWeighted(rng, L.lid);
  const beardRoll = rng(), beardKind = pickWeighted(rng, BEARDS), beardAge = between(17, 23);
  const greyAge = between(36, 54), recedeAge = between(27, 70);
  const hair = mix(HAIR_COLORS[hairName], HAIR_COLORS[hairName] === HAIR_COLORS.noir ? "#2a1d18" : "#5a4030", rng() * 0.3);
  const freckleRoll = rng(), tone = rng();
  const traits = {
    look, skin, lid, hair, cut,
    browHair: hairName === "decolore" ? HAIR_COLORS.brunNoir : "",
    eyes: mix(EYE_COLORS[eyeName], pick(rng, ["#2a1a10", "#8a7a5a"]), rng() * 0.25),
    // Forme du visage
    width: bell(0.92, 1.08), length: bell(0.93, 1.08), jaw: bell(0.74, 1.12), chin: bell(0.65, 1.35), cheek: bell(-1, 1.6), gaunt: bell(0, 1),
    // Yeux et sourcils
    eyeSize: bell(0.88, 1.12), eyeGap: bell(-4, 4), eyeOpen: bell(0.76, 1.2), eyeTilt: bell(-1.4, 1.8), eyeY: bell(-3, 4),
    brow: pickWeighted(rng, BROWS), browThick: bell(0.6, 1.5), browY: bell(-5, 4),
    // Nez
    noseWidth: between(L.nose[0], L.nose[1]), noseLength: bell(-9, 11), noseBump: rng() < 0.3 ? bell(2, 7) : 0, noseTip: bell(0, 1), noseBridge: bell(0.7, 1.4), noseBend: rng() < 0.25 ? bell(-6, 6) : 0,
    // Bouche
    mouthWidth: bell(0.86, 1.14), lipUp: between(L.lips[0], L.lips[1]), lipLow: between(L.lips[0], L.lips[1]), mouthY: bell(-4, 4), bow: bell(0, 1),
    expression: /** @type {string} */ (pickWeighted(rng, EXPRESSIONS)),
    // Pose : jamais tout à fait de face ni tout à fait symétrique
    turn: (rng() < 0.5 ? -1 : 1) * between(4, 14), tilt: bell(-2.6, 2.6), asym: bell(-1.5, 1.5), gaze: bell(-1.2, 1.2),
    ear: bell(-4, 8), part: rng() < 0.5 ? -1 : 1, volume: bell(0.75, 1.25), sides: rng() < 0.65 ? "fade" : "full",
    freckles: (skin === "rose" || skin === "clair") && freckleRoll < (hairName === "roux" ? 0.8 : 0.16), spots: Math.floor(between(0, 5)), tired: between(0.05, 0.75),
    glasses: /** @type {string} */ (pickWeighted(rng, GLASSES)),
    hatColor: "", hat: "cap", beard: "none", grey: 0, recede: 0, child: 0, wrinkles: 0, warmth: tone,
  };
  // Effets de l'âge
  traits.child = clamp((18 - age) / 7);
  traits.wrinkles = clamp((age - 25) / 22);
  traits.grey = clamp((age - greyAge) / 14);
  traits.recede = clamp((age - recedeAge) / 18);
  if (age >= beardAge && beardRoll < L.beard) traits.beard = age < beardAge + 2 && beardKind === "full" ? "stubble" : beardKind;
  else if (age >= 14 && beardRoll < L.beard * 0.6) traits.beard = "fuzz";
  return traits;
}
