// @ts-check
// Capitaine obligatoire : l'écran s'assombrit sauf le choix du capitaine, dans l'onglet Effectif. Quatre voiles entourent
// la liste, qui reste cliquable. « Plus tard » ferme le projecteur ; le bouton Jouer le rouvrira.
import { t } from "../../shared/i18n/i18n.js";
import { selectTab } from "../components/tabs.js";

/** @type {HTMLElement | null} */
let layer = null;
const MARGIN = 10;

const target = () => /** @type {HTMLElement | undefined} */ ([...document.querySelectorAll('[data-tab-panel="roster"] [data-life="captain"]')]
  .map((el) => el.closest("label, section") ?? el)
  .find((el) => el.getClientRects().length > 0));

export function showCaptainSpotlight() {
  selectTab("roster");
  hideCaptainSpotlight();
  const el = target();
  if (!el) return;
  el.scrollIntoView({ block: "center" });
  layer = document.body.appendChild(Object.assign(document.createElement("div"), { className: "spot" }));
  layer.innerHTML = `${"<i></i>".repeat(4)}<b class="spot-ring"></b>
    <div class="spot-tip" role="dialog" aria-labelledby="spot-title">
      <h3 id="spot-title">${t("Pick your captain")}</h3>
      <p>${t("Your team cannot play without one. Look at the mental stat: a strong captain lifts everyone, above all at the big events.")}</p>
      <button type="button" class="btn btn--quiet">${t("Later")}</button>
    </div>`;
  layer.querySelector("button")?.addEventListener("click", hideCaptainSpotlight);
  addEventListener("resize", place);
  addEventListener("keydown", onKey);
  place();
  /** @type {HTMLElement | null} */ (el.querySelector("select"))?.focus();
}

export function hideCaptainSpotlight() {
  layer?.remove();
  layer = null;
  removeEventListener("resize", place);
  removeEventListener("keydown", onKey);
}

const onKey = (/** @type {KeyboardEvent} */ e) => {
  if (e.key === "Escape") hideCaptainSpotlight();
};

/** Pose les voiles autour de la liste, et la bulle au-dessus (ou en dessous s'il n'y a pas la place). */
function place() {
  const el = target();
  if (!layer || !el) return hideCaptainSpotlight();
  const box = el.getBoundingClientRect();
  const hole = { top: box.top - MARGIN, left: box.left - MARGIN, width: box.width + 2 * MARGIN, height: box.height + 2 * MARGIN };
  const set = (/** @type {Element} */ node, /** @type {number[]} */ [top, left, width, height]) =>
    Object.assign(/** @type {HTMLElement} */ (node).style, { top: `${top}px`, left: `${left}px`, width: `${Math.max(0, width)}px`, height: `${Math.max(0, height)}px` });
  const [above, below, before, after] = layer.querySelectorAll("i");
  set(above, [0, 0, innerWidth, hole.top]);
  set(below, [hole.top + hole.height, 0, innerWidth, innerHeight - hole.top - hole.height]);
  set(before, [hole.top, 0, hole.left, hole.height]);
  set(after, [hole.top, hole.left + hole.width, innerWidth - hole.left - hole.width, hole.height]);
  set(/** @type {Element} */ (layer.querySelector(".spot-ring")), [hole.top, hole.left, hole.width, hole.height]);
  const tip = /** @type {HTMLElement} */ (layer.querySelector(".spot-tip"));
  const fitsAbove = hole.top > tip.offsetHeight + 2 * MARGIN;
  tip.style.top = `${fitsAbove ? hole.top - tip.offsetHeight - MARGIN : hole.top + hole.height + MARGIN}px`;
  tip.style.left = `${Math.min(Math.max(MARGIN, hole.left), innerWidth - tip.offsetWidth - MARGIN)}px`;
}
