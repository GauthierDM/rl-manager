// @ts-check
// Styles sans lettres : marque abstraite, mascotte, symbole.
import { flatEmblem, frame, markShape } from "./shared.js";

/** @typedef {import("./shared.js").StyleRenderer} StyleRenderer */

/** @type {Readonly<Record<string, StyleRenderer>>} */
export const SYMBOL_STYLES = Object.freeze({
  // Marque abstraite seule (lames en V, chevrons, hélice, croissant…), parfois dans un cadre ouvert.
  mark: (ctx, c) => (c.rng() < 0.35 ? frame(ctx, c.badge, ctx.palette.accent) + markShape(ctx, c, 64) : markShape(ctx, c, 100)),
  // Mascotte en aplat, yeux et détails sombres évidés, détails clairs en accent.
  mascot: (ctx, c) => flatEmblem(ctx, c.emblem),
  // Symbole seul en aplat (éclair, couronne, étoile…).
  emblem: (ctx, c) => flatEmblem(ctx, c.emblem),
});
