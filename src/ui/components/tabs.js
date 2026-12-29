// @ts-check
// Navigation de l'écran du club, visible sur tous les écrans du jeu : 5 groupes (barre du haut, fixée en bas sur mobile),
// puis les onglets du groupe ouvert juste en dessous. Chaque onglet montre un seul [data-tab-panel] ; l'onglet choisi est
// gardé dans le navigateur, et chaque groupe rouvre son dernier onglet.

import { isPc, markScreen } from "./fit.js";

/** @typedef {"overview" | "office" | "roster" | "academy" | "market" | "qualification" | "league" | "players" | "rosters" | "records" | "inbox"} TabId */
/** @typedef {"club" | "squad" | "transfers" | "competitions" | "world"} GroupId */

/** @type {Record<GroupId, TabId[]>} Onglets de chaque groupe, dans l'ordre d'affichage. */
export const TAB_GROUPS = {
  club: ["overview", "inbox", "office", "records"],
  squad: ["roster", "academy"],
  transfers: ["market"],
  competitions: ["qualification", "league"],
  world: ["players", "rosters"],
};
export const TAB_IDS = /** @type {readonly TabId[]} */ (Object.freeze(Object.values(TAB_GROUPS).flat()));
const DEFAULT_TAB = /** @type {TabId} */ ("overview");
const STORAGE_KEY = "rlManager.tab";
const groupOf = (/** @type {TabId} */ id) => /** @type {GroupId} */ (Object.keys(TAB_GROUPS).find((g) => TAB_GROUPS[/** @type {GroupId} */ (g)].includes(id)));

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
/** @type {Partial<Record<GroupId, TabId>>} Dernier onglet ouvert de chaque groupe. */
const lastOf = {};
/** @type {HTMLElement | null} */
let nav = null;
/** @type {HTMLElement | null} */
let subNav = null;

/** @type {((id: TabId) => void)[]} Appelés à chaque changement d'onglet (ex. pop-up des transferts). */
const listeners = [];

/** Vrai dans une carrière : l'écran du jeu est affiché, pas la connexion ni le choix du club. */
const inGame = () => document.getElementById("game")?.style.display !== "none";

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
  const group = groupOf(current);
  lastOf[group] = current;
  try {
    localStorage.setItem(STORAGE_KEY, current);
  } catch {
    /* stockage bloqué : l'onglet reste choisi jusqu'au rechargement */
  }
  nav?.querySelectorAll("[data-group]").forEach((b) => {
    if (/** @type {HTMLElement} */ (b).dataset.group === group) b.setAttribute("aria-current", "true");
    else b.removeAttribute("aria-current");
  });
  subNav?.querySelectorAll("[data-tab]").forEach((b) => {
    const el = /** @type {HTMLElement} */ (b);
    el.hidden = !TAB_GROUPS[group].includes(/** @type {TabId} */ (el.dataset.tab));
    el.setAttribute("aria-selected", String(el.dataset.tab === current));
  });
  // Onglet choisi visible même si la barre défile (petits écrans, libellés français plus longs).
  subNav?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  document.querySelectorAll("[data-tab-panel]").forEach((p) => {
    /** @type {HTMLElement} */ (p).hidden = /** @type {HTMLElement} */ (p).dataset.tabPanel !== current;
  });
  placeSubNav();
  if (inGame()) markScreen(current);
  listeners.forEach((fn) => fn(current));
}

/** Ordinateur : les onglets du groupe ouvert prennent la place de son bouton dans la barre du haut. Ailleurs : une barre à part. */
export function placeSubNav() {
  if (!nav || !subNav) return;
  const button = isPc() ? nav.querySelector('[aria-current="true"]') : null;
  if (button) button.after(subNav);
  else nav.closest("header")?.after(subNav);
}

/** Nom d'un onglet qui change selon l'équipe (le Bureau d'une équipe sans org est son passage pro). */
export function setTabLabel(/** @type {TabId} */ id, /** @type {string} */ label) {
  const tab = subNav?.querySelector(`[data-tab="${id}"]`);
  if (tab) tab.textContent = label;
}

/**
 * Pastille sur un onglet et sur son groupe (ex. fenêtre de transferts ouverte).
 * @param {TabId} id
 * @param {boolean} on
 */
export function setTabBadge(id, on) {
  subNav?.querySelector(`[data-tab="${id}"]`)?.classList.toggle("has-badge", on);
  const group = groupOf(id);
  const any = TAB_GROUPS[group].some((tab) => subNav?.querySelector(`[data-tab="${tab}"]`)?.classList.contains("has-badge"));
  nav?.querySelector(`[data-group="${group}"]`)?.classList.toggle("has-badge", any);
}

/**
 * Branche les deux barres. Elles restent visibles sur tous les écrans du jeu (#game) : club, saison en direct et
 * visionneuse. Hors de l'écran du club, rien n'est surligné et un clic ramène d'abord au club (onLeave).
 * @param {HTMLElement} navEl groupes
 * @param {HTMLElement} subEl onglets du groupe
 * @param {HTMLElement} homeEl
 * @param {{ onLeave?: () => void }} [opts]
 */
export function initTabs(navEl, subEl, homeEl, { onLeave } = {}) {
  nav = navEl;
  subNav = subEl;
  const open = (/** @type {string | null | undefined} */ id) => {
    if (!id) return;
    if (homeEl.style.display === "none") onLeave?.();
    selectTab(id);
  };
  nav.addEventListener("click", (e) => {
    const group = /** @type {GroupId | undefined} */ (/** @type {HTMLElement} */ (e.target).closest?.("[data-group]")?.getAttribute("data-group"));
    if (group) open(lastOf[group] ?? TAB_GROUPS[group][0]);
  });
  subNav.addEventListener("click", (e) => open(/** @type {HTMLElement} */ (e.target).closest?.("[data-tab]")?.getAttribute("data-tab")));
  // Liens internes vers un onglet (ex. bouton "Open the transfer window" de l'accueil).
  homeEl.addEventListener("click", (e) => {
    const id = /** @type {HTMLElement} */ (e.target).closest?.("[data-goto-tab]")?.getAttribute("data-goto-tab");
    if (id) selectTab(id);
  });
  const sync = () => {
    const game = document.getElementById("game");
    const away = homeEl.style.display === "none";
    navEl.hidden = game?.style.display === "none";
    subEl.hidden = navEl.hidden || away;
    navEl.classList.toggle("is-away", away);
    const bar = navEl.closest(".topbar");
    bar?.classList.toggle("in-game", !navEl.hidden);
    bar?.classList.toggle("is-away", away);
    if (!inGame()) markScreen("setup"); // connexion, nouvelle carrière : ces pages ne sont pas des onglets
    else if (!away) markScreen(current);
    else if (document.getElementById("season-flow")?.style.display === "none") markScreen("viewer");
  };
  const observer = new MutationObserver(sync);
  observer.observe(homeEl, { attributes: true, attributeFilter: ["style"] });
  if (document.getElementById("game")) observer.observe(/** @type {HTMLElement} */ (document.getElementById("game")), { attributes: true, attributeFilter: ["style"] });
  sync();
  selectTab(current);
}
