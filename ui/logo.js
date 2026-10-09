import { esc } from "../core/format.js";
import { hash } from "../data/loader.js";

// Passe à true quand les PNG existent dans logos/. Tant que c'est false, pas de requête 404.
export const USE_LOGO_IMAGES = false;

export function initials(name) {
  const letters = name.replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 3);
  return (letters || name.slice(0, 2)).toUpperCase();
}

// Couleur de texte lisible sur la couleur de l'équipe.
export function textOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#000" : "#fff";
}

export function logoHTML(team) {
  const bg = team.color ?? `hsl(${hash(team.id) % 360} 55% 40%)`;
  const fg = team.color ? textOn(team.color) : "#fff";
  const img = USE_LOGO_IMAGES ? `<img src="logos/${esc(team.id)}.png" alt="" onerror="this.remove()">` : "";
  return `<span class="logo" style="background:${bg};color:${fg}"><b>${esc(initials(team.name))}</b>${img}</span>`;
}