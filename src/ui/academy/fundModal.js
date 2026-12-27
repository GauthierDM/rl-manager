// @ts-check
// Fenêtre « Payer une académie » (Gauthier, 27/12/2026) : le club champion du monde choisit une équipe de sa région.
// Ouverte depuis l'onglet Académie ou la fiche d'une équipe. Règles : domain/academy/fundedAcademies.js.
import { state, teamById } from "../../app/state.js";
import { windowIsOpen } from "../../app/career.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { isOrg } from "../../domain/players/players.js";
import { teamRating } from "../../domain/clubs/lineup.js";
import { fundableClubs, fundingCost, fundingState, isSmallTeam, yearlyCostFor } from "../../domain/academy/academy.js";
import { optionHTML } from "../components/dropdown.js";

/** @type {(teamId: string) => Promise<string | null>} */
let onPay = async () => null;
/** @type {HTMLDialogElement | null} */
let dialog = null;
let chosen = "";
let notice = "";
let onPaid = () => {};

/** L'utilisateur peut-il payer maintenant l'académie de cette équipe ? */
export const canFund = (/** @type {string} */ teamId) =>
  Boolean(state.career) && windowIsOpen() && fundingState().kind === "ready" && fundableClubs().some((c) => c.id === teamId);

const kindLabel = (/** @type {any} */ team) => (!isOrg(team) ? t("No org") : isSmallTeam(team) ? t("Small org") : t("Organization"));

/** Contenu de la fenêtre pour l'équipe choisie. */
export function fundModalHTML(/** @type {string} */ teamId) {
  const rating = (/** @type {any} */ c) => Math.round(teamRating(c, state.players));
  const clubs = fundableClubs().sort((a, b) => rating(b) - rating(a));
  const team = clubs.find((c) => c.id === teamId) ?? clubs[0];
  if (!team) return "";
  const cost = fundingCost();
  const yearly = yearlyCostFor(team);
  const poor = (state.career.budgets[state.career.userTeamId] ?? 0) < cost;
  const options = clubs.map((c) => optionHTML(c.id, c.name, { detail: kindLabel(c), number: rating(c), selected: c.id === team.id })).join("");
  const fig = (/** @type {string} */ label, /** @type {string} */ value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return `<div class="guide-card">
    <header class="guide-head"><h2>${t("Pay for an academy")}</h2>
      <button type="button" class="btn btn--quiet guide-close" data-close aria-label="${t("Close")}">×</button></header>
    <label>${t("Team to help")} <select data-fund-pick>${options}</select></label>
    <dl class="summary-figures">${fig(t("Pay now"), formatMoney(cost))}${fig(t("Then, per season"), yearly ? formatMoney(yearly) : t("Nothing"))}</dl>
    <p class="hint">${isSmallTeam(team) ? t("Small team: you also pay for the running costs and the coach every season. You can stop at any time. You never pay its young players' salaries.") : t("This org has the money: it pays for everything after the founding.")}</p>
    ${notice || poor ? `<p class="guide-warn" role="status">${esc(tr(notice || "You do not have enough money to fund this academy."))}</p>` : ""}
    <footer class="guide-actions"><button type="button" class="btn btn--secondary" data-close>${t("Cancel")}</button>
      <button type="button" class="btn btn--primary" data-fund-pay="${esc(team.id)}"${poor ? " disabled" : ""}>${t("Pay {cost}", { cost: formatMoney(cost) })}</button></footer>
  </div>`;
}

function draw() {
  const d = /** @type {HTMLDialogElement} */ (dialog);
  d.innerHTML = fundModalHTML(chosen);
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "guide-dialog";
  dialog.setAttribute("aria-label", t("Pay for an academy"));
  dialog.addEventListener("change", (e) => {
    const pick = /** @type {HTMLSelectElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("[data-fund-pick]"));
    if (!pick) return;
    chosen = pick.value;
    notice = "";
    draw();
  });
  dialog.addEventListener("click", async (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    if (el === dialog || el.closest("[data-close]")) return dialog?.close();
    const pay = /** @type {HTMLButtonElement | null} */ (el.closest("[data-fund-pay]"));
    if (!pay || pay.disabled) return;
    pay.disabled = true;
    notice = (await onPay(pay.dataset.fundPay ?? "")) ?? "";
    if (notice) return draw();
    dialog?.close();
    onPaid();
  });
  document.body.append(dialog);
  return dialog;
}

/** Branche le paiement (une seule fois, au démarrage) : renvoie le message d'erreur, ou null. */
export function initFundModal(/** @type {(teamId: string) => Promise<string | null>} */ pay) {
  onPay = pay;
}

/** Ouvre la fenêtre, sur une équipe précise ou sur la meilleure. done : appelé une fois l'académie payée. */
export function openFundModal(teamId = "", done = () => {}) {
  if (!fundableClubs().length) return;
  const d = ensureDialog();
  chosen = teamById(teamId) ? teamId : "";
  notice = "";
  onPaid = done;
  draw();
  if (!d.open) d.showModal();
}
