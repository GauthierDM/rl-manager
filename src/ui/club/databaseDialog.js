// Éditeur : renommer une équipe et ses joueurs, changer niveau, potentiel et logo, importer ou exporter toute la base.
// Règles et contrôles : domain/career/customDatabase.js.
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { LOGO_MAX_CHARS, PACK_KIND } from "../../domain/career/customDatabase.js";
import { logoHTML } from "../components/logo.js";
import { optionHTML } from "../components/dropdown.js";

let dialog = null;
let teamId = "";
let notice = "";
let newLogo; // undefined : inchangé ; null : retiré ; texte : nouvelle image
let act = null;

function draw() {
  const team = teamById(teamId) ?? teamById(state.career.userTeamId);
  teamId = team.id;
  const teams = [...state.teams].sort((a, b) => a.region.localeCompare(b.region) || a.name.localeCompare(b.name))
    .map((x) => optionHTML(x.id, x.name, { detail: x.region, selected: x.id === teamId })).join("");
  const players = team.playerIds.map((id) => state.players[id]).filter(Boolean).map((p) => `<tr data-player="${esc(p.id)}">
      <td><input type="text" maxlength="24" value="${esc(p.name)}" data-field="name" aria-label="${t("Player name")}"></td>
      <td><input type="number" min="1" max="99" value="${Math.round(overall(p))}" data-field="ovr" aria-label="OVR"></td>
      <td><input type="number" min="1" max="99" value="${Math.round(p.potential)}" data-field="potential" aria-label="${t("Potential")}"></td></tr>`).join("");
  dialog.innerHTML = `<header class="ps-head"><h2>${t("Editor")}</h2><button type="button" class="btn btn--quiet ts-close" data-db="close" aria-label="${t("Close")}">✕</button></header>
    ${notice ? `<p class="summary-why" role="status">${esc(notice)}</p>` : ""}
    <label class="compare-pick">${t("Team")} <select data-db-team>${teams}</select></label>
    <div class="db-team"><span data-db-logo>${logoHTML(team)}</span><label>${t("Team name")} <input type="text" maxlength="32" value="${esc(team.name)}" data-db-name></label>
      <label class="file-pick btn btn--secondary">${t("Choose a logo")}<input type="file" accept="image/png,image/jpeg,image/webp" data-db-image></label>${team.customLogo ? `<button type="button" class="btn btn--quiet" data-db="noLogo">${t("Remove the logo")}</button>` : ""}</div>
    <div class="scroll"><table class="sheet"><thead><tr><th>${t("Player")}</th><th>OVR</th><th>${t("Pot.")}</th></tr></thead><tbody>${players}</tbody></table></div>
    <div class="actions"><button type="button" class="btn btn--primary" data-db="save">${t("Save changes")}</button></div>
    <h3>${t("Whole database")}</h3><p class="hint">${t("Download every team and player in a file, change it, then open it here. It only applies to this career.")}</p>
    <div class="actions"><button type="button" class="btn btn--secondary" data-db="export">${t("Download the file")}</button><label class="file-pick btn btn--secondary">${t("Open a file")}<input type="file" accept=".json,application/json" data-db-file></label></div>`;
}

/** Image réduite à 256 px : la sauvegarde reste légère. */
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/png");
  return url.length <= LOGO_MAX_CHARS ? url : canvas.toDataURL("image/webp", 0.8);
}

const report = (res) => ("error" in res ? tr(res.error) : t("Changes applied: {teams} team(s), {players} player(s).", res));

/** onApply(pack) : applique, sauvegarde et redessine ; onExport() : télécharge le fichier. */
export function openDatabase({ onApply, onExport }) {
  act = { onApply, onExport };
  if (!dialog) {
    dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.className = "team-dialog database-dialog";
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) return dialog.close();
      const kind = e.target.closest("[data-db]")?.dataset.db;
      if (kind === "close") dialog.close();
      if (kind === "export") act.onExport();
      if (kind === "noLogo" || kind === "save") {
        if (kind === "noLogo") newLogo = null;
        const players = Object.fromEntries([...dialog.querySelectorAll("[data-player]")].map((row) => {
          const read = (f) => row.querySelector(`[data-field="${f}"]`);
          const changed = (f) => read(f).value !== read(f).defaultValue;
          return [row.dataset.player, { ...(changed("name") ? { name: read("name").value } : {}), ...(changed("ovr") ? { ovr: Number(read("ovr").value) } : {}), ...(changed("potential") ? { potential: Number(read("potential").value) } : {}) }];
        }).filter(([, v]) => Object.keys(v).length));
        const team = { name: dialog.querySelector("[data-db-name]").value, ...(newLogo === undefined ? {} : { logo: newLogo }) };
        notice = report(act.onApply({ kind: PACK_KIND, version: 1, teams: { [teamId]: team }, players }));
        newLogo = undefined;
        draw();
      }
    });
    dialog.addEventListener("change", async (e) => {
      const el = e.target;
      notice = "";
      if (el.matches("[data-db-team]")) {
        teamId = el.value;
        newLogo = undefined;
        return draw();
      }
      const file = el.files?.[0];
      if (!file) return;
      try {
        if (el.matches("[data-db-image]")) {
          newLogo = await shrink(file);
          dialog.querySelector("[data-db-logo]").innerHTML = `<img src="${newLogo}" alt="" width="48" height="48">`;
          return;
        }
        notice = report(act.onApply(JSON.parse(await file.text())));
      } catch {
        notice = t("This file cannot be read.");
      }
      draw();
    });
  }
  notice = "";
  newLogo = undefined;
  teamId = state.career.userTeamId;
  draw();
  dialog.showModal();
}
