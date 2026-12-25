// @ts-check
// Version simplifiée d'un logo pour les petites tailles : la tête, le symbole, la marque ou le sigle, jamais un nom entier.
import { MASCOTS } from "../shapes/mascots.js";
import { DETAILED_STYLES, mascotHead } from "./detailedStyles.js";
import { flatEmblem, markShape, monogramLetters } from "./shared.js";

/** @typedef {import("./shared.js").Ctx} Ctx */
/** @typedef {import("./shared.js").Choices} Choices */

const head = (/** @type {Ctx} */ ctx, /** @type {Choices} */ c) => mascotHead(ctx.palette, c.mascot, 60, MASCOTS[c.mascot].bones ? 104 : 108);
const sigil = (/** @type {Ctx} */ ctx, /** @type {Choices} */ c) => monogramLetters(ctx, c.letters, 96);
const mark = (/** @type {Ctx} */ ctx, /** @type {Choices} */ c) => markShape(ctx, c, 104);

/** @type {Readonly<Record<string, (ctx: Ctx, c: Choices) => string>>} styles absents : déjà lisibles en petit */
export const COMPACT = Object.freeze({
  graffiti: (ctx, c) => DETAILED_STYLES.graffiti(ctx, { ...c, tagLetters: c.letters }),
  metal: (ctx, c) => DETAILED_STYLES.metal(ctx, { ...c, tagLetters: c.letters }),
  patch: (ctx, c) => (c.symbolCentre ? flatEmblem(ctx, c.emblem) : head(ctx, c)),
  combo: head,
  wordmark: sigil, stacked: sigil, boxed: sigil, banner: sigil,
  lockup: mark, crowned: mark,
  emblemword: (ctx, c) => flatEmblem(ctx, c.emblem),
});
