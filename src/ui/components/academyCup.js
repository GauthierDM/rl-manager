// @ts-check
// Trophée du circuit académique, le même partout : or et étoilé pour le Mondial, argent pour un Major, bleu pour un Open.
const COLOR = { worlds: "var(--color-gold)", major: "var(--color-ink-2)", open: "var(--color-blue)" };
const STAR = `<path d="M24 10l2 4.200 4.500.6-3.300 3.200.8 4.600-4-2.200-4 2.200.8-4.600-3.300-3.200 4.500-.6z" fill="var(--color-paper)"/>`;

/** @param {"open" | "major" | "worlds"} kind @param {number} size côté, en rem. Décoratif : le nom du titre est écrit à côté. */
export const academyCupSvg = (kind, size) => {
  const color = COLOR[kind];
  return `<svg class="academy-cup" viewBox="0 0 48 48" style="width:${size}rem;height:${size}rem" aria-hidden="true"><path d="M13 6h22v11c0 8-4.500 13-11 13s-11-5-11-13z" fill="${color}"/><path d="M13 10H6c0 8 3 12 9 13M35 10h7c0 8-3 12-9 13" fill="none" stroke="${color}" stroke-width="3.500"/><path d="M21.500 29h5v6h-5zM14 35h20v7H14z" fill="${color}"/>${kind === "worlds" ? STAR : ""}</svg>`;
};
