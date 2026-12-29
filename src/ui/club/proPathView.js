// Onglet Bureau d'une équipe sans org : le chemin amateur, semi-pro, org (Gauthier, 28/12/2026), puis la fondation de l'org.
// Affichage seulement : règles dans domain/clubs/proPath.js, action branchée par main.js.
import { state, teamById } from "../../app/state.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { formerClub, pathOf } from "../../domain/clubs/proPath.js";
import { proProgress } from "../../domain/clubs/myTeam.js";
import { managerReputation } from "../../domain/clubs/reputation.js";
import { NAME_MAX } from "../../domain/clubs/userOrg.js";
import { clubRevenue } from "../../domain/clubs/clubs.js";
import { MY_TEAM_PRO, PRO_PATH } from "../../domain/rules/economy.js";
import { seasonYear } from "../../domain/history/honours.js";
import { bracketColors } from "../components/teamColor.js";
import { logoHTML } from "../components/logo.js";
import { orgNameNoteHTML } from "./orgNameNote.js";
import { trioHTML } from "./restartView.js";

const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.500 8.500 3 3 6-7"/></svg>';

/** @type {Record<import("../../domain/clubs/proPath.js").GoalId, (team: any) => string>} */
const GOAL_TEXT = {
  opensPlayed: () => t("Play {n} Opens in the same season", { n: PRO_PATH.opensPlayed }),
  beatPro: () => t("Beat a pro club"),
  sameTrio: () => t("Keep the same trio all season"),
  bestOrgless: () => t("Finish as the best team without an org in your region"),
  savings: () => t("Save {amount}", { amount: formatMoney(PRO_PATH.savings) }),
  openTop8: () => t("Reach the Top 8 of an Open"),
  cash: () => t("Cash for {n} seasons of low salaries", { n: MY_TEAM_PRO.salarySeasons }),
  openTop4: () => t("Reach the Top 4 of an Open"),
  majorPlayed: () => t("Play a Major"),
  aheadOfPros: () => t("Finish the season ahead of {n} pro clubs of your region", { n: PRO_PATH.prosBehind }),
  growth: () => t("Raise a player by {n} levels", { n: PRO_PATH.growth }),
  rankedToPro: () => t("Bring a ranked player to pro level"),
  keptWanted: () => t("Keep a player that a pro club wanted"),
  beatFormer: () => t("Beat your former club, {team}", { team: teamById(formerClub(state.career))?.name ?? "" }),
};
const amount = (g, n) => (g.money ? formatMoney(n) : n);

const goalHTML = (g, team) => `<li class="${g.done ? "is-done" : ""}"><i>${g.done ? TICK : ""}</i><span>${esc(GOAL_TEXT[g.id](team))}</span><b>${g.done && !g.money ? t("Done") : `${esc(String(amount(g, g.value)))} / ${esc(String(amount(g, g.target)))}`}</b></li>`;
const gaugeHTML = (g, team) => `<li class="${g.done ? "is-done" : ""}"><span>${esc(GOAL_TEXT[g.id](team))}</span><b>${esc(String(amount(g, g.value)))} / ${esc(String(amount(g, g.target)))}</b><s><u style="width:${(100 * g.value) / g.target}%"></u></s></li>`;

const left = (stage) => stage.required.filter((g) => !g.done).length + Math.max(0, stage.need - stage.choices.filter((g) => g.done).length);

function stageHTML(stage, team, { title, status, cls }) {
  const done = Math.min(stage.need, stage.choices.filter((g) => g.done).length);
  return `<section class="pro-stage ${cls}"><h3>${title}</h3><p>${status}</p><h4>${t("Required")}</h4><ul class="pro-gauges">${stage.required.map((g) => gaugeHTML(g, team)).join("")}</ul>
    <h4>${t("{need} to choose: {done} of {need}", { need: stage.need, done })}</h4><ul class="pro-goals">${stage.choices.map((g) => goalHTML(g, team)).join("")}</ul></section>`;
}

const UNLOCKS = ["Your org's name", "Real contracts and salaries", "Every player on the market", "The office and its sponsors", "The academy"];
const unlocksHTML = () => `<ul class="pro-unlocks">${UNLOCKS.map((x) => `<li>${TICK}${tr(x)}</li>`).join("")}</ul>`;

