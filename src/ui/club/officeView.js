// Onglet Bureau : conseil, supporters, sponsor, installations, staff, stage et comptes du club (domain/clubs/clubOffice.js),
// plus la fenêtre de changement de club (domain/clubs/managerJobs.js). Actions branchées par main.js.
import { $ } from "../../shared/dom.js";
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { OFFICE } from "../../domain/rules/officeRules.js";
import { officeOf, facilityCost, officePrice, ownsClub } from "../../domain/clubs/clubOffice.js";
import { lostOrgName } from "../../domain/clubs/userOrg.js";
import { RENAME } from "../../domain/rules/orgNames.js";
import { managerReputation } from "../../domain/clubs/reputation.js";
import { teamGoal } from "../../domain/clubs/objectives.js";
import { isOrg } from "../../domain/players/players.js";
import { liveRun } from "../../app/liveSeason.js";
import { seasonYear } from "../../domain/history/honours.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { faceHTML } from "../components/face.js";
import { isTabbed, foldButton } from "../components/fit.js";
import { proProgress } from "../../domain/clubs/myTeam.js";
import { openFounding, proPathHTML } from "./proPathView.js";
import { styleOf } from "../../domain/market/recruiting.js";

const FACILITY_LABEL = { house: "Gaming house", training: "Training room", mental: "Mental care" };
const FACILITY_HELP = {
  house: "Players recover faster: −{n} fatigue per event and per level.",
  training: "Training pays off more often: +{n} % per level.",
  mental: "+{n} team rating per level under pressure (Majors, LCQ, Worlds), and fewer burn-outs.",
};
const STAFF_LABEL = { analyst: "Analyst", psychologist: "Mental coach", scout: "Scout", manager: "Commercial manager" };
const STAFF_HELP = {
  analyst: "Knows the exact style of your next opponent, and your counter works better.",
  psychologist: "Every player gains a little morale after each event.",
  scout: "Reveals the potential of unknown players more precisely.",
  manager: "Sponsors and shirts bring in 15 % more.",
};
const SPONSOR_LABEL = { safe: "Safe", mixed: "Balanced deal", bold: "Results only" };
export const ACCOUNT_LABEL = {
  structure: "Club revenue", prizes: "Cash prizes", results: "Results bonuses", league: "League fee", sponsor: "Main sponsor", merch: "Shirts and merchandise", salaries: "Salaries",
  academy: "Academy", staff: "Staff", facilities: "Facilities", bootcamps: "Bootcamps", name: "Former name taken back", reinvested: "Reinvested by the org", outposts: "Help from rich clubs", transfers: "Transfers and other",
};
const FACILITY_VALUE = { house: OFFICE.facilities.house.recovery, training: Math.round(OFFICE.facilities.training.gain * 100), mental: OFFICE.facilities.mental.pressure };
const CAMP_LABEL = { major1: "Major 1", major2: "Major 2", worlds: "World Championship" };

let notice = "";
let act = null;

const button = (kind, id, label, { cls = "btn--secondary", disabled = false } = {}) =>
  `<button type="button" class="btn ${cls}" data-office="${kind}" data-id="${esc(id)}"${disabled ? " disabled" : ""}>${label}</button>`;
const meter = (value, bad) => `<div class="office-meter${bad ? " is-bad" : ""}" role="img" aria-label="${value} / 100"><i style="width:${value}%"></i><b>${value} %</b></div>`;

/** Prochain Major ou Worlds pas encore joué de la saison en cours. */
function nextBigEvent() {
  const run = liveRun()?.run;
  if (run?.splits?.[1]?.major) return run.worlds ? null : "worlds";
  return run?.splits?.[0]?.major ? "major2" : "major1";
}

/** Ce que risque le manager, selon son club. */
const firingHint = () => (ownsClub(state.career) ? t("You founded this club: you are the board, nobody can dismiss you.") : state.career.settings?.sacking === false ? "" : t("Below {n} at the end of a season, you lose your job.", { n: OFFICE.board.fire }));

/** Reprendre le vrai nom abandonné en devenant une org ; "" s'il n'y en a pas. */
function formerNameHTML(budget) {
  const offer = lostOrgName(state.career);
  if (!offer) return "";
  const help = t("Your players get their {n} morale back, and trust you even more (+{m}).", { n: RENAME.morale, m: RENAME.trust });
  return `<section class="office-card desk-name"><div><h3>${t("Take back the name {team}", { team: esc(offer.name) })}</h3><p>${help}</p></div>${button("orgName", "", t("Pay {cost}", { cost: formatMoney(offer.cost) }), { disabled: budget < offer.cost })}</section>`;
}

