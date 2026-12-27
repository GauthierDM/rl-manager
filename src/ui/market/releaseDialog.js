// Modale de confirmation avant de libérer un joueur ou le coach depuis l'onglet Roster.
// Affiche le coût (salaire restant de la saison + indemnité) et l'impact, puis résout true si l'utilisateur confirme.
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { RELEASE } from "../../domain/rules/playerRules.js";

/** @type {HTMLDialogElement | null} */
let dialog = null;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "release-dialog";
  // Clic sur le fond : annule.
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close("cancel");
  });
  document.body.append(dialog);
  return dialog;
}

/**
 * @param {{ name: string, coach: boolean, cost: { salaryDue: number, severance: number, total: number }, budget: number }} info
 * @returns {Promise<boolean>}
 */
export function confirmRelease({ name, coach, cost, budget }) {
  const d = ensureDialog();
  const short = budget < cost.total;
  const money = (k) => (k ? formatMoney(k) : t("free"));
  const impact = coach
    ? t("{name} leaves the club and joins the free coaches. You can hire another coach during this window.", { name: esc(name) })
    : t("{name} leaves the club and joins the free agents: any team, yours included, can sign him again.", { name: esc(name) });
  d.innerHTML = `<form method="dialog" class="release-form">
    <h2>${t(coach ? "Release your coach?" : "Release this player?")}</h2>
    <p>${impact}</p>
    <table class="sheet release-cost">
      <tbody>
        <tr><td>${t("Salary left this season")}</td><td class="num">${money(cost.salaryDue)}</td></tr>
        <tr><td>${t("Severance ({share} % of the following seasons)", { share: Math.round(100 * RELEASE.severanceShare) })}</td><td class="num">${money(cost.severance)}</td></tr>
        <tr class="release-total"><td><b>${t("Total cost")}</b></td><td class="num"><b>${money(cost.total)}</b></td></tr>
        <tr><td>${t("Budget after release")}</td><td class="num">${formatMoney(budget - cost.total)}</td></tr>
      </tbody>
    </table>
    ${short ? `<p class="release-warning">${t("Not enough budget for this release.")}</p>` : ""}
    <div class="release-actions">
      <button value="cancel" class="btn btn--secondary" autofocus>${t("Cancel")}</button>
      <button value="confirm" class="btn btn--danger"${short ? " disabled" : ""}>${t("Release")}</button>
    </div>
  </form>`;
  return new Promise((resolve) => {
    d.onclose = () => resolve(d.returnValue === "confirm");
    d.returnValue = "";
    d.showModal();
  });
}
