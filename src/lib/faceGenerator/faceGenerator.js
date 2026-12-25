// @ts-check
// Assemblage du portrait : traits tirés de la graine, puis couches du fond vers l'avant.
import { seededRng } from "./random.js";
import { SKINS } from "./data/looks.js";
import { drawTraits } from "./traits.js";
import { mix } from "./svg.js";
import { createStage } from "./draw/stage.js";
import { neck, jersey, ears, faceShades, skinMarks, faceContour } from "./draw/head.js";
import { eyes } from "./draw/eyes.js";
import { nose } from "./draw/nose.js";
import { mouth } from "./draw/mouth.js";
import { beard } from "./draw/beard.js";
import { hairBack, hairFront } from "./draw/hair.js";
import { glasses } from "./draw/glasses.js";

/**
 * Pose d'animation. Sans pose, le personnage garde son expression habituelle.
 * @typedef {object} Pose
 * @property {"joy" | "sad" | "shock" | "focus" | "neutral" | "smile" | "serious"} [mood]  sourcils, regard et bouche
 * @property {"open" | "half" | "closed"} [eyes]
 * @property {"talkA" | "talkE" | "talkO" | "shout" | "neutral" | "smile" | "grin"} [mouth]  remplace la bouche de l'humeur
 */

/** Couches d'un visage, du fond vers l'avant. Chacune a son propre tirage : changer la bouche ne déplace pas un cheveu. */
export const LAYERS = ["back", "neck", "shirt", "head", "eyes", "mouth", "front"];

/** Prépare un visage. @param {import("./traits.js").FaceOptions} options */
function setup(options) {
  const traits = { ...drawTraits(options), ...options.traits };
  const kit = { primary: options.kit?.primary ?? "#3a4150", secondary: options.kit?.secondary ?? "#e6e8ec" };
  const skin = SKINS[traits.skin], id = options.idPrefix ?? "v";
  const stage = (/** @type {string} */ layer, /** @type {Pose} */ pose) => createStage({ traits, skin, kit, id, pose, rng: seededRng(`${layer}:${options.seed}`) });
  /** @type {Record<string, (pose: Pose) => string>} */
  const draw = {
    back: (pose) => hairBack(stage("back", pose)),
    neck: (pose) => neck(stage("neck", pose)),
    shirt: (pose) => jersey(stage("shirt", pose)),
    head: (pose) => { const s = stage("head", pose); return `${ears(s)}<path d="${s.facePath}" fill="${skin.base}"/><g clip-path="url(#${id}h)">${faceShades(s)}${nose.shades(s)}${skinMarks(s)}${beard(s)}</g>${nose.lines(s)}${faceContour(s)}`; },
    eyes: (pose) => eyes(stage("eyes", pose)),
    mouth: (pose) => mouth(stage("mouth", pose)),
    front: (pose) => { const s = stage("front", pose); return hairFront(s) + glasses(s); },
  };
  const path = stage("head", {}).facePath;
  const defs = `<defs><clipPath id="${id}h"><path d="${path}"/></clipPath><filter id="${id}b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="13"/></filter><filter id="${id}c" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter></defs>`;
  const wrap = (/** @type {string} */ body, under = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 760" width="760" height="760">${defs}${under}<g transform="translate(-20 -110)"><g transform="rotate(${traits.tilt.toFixed(1)} 400 640)">${body}</g></g></svg>`;
  return { traits, kit, draw, wrap };
}

/**
 * Portrait complet en SVG. Même graine, même pays, même âge, même pose : même image.
 * @param {import("./traits.js").FaceOptions & { pose?: Pose }} options
 */
export function generateFace(options) {
  const { traits, kit, draw, wrap } = setup(options), pose = options.pose ?? {};
  const background = options.background ?? mix(kit.primary, "#8b97a8", 0.62);
  const under = background === "none" ? "" : `<path d="M0 0H760V760H0Z" fill="${background}"/><path d="M0 610L760 110V390L0 890Z" fill="#fff" opacity=".1"/>`;
  return { svg: wrap(LAYERS.map((l) => draw[l](pose)).join(""), under), traits };
}

/**
 * Une seule couche sur fond transparent, au même cadrage que le portrait : les couches se superposent telles quelles.
 * @param {import("./traits.js").FaceOptions & { pose?: Pose }} options
 * @param {string} layer  une des LAYERS
 */
export function faceLayer(options, layer) {
  const { draw, wrap } = setup(options);
  return wrap(draw[layer](options.pose ?? {}));
}

/** URL data: d'un SVG, pour <img src>. */
export const toDataUri = (/** @type {string} */ svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
