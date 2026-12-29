// @ts-check
// Bulle d'information au survol, au clavier ou au toucher (Gauthier, 28/12/2026). Elle s'ouvre par-dessus tout (popover) :
// une carte qui cache ce qui dépasse ne la coupe pas.

let seq = 0;
/**
 * Élément qui ouvre une bulle. className : sa place dans la grille où il est posé.
 * @param {string} html      contenu visible
 * @param {string} tip       contenu de la bulle ; vide : pas de bulle
 * @param {string} [className]
 */
export function tipHTML(html, tip, className = "") {
  if (!tip) return `<span class="${className}">${html}</span>`;
  const id = `tip-${++seq}`;
  return `<span class="${className} has-tip" tabindex="0" aria-describedby="${id}">${html}<span id="${id}" class="tip" role="tooltip" popover="manual">${tip}</span></span>`;
}

const GAP = 8;
/** @type {HTMLElement | null} */
let shown = null;

const close = () => {
  if (shown?.isConnected) shown.hidePopover();
  shown = null;
};

/** Ouvre la bulle au-dessus de son élément, ou en dessous s'il n'y a pas la place. */
function open(/** @type {HTMLElement} */ host) {
  const tip = /** @type {HTMLElement | null} */ (host.querySelector(":scope > .tip"));
  if (!tip || tip === shown) return;
  close();
  tip.showPopover();
  shown = tip;
  const at = host.getBoundingClientRect(), size = tip.getBoundingClientRect();
  const left = at.left + at.width / 2 - size.width / 2, above = at.top - size.height - GAP;
  tip.style.left = `${Math.max(GAP, Math.min(innerWidth - size.width - GAP, left))}px`;
  tip.style.top = `${above >= GAP ? above : Math.min(innerHeight - size.height - GAP, at.bottom + GAP)}px`;
}

if (typeof document !== "undefined") {
  const hostOf = (/** @type {Event} */ e) => /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest?.(".has-tip") ?? null);
  for (const type of ["pointerover", "focusin"]) {
    document.addEventListener(type, (e) => {
      const host = hostOf(e);
      if (host) open(host);
      else close();
    });
  }
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
  document.addEventListener("scroll", close, { capture: true, passive: true });
}
