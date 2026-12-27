// @ts-check
// Pop-up « Qui va où ? » : les transferts des équipes IA de la fenêtre en cours (sim/aiMarket.js), les changements
// de coach et les nouvelles structures, en cartes « club de départ → club d'arrivée » au lieu d'un tableau.
// S'ouvre seule la première fois que l'utilisateur arrive sur l'onglet Transfer window pendant une fenêtre ouverte
// (career.transferBoardSeen = "<saison>:<fenêtre>"), et à la demande depuis le bouton du panneau du mercato.
// Affichage seulement : aucune règle de transfert ici.
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { positionOf } from "../../domain/players/positions.js";
import { windowIsOpen } from "../../app/career.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { playerNameHTML } from "../components/flag.js";
import { currentTab } from "../components/tabs.js";
import { CLUB_EVENT_TEXT } from "./clubEventText.js";
import { faceHTML } from "../components/face.js";
import { findPerson } from "../../domain/history/people.js";

/** @typedef {import("../../domain/market/aiMarket.js").AiTransfer} AiTransfer */
/** @typedef {"after" | "region" | "all" | "abroad"} BoardFilter after : depuis la fin du mercato de l'utilisateur */

/** Raisons des mouvements des équipes IA (sim/recruiting.js, recruitNeed). */
export const MOVE_REASON = {
  weakLink: "Replaces a struggling starter",
  missedMajor: "Missed a Major",
  eliminated: "Knocked out before the playoffs",
  sponsor: "New sponsor",
  rebuild: "Rebuild after a huge sponsor",
  missedGoal: "Missed its season goal",
  stale: "Falling-out in the team",
  newOrgTop3: "New org signs a top-3 player",
  reaction: "Replaces a player who left this window",
  preContract: "Pre-contract signed last season",
  loan: "Loan until the end of the season",
  debtSale: "Fire sale: the selling club is in debt",
  amateurLeave: "Leaves your amateur team for a salary",
  pepiteAcademy: "Ranked gem: joins the academy",
  pepiteAmateur: "Ranked gem: joins an amateur team",
};

const FILTER_LABEL = { after: "Since you finished ({n})", region: "{region} ({n})", all: "All regions ({n})", abroad: "International ({n})" };

/** @type {HTMLDialogElement | null} */
let dialog = null;
/** @type {BoardFilter} */
let filter = "region";
/** Récapitulatif de fin de mercato : ce qui a bougé après le clic de l'utilisateur, avant son match suivant (Gauthier, 26/12/2026). */
let recap = false;
const isAfter = (/** @type {AiTransfer} */ m) => m.phase === 3;

/** Transferts de la fenêtre ouverte et arrivées de nouvelles structures (intersaison seulement). */
function boardData() {
  const market = state.career?.market;
  // Fenêtre ouverte, ou close juste après la phase 3 (réactions des IA) et pas encore remplacée.
  if (!market || (!windowIsOpen() && market.phase !== 3)) return null;
  /** @type {AiTransfer[]} */
  const moves = market.aiTransfers ?? [];
  const events = market.window === "postWorlds" ? state.career.history?.at(-1)?.clubEvents ?? [] : [];
  const arrivals = events.filter((/** @type {any} */ e) => e.kind.startsWith("newOrg"));
  const region = teamById(market.userTeamId)?.region ?? "";
  return { market, moves, arrivals, region, key: `${state.career.season}:${market.window}:${market.phase ?? 2}` };
}

/** Le mouvement touche-t-il la région de l'utilisateur (club de départ ou d'arrivée) ? */
const inRegion = (/** @type {AiTransfer} */ m, /** @type {string} */ region) =>
  teamById(m.toTeamId)?.region === region || (m.fromTeamId ? teamById(m.fromTeamId)?.region === region : false);

/** Nombre de transferts pour chaque filtre (affiché sur les boutons). */
function counts(/** @type {AiTransfer[]} */ moves, /** @type {string} */ region) {
  return { after: moves.filter(isAfter).length, region: moves.filter((m) => inRegion(m, region)).length, all: moves.length, abroad: moves.filter((m) => m.international).length };
}

/** Transferts du filtre choisi : les mouvements de joueurs d'abord, les plus forts en tête, puis les coachs. */
function filtered(/** @type {AiTransfer[]} */ moves, /** @type {string} */ region) {
  const keep = filter === "after" ? moves.filter(isAfter) : filter === "region" ? moves.filter((m) => inRegion(m, region)) : filter === "abroad" ? moves.filter((m) => m.international) : moves;
  const ovr = (/** @type {AiTransfer} */ m) => (m.kind === "coach" ? -1 : overall(state.players[m.playerId] ?? { stats: {} }));
  return [...keep].sort((a, b) => ovr(b) - ovr(a));
}

