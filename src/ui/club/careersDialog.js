// « Mes carrières » : carrières rangées, copies automatiques, fichier de sauvegarde, nouvelle carrière et compte.
// Stockage : infra/persistence/saveSlots.js et saveFile.js ; les actions sont branchées par main.js.
import { esc } from "../../shared/format.js";
import { t, tr, getLang } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { seasonYear } from "../../domain/history/honours.js";

let dialog = null;
let actions = null;
let notice = "";

const button = (act, label, { id = "", cls = "btn--secondary" } = {}) => `<button type="button" class="btn ${cls}" data-career="${act}" data-id="${esc(id)}">${label}</button>`;
const when = (at) => new Date(at).toLocaleString(getLang(), { dateStyle: "medium", timeStyle: "short" });

function rowHTML(x) {
  const auto = x.kind === "auto";
  return `<li class="office-row"><div><b>${esc(x.team)}</b> <span class="dim">${seasonYear(x.season)}${x.manager ? ` · ${esc(x.manager)}` : ""}</span><small>${auto ? `${t("Automatic copy")} · ` : ""}${esc(when(x.at))}</small></div>
    <span class="actions">${button("open", t(auto ? "Go back to it" : "Play"), { id: x.slot })}${button("remove", t("Delete"), { id: x.slot, cls: "btn--quiet" })}</span></li>`;
}

async function draw() {
  let list = [];
  let failed = false;
  try {
    list = await actions.list();
  } catch (e) {
    console.error("Carrières illisibles", e);
    failed = true;
  }
  const { career } = state;
  const team = career ? teamById(career.userTeamId) : null;
  // La carrière en cours a aussi sa place rangée : inutile de la montrer deux fois.
  const others = list.filter((x) => x.kind === "career" && x.slot !== `career:${career?.slotId}`);
  const autos = list.filter((x) => x.kind === "auto");
  dialog.innerHTML = `<header class="ps-head"><h2>${t("My careers")}</h2><button type="button" class="btn btn--quiet ts-close" data-career="close" aria-label="${t("Close")}">✕</button></header>
    ${notice ? `<p class="summary-why" role="status">${esc(notice)}</p>` : ""}
    ${career ? `<section class="office-card"><h3>${t("Current career")}</h3><p><b>${esc(team?.name ?? "")}</b> · ${seasonYear(career.season)}</p>
      <div class="actions">${button("export", t("Download the save"))}${button("new", t("New career"), { cls: "btn--primary" })}</div>
      <p class="hint">${t("Starting or opening another career puts this one away: you can come back to it.")}</p></section>` : ""}
    <section class="office-card"><h3>${t("Saved careers")}</h3>${failed ? `<p class="flow-alert">${t("Your saved careers cannot be read right now. Check your connection.")}</p>` : others.length ? `<ul class="office-list">${others.map(rowHTML).join("")}</ul>` : `<p class="hint">${t("No other career.")}</p>`}
      <label class="file-pick btn btn--secondary">${t("Open a save file")}<input type="file" accept=".json,application/json" data-career-file></label></section>
    ${autos.length ? `<details class="office-card"><summary>${t("Automatic copies at the end of each season ({n})", { n: autos.length })}</summary><ul class="office-list">${autos.map(rowHTML).join("")}</ul></details>` : ""}
    <p class="hint">${t(actions.where() === "browser" ? "Saved careers stay in this browser for now. Your current career is online." : "Saved careers are online, on your account.")}</p>
    <details class="office-card"><summary>${t("My account")}</summary><p>${t("Deleting your account erases your careers for good.")}</p>${button("deleteAccount", t("Delete my account"), { cls: "btn--danger" })}</details>`;
}

/** Demande une confirmation, avec une case à cocher avant de pouvoir continuer. */
export function confirmStrong({ title, text, check, action }) {
  const d = document.body.appendChild(document.createElement("dialog"));
  d.className = "release-dialog";
  d.innerHTML = `<form method="dialog"><h2>${title}</h2><p>${text}</p><label class="deal-check"><input type="checkbox" data-sure> ${check}</label>
    <div class="release-actions"><button value="" class="btn btn--secondary">${t("Cancel")}</button><button value="yes" class="btn btn--danger" disabled>${action}</button></div></form>`;
  d.querySelector("[data-sure]").onchange = (e) => (d.querySelector('[value="yes"]').disabled = !e.target.checked);
  return new Promise((resolve) => {
    d.onclose = () => {
      d.remove();
      resolve(d.returnValue === "yes");
    };
    d.showModal();
  });
}

/**
 * @param {{ list: () => Promise<any[]>, where: () => string, open: (slot: string) => Promise<void>, remove: (slot: string) => Promise<void>,
 *   exportFile: () => Promise<void>, importFile: (text: string) => Promise<void>, startNew: () => Promise<void>, deleteAccount: () => Promise<void> }} handlers
 *   Chaque action lève une erreur au message affichable ; open, importFile et startNew ferment la fenêtre.
 */
export function initCareers(handlers) {
  actions = handlers;
}

export async function openCareers() {
  if (!dialog) {
    dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.className = "team-dialog careers-dialog";
    const run = async (fn, close = false) => {
      notice = "";
      try {
        await fn();
        if (close) return dialog.close();
      } catch (e) {
        console.error(e);
        notice = tr(e.message);
      }
      await draw();
    };
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) return dialog.close();
      const btn = e.target.closest("[data-career]");
      if (!btn) return;
      const { career: act, id } = btn.dataset;
      if (act === "close") return dialog.close();
      if (act === "open") return run(() => actions.open(id), true);
      if (act === "export") return run(actions.exportFile);
      if (act === "new") return run(actions.startNew, true);
      if (act === "remove") {
        return run(async () => {
          if (await confirmStrong({ title: t("Delete this save?"), text: t("This cannot be undone."), check: t("I understand it will be lost."), action: t("Delete") })) await actions.remove(id);
        });
      }
      if (act === "deleteAccount") {
        return run(async () => {
          const ok = await confirmStrong({ title: t("Delete my account"), text: t("Your account and all your online careers are erased. Download your save first if you want to keep it."), check: t("I understand everything will be lost."), action: t("Delete my account") });
          if (ok) await actions.deleteAccount();
        });
      }
    });
    dialog.addEventListener("change", async (e) => {
      const file = e.target.matches("[data-career-file]") && e.target.files[0];
      if (file) run(async () => actions.importFile(await file.text()), true);
    });
  }
  notice = "";
  dialog.innerHTML = `<p class="hint">${t("Loading…")}</p>`;
  dialog.showModal();
  await draw();
}
