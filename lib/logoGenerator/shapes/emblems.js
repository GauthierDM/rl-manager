// @ts-check
// Emblèmes dessinés dans une boîte 0 0 100 100. Formes inventées, aucune reprise de logo existant.
// `d` : forme principale (fill-rule evenodd, les trous servent d'yeux ou de découpes).
// `details` : couches posées par-dessus, `tone` choisit la teinte de la palette.

/** @typedef {"light" | "dark" | "body" | "glow"} Tone */
/** @typedef {{ kind: "symbol" | "mascot", d: string, details?: { d: string, tone: Tone }[] }} Emblem */

/** Étoile à `points` branches. */
function star(/** @type {number} */ points, /** @type {number} */ outer, /** @type {number} */ inner) {
  const coords = Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / points) * i - Math.PI / 2;
    return `${(50 + r * Math.cos(a)).toFixed(2)} ${(52 + r * Math.sin(a)).toFixed(2)}`;
  });
  return `M${coords.join(" L")} Z`;
}

/** @type {Readonly<Record<string, Emblem>>} */
export const EMBLEMS = Object.freeze({
  bolt: { kind: "symbol", d: "M60 4 L20 56 L46 56 L36 96 L82 38 L55 38 Z", details: [{ d: "M60 4 L46 38 L55 38 Z", tone: "light" }] },
  star: { kind: "symbol", d: star(5, 46, 19), details: [{ d: "M50 6 L50 52 L61 36 Z M50 52 L94 38 L67 46 Z", tone: "light" }] },
  crown: {
    kind: "symbol",
    d: "M12 72 L6 26 L30 46 L50 14 L70 46 L94 26 L88 72 Z M12 78 L88 78 L88 90 L12 90 Z",
    details: [{ d: "M44 56 L50 46 L56 56 L50 66 Z", tone: "glow" }],
  },
  flame: {
    kind: "symbol",
    d: "M52 2 C60 24 86 36 82 64 C79 86 64 98 50 98 C34 98 18 86 18 64 C18 46 32 38 34 22 C42 34 44 42 50 46 C56 32 56 18 52 2 Z",
    details: [{ d: "M50 52 C56 64 66 70 64 82 C62 92 56 96 50 96 C42 96 36 90 36 80 C36 70 46 64 50 52 Z", tone: "light" }],
  },
  wings: {
    kind: "symbol",
    d:
      "M48 40 C34 22 16 18 2 20 C10 26 14 30 16 36 C8 36 4 38 2 42 C10 44 14 48 16 52 C10 54 8 58 8 62 C18 62 26 64 32 70 C38 62 44 54 48 40 Z" +
      " M52 40 C66 22 84 18 98 20 C90 26 86 30 84 36 C92 36 96 38 98 42 C90 44 86 48 84 52 C90 54 92 58 92 62 C82 62 74 64 68 70 C62 62 56 54 52 40 Z" +
      " M50 30 L60 46 L50 86 L40 46 Z",
    details: [{ d: "M50 38 L55 47 L50 68 L45 47 Z", tone: "glow" }],
  },
  claws: {
    kind: "symbol",
    d: "M20 92 C30 64 42 34 64 6 C52 36 42 62 30 94 Z M42 94 C52 66 62 40 80 14 C70 42 62 66 52 96 Z M64 94 C72 72 80 52 94 32 C86 54 80 74 74 96 Z",
  },
  crosshair: {
    kind: "symbol",
    d:
      "M50 12 A38 38 0 1 1 49.99 12 Z M50 22 A28 28 0 1 0 50.01 22 Z" +
      " M46 0 L54 0 L54 30 L46 30 Z M46 70 L54 70 L54 100 L46 100 Z M0 46 L30 46 L30 54 L0 54 Z M70 46 L100 46 L100 54 L70 54 Z",
    details: [{ d: "M50 42 A8 8 0 1 1 49.99 42 Z", tone: "glow" }],
  },
  sword: {
    kind: "symbol",
    d: "M50 2 L60 18 L58 66 L42 66 L40 18 Z M24 66 L76 66 L76 74 L24 74 Z M45 74 L55 74 L55 90 L45 90 Z M50 88 A6 6 0 1 1 49.99 88 Z",
    details: [{ d: "M50 6 L50 64 L56 64 L58 20 Z", tone: "light" }],
  },
  planet: {
    kind: "symbol",
    d:
      "M50 22 A28 28 0 1 1 49.99 22 Z" +
      " M4 66 C10 76 42 72 70 58 C92 46 100 34 96 28 C94 24 88 24 80 26 L78 32 C86 30 90 31 90 33 C90 38 80 46 66 53 C42 64 18 68 12 64 C10 62 14 56 22 50 L20 44 C8 52 2 60 4 66 Z",
    details: [{ d: "M38 30 A20 20 0 0 1 64 28 A26 26 0 0 0 34 44 Z", tone: "light" }],
  },
  wolf: {
    kind: "mascot",
    d:
      "M50 96 L30 74 L20 46 L14 4 L38 26 L50 22 L62 26 L86 4 L80 46 L70 74 Z" +
      " M28 46 L44 52 L32 58 Z M72 46 L56 52 L68 58 Z",
    details: [
      { d: "M50 60 L60 70 L56 88 L50 94 L44 88 L40 70 Z", tone: "light" },
      { d: "M45 84 L55 84 L50 90 Z", tone: "dark" },
      { d: "M22 14 L34 30 L28 36 Z M78 14 L66 30 L72 36 Z", tone: "dark" },
    ],
  },
  fox: {
    kind: "mascot",
    d: "M50 92 L18 60 L10 4 L36 28 L50 26 L64 28 L90 4 L82 60 Z M30 50 L44 54 L34 58 Z M70 50 L56 54 L66 58 Z",
    details: [
      { d: "M18 60 L34 62 L50 92 Z M82 60 L66 62 L50 92 Z", tone: "light" },
      { d: "M46 84 L54 84 L50 90 Z", tone: "dark" },
    ],
  },
  bull: {
    kind: "mascot",
    d:
      "M50 94 C40 94 34 84 32 70 L28 46 C16 44 6 32 4 14 C14 26 24 30 34 30 L66 30 C76 30 86 26 96 14 C94 32 84 44 72 46 L68 70 C66 84 60 94 50 94 Z" +
      " M34 48 L46 52 L36 56 Z M66 48 L54 52 L64 56 Z",
    details: [
      { d: "M38 70 C38 64 62 64 62 70 L60 86 C58 92 42 92 40 86 Z", tone: "light" },
      { d: "M43 78 A3 3 0 1 1 42.99 78 Z M57 78 A3 3 0 1 1 56.99 78 Z", tone: "dark" },
    ],
  },
  owl: {
    kind: "mascot",
    d:
      "M50 96 C28 96 16 80 16 56 C16 40 20 26 14 8 C26 14 36 18 50 18 C64 18 74 14 86 8 C80 26 84 40 84 56 C84 80 72 96 50 96 Z" +
      " M34 34 A14 14 0 1 0 34.01 34 Z M66 34 A14 14 0 1 0 66.01 34 Z",
    details: [
      { d: "M34 40 A8 8 0 1 0 34.01 40 Z M66 40 A8 8 0 1 0 66.01 40 Z", tone: "glow" },
      { d: "M44 62 L56 62 L50 74 Z", tone: "light" },
      { d: "M30 80 C40 86 60 86 70 80 C64 90 36 90 30 80 Z", tone: "dark" },
    ],
  },
  serpent: {
    kind: "mascot",
    d:
      "M50 8 C72 8 86 22 86 40 C86 56 74 66 62 70 L58 92 L50 84 L42 92 L38 70 C26 66 14 56 14 40 C14 22 28 8 50 8 Z" +
      " M28 36 L44 42 L30 46 Z M72 36 L56 42 L70 46 Z",
    details: [
      { d: "M50 14 L56 30 L50 52 L44 30 Z", tone: "light" },
      { d: "M44 70 L47 84 L50 80 L53 84 L56 70 Z", tone: "dark" },
    ],
  },
});

export const SYMBOL_NAMES = Object.freeze(Object.keys(EMBLEMS).filter((k) => EMBLEMS[k].kind === "symbol"));
export const MASCOT_NAMES = Object.freeze(Object.keys(EMBLEMS).filter((k) => EMBLEMS[k].kind === "mascot"));