/** Côté « club » d'une carte : logo + nom cliquable, ou une étiquette quand il n'y a pas de club. */
function clubSide(/** @type {string | null} */ teamId, /** @type {string} */ fallback) {
  const team = teamId ? teamById(teamId) : null;
  if (!team) return `<span class="tb-club is-none"><span class="tb-dot" aria-hidden="true"></span><span>${esc(fallback)}</span></span>`;
  return `<span class="tb-club">${logoHTML(team)}<span class="tb-club-text">${teamLinkHTML(team)}<small>${esc(team.region ?? "")}</small></span></span>`;
}

/** Roster figé trop longtemps : le joueur viré par ses deux coéquipiers. */
function clashHTML(/** @type {AiTransfer} */ m) {
  const [out, a, b] = m.clash ? [m.clash.outId, ...m.clash.byIds].map((id) => findPerson(id)?.person) : [];
  return out && a && b ? `<p class="tb-clash">${faceHTML(out)}<span>${t("{out} was kicked out by {a} and {b} after a falling-out.", { out: playerNameHTML(out), a: playerNameHTML(a), b: playerNameHTML(b) })}</span></p>` : "";
}

/** Une carte de transfert. */
function moveHTML(/** @type {AiTransfer} */ m) {
  const p = state.players[m.playerId];
  const coach = m.kind === "coach";
  const name = p ? playerNameHTML(p) : esc(m.playerId);
  const meta = coach
    ? t("Coach")
    : p ? t("{age} y.o. · {pos} man · OVR {ovr}", { age: p.age, pos: t(POSITIONS.short[positionOf(p)]), ovr: Math.round(overall(p)) }) : "";
  const fee = coach ? "" : m.total ? formatMoney(m.total) : t("Free");
  const userId = state.career.userTeamId;
  const mine = m.toTeamId === userId || m.fromTeamId === userId;
  const badges = [
    m.international ? `<span class="tb-badge is-abroad">${esc(t("International · {from} → {to}", { from: teamById(m.fromTeamId ?? "")?.region ?? "", to: teamById(m.toTeamId)?.region ?? "" }))}</span>` : "",
    coach ? `<span class="tb-badge">${t("New coach")}</span>` : "",
    m.phase === 3 ? `<span class="tb-badge">${t("After your transfer window")}</span>` : "",
    MOVE_REASON[/** @type {keyof typeof MOVE_REASON} */ (m.reason ?? "")] ? `<span class="tb-badge is-quiet">${esc(t(MOVE_REASON[/** @type {keyof typeof MOVE_REASON} */ (m.reason)]))}</span>` : "",
  ].join("");
  const from = coach ? `<span class="tb-club is-none"><span class="tb-dot" aria-hidden="true"></span><span>${esc(t("Coaching staff"))}</span></span>` : clubSide(m.fromTeamId, t("Free agent"));
  return `<li class="tb-move${m.international ? " is-abroad" : ""}${mine ? " is-mine" : ""}">
    <div class="with-face">${p ? faceHTML(p) : ""}<div class="tb-player"><b>${name}</b><span>${esc(meta)}</span></div></div>
    <div class="tb-route">${from}<span class="tb-arrow" aria-label="${t("moves to")}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>${fee ? `<em>${esc(fee)}</em>` : ""}</span>${clubSide(m.toTeamId, "")}</div>
    ${clashHTML(m)}${badges ? `<div class="tb-badges">${badges}</div>` : ""}
  </li>`;
}

/** Texte d'une arrivée de nouvelle structure (mêmes textes que les nouvelles des clubs). */
function arrivalHTML(/** @type {any} */ e) {
  const team = teamById(e.teamId);
  const text = t(CLUB_EVENT_TEXT[/** @type {keyof typeof CLUB_EVENT_TEXT} */ (e.kind)] ?? "", { team: team?.name ?? e.teamId, ...e.params });
  return `<li class="tb-arrival">${team ? logoHTML(team) : ""}<p>${esc(text)}</p></li>`;
}

