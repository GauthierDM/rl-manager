// Recherche globale (Ctrl + K ou /) : joueurs, coachs et équipes. Entrée ouvre la fiche. Raccourcis des menus : 1 à 5.
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { openPlayerSheet } from "../players/playerSheet.js";
import { openTeamSheet } from "../club/teamSheet.js";
import { faceHTML } from "./face.js";

const MAX = 12;
let dialog = null;
const plain = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Résultats : ceux qui commencent par la saisie d'abord, puis les plus forts. */
export function search(query) {
  const q = plain(query.trim());
  if (!q) return [];
  const people = [...Object.values(state.players), ...(state.career?.prospects ?? []), ...(state.career?.academy?.players ?? [])]
    .map((p) => ({ kind: "player", person: p, id: p.id, name: p.name, detail: p.role === "coach" ? t("Coach") : `OVR ${Math.round(overall(p))}`, extra: p.teamName || t("Free agent"), rank: overall(p) }));
  const teams = state.teams.map((x) => ({ kind: "team", id: x.id, name: x.name, detail: x.region, extra: t("Team"), rank: 100 + x.rating }));
  return [...teams, ...people].filter((x) => plain(x.name).includes(q))
    .sort((a, b) => Number(plain(b.name).startsWith(q)) - Number(plain(a.name).startsWith(q)) || b.rank - a.rank).slice(0, MAX);
}

function open(btn) {
  if (!btn) return;
  dialog.close();
  if (btn.dataset.kind === "team") openTeamSheet(btn.dataset.id);
  else openPlayerSheet(btn.dataset.id);
}

export function openSearch() {
  if (!state.career || document.querySelector("dialog[open]")) return;
  if (!dialog) {
    dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.className = "search-dialog";
    dialog.addEventListener("input", (e) => {
      const list = search(e.target.value);
      dialog.querySelector("ul").innerHTML = list.map((x) => `<li><button type="button" data-kind="${x.kind}" data-id="${esc(x.id)}">${x.person ? faceHTML(x.person) : ""}<b>${esc(x.name)}</b><small>${esc(x.extra)} · ${esc(x.detail)}</small></button></li>`).join("") || (e.target.value.trim() ? `<li class="hint">${t("Nothing found.")}</li>` : "");
    });
    dialog.addEventListener("click", (e) => (e.target === dialog ? dialog.close() : open(e.target.closest("button[data-kind]"))));
    dialog.addEventListener("keydown", (e) => {
      const buttons = [...dialog.querySelectorAll("button[data-kind]")];
      const i = buttons.indexOf(document.activeElement);
      if (e.key === "Enter" && i < 0) {
        e.preventDefault();
        open(buttons[0]);
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const next = i + (e.key === "ArrowDown" ? 1 : -1);
      (buttons[next] ?? dialog.querySelector("input")).focus();
    });
  }
  dialog.innerHTML = `<label class="visually-hidden" for="global-search">${t("Search a player or a team")}</label><input id="global-search" type="search" placeholder="${t("Search a player or a team")}" autocomplete="off"><ul></ul>`;
  dialog.showModal();
}

/** Raccourcis clavier de tout le jeu, sauf pendant une saisie ou quand une fenêtre est ouverte. */
export function initShortcuts({ onSettings }) {
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      return openSearch();
    }
    if (e.ctrlKey || e.metaKey || e.altKey || !state.career || e.target.closest?.("input, select, textarea, dialog")) return;
    if (e.key === "/") {
      e.preventDefault();
      openSearch();
    } else if (e.key === "?") onSettings();
    else if (/^[1-5]$/.test(e.key)) document.querySelectorAll("#main-nav [data-group]")[Number(e.key) - 1]?.click();
  });
}
