import { esc } from "../core/format.js";
import { hash } from "../data/loader.js";
import { LOGO_IDS } from "./logoManifest.js";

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

/** Vrai si un logo réel existe dans logos/ pour cette équipe (liste dans logoManifest.js). */
export const hasLogoImage = (teamId) => LOGO_IDS.has(teamId);

// Logo réel (logos/<id>.png) si disponible, sinon initiales sur la couleur de l'équipe.
// Les initiales restent dans le DOM : si l'image ne charge pas, la classe logo--broken les réaffiche.
// team.logo : fichier du logo quand il diffère de l'id (nouvelle structure, ex. BIG arrivé en NA).
// team.withdrawn : org retirée pour un an (pause ou décès du dirigeant) : l'équipe joue sous un nom généré,
// son logo part avec l'org et revient avec elle (initiales en attendant).
export function logoHTML(team) {
  const file = team.logo ?? team.id;
  const bg = team.color ?? `hsl(${hash(team.id) % 360} 55% 40%)`;
  const fg = team.color ? textOn(team.color) : "#fff";
  const label = `<b>${esc(initials(team.name))}</b>`;
  if (team.withdrawn || !hasLogoImage(file)) {
    return `<span class="logo" style="--logo-bg:${bg};color:${fg}">${label}</span>`;
  }
  const img = `<img src="logos/${esc(file)}.png" alt="" loading="lazy" onerror="this.parentElement.classList.add('logo--broken');this.remove()">`;
  return `<span class="logo logo--image" style="--logo-bg:${bg};color:${fg}">${label}${img}</span>`;
}
