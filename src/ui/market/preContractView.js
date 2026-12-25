// Pré-contrats dans l'onglet Mercato (règles : domain/market/preContracts.js) : ses joueurs en dernière saison à prolonger,
// ceux des autres équipes éliminées à signer pour la saison suivante, et les accords déjà conclus.
import { $ } from "../../shared/dom.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { positionOf } from "../../domain/players/positions.js";
import { coachingOf } from "../../domain/clubs/coachInfluence.js";
import { preContractPeriod, preContractOf, expiringOwn, preContractTargets } from "../../domain/market/transfers.js";
import { takeLastTalks } from "../../app/career.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { playerNameHTML } from "../components/flag.js";
import { potText } from "../components/potential.js";
import { openContract } from "./contractModal.js";
import { withFace } from "../components/face.js";

const SHOWN = 30;
const filter = { region: "" };
let notice = "";
let action = null;

const world = () => ({ players: state.players, teams: state.teams, prospects: [], retired: {}, coachPool: [] });
/** Ses joueurs menacés : son équipe est éliminée et ils sont libres de signer ailleurs. */
export function preContractAlertCount() {
  const period = preContractPeriod(state.career);
  return period?.outIds.includes(state.career.userTeamId) ? expiringOwn(world(), state.career.userTeamId).filter((p) => p.role !== "coach").length : 0;
}

const cells = (p) =>
  p.role === "coach"
    ? `<td>${t("Coach")}</td><td class="num">${p.age}</td><td class="num">${Math.round(coachingOf(p))}</td><td class="num">${p.coachPotential ?? "-"}</td>`
    : `<td>${t(POSITIONS.short[positionOf(p)])}</td><td class="num">${p.age}</td><td class="num"><b>${Math.round(overall(p))}</b></td><td class="num">${potText(p)}</td>`;
const head = (last) => `<thead><tr><th>${t("Player")}</th><th>${t("Pos.")}</th><th class="num">${t("Age")}</th><th class="num">OVR</th><th class="num">${t("Pot.")}</th>${last}</tr></thead>`;
const table = (headHTML, rows) => `<div class="scroll"><table class="sheet">${headHTML}<tbody>${rows}</tbody></table></div>`;

function talkButton(p, period, label) {
  if (period.refused.includes(p.id)) return `<span class="role">${t("Player said no")}</span>`;
  return `<button type="button" class="btn btn--primary" data-pre="${esc(p.id)}">${t(label)}</button>`;
}

function signedHTML() {
  const deals = Object.values(state.players).filter((p) => preContractOf(p));
  if (!deals.length) return "";
  const uid = state.career.userTeamId;
  const mine = (p) => p.teamId === uid || preContractOf(p).teamId === uid;
  const rows = deals.sort((a, b) => Number(mine(b)) - Number(mine(a)) || overall(b) - overall(a)).map((p) => {
    const deal = preContractOf(p);
    const to = deal.teamId === p.teamId ? `<span class="role">${t("Extended")}</span>` : teamLinkHTML(deal.teamId, { region: true });
    return `<tr${mine(p) ? ` class="mine"` : ""}><td>${withFace(p, `<b>${playerNameHTML(p)}</b>`)}</td><td>${teamLinkHTML(p.teamId, { region: true })}</td><td>${to}</td><td class="num">${esc(formatMoney(deal.salary))}</td><td class="num">${deal.seasons}</td></tr>`;
  }).join("");
  return `<h3>${t("Deals signed for next season")}</h3>${table(`<thead><tr><th>${t("Player")}</th><th>${t("Club")}</th><th>${t("Next season")}</th><th class="num">${t("Salary")}</th><th class="num">${t("Seasons")}</th></tr></thead>`, rows)}`;
}

/** Remplit #pre-contracts ; vide hors période (avant la fin du Major 2). */
export function renderPreContracts() {
  const el = $("pre-contracts");
  const period = preContractPeriod(state.career);
  el.hidden = !period;
  if (!period) return (el.innerHTML = "");
  const uid = state.career.userTeamId;
  const out = period.outIds.includes(uid);
  const own = expiringOwn(world(), uid);
  const targets = preContractTargets(world(), period, uid);
  const regions = [...new Set(targets.map((x) => x.team.region))].sort();
  const shown = targets.filter((x) => !filter.region || x.team.region === filter.region).slice(0, SHOWN);
  const ownHTML = own.length
    ? `<h3>${t("Your players in their last season")}</h3>
      <p class="hint">${t(out ? "Your team can no longer reach the Worlds: these players are free to sign elsewhere. Extend them now, or risk losing them for nothing." : "You are still in the race for the Worlds: nobody can approach them yet, but you can already extend them.")}</p>
      ${table(head(`<th></th>`), own.map((p) => `<tr><td>${withFace(p, `<b>${playerNameHTML(p)}</b>`)}</td>${cells(p)}<td>${talkButton(p, period, "Extend")}</td></tr>`).join(""))}`
    : "";
  const targetsHTML = !out
    ? `<p class="hint">${t("You can sign players from other clubs once your team is out of the race for the Worlds.")}</p>`
    : `<h3>${t("Players free to sign")}</h3>
      <div class="actions"><select data-pre-region aria-label="${t("Region")}" style="width:auto"><option value="">${t("All regions")}</option>${regions.map((r) => `<option value="${r}"${r === filter.region ? " selected" : ""}>${r}</option>`).join("")}</select></div>
      ${shown.length
        ? table(head(`<th>${t("Club")}</th><th></th>`), shown.map(({ player: p, team }) => `<tr><td>${withFace(p, `<b>${playerNameHTML(p)}</b>`)}</td>${cells(p)}<td>${teamLinkHTML(team, { region: true })}</td><td>${talkButton(p, period, "Offer a pre-contract")}</td></tr>`).join(""))
        : `<p class="hint">${t("Nobody is available here.")}</p>`}`;
  el.innerHTML = `<h2>${t("Pre-contracts")}</h2>
    <p class="hint">${t("Once a team is out of the race for the Worlds, its players in the last season of their contract can sign elsewhere for next season. No transfer fee: they move after the Worlds.")}</p>
    ${notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : ""}${ownHTML}${targetsHTML}${signedHTML()}`;
}

function openTalks(id, extra = {}) {
  const p = state.players[id];
  const own = p?.teamId === state.career.userTeamId;
  const asked = preContractPeriod(state.career)?.demands[id] ?? null;
  openContract(p, own ? "extend" : "preContract", async (_, terms) => {
    takeLastTalks();
    notice = (await action(id, terms)) ?? "";
    renderPreContracts();
    const talks = takeLastTalks();
    if (talks?.status === "countered") openTalks(id, { counter: talks.demand, startSalary: talks.demand, terms });
  }, { startSalary: asked, ...extra });
}

/** onPropose(id, terms) : fait l'offre, sauvegarde et renvoie le message à afficher. */
export function initPreContracts(onPropose) {
  action = onPropose;
  $("pre-contracts").addEventListener("click", (e) => {
    const id = e.target.closest("button[data-pre]")?.dataset.pre;
    if (id) openTalks(id);
  });
  $("pre-contracts").addEventListener("change", (e) => {
    if (!e.target.matches("[data-pre-region]")) return;
    filter.region = e.target.value;
    renderPreContracts();
  });
}