/** Contenu du Bureau tant que l'équipe n'est pas une org ; "" sans chemin (équipe d'une ancienne sauvegarde). */
export function proPathHTML() {
  const progress = proProgress(), team = teamById(state.career.userTeamId);
  if (!progress) return "";
  const path = pathOf(state.career), semi = progress.stage === "semiPro", [amateur, semiPro] = progress.stages;
  const n = left(semi ? semiPro : amateur);
  const title = progress.ready ? t("{team} can become an org", { team: esc(team.name) })
    : semi ? t(n === 1 ? "One goal left before you become an org" : "{n} goals left before you become an org", { n })
      : t(n === 1 ? "One goal left before you become semi-pro" : "{n} goals left before you become semi-pro", { n });
  const sponsor = formatMoney(PRO_PATH.sponsor), rep = managerReputation().total;
  return `<div class="pro"><header><h2>${title}</h2><p title="${t("Reputation keeps your players when a pro club wants them.")}">${t("Your reputation")} <b>${rep} / 100</b></p>${progress.ready ? `<button type="button" class="btn btn--primary" data-office="turnPro">${t("Found my org")}</button>` : ""}</header>
    ${stageHTML(amateur, team, { title: t("Amateur"), cls: semi ? "is-past" : "is-now", status: semi ? t("Done in {year}", { year: seasonYear(path.semiSince) }) : t("In progress: no salaries, all the cash prizes are yours") })}
    ${stageHTML(semiPro, team, { title: t("Semi-pro"), cls: semi ? "is-now" : "is-next", status: semi ? t("In progress, with a local sponsor: {amount} per season", { amount: sponsor }) : t("A local sponsor will pay {amount} per season", { amount: sponsor }) })}
    <section class="pro-stage is-org"><h3>${t("Org")}</h3><p>${t(progress.ready ? "Ready" : "Not yet")}</p><h4>${t("What you unlock")}</h4>${unlocksHTML()}${trioHTML(team)}</section></div>`;
}

/** @type {HTMLDialogElement | null} */
let dialog = null;
/**
 * Fondation de l'org : son nom, ce qu'elle débloque.
 * @param {(name: string) => string | null} onFound renvoie un message d'erreur, ou null
 */
export function openFounding(onFound) {
  const team = teamById(state.career.userTeamId);
  if (!proProgress()?.ready || dialog?.open) return;
  dialog ??= document.body.appendChild(document.createElement("dialog"));
  dialog.className = "found-dialog";
  dialog.innerHTML = `<section style="--c:${bracketColors([team.id], team.id)[team.id]}">${logoHTML(team)}<h2>${t("{team} becomes an org", { team: esc(team.name) })}</h2>${trioHTML(team)}</section>
    <form><h2>${t("Found your org")}</h2><label>${t("Name")}<input name="org" maxlength="${NAME_MAX}" value="${esc(team.name)}" required autocomplete="off"></label><p class="hint">${t("Keep the name to keep the logo. A new name gets a new logo.")}</p>${orgNameNoteHTML(team.name)}
      <h3>${t("Unlocked")}</h3><ul class="pro-unlocks">${[t("One season of sponsor revenue: {amount}", { amount: formatMoney(clubRevenue({ ...team, org: true })) }), t("Contracts and salaries for your players"), t("Every player on the market"), t("The office and the academy")].map((x) => `<li>${TICK}${x}</li>`).join("")}</ul>
      <p class="found-error" role="alert"></p><div class="release-actions"><button type="button" class="btn btn--secondary" data-later>${t("Later")}</button><button class="btn btn--primary">${t("Found my org")}</button></div></form>`;
  const form = /** @type {HTMLFormElement} */ (dialog.querySelector("form"));
  form.onsubmit = (e) => {
    e.preventDefault();
    const error = onFound(String(new FormData(form).get("org") ?? ""));
    if (error) /** @type {HTMLElement} */ (form.querySelector(".found-error")).textContent = tr(error);
    else dialog?.close();
  };
  /** @type {HTMLElement} */ (form.querySelector("[data-later]")).onclick = () => dialog?.close();
  dialog.showModal();
}
