// @ts-check
// Pop-up « Tous les jeunes des académies » (Gauthier 04/12/2026), ouverte depuis l'onglet Transferts académiques :
// les jeunes de votre académie et de toutes les académies IA, classés par potentiel (ou OVR, ou âge) au choix.
// Pendant un mercato, on peut y faire un gros chèque pour un crack d'une académie IA, une fois (Gauthier, 28/12/2026 ; youthOffers.js).
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { windowIsOpen } from "../../app/career.js";
import { overall } from "../../infra/persistence/loader.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { positionOf } from "../../domain/players/positions.js";
import { academyClubId, academyOf, aiAcademies, richOutpostId, richOutposts, teamName, youthBidRefusal, youthBidsFor } from "../../domain/academy/academy.js";
import { playerNameHTML } from "../components/flag.js";
import { potPill, potSort } from "../components/potential.js";
import { teamLinkHTML, ratingPill } from "../components/teamLink.js";

/** @typedef {import("../../domain/players/players.js").Player} Player */
/** @typedef {"potential" | "ovr" | "age"} SortKey */

/** @type {HTMLDialogElement | null} */
let dialog = null;
/** @type {SortKey} */
let sortKey = "potential";

/** Jeune pour qui l'utilisateur choisit le montant de son offre. */
let askingId = "";
let notice = "";
/** @type {(value: string) => Promise<string | null | undefined>} */
let makeBid = async () => null;
let onDone = () => {};

const SORTS = /** @type {const} */ ([["potential", "Potential"], ["ovr", "OVR"], ["age", "Age"]]);

/** Tous les jeunes en académie, avec leur club ; triés selon la clé (âge : les plus jeunes d'abord). */
export function allAcademyPlayers(/** @type {SortKey} */ key = "potential") {
  const userId = state.career?.userTeamId ?? "";
  /** @type {{ p: Player, teamId: string, mine: boolean }[]} */
  const list = [];
  for (const p of academyOf()?.players ?? []) list.push({ p, teamId: userId, mine: true });
  for (const [teamId, academy] of Object.entries(aiAcademies())) for (const p of academy.players) list.push({ p, teamId, mine: false });
  for (const [club, outpost] of Object.entries(state.career ? richOutposts() : {})) for (const p of outpost.players ?? []) list.push({ p, teamId: richOutpostId(club, outpost.region), mine: false });
  const value = (/** @type {Player} */ p) => (key === "potential" ? potSort(p) : key === "ovr" ? overall(p) : -p.age);
  return list.sort((a, b) => value(b.p) - value(a.p) || potSort(b.p) - potSort(a.p));
}

/** Dernière colonne : offre possible pour un crack d'une académie IA (une antenne ne vend pas), puis les montants avec la chance d'un oui. */
function bidCell(/** @type {Player} */ p, /** @type {string} */ teamId) {
  const bid = state.career?.market?.youthBid;
  if (bid?.playerId === p.id) return bid.signed ? "" : `<span class="dim">${t("Offer turned down")}</span>`;
  const bids = windowIsOpen() && academyClubId(teamId) === teamId && !youthBidRefusal() ? youthBidsFor(p, teamId) : [];
  if (!bids.length) return "";
  if (askingId !== p.id) return `<button type="button" class="btn btn--secondary" data-academy-ask="${esc(p.id)}">${t("Make an offer")}</button>`;
  const budget = state.career.budgets[state.career.userTeamId] ?? 0;
  return `<span class="academy-bid-choices">${bids.map((b, i) => `<button type="button" class="btn btn--primary" data-academy-bid="${esc(p.id)}|${i}"${budget < b.fee ? " disabled" : ""}>${formatMoney(b.fee)}<small>${t("{n}% chance", { n: Math.round(100 * b.chance) })}</small></button>`).join("")}</span>`;
}

