// @ts-check
// Pop-up d'adieu quand un joueur ou le coach du club de l'utilisateur prend sa retraite : maillot qui monte sous un
// projecteur, poussière dorée, carte « fin de carrière » avec ce que devient le retraité (retraite complète ou coach).
// Une file comme les événements de club (ui/clubEventModal.js) : une carte par retraité, « Suivant » passe au prochain,
// « Toutes les retraites » ouvre le récap de l'intersaison (ui/retirementBoard.js).
// Montrée une seule fois par intersaison (career.retirementsSeen = saison de l'historique déjà vue), pendant la fenêtre
// d'après-Worlds ; si une autre pop-up est ouverte (événements de club), elle attend sa fermeture.
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
import { userRetirements } from "../../domain/players/retirements.js";
import { playerNameHTML } from "../components/flag.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { lastRetirementRecap, fateText, openRetirementBoard } from "./retirementBoard.js";
import { faceHTML } from "../components/face.js";

/** @typedef {import("../../domain/players/retirements.js").Retiree} Retiree */

/** Grains de poussière dorée qui montent dans le faisceau du projecteur. */
const DUST_COUNT = 26;

/** @type {HTMLDialogElement | null} */
let dialog = null;

/** Retraites du club de l'utilisateur pas encore montrées (null : rien à montrer). */
function pendingFarewells() {
  const career = state.career;
  const last = career?.history?.at(-1);
  if (!last || career.market?.window !== "postWorlds" || career.retirementsSeen === last.season) return null;
  const recap = lastRetirementRecap();
  return recap ? { season: last.season, list: userRetirements(recap) } : null;
}

/** Titre de la carte selon le profil du retraité. */
function titleOf(/** @type {Retiree} */ r) {
  if (r.kind === "coach") return t("The coach steps down");
  return r.legend ? t("A legend bows out") : t("Time to say goodbye");
}

/** Phrase principale : âge, durée de carrière, club. Le nom du club reste cliquable. */
function storyHTML(/** @type {Retiree} */ r) {
  const mark = "\u0001team\u0001";
  const key = r.kind === "coach"
    ? "{name} retires from coaching at {age} and leaves {team}."
    : r.proYears ? "{name} retires at {age}, after {years} seasons as a pro. Last club: {team}." : "{name} retires at {age}. Last club: {team}.";
  const text = esc(t(key, { name: r.name, age: r.age, years: r.proYears ?? 0, team: mark }));
  return text.replace(mark, teamLinkHTML(r.teamId ?? r.teamName, { fallback: r.teamName }));
}

/** Ce qu'il devient, avec une précision pour l'utilisateur (le recruter comme coach). */
function nextStepHTML(/** @type {Retiree} */ r) {
  const hint = r.fate === "coachFree" ? `<small>${esc(t("You can hire them as your coach in the transfer window."))}</small>` : r.fate === "trainee" ? `<small>${esc(t("Your academy can take him on while he passes his coaching diploma."))}</small>` : "";
  return `<p class="rm-next is-${r.fate}"><span>${esc(t("Next step"))}</span><b>${esc(fateText(r))}</b>${hint}</p>`;
}

/** Chiffres de fin de carrière (âge, OVR, saisons, coaching). */
function figuresHTML(/** @type {Retiree} */ r) {
  const cells = [
    [t("Age"), r.age],
    r.ovr != null ? [t("Final OVR"), r.ovr] : null,
    r.coaching != null ? [t("Coaching"), r.coaching] : null,
    r.proYears ? [t("Seasons"), r.proYears] : null,
  ].filter((c) => c != null);
  return `<dl class="rm-figures">${cells.map(([label, value]) => `<div><dt>${esc(String(label))}</dt><dd>${esc(String(value))}</dd></div>`).join("")}</dl>`;
}

