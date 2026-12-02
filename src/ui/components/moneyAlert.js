// Petite pop-up rouge quand l'utilisateur n'a pas l'argent d'un recrutement (buyout) ou d'un salaire.
// Affichage seulement : le calcul du manque est fait par ui/marketView.js, la règle reste dans sim/transfers.js.
import { formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";

/** @type {HTMLDialogElement | null} */
let dialog = null;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "money-alert";
  dialog.setAttribute("role", "alertdialog");
  // Clic sur le fond : ferme.
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  document.body.append(dialog);
  return dialog;
}

/**
 * @param {{ type: "money" | "salary", missing: number, need: number, budget: number, buyout?: number, salary?: number }} info
 *   money : le buyout (indemnité + salaire restant) dépasse le budget ;
 *   salary : après le buyout, le budget ne couvre pas une saison du salaire.
 */
export function showMoneyAlert(info) {
  const d = ensureDialog();
  const m = formatMoney;
  const title = info.type === "money"
    ? t("Missing money: {missing} short", { missing: m(info.missing) })
    : t("Not enough salary room: {missing} short", { missing: m(info.missing) });
  const body = info.type === "money"
    ? t("This deal costs {need} (fee and salary left on his contract) and your budget is {budget}.", { need: m(info.need), budget: m(info.budget) })
    : info.buyout
      ? t("After the buyout ({buyout}), your budget ({budget}) no longer covers one season of salary ({salary}).", { buyout: m(info.buyout), budget: m(info.budget), salary: m(info.salary ?? 0) })
      : t("Your budget ({budget}) does not cover one season of salary ({salary}).", { budget: m(info.budget), salary: m(info.salary ?? 0) });
  d.innerHTML = `<form method="dialog">
    <h2>${title}</h2>
    <p>${body}</p>
    <p class="money-alert-hint">${t("Sell or release a player, lower your offer, or wait for next season's revenue.")}</p>
    <div class="money-alert-actions"><button value="ok" class="btn btn--secondary" autofocus>${t("OK")}</button></div>
  </form>`;
  if (!d.open) d.showModal();
}
