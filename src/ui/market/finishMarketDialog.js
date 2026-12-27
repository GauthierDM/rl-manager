// Pop-up affichée quand l'utilisateur veut jouer le match suivant sans avoir validé la fin de son mercato.
// Valider déclenche la phase 3 (les IA réagissent) ; l'utilisateur revient alors sur sa page pour voir leurs mouvements.
// Mêmes styles que la modale de libération (release-dialog).
import { t } from "../../shared/i18n/i18n.js";

/** @type {HTMLDialogElement | null} */
let dialog = null;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "release-dialog finish-market-dialog";
  // Clic sur le fond : comme « Not yet ».
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close("cancel");
  });
  document.body.append(dialog);
  return dialog;
}

/**
 * Demande à l'utilisateur de clore son mercato avant le match suivant.
 * @returns {Promise<boolean>} vrai s'il valide la fin de son mercato
 */
export function confirmFinishMarket() {
  const d = ensureDialog();
  d.innerHTML = `<form method="dialog" class="release-form">
    <h2>${t("Finish your transfer window first")}</h2>
    <p>${t("Your transfer window is still open. Finish it before the next matches: the AI teams that lost a player then react, and you see their moves before you play.")}</p>
    <div class="release-actions">
      <button value="cancel" class="btn btn--secondary">${t("Not yet")}</button>
      <button value="confirm" class="btn btn--primary" autofocus>${t("Finish my transfer window")}</button>
    </div>
  </form>`;
  return new Promise((resolve) => {
    d.onclose = () => resolve(d.returnValue === "confirm");
    d.returnValue = "";
    d.showModal();
  });
}
