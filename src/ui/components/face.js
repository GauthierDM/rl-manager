// @ts-check
// Portraits dessinés des joueurs, régens et coachs (lib/faceGenerator, copie du projet GenerateurdeVisages).
// Rien n'est sauvegardé : même personnage, même visage, qui vieillit avec lui et porte le maillot de son club.
// Le dessin se fait seulement quand le portrait arrive à l'écran : une liste de 500 joueurs reste légère.
import { state, teamById } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { nationalityOf } from "../../domain/players/nationality.js";
import { clubsOf } from "../../domain/clubs/seasonClubs.js";
import { ageNow } from "../../domain/history/people.js";
import { kitOf } from "./teamKit.js";
import { personFace } from "../../lib/faceGenerator/index.js";

/** Équipe dont la personne porte le maillot : son club, l'équipe qu'elle coache, ou celle de l'utilisateur pour son académie. */
function shirtTeam(/** @type {any} */ p) {
  const academy = /** @type {any} */ (state.career)?.academy;
  if (academy?.players?.some((/** @type {any} */ x) => x.id === p.id) || academy?.coach?.id === p.id) return teamById(state.career.userTeamId);
  // Effectif actuel d'abord : le maillot change dès que le transfert est fait. Un retraité garde celui de son dernier club.
  return state.teams.find((x) => x.coachId === p.id || x.playerIds.includes(p.id)) ?? teamById(p.teamId) ?? null;
}

/**
 * Portrait d'une personne. size : "s" à côté d'un pseudo, "m" dans une fenêtre, "l" sur la fiche, "xl" en grand et sans fond (vestiaire, cartes).
 * @param {any} p
 * @param {"s" | "m" | "l" | "xl"} [size]
 * @param {{ team?: any, yearsAgo?: number, kit?: string }} [then] portrait d'une saison passée : club porté à ce moment-là, et années écoulées depuis.
 *   kit : « maillot bandes » imposé (sélection nationale)
 */
export function faceHTML(p, size = "s", { team: worn, yearsAgo = 0, kit: shirt } = {}) {
  if (!p?.id) return "";
  const team = worn ?? shirtTeam(p), kit = team ? kitOf(team) : null;
  const age = Math.max(14, (ageNow(p) ?? state.players[p.id]?.age ?? 20) - yearsAgo);
  // À côté d'un pseudo, le portrait est décoratif : le nom est déjà lu.
  const label = size === "l" ? ` role="img" aria-label="${esc(t("Drawn portrait of {name}", { name: p.name ?? "" }))}"` : ` aria-hidden="true"`;
  return `<player-face class="face face--${size}" data-id="${esc(p.id)}" data-name="${esc(p.name ?? "")}" data-nat="${esc(nationalityOf(p))}" data-age="${Math.round(age)}" data-kit="${esc(shirt ?? (kit ? `${kit.primary} ${kit.secondary}` : ""))}"${state.career?.invented ? " data-invented" : ""}${size === "xl" ? " data-bare" : ""}${label}></player-face>`;
}

/**
 * Portrait tel qu'il était à la fin d'une saison : maillot du dernier club joué, même s'il a changé de club ou est devenu coach depuis.
 * @param {any} season entrée de career.history
 * @param {string} id
 */
export const faceThen = (season, id) => ({ team: teamById(clubsOf(season.players?.[id]).at(-1) ?? "") ?? undefined, yearsAgo: Math.max(0, (state.career?.season ?? 0) - 1 - season.season) });

/** Portrait puis contenu (pseudo, rôle…), alignés : pour les lignes de tableau. */
export const withFace = (/** @type {any} */ p, /** @type {string} */ html) => `<span class="with-face">${faceHTML(p)}<span>${html}</span></span>`;

// Un dessin par personne, âge et maillot. Au-delà de KEPT, les plus anciens sont libérés : ils se redessinent à l'identique.
const KEPT = 400;
/** @type {Map<string, string>} */
const drawn = new Map();

function sourceOf(/** @type {DOMStringMap} */ d) {
  const [primary, secondary] = (d.kit ?? "").split(" ");
  const key = [d.id, d.name, d.nat, d.age, d.kit, d.invented != null, d.bare != null].join("|");
  let src = drawn.get(key);
  if (!src) {
    const { svg } = personFace({ id: d.id ?? "", name: d.name, nationality: d.nat, age: Number(d.age), kit: primary ? { primary, secondary } : undefined, ...(d.invented != null ? { inventedOnly: true } : {}), ...(d.bare != null ? { background: "none" } : {}) });
    src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    if (drawn.size >= KEPT) {
      const [oldest, url] = /** @type {[string, string]} */ (drawn.entries().next().value);
      URL.revokeObjectURL(url);
      drawn.delete(oldest);
    }
    drawn.set(key, src);
  }
  return src;
}

/** Image d'un portrait sans fond, pour un dessin qui n'est pas du HTML (terrain du match). */
export function faceSource(/** @type {any} */ p, /** @type {{ team?: any, yearsAgo?: number }} */ then = {}) {
  const holder = document.createElement("template");
  holder.innerHTML = faceHTML(p, "xl", then);
  const face = /** @type {HTMLElement | null} */ (holder.content.firstElementChild);
  return face ? sourceOf(face.dataset) : "";
}

if (typeof customElements !== "undefined" && !customElements.get("player-face")) {
  const seen = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      seen.unobserve(target);
      const img = new Image();
      img.alt = "";
      img.src = sourceOf(/** @type {HTMLElement} */ (target).dataset);
      target.replaceChildren(img);
    }
  }, { rootMargin: "200px" });
  customElements.define("player-face", class extends HTMLElement {
    connectedCallback() {
      if (!this.firstChild) seen.observe(this);
    }
    disconnectedCallback() {
      seen.unobserve(this);
    }
  });
}
