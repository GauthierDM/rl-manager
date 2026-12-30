import { esc } from "../../shared/format.js";
import { hash } from "../../infra/persistence/loader.js";
import { state } from "../../app/state.js";
import { LOGO_IDS } from "./logoManifest.js";
import { OLD_LOGO_IDS, SAME_ORG } from "./oldLogoManifest.js";
import { generateLogo, toDataUri } from "../../lib/logoGenerator/index.js";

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

/**
 * Logo d'une org qui ne joue pas dans la partie (palmarès réel, équipes d'avant la carrière) : le vrai s'il est connu, sinon ses lettres.
 * @param {string} name
 */
export function oldLogoHTML(name) {
  const slug = name.normalize("NFD").toLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const id = SAME_ORG[slug] ?? slug;
  const src = OLD_LOGO_IDS.has(id) ? `old/${id}` : LOGO_IDS.has(id) ? id : "";
  const letters = `<b>${esc(initials(name))}</b>`;
  return src
    ? `<span class="logo logo--image logo--old" title="${esc(name)}">${letters}<img src="assets/logos/${esc(src)}.png" alt="" loading="lazy" onerror="this.parentElement.classList.add('logo--broken');this.remove()"></span>`
    : `<span class="logo logo--old logo--broken" title="${esc(name)}">${letters}</span>`;
}

/** Vrai si un logo réel existe dans logos/ pour cette équipe (liste dans logoManifest.js). */
export const hasLogoImage = (teamId) => LOGO_IDS.has(teamId);

/**
 * Graine du logo généré : stable pour une équipe (id ou fichier de logo prévu).
 * Une org retirée pour un an joue sous un nom généré : ce nom entre dans la graine,
 * donc l'équipe porte un autre logo pendant le retrait, puis retrouve le sien.
 */
export const generatedLogoSeed = (team) => (state.career?.invented ? null : logoFileOf(team)) ?? `${team.id}:${team.name}`;

/** Fichier du logo d'une équipe ; org retirée : celui d'avant elle (clubs/formerIdentity.js), ou null. */
export const logoFileOf = (team) => (team.withdrawn ? team.formerLogo ?? null : team.logo ?? team.id);

/** Logos choisis par Gauthier sur la planche du 25/12/2026 ; les autres équipes gardent le tirage de leur graine. */
const LOGO_CHOICES = {
  sigmawolfgang: { style: "beast", mascot: "wolf", coat: 0 },
  "nagatomo-ninjas": { style: "beast", mascot: "oni", coat: 0 },
  "bigger-dawgs": { style: "combo", mascot: "dog", coat: 0, lettering: "ribbon" },
  "pirate-token": { style: "combo", mascot: "pirate", coat: 0, lettering: "metal" },
};

// Un logo par graine et par couleur, généré une seule fois. Dans le navigateur, une URL blob garde le DOM léger.
const generatedSources = new Map();
const canUseBlob = typeof document !== "undefined" && typeof Blob !== "undefined" && typeof URL.createObjectURL === "function";

/** Logo généré d'une équipe : son image et ses deux couleurs. */
function generatedLogo(team) {
  const seed = generatedLogoSeed(team);
  const key = `${seed}|${team.color ?? ""}|${team.name}`;
  let logo = generatedSources.get(key);
  if (!logo) {
    const { svg, palette } = generateLogo({ seed, name: team.name.replaceAll("œ", "oe"), colors: { primary: team.color }, responsive: true, ...LOGO_CHOICES[seed] });
    const src = canUseBlob ? URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })) : toDataUri(svg);
    logo = { src, colors: [palette.main, palette.accent] };
    generatedSources.set(key, logo);
  }
  return logo;
}

/** Source (<img src>) du logo généré pour une équipe sans vrai logo. */
export const generatedLogoSrc = (team) => generatedLogo(team).src;

/** Couleurs du logo généré, principale puis accent : maillot des portraits (teamKit.js). */
export const generatedLogoColors = (team) => generatedLogo(team).colors;

// Logo réel (logos/<id>.png) si disponible, sinon logo généré (lib/logoGenerator), stable pour l'équipe.
// Les initiales restent dans le DOM, cachées : elles réapparaissent seulement si aucune image ne charge.
// Logo réel absent du disque (dépôt cloné sans le dossier logos/) : bascule sur le logo généré.
// team.logo : fichier du logo quand il diffère de l'id (nouvelle structure, ex. BIG arrivé en NA).
// team.withdrawn : org retirée pour un an (pause) ou vendue : son vrai logo part avec l'org et revient avec elle ;
// en attendant, l'équipe porte le logo d'avant cette org (team.formerLogo), sinon un logo généré pour son nom de remplacement.
export function logoHTML(team) {
  if (!team) return "";
  const file = logoFileOf(team);
  const bg = team.color ?? `hsl(${hash(team.id) % 360} 55% 40%)`;
  const fg = team.color ? textOn(team.color) : "#fff";
  const label = `<b>${esc(initials(team.name))}</b>`;
  const generated = generatedLogoSrc(team);
  if (team.customLogo) return `<span class="logo logo--image" style="--logo-bg:${bg};color:${fg}">${label}<img src="${esc(team.customLogo)}" alt=""></span>`;
  if (state.career?.invented || !hasLogoImage(file)) {
    return `<span class="logo logo--image logo--generated" style="--logo-bg:${bg};color:${fg}">${label}<img src="${esc(generated)}" alt="" onerror="this.parentElement.classList.add('logo--broken');this.remove()"></span>`;
  }
  const fallback = `this.onerror=function(){this.parentElement.classList.add('logo--broken');this.remove()};this.src=this.dataset.fallback`;
  const img = `<img src="assets/logos/${esc(file)}.png" data-fallback="${esc(generated)}" alt="" loading="lazy" onerror="${fallback}">`;
  return `<span class="logo logo--image" style="--logo-bg:${bg};color:${fg}">${label}${img}</span>`;
}