/** Contenu de la pop-up (exporté pour les tests). */
export function allAcademiesHTML(/** @type {SortKey} */ key = sortKey) {
  const list = allAcademyPlayers(key);
  const rows = list
    .map(({ p, teamId, mine }, i) => {
      const team = teamById(teamId);
      const club = team ? teamLinkHTML(team, { region: true }) : esc(teamName(teamId)); // antenne : son club et sa région
      return `<tr${mine ? ' class="is-user"' : ""}><td class="num">${i + 1}</td><td><b>${playerNameHTML(p)}</b></td><td>${club}</td><td class="num">${p.age}</td><td>${t(POSITIONS.short[positionOf(p)])}</td><td class="num">${ratingPill(overall(p))}</td><td class="num">${potPill(p)}</td><td>${mine ? "" : bidCell(p, teamId)}</td></tr>`;
    })
    .join("");
  const sorts = SORTS.map(([k, label]) => `<button type="button" class="btn ${k === key ? "btn--primary" : "btn--secondary"}" data-academy-sort="${k}" aria-pressed="${k === key}">${t(label)}</button>`).join(" ");
  const blocker = windowIsOpen() ? youthBidRefusal() : null;
  const hint = !windowIsOpen() || !state.career ? "" : blocker ? tr(blocker) : t("One offer per transfer window, for a player aged 13 or more with a potential of 85 or more. His club can say no.");
  return `<div class="bd-head">
      <div><p class="flow-kicker">${t("Academy transfers")}</p><h2>${t("All academy players")} <span class="dim">(${list.length})</span></h2></div>
      <button type="button" class="btn btn--quiet" data-close>${t("Close")}</button>
    </div>
    <p class="actions">${t("Sort by:")} ${sorts}</p>${notice || hint ? `<p class="${notice ? "summary-why" : "hint"}" role="status">${esc(notice || hint)}</p>` : ""}
    ${list.length
      ? `<div class="scroll"><table class="sheet"><thead><tr><th class="num">#</th><th>${t("Player")}</th><th>${t("Academy")}</th><th class="num">${t("Age")}</th><th>${t("Pos.")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th><th>${t("Offer")}</th></tr></thead><tbody>${rows}</tbody></table></div>`
      : `<p class="dim">${t("No young player in any academy yet.")}</p>`}`;
}

/** Réaffiche sans perdre la position dans la liste. */
function redraw() {
  if (!dialog) return;
  const top = dialog.querySelector(".scroll")?.scrollTop ?? 0;
  dialog.innerHTML = allAcademiesHTML();
  dialog.querySelector(".scroll")?.scrollTo(0, top);
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "bracket-dialog all-academies-dialog";
  dialog.addEventListener("click", async (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    if (el.closest("[data-close]")) return dialog?.close();
    const ask = /** @type {HTMLElement | null} */ (el.closest("[data-academy-ask]"));
    if (ask) return askingId = ask.dataset.academyAsk ?? "", notice = "", redraw();
    const bid = /** @type {HTMLButtonElement | null} */ (el.closest("[data-academy-bid]"));
    if (bid) {
      bid.disabled = true;
      const error = await makeBid(bid.dataset.academyBid ?? "");
      notice = error ? tr(error) : t("Deal done: he joins your academy.");
      askingId = "";
      redraw();
      return onDone();
    }
    const sort = /** @type {HTMLElement | null} */ (el.closest("[data-academy-sort]"));
    if (!sort || !dialog) return;
    sortKey = /** @type {SortKey} */ (sort.dataset.academySort);
    redraw();
  });
  document.body.append(dialog);
  return dialog;
}

/**
 * Ouvre la pop-up, classée par potentiel.
 * @param {typeof makeBid} [bid] envoie une offre (« id|numéro »), renvoie le message d'erreur ou de refus
 * @param {() => void} [done] réaffiche l'écran derrière après une offre
 */
export function openAllAcademies(bid, done) {
  if (bid) makeBid = bid;
  if (done) onDone = done;
  askingId = notice = "";
  const d = ensureDialog();
  sortKey = "potential";
  d.innerHTML = allAcademiesHTML();
  if (!d.open) d.showModal();
}
