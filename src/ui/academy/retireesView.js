// @ts-check
// Registre des retraités (maquette B, choisie par Gauthier le 29/12/2026) : la liste à gauche, la fiche de celui qu'on vise à droite.
// Affichage seulement : qui est disponible et à quel prix, domain/academy/retirees.js.
import { state, teamById } from "../../app/state.js";
import { windowIsOpen } from "../../app/career.js";
import { academyOf } from "../../domain/academy/academy.js";
import { retirees, starCondition } from "../../domain/academy/retirees.js";
import { ACADEMY } from "../../domain/rules/economy.js";
import { esc, formatMoney, ordinal } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { faceHTML } from "../components/face.js";
import { flagHTML } from "../components/flag.js";
import { teamLinkHTML } from "../components/teamLink.js";

/** @typedef {import("../../domain/academy/retirees.js").Retiree} Retiree */

const PAGE = 9;
const FILTERS = /** @type {const} */ ([["all", "Everyone"], ["own", "Played for you"], ["region", "Your region"]]);
let filter = "all";
let page = 0;
let picked = "";

const club = (/** @type {Retiree} */ r) => (r.teamId ? teamById(r.teamId) : null);
const clubName = (/** @type {Retiree} */ r) => club(r)?.name ?? (r.teamName || t("No club"));
const face = (/** @type {Retiree} */ r, /** @type {"s" | "l"} */ size = "s") => faceHTML(r.coach, size, { team: club(r) ?? undefined });
const coaching = (/** @type {Retiree} */ r) => Math.round(r.coach.stats.coaching ?? 0);

function shown() {
  const region = teamById(state.career.userTeamId)?.region;
  return retirees(state.career, state.players).filter((r) => (filter === "own" ? r.own : filter === "region" ? r.coach.region === region : true));
}

/** La condition d'une ancienne star, et où en est le club. */
function conditionHTML(/** @type {boolean} */ met, /** @type {number | null} */ rank, /** @type {number} */ titles) {
  const where = titles ? t("Your academy already has a title.") : rank == null ? "" : t("Your club is {rank} in its region.", { rank: ordinal(rank) });
  return `<div class="ret-say"><b>${t("Former star: there is a condition.")}</b><small>${t("They come if your club is in the top {n} of its region, or if your academy already has a title.", { n: ACADEMY.retirees.topRank })}</small></div>
    <div class="ret-say ${met ? "ret-say--yes" : "ret-say--no"}"><b>${t(met ? "Your club meets it." : "Your club does not meet it yet.")}</b><small>${where}</small></div>`;
}

function sheetHTML(/** @type {Retiree} */ r) {
  const condition = starCondition(state.career, state.teams);
  const team = club(r);
  const cash = state.career.budgets?.[state.career.userTeamId] ?? 0;
  const blocked = academyOf()?.coach ? "Your academy already has a coach." : !windowIsOpen() ? "The transfer window is closed."
    : r.star && !condition.met ? "He will not come to your club yet." : r.fee > cash ? "Not enough cash for the signing bonus." : "";
  const stat = (/** @type {string} */ label, /** @type {string | number} */ value) => `<div><small>${label}</small><b>${value}</b></div>`;
  return `<section class="ret-sheet" aria-live="polite">
    <div class="ret-id">${face(r, "l")}<div><h3>${flagHTML(r.coach.nationality)}${esc(r.coach.name)}</h3>
      <p>${team ? teamLinkHTML(team) : esc(clubName(r))}</p><small>${t("{n} pro seasons", { n: r.years })} · ${t("{n} years old", { n: r.coach.age })}</small></div></div>
    <div class="ret-stats">${stat(t("Player OVR"), r.ovr)}${stat(t("Coaching"), coaching(r))}${stat(t("Coach potential"), r.coach.coachPotential ?? coaching(r))}${stat(t("Diploma"), t("{n} seasons", { n: ACADEMY.trainee.seasons }))}</div>
    <div class="ret-stats ret-stats--two">${stat(t("Signing bonus"), r.fee ? formatMoney(r.fee) : t("No bonus"))}${stat(t("Salary per season"), formatMoney(r.salary))}</div>
    ${r.star ? conditionHTML(condition.met, condition.rank, condition.titles) : ""}
    <button type="button" class="btn btn--primary" data-club="hireRetiree" data-id="${esc(r.id)}"${blocked ? " disabled" : ""}>${r.fee ? t("Convince them for {fee}", { fee: formatMoney(r.fee) }) : t("Hire")}</button>
    ${blocked && !(r.star && !condition.met) ? `<p class="hint">${t(blocked)}</p>` : ""}</section>`;
}

/** Contenu de la fenêtre « Les retraités » (sans son bouton Fermer). */
export function retireesHTML() {
  const list = shown();
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  page = Math.min(Math.max(0, page), pages - 1);
  const rows = list.slice(page * PAGE, (page + 1) * PAGE);
  const selected = rows.find((r) => r.id === picked) ?? rows[0];
  const row = (/** @type {Retiree} */ r) => `<li><button type="button" data-ret="pick" data-id="${esc(r.id)}" aria-pressed="${r === selected}">${face(r)}<span><b>${flagHTML(r.coach.nationality)}${esc(r.coach.name)}</b><small>${esc(clubName(r))} · ${t("{n} years old", { n: r.coach.age })}</small></span><span class="ret-ovr"><small>${t("Player")}</small>${r.ovr}</span><strong title="${t("Coaching")}">${coaching(r)}</strong></button></li>`;
  const arrow = (/** @type {number} */ step, /** @type {string} */ sign, /** @type {string} */ label, /** @type {boolean} */ off) =>
    `<button type="button" class="btn btn--quiet" data-ret="page" data-id="${step}" aria-label="${label}"${off ? " disabled" : ""}>${sign}</button>`;
  const tabs = FILTERS.map(([key, label]) => `<button type="button" class="btn ${key === filter ? "btn--primary" : "btn--secondary"}" data-ret="filter" data-id="${key}" aria-pressed="${key === filter}">${t(label)}</button>`).join("");
  const body = selected
    ? `<div class="ret-two"><div><ul class="ret-list">${rows.map(row).join("")}</ul>
        <div class="ret-pager">${arrow(-1, "‹", t("Previous"), page === 0)}<span>${page + 1} / ${pages} · ${t("{n} retired pros", { n: list.length })}</span>${arrow(1, "›", t("Next"), page === pages - 1)}</div></div>${sheetHTML(selected)}</div>`
    : `<p class="hint">${t("No retired pro here yet.")}</p>`;
  return `<header class="ret-head"><h2>${t("The retired pros")}</h2><div role="group" aria-label="${t("Filter")}">${tabs}</div></header>${body}`;
}

/** Filtre, page ou sélection dans la fenêtre. Renvoie false si le clic ne la concerne pas. */
export function onRetireesClick(/** @type {HTMLElement} */ target) {
  const btn = /** @type {HTMLElement | null} */ (target.closest("button[data-ret]"));
  const box = btn?.closest(".ret-content");
  if (!btn || !box) return false;
  const { ret, id = "" } = btn.dataset;
  if (ret === "filter") [filter, page] = [id, 0];
  else if (ret === "page") page += Number(id);
  else picked = id;
  box.innerHTML = retireesHTML();
  /** @type {HTMLElement | null} */ (box.querySelector(`button[data-ret="${ret}"][data-id="${CSS.escape(id)}"]:not(:disabled)`))?.focus();
  return true;
}