function boardHTML(office, team) {
  const goal = tr(teamGoal(team, state.teams, state.players));
  const owner = ownsClub(state.career), low = office.confidence < OFFICE.board.warn && !owner;
  const text = owner ? "You founded this club: you are the board, nobody can dismiss you." : office.confidence < OFFICE.board.fire ? "The board is about to dismiss you: only a great season end can save you."
    : low ? "The board is losing patience. Reach your goal this season." : office.confidence >= 75 ? "The board fully trusts you." : "The board supports you, and expects results.";
  return `<section class="office-card"><h3>${t("Board")}</h3>${meter(office.confidence, low)}<p>${t(text)}</p>
    <p class="hint">${t("Season goal: {goal}.", { goal })}${owner ? "" : ` ${firingHint()}`}</p></section>`;
}

const fansHTML = (office) => `<section class="office-card"><h3>${t("Supporters")}</h3>${meter(office.fans)}
    <p class="hint">${t("Results and stars bring fans. They buy shirts and attract sponsors, but a popular club forgives failure less.")}</p></section>`;

function sponsorHTML(office) {
  const terms = (s) => `<ul class="life-list"><li><span>${t("Fixed, per season")}</span><b>${esc(formatMoney(s.fixed))}</b></li>${s.major ? `<li><span>${t("Per Major or Worlds played")}</span><b>${esc(formatMoney(s.major))}</b></li>` : ""}${s.title ? `<li><span>${t("Per Major or Worlds won")}</span><b>${esc(formatMoney(s.title))}</b></li>` : ""}</ul>`;
  if (office.sponsor) {
    return `<section class="office-card"><h3>${t("Main sponsor")}</h3><p><b>${esc(office.sponsor.name)}</b> · ${t("{n} season(s) left", { n: office.sponsor.seasons })}</p>${terms(office.sponsor)}</section>`;
  }
  const prestige = office.sponsorOffers[0]?.prestige;
  const offers = office.sponsorOffers.map((o) => `<article class="office-offer"><p class="flow-kicker">${t(SPONSOR_LABEL[o.kind])}</p><h4>${esc(o.name)}</h4>${terms(o)}<p class="hint">${t("{n} season(s)", { n: o.seasons })}</p>${button("sponsor", o.id, t("Sign"), { cls: "btn--primary" })}</article>`).join("");
  return `<section class="office-card office-card--wide"><h3>${t("Main sponsor")}</h3>${offers ? `<p class="hint">${t("Choose one: a safe amount, or bonuses if you win.")}${prestige ? ` ${t("Your titles and stars raise these offers by {n} %.", { n: prestige })}` : ""}</p><div class="office-offers">${offers}</div>` : `<p class="hint">${t("New offers arrive after the Worlds.")}</p>`}</section>`;
}

function facilitiesHTML(office, budget) {
  const rows = Object.keys(FACILITY_LABEL).map((k) => {
    const cost = facilityCost(office, k);
    return `<li class="office-row"><div><b>${t(FACILITY_LABEL[k])}</b> <span class="dim">${t("level {n} / {max}", { n: office.facilities[k], max: OFFICE.facilities.costs.length })}</span><small>${t(FACILITY_HELP[k], { n: FACILITY_VALUE[k] })}</small></div>
      ${cost == null ? `<span class="role">${t("Top level")}</span>` : button("facility", k, t("Upgrade ({cost})", { cost: formatMoney(cost) }), { disabled: budget < cost })}</li>`;
  }).join("");
  return `<section class="office-card"><h3>${t("Facilities")}</h3><ul class="office-list">${rows}</ul><p class="hint">${t("Upkeep: {cost} per level and per season.", { cost: formatMoney(officePrice(office, OFFICE.facilities.upkeep)) })}</p></section>`;
}

function staffHTML(office, budget) {
  const rows = Object.entries(OFFICE.staff).map(([k, s]) => {
    const on = office.staff.includes(k);
    const salary = officePrice(office, s.salary);
    return `<li class="office-row"><div><b>${t(STAFF_LABEL[k])}</b> <span class="dim">${t("{cost} per season", { cost: formatMoney(salary) })}</span><small>${t(STAFF_HELP[k])}</small></div>
      ${button("staff", k, t(on ? "Let go" : "Hire"), { cls: on ? "btn--quiet" : "btn--secondary", disabled: !on && budget < salary })}</li>`;
  }).join("");
  return `<section class="office-card"><h3>${t("Staff")}</h3><ul class="office-list">${rows}</ul></section>`;
}

