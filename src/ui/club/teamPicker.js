import { state } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { REGIONS } from "../../domain/rules/constants.js";
import { logoHTML } from "../components/logo.js";
import { playerNameHTML, teamFlag } from "../components/flag.js";
import { styleOf } from "../../domain/market/recruiting.js";
import { teamGoal } from "../../domain/clubs/objectives.js";
import { amateurChoices } from "../../domain/clubs/amateurClub.js";
import { amateurTeam, amateurPlayer } from "../../domain/competition/season/amateurs.js";
import { optionHTML } from "../components/dropdown.js";

// Distance horizontale minimale (px) pour qu'un glissé compte comme un swipe.
const SWIPE_THRESHOLD = 48;
// Choix d'équipe (Gauthier 04/12/2026) : les flèches ne font défiler que les meilleures équipes de chaque région ;
// les autres sont dans un menu déroulant de la région affichée.
export const TOP_PER_REGION = 4;

const chevron = (points) =>
  `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CHEVRON_LEFT = chevron("15 5 8 12 15 19");
const CHEVRON_RIGHT = chevron("9 5 16 12 9 19");

/**
 * Liste ordonnée des équipes : par région (ordre REGIONS), puis par note d'équipe décroissante.
 * Toutes les équipes sont jouables (Gauthier 04/12/2026) : après les équipes de teams.json, les équipes amateurs
 * des qualifs de la région (domain/clubs/amateurClub.js), dans le menu déroulant.
 * @returns {Array<object>}
 */
export function orderedTeams() {
  return REGIONS.flatMap((region) => [
    ...state.teams.filter((t) => t.region === region).sort((a, b) => b.rating - a.rating),
    ...amateurChoices(region),
  ]);
}

/** Index de la première équipe d'une région dans la liste, -1 si absente. */
const firstIndexOf = (teams, region) => teams.findIndex((t) => t.region === region);

/** Vrai si l'équipe d'index i fait partie des TOP_PER_REGION meilleures de sa région. */
const isTop = (teams, i) => i - firstIndexOf(teams, teams[i].region) < TOP_PER_REGION;

/** Menu déroulant des autres équipes de la région (hors top), l'équipe affichée sélectionnée si elle en fait partie. */
function othersSelectHTML(teams, region, current) {
  const start = firstIndexOf(teams, region);
  const others = teams.map((team, i) => ({ team, i })).filter(({ team, i }) => team.region === region && !isTop(teams, i));
  if (!others.length) return "";
  const optionOf = ({ team, i }) => optionHTML(i, `${i - start + 1}. ${team.name}`, { number: `${team.amateur ? "~" : ""}${Math.round(team.rating)}`, selected: i === current });
  const pros = others.filter(({ team }) => !team.amateur).map(optionOf).join("");
  const amateurs = others.filter(({ team }) => team.amateur).map(optionOf).join("");
  const options = amateurs ? `<optgroup label="${t("Pro circuit")}">${pros}</optgroup><optgroup label="${t("Open qualifier teams")}">${amateurs}</optgroup>` : pros;
  const placeholder = `<option value=""${isTop(teams, current) ? " selected" : ""}>${t("Other {region} teams ({n})", { region, n: others.length })}</option>`;
  return `<select class="picker-others" aria-label="${t("Other {region} teams ({n})", { region, n: others.length })}">${placeholder}${options}</select>`;
}

/** Drapeau et pseudo d'un joueur ou coach (HTML échappé), ou chaîne vide s'il n'existe plus. */
const nameOf = (id) => playerNameHTML(state.players[id]);

/** Pseudos des 3 joueurs d'une équipe amateur des qualifs (ils deviennent de vrais joueurs si on la prend). */
const amateurRosterOf = (team) => (amateurTeam(team.id)?.playerIds ?? []).map((id) => esc(amateurPlayer(id)?.name ?? ""));

// ---------- Vue (HTML pur, sans état) ----------

/** Onglets de région, celle de l'équipe affichée est active. */
function regionTabsHTML(teams, activeRegion) {
  return REGIONS.filter((r) => firstIndexOf(teams, r) >= 0)
    .map((r) => {
      const isActive = r === activeRegion;
      return `<button type="button" class="picker-region${isActive ? " is-active" : ""}" data-region="${r}" aria-pressed="${isActive}">${r}</button>`;
    })
    .join("");
}

/** Carte centrale : logo, nom, rang dans la région, note, budget, mentalité et effectif de l'équipe. */
function teamCardHTML(team, regionRank, regionSize) {
  const roster = (team.amateur ? amateurRosterOf(team) : team.playerIds.map(nameOf)).map((n) => `<li>${n}</li>`).join("");
  const coach = team.coachId ? `<p class="picker-coach">${t("Coach")} <b>${nameOf(team.coachId)}</b></p>` : "";
  const style = styleOf(team);
  const ambition = team.amateur
    ? `<p class="picker-coach"><b>${t("Open qualifier team")}</b> · ${t("No org, no coach, no money.")}</p>`
    : `<p class="picker-coach"><b>${esc(style ? tr(style.label) : t("No org"))}</b> · ${esc(tr(teamGoal(team, state.teams, state.players)))}</p>`;
  return `
    <div class="picker-crest">${logoHTML(team)}</div>
    <p class="picker-meta">${esc(team.region)} · ${regionRank} / ${regionSize}</p>
    <h2 class="picker-name">${teamFlag(team)}${esc(team.name)}</h2>
    <dl class="picker-figures">
      <div><dt>${t("Team rating")}</dt><dd>${team.amateur ? "~" : ""}${Math.round(team.rating)}</dd></div>
      <div><dt>Budget</dt><dd>${formatMoney(team.budget)}</dd></div>
    </dl>
    ${ambition}
    <ul class="picker-roster" aria-label="${t("Roster")}">${roster}</ul>
    ${coach}`;
}

// ---------- Contrôleur ----------

/**
 * Monte le sélecteur d'équipe dans `root` (vide au départ).
 * Navigation : flèches à l'écran, flèches gauche/droite du clavier, swipe tactile ou souris, onglets de région.
 * @param {HTMLElement} root
 * @param {{ onChange?: (team: object) => void }} [options] appelé à chaque équipe affichée
 * @returns {{ getSelectedId: () => string, destroy: () => void }}
 */
export function mountTeamPicker(root, { onChange } = {}) {
  const teams = orderedTeams();
  let index = 0;
  /** Les flèches et les régions parcourent les équipes des qualifs d'Open, au lieu des meilleurs clubs. */
  let amateurs = false;
  const browsed = (i) => (amateurs ? Boolean(teams[i].amateur) : isTop(teams, i));
  const firstOf = (region) => Math.max(firstIndexOf(teams, region), teams.findIndex((x, i) => x.region === region && browsed(i)));

  root.innerHTML = `
    <div class="picker-regions" role="group" aria-label="${t("Region")}"></div>
    <div class="picker-stage">
      <button type="button" class="picker-arrow picker-arrow--prev" aria-label="${t("Previous team")}">${CHEVRON_LEFT}</button>
      <article class="picker-card" aria-live="polite" tabindex="0"></article>
      <button type="button" class="picker-arrow picker-arrow--next" aria-label="${t("Next team")}">${CHEVRON_RIGHT}</button>
    </div>
    <div class="picker-more"></div>
    <p class="picker-hint">${t("Use the arrows, the &larr; &rarr; keys or swipe to browse the top teams of each region. The other teams are in the list of their region.")}</p>`;

  const regionsEl = root.querySelector(".picker-regions");
  const cardEl = root.querySelector(".picker-card");
  const moreEl = root.querySelector(".picker-more");

  // direction : -1 (précédente), 1 (suivante) ou 0 (saut direct) ; pilote l'animation d'entrée.
  function render(direction = 0) {
    const team = teams[index];
    regionsEl.innerHTML = regionTabsHTML(teams, team.region);
    moreEl.innerHTML = othersSelectHTML(teams, team.region, index);
    const start = firstIndexOf(teams, team.region);
    const regionSize = teams.filter((t) => t.region === team.region).length;
    cardEl.innerHTML = teamCardHTML(team, index - start + 1, regionSize);
    cardEl.dataset.enter = direction < 0 ? "prev" : direction > 0 ? "next" : "jump";
    // Relance l'animation CSS même si la direction ne change pas.
    cardEl.classList.remove("is-entering");
    void cardEl.offsetWidth;
    cardEl.classList.add("is-entering");
    onChange?.(team);
  }

  // Boucle sur les meilleures équipes de chaque région : après la dernière on revient à la première.
  const step = (delta) => {
    do index = (index + delta + teams.length) % teams.length;
    while (!browsed(index));
    render(delta);
  };
  moreEl.onchange = (e) => {
    const value = e.target.closest("select")?.value;
    if (value === "" || value == null) return;
    index = Number(value);
    render(0);
  };

  root.querySelector(".picker-arrow--prev").onclick = () => step(-1);
  root.querySelector(".picker-arrow--next").onclick = () => step(1);
  regionsEl.onclick = (e) => {
    const region = e.target.closest("[data-region]")?.dataset.region;
    if (!region) return;
    index = firstOf(region);
    render(0);
  };

  // Clavier : actif tant que l'écran est visible, ignoré si on tape dans un champ.
  const onKey = (e) => {
    if (root.offsetParent === null || e.target.closest("input, select, textarea")) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
  };
  document.addEventListener("keydown", onKey);

  // Swipe : Pointer Events couvrent le tactile et la souris.
  let startX = null;
  cardEl.addEventListener("pointerdown", (e) => { startX = e.clientX; });
  cardEl.addEventListener("pointerup", (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) >= SWIPE_THRESHOLD) step(dx < 0 ? 1 : -1);
  });
  cardEl.addEventListener("pointercancel", () => { startX = null; });

  render(0);

  return {
    getSelectedId: () => teams[index].id,
    getSelected: () => teams[index],
    /** Passe aux équipes des qualifs d'Open de la région affichée, ou revient aux clubs. */
    browseAmateurs: (/** @type {boolean} */ on) => {
      amateurs = on;
      index = firstOf(teams[index].region);
      render(0);
    },
    destroy: () => document.removeEventListener("keydown", onKey),
  };
}
