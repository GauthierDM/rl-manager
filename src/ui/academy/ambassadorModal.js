// @ts-check
// Fenêtre « Envoyer un ambassadeur », ouverte depuis le bloc « Aider une autre équipe ». Règles : domain/regions/ambassador.js.
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { AMBASSADOR, SPARKS } from "../../domain/rules/regionRules.js";
import { ambassadorCountries } from "../../domain/regions/ambassador.js";
import { optionHTML } from "../components/dropdown.js";
import { nationName } from "../components/flag.js";

/** @type {(country: string) => Promise<string | null>} */
let onSend = async () => null;
/** @type {HTMLDialogElement | null} */
let dialog = null;

function html(notice = "", chosen = "") {
  const { career } = state;
  const region = teamById(career.userTeamId)?.region ?? "";
  const options = ambassadorCountries(career, region).map((c) => optionHTML(c.country, nationName(c.country), { detail: c.region, number: c.strength, selected: c.country === chosen })).join("");
  const poor = (career.budgets[career.userTeamId] ?? 0) < AMBASSADOR.cost;
  return `<div class="guide-card">
    <header class="guide-head"><h2>${t("Send an ambassador")}</h2>
      <button type="button" class="btn btn--quiet guide-close" data-close aria-label="${t("Close")}">×</button></header>
    <label>${t("Country")} <select data-ambassador>${options}</select></label>
    <p class="hint">${t("He gets people playing there. For {n} years, the country has a better chance of producing a golden generation. The number is its strength in Rocket League: the smaller the country, the more he changes things.", { n: SPARKS.seasons })}</p>
    ${notice || poor ? `<p class="guide-warn" role="status">${esc(tr(notice || "You do not have enough money to pay for an ambassador."))}</p>` : ""}
    <footer class="guide-actions"><button type="button" class="btn btn--secondary" data-close>${t("Cancel")}</button>
      <button type="button" class="btn btn--primary" data-send${poor ? " disabled" : ""}>${t("Pay {cost}", { cost: formatMoney(AMBASSADOR.cost) })}</button></footer>
  </div>`;
}

/** Branche le paiement (une seule fois, au démarrage) : renvoie le message d'erreur, ou null. */
export function initAmbassadorModal(/** @type {(country: string) => Promise<string | null>} */ send) {
  onSend = send;
}

export function openAmbassadorModal() {
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "guide-dialog";
    document.body.append(dialog);
    dialog.addEventListener("click", async (e) => {
      const el = /** @type {HTMLElement} */ (e.target);
      if (el === dialog || el.closest("[data-close]")) return dialog?.close();
      const send = /** @type {HTMLButtonElement | null} */ (el.closest("[data-send]"));
      if (!dialog || !send || send.disabled) return;
      send.disabled = true;
      const country = /** @type {HTMLSelectElement} */ (dialog.querySelector("[data-ambassador]")).value;
      const error = await onSend(country);
      if (error) dialog.innerHTML = html(error, country);
      else dialog.close();
    });
  }
  dialog.setAttribute("aria-label", t("Send an ambassador"));
  dialog.innerHTML = html();
  dialog.showModal();
}
