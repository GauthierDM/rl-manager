// @ts-check
// Silhouettes des logos (viewBox 0 0 120 120, centre 60 60, marge de 8 pour la lueur).
// Chaque silhouette est un seul chemin fermé : on le réutilise pour la bordure, le corps (réduit) et le clip.

/** Polygone régulier centré, `rotation` en degrés. */
function polygon(/** @type {number} */ sides, /** @type {number} */ radius, rotation = 0, cx = 60, cy = 60) {
  const points = Array.from({ length: sides }, (_, i) => {
    const a = ((rotation + (360 / sides) * i) * Math.PI) / 180;
    return `${(cx + radius * Math.cos(a)).toFixed(2)} ${(cy + radius * Math.sin(a)).toFixed(2)}`;
  });
  return `M${points.join(" L")} Z`;
}

/** @type {Readonly<Record<string, string>>} */
export const BADGES = Object.freeze({
  // Écusson classique, épaules plates et pointe basse.
  shield: "M60 8 C76 16 92 17 104 15 L104 56 C104 84 86 102 60 112 C34 102 16 84 16 56 L16 15 C28 17 44 16 60 8 Z",
  // Écusson moderne à pans coupés, façon blason e-sport.
  heater: "M22 12 L98 12 L106 22 L106 60 C106 86 86 104 60 112 C34 104 14 86 14 60 L14 22 Z",
  hexagon: polygon(6, 52, 30),
  roundel: "M60 8 A52 52 0 1 1 59.99 8 Z",
  diamond: "M60 6 L112 60 L60 114 L8 60 Z",
  // Carré aux coins coupés.
  octagon: polygon(8, 54, 22.5),
  // Pentagone pointe en bas (blason d'équipe sportive).
  pentagon: "M14 14 L106 14 L106 66 L60 110 L14 66 Z",
});

/** Silhouettes qui gardent de la place en bas pour un bandeau de texte. */
export const CREST_BADGES = Object.freeze(["shield", "heater", "pentagon"]);
export const BADGE_NAMES = Object.freeze(Object.keys(BADGES));
