// @ts-check
// Navigation par onglets de l'écran du club (barre du haut, à côté de "RL Manager"), visible sur tous les écrans du jeu.
// Chaque onglet montre un seul [data-tab-panel] ; l'onglet choisi est gardé dans le navigateur.

/** @typedef {"overview" | "qualification" | "roster" | "academy" | "academyTransfers" | "leaders" | "summary" | "market" | "players" | "rosters"} TabId */

/** @type {readonly TabId[]} Ordre d'affichage. */
export const TAB_IDS = Object.freeze(["overview", "qualification", "roster", "academy", "academyTransfers", "leaders", "summary", "market", "players", "rosters"]);
const DEFAULT_TAB = /** @type {TabId} */ ("overview");
const STORAGE_KEY = "rlManager.tab";

/** @returns {TabId} */
function readStoredTab() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return TAB_IDS.includes(/** @type {TabId} */ (v)) ? /** @type {TabId} */ (v) : DEFAULT_TAB;
  } catch {
    return DEFAULT_TAB; // stockage bloqué : onglet par défaut
  }
}

let current = readStoredTab();
/** @type {HTMLElement | null} */
let nav = null;

/** @type {((id: TabId) => void)[]} Appelés à chaque changement d'onglet (ex. pop-up des transferts). */
const listeners = [];

/** Onglet affiché. */
export const currentTab = () => current;

/**
 * Prévient quand l'utilisateur ouvre un onglet.
 * @param {(id: TabId) => void} fn
 */
export const onTabSelect = (fn) => void listeners.push(fn);

/**
 * Affiche un onglet et son panneau.
 * @param {string} id
 */
export function selectTab(id) {
  if (!TAB_IDS.includes(/** @type {TabId} */ (id))) return;
  current = /** @type {TabId} */ (id);
  try {
    localStorage.setItem(STORAGE_KEY, current);
  } catch {
    /* stockage bloqué : l'onglet reste choisi jusqu'au rechargement */
  }
  nav?.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(/** @type {HTMLElement} */ (b).dataset.tab === current)));
  // Onglet choisi visible même si la barre défile (petits écrans, libellés français plus longs).
  nav?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  document.querySelectorAll("[data-tab-panel]").forEach((p) => {
    /** @type {HTMLElement} */ (p).hidden = /** @type {HTMLElement} */ (p).dataset.tabPanel !== current;
  });
  listeners.forEach((fn) => fn(current));
}

/**
 * Pastille sur un onglet (ex. fenêtre de transferts ouverte).
 * @param {TabId} id
 * @param {boolean} on
 */
export function setTabBadge(id, on) {
  nav?.querySelector(`[data-tab="${id}"]`)?.classList.toggle("has-badge", on);
}

/**
 * Branche la barre d'onglets. La barre reste visible sur tous les écrans du jeu (#game) : club,
 * saison en direct et visionneuse. Hors de l'écran du club, aucun onglet n'est surligné et un clic
 * ramène d'abord au club (onLeave), puis ouvre l'onglet choisi.
 * @param {HTMLElement} navEl
 * @param {HTMLElement} homeEl
 * @param {{ onLeave?: () => void }} [opts]
 */
export function initTabs(navEl, homeEl, { onLeave } = {}) {
  nav = navEl;
  nav.addEventListener("click", (e) => {
    const id = /** @type {HTMLElement} */ (e.target).closest?.("[data-tab]")?.getAttribute("data-tab");
    if (!id) return;
    if (homeEl.style.display === "none") onLeave?.();
    selectTab(id);
  });
  // Liens internes vers un onglet (ex. bouton "Open the transfer window" de l'accueil).
  homeEl.addEventListener("click", (e) => {
    const id = /** @type {HTMLElement} */ (e.target).closest?.("[data-goto-tab]")?.getAttribute("data-goto-tab");
    if (id) selectTab(id);
  });
  const sync = () => {
    const game = document.getElementById("game");
    navEl.hidden = game?.style.display === "none";
    navEl.classList.toggle("is-away", homeEl.style.display === "none");
  };
  const observer = new MutationObserver(sync);
  observer.observe(homeEl, { attributes: true, attributeFilter: ["style"] });
  if (document.getElementById("game")) observer.observe(/** @type {HTMLElement} */ (document.getElementById("game")), { attributes: true, attributeFilter: ["style"] });
  sync();
  selectTab(current);
}
