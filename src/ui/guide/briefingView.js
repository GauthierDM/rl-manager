// @ts-check
// Briefing d'avant-saison : un chapitre à la fois, passable. S'ouvre au premier lancement d'une carrière, puis par le bouton « ? ».
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { briefingChapters } from "./briefingContent.js";

/** @typedef {import("./briefingContent.js").Chapter} Chapter */

/** @type {HTMLDialogElement | null} */
let dialog = null;
let current = 0;
let firstTime = false;
let onDone = () => {};

/**
 * Ouvre le briefing. Sans effet s'il est déjà ouvert.
 * @param {{ first?: boolean, onClose?: () => void }} [options] first : premier lancement (« Passer » au lieu de « Fermer »).
 */
export function openBriefing({ first = false, onClose = () => {} } = {}) {
  dialog ??= createDialog();
  if (dialog.open) return;
  current = 0;
  firstTime = first;
  onDone = onClose;
  draw();
  dialog.showModal();
}

function createDialog() {
  const el = document.body.appendChild(Object.assign(document.createElement("dialog"), { id: "briefing", className: "briefing" }));
  el.addEventListener("click", (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    if (target.closest("[data-briefing-close]")) return el.close();
    const go = target.closest("[data-briefing]")?.getAttribute("data-briefing");
    if (go == null) return;
    current = Number(go);
    draw();
    // Le contenu est redessiné : le focus reste sur « Suivant » ou sur le chapitre choisi.
    /** @type {HTMLElement | null} */ (el.querySelector(target.closest("nav") ? `nav [data-briefing="${go}"]` : "[data-briefing-next]"))?.focus();
  });
  // « Fermer », « Passer » ou Échap : même suite.
  el.addEventListener("close", () => onDone());
  return el;
}

function draw() {
  if (!dialog) return;
  const chapters = briefingChapters();
  const chapter = chapters[current];
  const last = current === chapters.length - 1;
  const tabs = chapters.map((c, i) => `<button type="button" data-briefing="${i}"${i === current ? ' aria-current="step"' : ""}${i < current ? ' class="is-read"' : ""}>${esc(c.label)}</button>`).join("");
  const next = last
    ? `<button type="button" class="btn btn--primary" data-briefing-next data-briefing-close>${t(firstTime ? "Start my career" : "Close")}</button>`
    : `<button type="button" class="btn btn--primary" data-briefing-next data-briefing="${current + 1}">${t("Next: {chapter}", { chapter: esc(chapters[current + 1].label) })}</button>`;
  dialog.setAttribute("aria-label", t("Pre-season briefing"));
  dialog.innerHTML = `<nav aria-label="${t("Chapters")}">${tabs}</nav>
    <div class="briefing-body">
      <header><h2>${esc(chapter.title)}</h2><p>${esc(chapter.lead)}</p></header>
      <div class="briefing-cards" data-count="${chapter.cards.length}">${chapter.cards.map((c) => cardHTML(c, chapter.ordered)).join("")}</div>
    </div>
    <footer>
      <button type="button" class="btn btn--quiet" data-briefing-close>${t(firstTime ? "Skip the briefing" : "Close")}</button>
      <span class="grow"></span>
      ${current ? `<button type="button" class="btn btn--secondary" data-briefing="${current - 1}">${t("Back")}</button>` : ""}
      ${next}
    </footer>`;
}

function cardHTML(/** @type {Chapter["cards"][number]} */ { title, items }, /** @type {boolean | undefined} */ ordered) {
  const tag = ordered ? "ol" : "ul";
  return `<section><h3>${esc(title)}</h3><${tag}>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</${tag}></section>`;
}
