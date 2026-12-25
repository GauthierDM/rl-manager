// @ts-check
// Pop-up « Pas d'accord » (Gauthier 03/12/2026 : « quand une négociation de contrat échoue, afficher la raison dans une pop-up »).
// Pendant négatif de « Accord trouvé ! » (ui/market/dealModal.js), même carte en rouge, sans tampon animé :
// le joueur, ce que vous avez offert, ce qu'il demande, et pourquoi ça n'a pas marché.
// Données : career.talksFailures (domain/market/deals.js), remplie par proposeContract et renewContract (app/career.js).
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
import { CONTRACT_TALKS } from "../../domain/rules/playerRules.js";
import { amateurGoalText } from "../../domain/clubs/amateurTalks.js";
import { pendingTalksFailures, clearTalksFailures } from "../../domain/market/deals.js";
import { playerNameHTML } from "../components/flag.js";
import { faceHTML } from "../components/face.js";

/** @typedef {import("../../domain/market/deals.js").TalksFailure} TalksFailure */

/** @type {HTMLDialogElement | null} */
let dialog = null;

const pct = (/** @type {number} */ x) => Math.round(100 * x);

/** Pourquoi la négociation n'a pas abouti, et quoi faire (exporté pour les tests). */
export function reasonText(/** @type {TalksFailure} */ f) {
  // Équipe amateur : il exigeait un objectif bien plus ambitieux que celui promis.
  if (f.promise) return t("Your promise was far from the objective he demanded: he ended the talks for this transfer window.");
  const vars = { offer: formatMoney(f.offer), demand: formatMoney(f.demand), walk: pct(CONTRACT_TALKS.walkAwayBelow), counter: pct(CONTRACT_TALKS.counterFrom) };
  switch (f.status) {
    case "countered":
      return t("He asks for {demand} per season and you offered {offer}. Offer at least {demand} to sign him.", vars);
    case "tooLow":
      return t("Your offer ({offer}) is far from what he expects ({demand}): under {counter} % of his demand he does not even answer with a price. Raise it, or change the length, the position or the bench clause.", vars);
    case "refusesBench":
      return f.kind === "renewal"
        ? t("He is one of your 3 best players: he refuses the bench clause. Offer a contract without it.")
        : t("He would be a starter in your team: he refuses the bench clause. Offer a contract without it.");
    case "walkedAway":
      if (f.kind === "renewal" && !f.demand) return t("You refused his transfer request: he does not want to stay and leaves as a free agent.");
      return f.kind === "renewal"
        ? t("Your offer ({offer}) was under {walk} % of what he expected ({demand}): he felt undervalued and left as a free agent.", vars)
        : t("Your offer ({offer}) was under {walk} % of what he expected ({demand}): he ended the talks for this transfer window.", vars);
    default:
      return tr(f.message);
  }
}

/** Une carte (exportée pour les tests). */
export function cardHTML(/** @type {TalksFailure} */ f, /** @type {number} */ index, /** @type {number} */ count) {
  const last = index === count - 1;
  const over = f.status === "walkedAway";
  const p = { id: f.playerId, name: f.name, nationality: f.nationality, region: f.region };
  const goal = (/** @type {string} */ g) => t(amateurGoalText(g));
  const figures = f.promise ? `<dl class="dl-terms" aria-label="${esc(t("Conditions"))}">
      <div class="dl-term"><dt>${esc(t("Your promise"))}</dt><dd>${esc(goal(f.promise.offered))}</dd></div>
      <div class="dl-term is-gold"><dt>${esc(t("His demand"))}</dt><dd>${esc(goal(f.promise.demand))}</dd></div>
    </dl>` : f.status === "error" || f.status === "refusesBench" ? "" : `<dl class="dl-terms" aria-label="${esc(t("Contract"))}">
      <div class="dl-term"><dt>${esc(t("Your offer"))}</dt><dd>${esc(t("{cost} per season", { cost: formatMoney(f.offer) }))}</dd></div>
      ${f.demand ? `<div class="dl-term is-gold"><dt>${esc(t("His demand"))}</dt><dd>${esc(t("{cost} per season", { cost: formatMoney(f.demand) }))}</dd></div>` : ""}
    </dl>`;
  return `<form method="dialog" class="dl-card talks-card">
    <p class="event-tag dl-tag"><span>${esc(t(over ? "Talks over" : "No agreement"))}</span>${count > 1 ? `<span class="event-count">${index + 1} / ${count}</span>` : ""}</p>
    <p class="event-kicker">${esc(t(f.kind === "renewal" ? "Contract extension" : "Transfer window"))}</p>
    <h2 class="talks-title">${esc(t(over ? "Talks failed" : "No deal yet"))}</h2>
    <div class="face-center">${faceHTML(p, "m")}</div>
    <p class="dl-name">${playerNameHTML(p, { link: false })}</p>
    ${figures}
    <p class="event-text">${esc(reasonText(f))}</p>
    <div class="event-actions">
      <button value="next" class="btn btn--primary" autofocus>${last ? t("Continue") : t("Next")}</button>
    </div>
  </form>`;
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "deal-dialog talks-dialog";
  dialog.setAttribute("aria-live", "polite");
  document.body.append(dialog);
  return dialog;
}

/** Ouvre la file des négociations ratées pas encore vues. À appeler après chaque rendu. */
export function showTalksFailures() {
  if (dialog?.open || !state.career) return;
  const list = [...pendingTalksFailures(state.career)];
  if (!list.length) return;
  const other = /** @type {HTMLDialogElement | null} */ (document.querySelector("dialog[open]"));
  if (other && other !== dialog) {
    other.addEventListener("close", () => setTimeout(showTalksFailures, 0), { once: true });
    return;
  }
  clearTalksFailures(state.career);
  const d = ensureDialog();
  let i = 0;
  const showCard = () => (d.innerHTML = cardHTML(list[i], i, list.length));
  d.onclose = () => {
    if (d.returnValue === "next" && ++i < list.length) {
      showCard();
      d.returnValue = "";
      d.showModal();
    }
  };
  showCard();
  d.returnValue = "";
  d.showModal();
}
