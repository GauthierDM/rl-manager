// @ts-check
// Petits onglets à l'intérieur d'un écran : un seul bloc visible, le choix est gardé d'un rendu à l'autre.
/** @type {Record<string, string>} */
const chosen = {};

/** Force l'onglet affiché au prochain rendu. */
export const pickTab = (/** @type {string} */ group, /** @type {string} */ key) => void (chosen[group] = key);

/**
 * @param {string} group
 * @param {{ key: string, label: string, html: string, count?: number }[]} items onglets sans contenu ignorés
 */
export function miniTabsHTML(group, items) {
  const list = items.filter((x) => x.html);
  if (!list.length) return "";
  const now = list.some((x) => x.key === chosen[group]) ? chosen[group] : list[0].key;
  return `<div class="mini" data-mini="${group}"><div class="mini-tabs" role="tablist">${list.map((x) => `<button type="button" role="tab" data-mini-tab="${x.key}" aria-selected="${x.key === now}">${x.label}${x.count ? `<span class="count">${x.count}</span>` : ""}</button>`).join("")}</div>
    ${list.map((x) => `<div class="mini-panel" role="tabpanel" data-mini-panel="${x.key}"${x.key === now ? "" : " hidden"}>${x.html}</div>`).join("")}</div>`;
}

if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    const tab = /** @type {HTMLElement} */ (e.target).closest?.("[data-mini-tab]");
    const root = tab?.closest("[data-mini]");
    if (!tab || !root) return;
    const key = tab.getAttribute("data-mini-tab") ?? "";
    chosen[root.getAttribute("data-mini") ?? ""] = key;
    for (const b of root.querySelectorAll("[data-mini-tab]")) b.setAttribute("aria-selected", String(b === tab));
    for (const p of root.querySelectorAll("[data-mini-panel]")) /** @type {HTMLElement} */ (p).hidden = p.getAttribute("data-mini-panel") !== key;
  });
}