function bootcampHTML(office, budget) {
  const next = nextBigEvent();
  if (!next) return "";
  const cost = officePrice(office, OFFICE.bootcamp.cost);
  const booked = office.bootcamp === next;
  return `<section class="office-card"><h3>${t("Bootcamp")}</h3><p>${t("+{n} team rating during {event}, but {fatigue} more fatigue. Lost if you do not qualify.", { n: OFFICE.bootcamp.rating, event: t(CAMP_LABEL[next]), fatigue: OFFICE.bootcamp.fatigue })}</p>
    ${booked ? `<p><b>${t("Booked for {event}.", { event: t(CAMP_LABEL[next]) })}</b></p>` : button("bootcamp", next, t("Book ({cost})", { cost: formatMoney(cost) }), { disabled: budget < cost })}</section>`;
}

/** Comptes : trésorerie de fin de saison en courbe, recettes et dépenses de la dernière saison, détail en tableau. */
function accountsHTML(office) {
  const list = office.accounts;
  if (!list.length) return `<section class="office-card office-card--wide"><h3>${t("Accounts")}</h3><p class="hint">${t("Your first accounts arrive at the end of the season.")}</p></section>`;
  const last = list.at(-1);
  const W = 560;
  const H = 150;
  const values = [list[0].start, ...list.map((a) => a.end)];
  const hi = Math.max(...values, 0);
  const lo = Math.min(...values, 0);
  const x = (i) => 44 + (i * (W - 60)) / Math.max(1, values.length - 1);
  const y = (v) => 14 + ((hi - v) * (H - 40)) / Math.max(1, hi - lo);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const dots = values.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4"><title>${i ? seasonYear(list[i - 1].season) : t("Start")} : ${formatMoney(v)}</title></circle>`).join("");
  const labels = list.map((a, i) => (i === 0 || i === list.length - 1 ? `<text x="${x(i + 1).toFixed(1)}" y="${H - 6}" text-anchor="middle">${seasonYear(a.season)}</text>` : "")).join("");
  const chart = `<figure class="office-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t("Cash at the end of each season"))}"><line x1="44" x2="${W - 16}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/><text x="38" y="${(y(hi) + 4).toFixed(1)}" text-anchor="end">${esc(formatMoney(hi))}</text>${lo < 0 ? `<text x="38" y="${(y(lo) + 4).toFixed(1)}" text-anchor="end">${esc(formatMoney(lo))}</text>` : ""}<polyline points="${points}"/>${dots}${labels}</svg><figcaption>${t("Cash at the end of each season")}</figcaption></figure>`;
  const max = Math.max(...Object.values(last.lines).map(Math.abs), 1);
  const bars = Object.entries(last.lines).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><th scope="row">${t(ACCOUNT_LABEL[k] ?? k)}</th><td><span class="office-bar${v < 0 ? " is-out" : ""}" style="width:${((100 * Math.abs(v)) / max).toFixed(1)}%"></span></td><td class="num">${v < 0 ? "−" : "+"}${esc(formatMoney(Math.abs(v)))}</td></tr>`).join("");
  return `<section class="office-card office-card--wide"><h3>${t("Accounts")}</h3>${chart}
    <h4>${t("Season {year}: from {start} to {end}", { year: seasonYear(last.season), start: formatMoney(last.start), end: formatMoney(last.end) })}</h4>
    <table class="office-accounts"><tbody>${bars}</tbody></table></section>`;
}

// ---------- Ordinateur : tout le bureau sur un écran ----------
const dialHTML = (label, value, help, bad = false, extra = "", unit = " %") => `<div class="desk-dial${bad ? " is-bad" : ""}" title="${esc(help)}"><b>${value}<small>${unit}</small></b><div><h3>${label}</h3><span class="bar"><i style="width:${value}%"></i></span></div>${extra}</div>`;

/** Visage d'un membre du staff : toujours le même dans un club. */
function staffFace(team, role) {
  const i = Object.keys(OFFICE.staff).indexOf(role);
  return faceHTML({ id: `staff-${role}-${team.id}`, name: role, teamId: team.id, nationality: ["fr", "de", "es", "gb-eng"][i], age: 32 + i * 5 }, "xl");
}

function cashHTML(office, budget) {
  const last = office.accounts.at(-1);
  const lines = Object.entries(last ? last.lines : office.ledger).filter(([, v]) => v).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...lines.map(([, v]) => Math.abs(v)), 1);
  const rows = lines.map(([k, v]) => `<li${v < 0 ? ' class="is-out"' : ""}><span>${t(ACCOUNT_LABEL[k] ?? k)}</span><b>${v < 0 ? "−" : "+"}${esc(formatMoney(Math.abs(v)))}</b><i style="width:${((100 * Math.abs(v)) / max).toFixed(1)}%"></i></li>`).join("");
  return `<section class="tile desk-cash"><header><h3>${last ? t("Accounts of {year}", { year: seasonYear(last.season) }) : t("Accounts")}</h3><b>${esc(formatMoney(Math.round(budget)))}</b></header>
    ${rows ? `<ul>${rows}</ul>` : `<p class="hint">${t("Your first accounts arrive at the end of the season.")}</p>`}${last ? foldButton("office-accounts", t("Every account")) : ""}</section>`;
}

function deskHTML(office, team, budget) {
  const goal = tr(teamGoal(team, state.teams, state.players));
  const jobs = state.career.jobOffers?.length ? button("jobs", "", t("{n} offer(s)", { n: state.career.jobOffers.length }), { cls: "btn--primary" }) : "";
  const staff = Object.entries(OFFICE.staff).map(([k, s]) => {
    const on = office.staff.includes(k);
    const salary = officePrice(office, s.salary);
    return `<article class="desk-staff${on ? " is-on" : ""}"><span class="fx">${staffFace(team, k)}</span><div><h3>${t(STAFF_LABEL[k])}</h3><p>${t(STAFF_HELP[k])}</p>${button("staff", k, on ? `${t("Let go")} · ${formatMoney(salary)}` : t("Hire, {cost}", { cost: formatMoney(salary) }), { cls: on ? "btn--quiet" : "btn--secondary", disabled: !on && budget < salary })}</div></article>`;
  }).join("");
  const rooms = Object.keys(FACILITY_LABEL).map((k) => {
    const cost = facilityCost(office, k);
    const level = office.facilities[k];
    return `<li><div><h3>${t(FACILITY_LABEL[k])}</h3><p>${t(FACILITY_HELP[k], { n: FACILITY_VALUE[k] })}</p><span class="desk-level" role="img" aria-label="${t("level {n} / {max}", { n: level, max: OFFICE.facilities.costs.length })}">${OFFICE.facilities.costs.map((_, i) => `<i${i < level ? ' class="is-on"' : ""}></i>`).join("")}</span></div>${cost == null ? `<span class="role">${t("Top level")}</span>` : button("facility", k, formatMoney(cost), { disabled: budget < cost })}</li>`;
  }).join("");
  return `<div class="desk"><div class="desk-main">
      <div class="desk-dials">${dialHTML(t("Board"), office.confidence, `${t("Season goal: {goal}.", { goal })} ${firingHint()}`, office.confidence < OFFICE.board.warn && !ownsClub(state.career))}${dialHTML(t("Supporters"), office.fans, t("Results and stars bring fans. They buy shirts and attract sponsors, but a popular club forgives failure less."))}${dialHTML(t("Your reputation"), managerReputation().total, t("Reputation: titles and the players you managed. The higher it is, the bigger the clubs that call you after the Worlds."), false, jobs, " / 100")}</div>
      ${sponsorHTML(office)}<div class="desk-team">${staff}</div></div>
    <div class="desk-side">${cashHTML(office, budget)}<section class="tile desk-rooms"><h2>${t("Facilities")}</h2><ul>${rooms}</ul></section>${bootcampHTML(office, budget)}${formerNameHTML(budget)}</div></div>
    ${office.accounts.length ? `<dialog id="office-accounts" class="fold"><div class="fold-body"><button type="button" class="btn btn--quiet fold-close" data-fold-close>${t("Close")}</button>${accountsHTML(office)}</div></dialog>` : ""}`;
}

/** Offres de poste d'autres clubs (intersaison), et parcours du manager. */
function jobsHTML() {
  const { jobs = [], jobOffers = [] } = state.career;
  const rep = managerReputation().total;
  const offers = jobOffers.length ? `<div class="callout"><p>${t("{n} club(s) want you as manager.", { n: jobOffers.length })}</p>${button("jobs", "", t("See the offers"), { cls: "btn--primary" })}</div>` : "";
  const past = jobs.map((j) => `<li><span>${teamLinkHTML(j.teamId)}</span><span>${t("until {year}", { year: seasonYear(j.until) })}${j.fired ? ` · ${t("dismissed")}` : ""}</span></li>`).join("");
  return `<section class="office-card"><h3>${t("Your career")}</h3>${meter(rep)}<p class="hint">${t("Reputation: titles and the players you managed. The higher it is, the bigger the clubs that call you after the Worlds.")}</p>${offers}${past ? `<ul class="life-list">${past}</ul>` : ""}</section>`;
}

export function renderOffice() {
  const team = teamById(state.career.userTeamId);
  const el = $("office");
  if (!isOrg(team)) return (el.innerHTML = proPathHTML() || `<p class="hint">${t("Your team has no org: no board, no sponsors, no staff. Turn pro first.")}</p>`);
  const office = officeOf(state.career);
  const budget = state.career.budgets[team.id] ?? 0;
  const said = notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : "";
  if (isTabbed()) return (el.innerHTML = `${said}${deskHTML(office, team, budget)}`);
  el.innerHTML = `${said}
    <div class="office-grid">${boardHTML(office, team)}${formerNameHTML(budget)}${fansHTML(office)}${jobsHTML()}${sponsorHTML(office)}${facilitiesHTML(office, budget)}${staffHTML(office, budget)}${bootcampHTML(office, budget)}${accountsHTML(office)}</div>`;
}

/** Pastille de l'onglet : sponsor à choisir, poste proposé ou org prête à être fondée. */
export const officeAlert = () => Boolean(proProgress()?.ready || state.career?.office && ((!state.career.office.sponsor && state.career.office.sponsorOffers.length) || state.career.jobOffers?.length));

// ---------- Changer de club ----------

let dialog = null;
/** Fenêtre des postes proposés. Remercié, le manager doit en choisir un : elle s'ouvre seule et ne se ferme pas. */
export function openJobs(onChoose) {
  const career = state.career;
  if (!career?.jobOffers?.length || dialog?.open) return;
  dialog ??= document.body.appendChild(document.createElement("dialog"));
  const d = dialog;
  d.className = "release-dialog jobs-dialog";
  d.oncancel = (e) => career.fired && e.preventDefault();
  const cards = career.jobOffers.map((id) => {
    const team = teamById(id);
    const style = styleOf(team);
    return `<li class="office-offer"><div class="jobs-club">${logoHTML(team)}<b>${esc(team.name)}</b><small>${esc(team.region)}</small></div>
      <ul class="life-list"><li><span>${t("Team rating")}</span><b>${Math.round(team.rating)}</b></li><li><span>${t("Budget")}</span><b>${esc(formatMoney(Math.round(career.budgets[id] ?? 0)))}</b></li>${style ? `<li><span>${t("Ambition")}</span><b>${tr(style.label)}</b></li>` : ""}</ul>
      <button value="${esc(id)}" class="btn btn--primary">${t("Take the job")}</button></li>`;
  }).join("");
  d.innerHTML = `<form method="dialog"><h2>${t(career.fired ? "The board has dismissed you" : "Other clubs want you")}</h2>
    <p>${career.fired ? t("Your time at {team} is over. These clubs offer you a new start.", { team: esc(teamById(career.fired.teamId)?.name ?? "") }) : t("If you leave, your current club and its academy go to a new manager.")}</p>
    <ul class="office-offers">${cards}</ul>
    ${career.fired ? "" : `<div class="release-actions"><button value="stay" class="btn btn--secondary">${t("Stay at my club")}</button></div>`}</form>`;
  d.onclose = () => d.returnValue && onChoose(d.returnValue);
  d.returnValue = "";
  d.showModal();
}

/** onAction(kind, id) : fait l'action, sauvegarde, redessine ; renvoie un message ou null. */
export function initOffice(onAction) {
  act = onAction;
  $("office").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-office]");
    if (!btn) return;
    if (btn.dataset.office === "turnPro") return openFounding((name) => act("turnPro", name));
    notice = act(btn.dataset.office, btn.dataset.id) ?? "";
    renderOffice();
  });
}