/** Maillot encadré qui monte vers le plafond, avec le pseudo dans le dos. */
export function jerseyHTML(/** @type {{ name: string, ovr?: number | null, kind?: string }} */ r) {
  const label = r.name.length > 10 ? `${r.name.slice(0, 10)}…` : r.name;
  return `<div class="rm-jersey" aria-hidden="true">
    <svg viewBox="0 0 120 120"><path class="rm-shirt" d="M38 14 22 22 6 44l16 12 8-8v58h60V48l8 8 16-12-16-22-16-8c-3 8-11 13-22 13S41 22 38 14z"/>
    <text x="60" y="66" text-anchor="middle" class="rm-shirt-name">${esc(label.toUpperCase())}</text>
    <text x="60" y="96" text-anchor="middle" class="rm-shirt-num">${r.kind === "coach" ? "C" : esc(String(r.ovr ?? ""))}</text></svg>
  </div>`;
}

/** Calque plein écran : projecteur et poussière dorée. */
export function spotlightHTML() {
  const rand = (/** @type {number} */ min, /** @type {number} */ max) => (min + Math.random() * (max - min)).toFixed(2);
  const dust = Array.from({ length: DUST_COUNT }, () => `<i style="--x:${rand(38, 62)}vw;--d:${rand(0, 3)}s;--t:${rand(3.5, 6.5)}s;--s:${rand(2, 5)}px;--drift:${rand(-6, 6)}vw"></i>`).join("");
  return `<div class="rm-fx" aria-hidden="true"><span class="rm-beam"></span>${dust}</div>`;
}

/** Une carte d'adieu (exportée pour sim/testRetirements.js). */
export function cardHTML(/** @type {Retiree} */ r, /** @type {number} */ index, /** @type {number} */ count) {
  const last = index === count - 1;
  const p = { id: r.id, name: r.name, nationality: r.nationality, region: r.region };
  return `<form method="dialog" class="rm-card${r.legend ? " is-legend" : ""}">
    <p class="event-tag rm-tag"><span>${t("Farewell")}</span>${count > 1 ? `<span class="event-count">${index + 1} / ${count}</span>` : ""}</p>
    ${jerseyHTML(r)}
    <p class="event-kicker">${t("Your club")}${r.kind === "coach" ? ` · ${t("Coach")}` : ""}</p>
    <h2 class="rm-title">${esc(titleOf(r))}</h2>
    <div class="face-center">${faceHTML({ ...p, age: r.age, teamId: r.teamId }, "m")}</div>
    <p class="rm-name">${playerNameHTML(p)}</p>
    ${figuresHTML(r)}
    <p class="event-text">${storyHTML(r)}</p>
    ${nextStepHTML(r)}
    <div class="event-actions">
      <button value="board" class="btn btn--secondary">${t("All retirements")}</button>
      <button value="next" class="btn btn--primary" autofocus>${last ? t("Continue") : t("Next")}</button>
    </div>
  </form>`;
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "retirement-dialog";
  dialog.setAttribute("aria-live", "polite");
  document.body.append(dialog);
  return dialog;
}

/**
 * Ouvre la file d'adieux de l'intersaison si elle n'a pas encore été vue. À appeler après chaque rendu de l'accueil.
 * Marque l'intersaison comme vue dès l'ouverture (sauvegardée avec la carrière au prochain enregistrement).
 */
export function showRetirements() {
  if (dialog?.open) return;
  const pending = pendingFarewells();
  if (!pending) return;
  const other = /** @type {HTMLDialogElement | null} */ (document.querySelector("dialog[open]"));
  if (other && other !== dialog) {
    // La file des événements de club se ferme puis se rouvre à chaque carte : on revérifie juste après la fermeture.
    other.addEventListener("close", () => setTimeout(showRetirements, 0), { once: true });
    return;
  }
  state.career.retirementsSeen = pending.season;
  if (pending.list.length) openQueue(pending.list);
}

/** File de cartes d'adieu ; « Toutes les retraites » ferme la file et ouvre le récap. */
function openQueue(/** @type {Retiree[]} */ list) {
  const d = ensureDialog();
  let i = 0;
  const showCard = () => {
    d.innerHTML = spotlightHTML() + cardHTML(list[i], i, list.length);
    d.dataset.legend = String(list[i].legend);
  };
  d.onclose = () => {
    if (d.returnValue === "board") return openRetirementBoard();
    if (d.returnValue === "next" && ++i < list.length) {
      showCard();
      d.returnValue = "";
      d.showModal();
    }
  };
  showCard();
  d.returnValue = "";
  d.showModal();
}
