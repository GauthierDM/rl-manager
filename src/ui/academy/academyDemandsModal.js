// @ts-check
// Pop-up « Prétentions salariales » (Gauthier 04/12/2026) : à l'ouverture de chaque fenêtre de transferts, le salaire
// que chaque jeune de l'académie demanderait s'il était promu maintenant (finances du club et mentalité, homegrownPay.js).
// Une fois par fenêtre (career.academyDemandsSeen = "<saison>:<fenêtre>") ; attend la fermeture d'une autre pop-up.
// Affichage seulement : la promotion se fait dans l'onglet Académie.
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { PRO_MIN_AGE } from "../../domain/rules/playerRules.js";
import { academyOf } from "../../domain/academy/academy.js";
import { homegrownDemand } from "../../domain/academy/homegrownPay.js";
import { windowIsOpen } from "../../app/career.js";
import { selectTab } from "../components/tabs.js";
import { playerNameHTML } from "../components/flag.js";
import { TRAIT_LABEL, TRAIT_HELP } from "../market/marketView.js";

/** @typedef {import("../../domain/players/players.js").Player} Player */

/** @type {HTMLDialogElement | null} */
let dialog = null;

/** Jeunes promouvables (âge pro) avec leurs prétentions, les plus forts d'abord. */
export function academyDemands() {
  const team = teamById(state.career?.userTeamId);
  const academy = academyOf();
  if (!team || !academy) return [];
  return academy.players
    .filter((/** @type {Player} */ p) => p.age >= PRO_MIN_AGE)
    .map((/** @type {Player} */ p) => ({ p, ...homegrownDemand(p, team) }))
    .sort((a, b) => overall(b.p) - overall(a.p));
}

/** Contenu de la pop-up (exporté pour les tests). */
export function demandsHTML(/** @type {ReturnType<typeof academyDemands>} */ list) {
  const rows = list
    .map(({ p, salary, trait, market }) => `<tr><td><b>${playerNameHTML(p, { link: false })}</b></td><td class="num">${p.age}</td><td class="num">${Math.round(overall(p))}</td><td class="num">${p.potential}</td>
      <td><span title="${esc(t(TRAIT_HELP[trait]))}">${esc(t(TRAIT_LABEL[trait]))}</span></td><td class="num"><b>${esc(formatMoney(salary))}</b></td><td class="num dim">${esc(formatMoney(market))}</td></tr>`)
    .join("");
  return `<form method="dialog" class="event-card demands-card">
    <p class="event-tag"><span>${t("Academy")}</span></p>
    <p class="event-kicker">${t("Transfer window")}</p>
    <h2 class="event-title">${t("Salary demands")}</h2>
    <p class="event-text">${t("What your academy players ask for per season if you promote them now: in line with your club's finances, higher if he is money-driven, lower if he is loyal.")}</p>
    <div class="scroll demands-table"><table class="sheet"><thead><tr><th>${t("Player")}</th><th class="num">${t("Age")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th><th>${t("Mentality")}</th><th class="num">${t("Demand")}</th><th class="num">${t("Market price")}</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="event-actions">
      <button value="academy" class="btn btn--primary" autofocus>${t("Open the academy")}</button>
      <button value="close" class="btn btn--secondary">${t("Close")}</button>
    </div>
  </form>`;
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "event-dialog demands-dialog";
  dialog.dataset.tone = "neutral";
  dialog.addEventListener("close", () => {
    if (dialog?.returnValue === "academy") selectTab("academy");
  });
  document.body.append(dialog);
  return dialog;
}

/** Ouverture automatique, une fois par fenêtre de transferts, s'il y a au moins un jeune en âge de passer pro. */
export function showAcademyDemands() {
  const market = state.career?.market;
  if (!market || !windowIsOpen() || dialog?.open) return;
  const key = `${market.season}:${market.window}`;
  if (/** @type {any} */ (state.career).academyDemandsSeen === key) return;
  const list = academyDemands();
  if (!list.length) return;
  const other = /** @type {HTMLDialogElement | null} */ (document.querySelector("dialog[open]"));
  if (other && other !== dialog) {
    other.addEventListener("close", () => setTimeout(showAcademyDemands, 0), { once: true });
    return;
  }
  /** @type {any} */ (state.career).academyDemandsSeen = key;
  const d = ensureDialog();
  d.innerHTML = demandsHTML(list);
  d.returnValue = "";
  d.showModal();
}
