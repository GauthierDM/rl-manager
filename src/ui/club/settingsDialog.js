// Réglages : affichage (shared/prefs.js) et règles de la carrière (career.settings).
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
import { getPrefs, setPref } from "../../shared/prefs.js";
import { DIFFICULTY } from "../../domain/rules/careerRules.js";
import { MATCH_LAYOUTS } from "../season/matchup.js";
import { playSound } from "../components/sound.js";

let dialog = null;
const select = (key, options, value) => `<select data-pref="${key}">${options.map(([v, l]) => `<option value="${v}"${String(v) === String(value) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;

export function openSettings(onCareerChange) {
  dialog ??= document.body.appendChild(document.createElement("dialog"));
  const d = dialog;
  d.className = "release-dialog settings-dialog";
  const p = getPrefs();
  const s = state.career?.settings ?? {};
  d.innerHTML = `<form method="dialog"><h2>${t("Settings")}</h2><div class="settings-grid">
      <label>${t("Sound volume")} <input type="range" min="0" max="100" step="5" value="${p.volume}" data-pref="volume"></label>
      <label>${t("Match speed at kickoff")} ${select("speed", [[1, "x1"], [2, "x2"], [4, "x4"], [8, "x8"]], p.speed)}</label>
      <label>${t("Animations")} ${select("motion", [["auto", t("As on my device")], ["full", t("All")], ["reduced", t("Reduced")]], p.motion)}</label>
      <label>${t("Text size")} ${select("text", [[90, "90 %"], [100, "100 %"], [115, "115 %"], [130, "130 %"]], p.text)}</label>
      <label>${t("Team colours in matches")} ${select("palette", [["default", t("Blue and orange")], ["colorblind", t("Colour-blind friendly")]], p.palette)}</label>
      <label>${t("Match screen (computer)")} ${select("matchLayout", Object.entries(MATCH_LAYOUTS).map(([k, l]) => [k, `${k}. ${t(l)}`]), p.matchLayout)}</label>
    </div>
    ${state.career ? `<h3>${t("This career")}</h3><p>${t("Difficulty: {level}. Chosen at the start.", { level: t((DIFFICULTY[s.difficulty] ?? DIFFICULTY.normal).label) })}</p>
      <label class="deal-check"><input type="checkbox" data-setting="sacking"${s.sacking === false ? "" : " checked"}> ${t("The board can dismiss me")}</label>` : ""}
    <h3>${t("Keyboard shortcuts")}</h3><p class="hint">${t("Ctrl + K or /: search. 1 to 5: menus. ?: settings. During a match: space to pause, S to change the speed.")}</p>
    <div class="release-actions"><button class="btn btn--primary">${t("Close")}</button></div></form>`;
  d.onchange = (e) => {
    const { pref, setting } = e.target.dataset;
    if (pref) {
      setPref(pref, ["volume", "speed", "text", "matchLayout"].includes(pref) ? Number(e.target.value) : e.target.value);
      if (pref === "volume") playSound("save");
    }
    if (setting) onCareerChange({ [setting]: e.target.checked });
  };
  if (!d.open) d.showModal();
}
