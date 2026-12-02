// @ts-check
// Briques SVG communes aux styles : dégradés, filtres, couches de volume et de lueur.
import { BADGES } from "./shapes/badges.js";
import { EMBLEMS } from "./shapes/emblems.js";
import { escapeXml } from "./text.js";

/** @typedef {import("./color.js").Palette} Palette */
/** @typedef {{ id: (name: string) => string, url: (name: string) => string, palette: Palette }} Ctx */

/** Réduction du corps à l'intérieur de la bordure métallique. */
export const BODY_SCALE = 0.84;
export const inset = (/** @type {number} */ k = BODY_SCALE) => `translate(60 60) scale(${k}) translate(-60 -60)`;

const FONT = "'Arial Black','Segoe UI Black',Impact,'Helvetica Neue',sans-serif";

/** @returns {Ctx} */
export function createCtx(/** @type {string} */ prefix, /** @type {Palette} */ palette) {
  return { id: (name) => `${prefix}-${name}`, url: (name) => `url(#${prefix}-${name})`, palette };
}

/** Dégradés, filtres et clip du corps. */
export function defs(/** @type {Ctx} */ { id, palette: p }, /** @type {string} */ badgeName) {
  return `<defs>
<linearGradient id="${id("rim")}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${p.rim[0]}"/><stop offset=".45" stop-color="${p.rim[1]}"/><stop offset="1" stop-color="${p.rim[2]}"/></linearGradient>
<linearGradient id="${id("body")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.bodyLight}"/><stop offset=".55" stop-color="${p.body}"/><stop offset="1" stop-color="${p.bodyDark}"/></linearGradient>
<linearGradient id="${id("emb")}" x1="0" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="${p.emblemLight}"/><stop offset=".55" stop-color="${p.emblem}"/><stop offset="1" stop-color="${p.emblemDark}"/></linearGradient>
<radialGradient id="${id("shine")}" cx=".32" cy=".12" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".6" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="${id("core")}" cx=".5" cy=".45" r=".55"><stop offset="0" stop-color="${p.glow}" stop-opacity=".3"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>
<filter id="${id("blur")}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.2"/></filter>
<filter id="${id("soft")}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>
<filter id="${id("drop")}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2.2" stdDeviation="1.6" flood-color="${p.ink}" flood-opacity=".85"/></filter>
<clipPath id="${id("clip")}"><path d="${BADGES[badgeName]}" transform="${inset()}"/></clipPath>
</defs>`;
}

/** Lueur extérieure, bordure métallique, corps en volume et halo central. */
export function badgeBase(/** @type {Ctx} */ { url, palette: p }, /** @type {string} */ badgeName) {
  const d = BADGES[badgeName];
  return [
    `<path d="${d}" fill="none" stroke="${p.glow}" stroke-width="7" opacity=".75" filter="${url("blur")}"/>`,
    `<path d="${d}" fill="${url("rim")}" stroke="${p.ink}" stroke-width="1.6" stroke-linejoin="round"/>`,
    `<path d="${d}" transform="${inset()}" fill="${url("body")}" stroke="${p.ink}" stroke-width="2" stroke-linejoin="round"/>`,
    `<g clip-path="${url("clip")}"><rect width="120" height="120" fill="${url("core")}"/></g>`,
  ].join("");
}

/** Motif de fond découpé dans le corps. */
export function pattern(/** @type {Ctx} */ { url, palette: p }, /** @type {string} */ kind) {
  /** @type {Record<string, string>} */
  const shapes = {
    split: `<path d="M0 120 L120 0 L120 120 Z" fill="${p.bodyDark}" opacity=".55"/><path d="M0 121 L121 0" stroke="${p.glow}" stroke-width="1.6" opacity=".7"/>`,
    stripes: `<path d="M-10 70 L70 -10 L84 -10 L4 70 Z M10 110 L110 10 L124 10 L24 110 Z M40 130 L130 40 L136 46 L46 136 Z" fill="${p.glow}" opacity=".16"/>`,
    rays: Array.from({ length: 12 }, (_, i) => `<path d="M60 60 L130 50 L130 70 Z" transform="rotate(${i * 30} 60 60)" fill="#fff" opacity=".07"/>`).join(""),
    chevron: `<path d="M0 78 L60 108 L120 78 L120 96 L60 126 L0 96 Z" fill="${p.emblem}" opacity=".3"/>`,
    none: "",
  };
  const body = shapes[kind] ?? "";
  return body ? `<g clip-path="${url("clip")}">${body}</g>` : "";
}

/** Contour lumineux intérieur et reflet brillant en haut du corps. */
export function finish(/** @type {Ctx} */ { url, palette: p }, /** @type {string} */ badgeName) {
  const d = BADGES[badgeName];
  return [
    `<path d="${d}" transform="${inset(0.78)}" fill="none" stroke="${p.glow}" stroke-width="2.4" opacity=".9" filter="${url("soft")}"/>`,
    `<path d="${d}" transform="${inset(0.78)}" fill="none" stroke="#fff" stroke-width=".9" opacity=".55"/>`,
    `<g clip-path="${url("clip")}"><ellipse cx="46" cy="22" rx="70" ry="36" fill="${url("shine")}"/></g>`,
  ].join("");
}

/** @type {Record<import("./shapes/emblems.js").Tone, (p: Palette) => [string, number]>} */
const TONES = {
  light: () => ["#fff", 0.42],
  dark: (p) => [p.ink, 0.85],
  body: (p) => [p.body, 1],
  glow: (p) => [p.glow, 1],
};

/** Emblème centré en (cx, cy), taille `size`, avec halo et ombre portée. */
export function emblem(/** @type {Ctx} */ { url, palette: p }, /** @type {string} */ name, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ size) {
  const e = EMBLEMS[name];
  const k = size / 100;
  const details = (e.details ?? [])
    .map(({ d, tone }) => {
      const [fill, opacity] = TONES[tone](p);
      return `<path d="${d}" fill="${fill}" opacity="${opacity}" fill-rule="evenodd"/>`;
    })
    .join("");
  // Le trait reste ~2 unités du logo quelle que soit la taille de l'emblème.
  const stroke = (2.2 / k).toFixed(2);
  return `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${k})">
<path d="${e.d}" fill="none" stroke="${p.glow}" stroke-width="${(6 / k).toFixed(2)}" stroke-linejoin="round" opacity=".55" filter="${url("blur")}"/>
<g filter="${url("drop")}"><path d="${e.d}" fill="${url("emb")}" fill-rule="evenodd" stroke="${p.ink}" stroke-width="${stroke}" stroke-linejoin="round"/>${details}</g>
</g>`;
}

/** Lettres en relief : dégradé de l'emblème, contour sombre, halo. */
export function letters(/** @type {Ctx} */ { url, palette: p }, /** @type {string} */ text, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ fontSize, fill = url("emb")) {
  const common = `x="${x}" y="${y}" font-family="${FONT}" font-weight="900" font-size="${fontSize}" text-anchor="middle" dominant-baseline="central" letter-spacing="${(fontSize * -0.02).toFixed(2)}"`;
  const safe = escapeXml(text);
  return `<text ${common} fill="none" stroke="${p.glow}" stroke-width="${(fontSize * 0.14).toFixed(2)}" opacity=".6" filter="${url("blur")}">${safe}</text>
<text ${common} fill="${fill}" stroke="${p.ink}" stroke-width="${(fontSize * 0.07).toFixed(2)}" paint-order="stroke" stroke-linejoin="round" filter="${url("drop")}">${safe}</text>`;
}
