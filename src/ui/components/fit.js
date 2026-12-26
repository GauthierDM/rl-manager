// @ts-check
// Écran d'ordinateur : tout tient dans la fenêtre, sans défilement (Gauthier 25/12/2026, 1920 × 1080).
// La taille du texte suit la fenêtre (styles/fit.css) : un écran fait toujours 96 × 46,25 rem. Sur téléphone, tablette,
// petite fenêtre ou texte agrandi, les pages gardent leur disposition qui défile.
import { getPrefs } from "../../shared/prefs.js";

const query = typeof matchMedia === "function" ? matchMedia("(min-width: 77.5rem) and (min-height: 37.5rem) and (min-aspect-ratio: 4/3)") : null;

/** Vrai si l'écran d'ordinateur sans défilement est actif. */
export const isPc = () => Boolean(query?.matches) && getPrefs().text <= 100;

const phoneQuery = typeof matchMedia === "function" ? matchMedia("(max-width: 43.75rem)") : null;
/** Vrai sur un téléphone : mêmes écrans que l'ordinateur, empilés (styles/phone.css). */
export const isPhone = () => Boolean(phoneQuery?.matches);
/** Écrans en onglets et fenêtres : ordinateur et téléphone. Tablette, petite fenêtre et texte agrandi gardent les longues pages. */
export const isTabbed = () => isPc() || isPhone();

/** Écran affiché (onglet, « flow », « live », « viewer ») : lu par fit.css. */
export const markScreen = (/** @type {string} */ name) => void (document.documentElement.dataset.screen = name);

/** Pose la classe .pc ou .phone, et prévient quand on passe d'une disposition à l'autre. */
export function initFit(/** @type {() => void} */ onChange) {
  const root = document.documentElement;
  const mode = () => (isPc() ? "pc" : isPhone() ? "phone" : "");
  const mark = (/** @type {string} */ m) => ["pc", "phone"].forEach((c) => root.classList.toggle(c, c === m));
  let was = mode();
  mark(was);
  const check = () => {
    const now = mode();
    mark(now);
    if (now !== was) onChange();
    was = now;
  };
  query?.addEventListener("change", check);
  phoneQuery?.addEventListener("change", check);
  addEventListener("prefs", check);
}

// ---------- Fenêtres « pliées » : en ligne quand la page défile, dans une fenêtre sur ordinateur ----------
/** Bouton qui ouvre un <dialog class="fold">. */
export const foldButton = (/** @type {string} */ id, /** @type {string} */ label, cls = "btn--quiet") => `<button type="button" class="btn ${cls} fold-open" data-fold="${id}">${label}</button>`;

if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const id = target.closest?.("[data-fold]")?.getAttribute("data-fold");
    if (id) /** @type {HTMLDialogElement | null} */ (document.getElementById(id))?.showModal();
    // Croix, clic sur le fond, ou bouton qui emmène ailleurs.
    const dialog = /** @type {HTMLDialogElement | null} */ (target.closest?.("dialog.fold[open]"));
    if (dialog && (target === dialog || target.closest("[data-fold-close], [data-goto-tab]"))) dialog.close();
  });
}