function boardHTML(/** @type {NonNullable<ReturnType<typeof boardData>>} */ data) {
  const n = counts(data.moves, data.region);
  // Aucun transfert dans sa région : on montre directement toutes les régions.
  if (filter === "region" && !n.region && n.all) filter = "all";
  const list = filtered(data.moves, data.region);
  const filters = /** @type {BoardFilter[]} */ (recap || n.after ? ["after", "region", "all", "abroad"] : ["region", "all", "abroad"])
    .map((f) => `<button type="button" class="seg-btn" data-board-filter="${f}" aria-pressed="${f === filter}">${esc(t(FILTER_LABEL[f], { region: data.region, n: n[f] }))}</button>`)
    .join("");
  const arrivals = data.arrivals.length
    ? `<section class="tb-section"><h3>${t("New orgs on the scene")}</h3><ul class="tb-arrivals">${data.arrivals.map(arrivalHTML).join("")}</ul></section>`
    : "";
  const moves = list.length
    ? `<ul class="tb-moves">${list.map(moveHTML).join("")}</ul>`
    : `<p class="hint">${t(filter === "after" ? "No club moved after you finished." : "No transfer here this window.")}</p>`;
  return `<form method="dialog" class="tb-card">
    <header class="tb-head">
      <div><p class="tb-kicker">${t("Transfer window")}</p><h2>${t(recap ? "What moved after you finished" : "Who goes where?")}</h2></div>
      <button value="close" class="btn btn--quiet tb-close" aria-label="${t("Close")}" autofocus>✕</button>
    </header>
    ${recap ? "" : arrivals}
    ${data.moves.length ? `<div class="seg tb-filters" role="group" aria-label="${t("Show transfers")}">${filters}</div>${moves}` : `<p class="hint">${t("No other team moved this window.")}</p>`}
    ${recap ? "" : `<p class="hint tb-help">${t("An org only moves when something goes wrong (a starter struggles, a Major is missed, a super team is knocked out early) or when money comes in. It buys from smaller teams, in its region or abroad (no visa needed, but a foreign player must be clearly better); players without an org leave for free.")}</p>`}
    <p class="hint tb-help">${t("A club that loses a player looks for a replacement as soon as you finish your transfer window.")}</p>
    <div class="tb-actions"><button value="close" class="btn btn--primary">${t(recap ? "Continue" : "To my transfer window")}</button></div>
  </form>`;
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "transfer-board";
  dialog.addEventListener("click", (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    if (!dialog) return;
    if (target === dialog) return dialog.close(); // clic sur le fond
    const f = target.closest?.("[data-board-filter]")?.getAttribute("data-board-filter");
    if (!f) return;
    filter = /** @type {BoardFilter} */ (f);
    const data = boardData();
    if (data) dialog.innerHTML = boardHTML(data);
    /** @type {HTMLElement | null} */ (dialog.querySelector(`[data-board-filter="${f}"]`))?.focus();
  });
  document.body.append(dialog);
  return dialog;
}

/** Nombre de mouvements à montrer (transferts + nouvelles structures), pour le bouton du panneau du mercato. */
export function transferBoardCount() {
  const data = boardData();
  return data ? data.moves.length + data.arrivals.length : 0;
}

/** Ouvre la pop-up (bouton du panneau du mercato). */
export function openTransferBoard() {
  const data = boardData();
  if (!data) return;
  const d = ensureDialog();
  recap = false;
  filter = "region";
  d.innerHTML = boardHTML(data);
  if (!d.open) d.showModal();
}

/**
 * Ouverture automatique : une fois par fenêtre, quand l'utilisateur est sur l'onglet Transfer window.
 * Si une autre pop-up est ouverte (événements de club de l'intersaison), attend qu'elle soit fermée pour de bon.
 */
export function showTransferBoard() {
  const data = boardData();
  if (!data || data.market.phase === 3 || currentTab() !== "market" || state.career.transferBoardSeen === data.key) return;
  if (!data.moves.length && !data.arrivals.length) return;
  const other = /** @type {HTMLDialogElement | null} */ (document.querySelector("dialog[open]"));
  if (other && other !== dialog) {
    // La file des événements se ferme puis se rouvre à chaque carte : on revérifie juste après la fermeture.
    other.addEventListener("close", () => setTimeout(showTransferBoard, 0), { once: true });
    return;
  }
  state.career.transferBoardSeen = data.key;
  openTransferBoard();
}

/** Laisse les autres pop-up (« Surenchéri ! ») se fermer d'abord. */
async function whenFree() {
  for (let other; (other = document.querySelector("dialog[open]")); ) {
    const open = other;
    await new Promise((done) => open.addEventListener("close", () => setTimeout(done, 0), { once: true }));
  }
}

/**
 * Récapitulatif de fin de mercato. La promesse se tient quand il se ferme : le match suivant attend.
 * always : montré même si aucun club n'a bougé (l'utilisateur vient de cliquer) ; sinon seulement s'il y a du nouveau.
 */
export async function showMarketRecap({ always = false } = {}) {
  const data = boardData();
  if (!data || data.market.phase !== 3) return;
  const { career } = state;
  if (career.marketRecapSeen === data.key || career.transferBoardSeen === data.key) return;
  career.marketRecapSeen = data.key;
  if (!always && !data.moves.some(isAfter)) return;
  await whenFree();
  const d = ensureDialog();
  recap = true;
  filter = "after";
  d.innerHTML = boardHTML(data);
  await new Promise((done) => {
    d.addEventListener("close", () => done(undefined), { once: true });
    d.showModal();
  });
}
