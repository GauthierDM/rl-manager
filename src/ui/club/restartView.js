// Repartir avec une petite équipe (Gauthier, 28/12/2026) : enveloppe sur le bandeau du titre, messages des équipes,
// grand écart avec le club actuel, puis confirmation. Règles : domain/clubs/managerJobs.js (drawRestartOffers).
import { state, teamById } from "../../app/state.js";
import { lastSeason } from "../../app/career.js";
import { restartOffers, worldTitlesHere } from "../../domain/clubs/managerJobs.js";
import { managerReputation } from "../../domain/clubs/reputation.js";
import { lineupIds, teamRating } from "../../domain/clubs/lineup.js";
import { isOrg, ovrOf } from "../../domain/players/players.js";
import { seasonYear } from "../../domain/history/honours.js";
import { esc, formatMoney, ordinal } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { bracketColors } from "../components/teamColor.js";
import { faceHTML } from "../components/face.js";
import { logoHTML } from "../components/logo.js";

const REGION = { EU: "Europe", NA: "North America", SAM: "South America", MENA: "Middle East and North Africa", OCE: "Oceania", APAC: "Asia-Pacific", SSA: "Sub-Saharan Africa" };
const regionName = (team) => tr(REGION[team.region] ?? team.region);
/** Mots de chaque équipe, un message différent par place dans la liste. */
const ORGLESS_WORDS = [
  "We have no org and no salary, and we always fall just short. You have already won everything. Come and do it again with us.",
  "Nobody here believes we can reach a Major. You could prove them all wrong.",
  "We train every evening, after class or work. With a manager like you, we could do this for a living.",
  "We are three friends with talent and nobody to guide us. What if your next title started here?",
  "Nobody ever looks at our region. With you, everyone would.",
  "We know every one of your finals by heart. Teach us how you do it.",
];
const ORG_WORDS = "Our results are sinking, and the money is going with them. We need someone who knows how to win.";

const MAIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3z"/><path d="m3 6 9 7 9-7"/></svg>';
const trioOf = (team) => lineupIds(team, state.players).slice(0, 3).map((id) => state.players[id]).filter(Boolean);
const starOf = (team) => [...trioOf(team)].sort((a, b) => ovrOf(b) - ovrOf(a))[0];

/** Les trois titulaires en buste, avec leur nom. */
export const trioHTML = (team) => `<ul class="bust-trio">${trioOf(team).map((p) => `<li>${faceHTML(p, "xl", { team })}<b>${esc(p.name)}</b></li>`).join("")}</ul>`;

/** Enveloppe du bandeau de fin de saison ; "" si personne n'a écrit. */
export function restartButtonHTML() {
  const n = restartOffers(state.career).length;
  if (!n) return "";
  const label = t("{n} teams are writing to you", { n });
  return `<button type="button" class="restart-mail" data-restart aria-label="${label}" title="${label}">${MAIL}<b>${n}</b></button>`;
}

/** Place de l'équipe dans sa région, la saison passée. */
function lastPlace(team) {
  const totals = lastSeason()?.totals ?? {};
  if (!(totals[team.id] > 0)) return null;
  return state.teams.filter((x) => x.region === team.region && (totals[x.id] ?? 0) > totals[team.id]).length + 1;
}
const facts = (team) => ({ level: Math.round(teamRating(team, state.players)), cash: formatMoney(Math.round(state.career.budgets[team.id] ?? 0)) });

// ---------- Fenêtre : messages -> grand écart -> confirmation ----------
/** @type {HTMLDialogElement | null} */
let dialog = null;
let at = { step: "inbox", pick: "" };

function inboxHTML(teams, team, mine) {
  const star = starOf(team), f = facts(team), place = lastPlace(team), year = seasonYear(state.career.season - 1);
  const words = tr(isOrg(team) ? ORG_WORDS : ORGLESS_WORDS[teams.indexOf(team)]);
  const list = teams.map((x) => `<button type="button" data-pick="${esc(x.id)}" aria-pressed="${x === team}"><span class="fx">${faceHTML(starOf(x), "xl", { team: x })}</span><span><b>${esc(x.name)}</b><small>${regionName(x)}</small></span>${logoHTML(x)}</button>`).join("");
  return `<div class="restart-inbox"><nav><h2>${t("{n} teams are writing to you", { n: teams.length })}</h2>${list}</nav>
    <span class="restart-face">${faceHTML(star, "xl", { team })}</span>
    <section><header>${logoHTML(team)}<div><h3>${esc(star?.name ?? team.name)}</h3><p>${esc(team.name)}, ${regionName(team)}, ${t(isOrg(team) ? "org in trouble" : "no org")}</p></div></header><blockquote>${esc(words)}</blockquote>
      <dl><div><dd>${f.level}</dd><dt>${t("Level")}</dt></div><div><dd>${f.cash}</dd><dt>${t("Cash")}</dt></div><div><dd>${place ? ordinal(place) : "–"}</dd><dt>${place ? t("in {region} in {year}", { region: team.region, year }) : t("no point in {year}", { year })}</dt></div></dl>
      <div class="actions"><button type="button" class="btn btn--primary" data-step="gap">${t("Compare with {team}", { team: esc(mine.name) })}</button><button type="button" class="btn btn--quiet" data-close>${t("Stay at {team}", { team: esc(mine.name) })}</button></div></section></div>`;
}

function gapHTML(teams, team, mine) {
  const a = facts(mine), b = facts(team), yes = (x) => t(x ? "Yes" : "No");
  const theirAcademy = Boolean(state.career.aiAcademies?.[team.id]);
  const rows = [[a.level, t("Level"), b.level], [worldTitlesHere(state.career), t("World titles"), (state.career.history ?? []).filter((h) => h.champion === team.id).length], [a.cash, t("Cash"), b.cash], [yes(state.career.academy), t("Academy"), yes(theirAcademy)], [mine.region, t("Region"), team.region]];
  const color = bracketColors([mine.id], mine.id)[mine.id];
  const picks = teams.map((x) => `<button type="button" data-pick="${esc(x.id)}" aria-pressed="${x === team}" aria-label="${esc(x.name)}" title="${esc(x.name)}">${logoHTML(x)}</button>`).join("");
  return `<div class="restart-gap"><section style="--c:${color}"><header>${logoHTML(mine)}<h2>${esc(mine.name)}</h2></header>${trioHTML(mine)}</section><section><header>${logoHTML(team)}<h2>${esc(team.name)}</h2></header><div class="restart-picks">${picks}</div>${trioHTML(team)}</section>
    <table><tbody>${rows.map(([x, label, y]) => `<tr><td>${x}</td><th scope="row">${label}</th><td>${y}</td></tr>`).join("")}</tbody></table>
    <footer><p>${t(isOrg(team) ? "A real org, with contracts and salaries to pay." : "An amateur team: it only becomes an org once it has turned pro.")}</p><button type="button" class="btn btn--secondary" data-step="inbox">${t("Back to the messages")}</button><button type="button" class="btn btn--secondary" data-close>${t("Stay at {team}", { team: esc(mine.name) })}</button><button type="button" class="btn btn--primary" data-step="sure">${t("Take {team}", { team: esc(team.name) })}</button></footer></div>`;
}

function sureHTML(team, mine) {
  const titles = worldTitlesHere(state.career), young = state.career.academy?.players?.length ?? 0;
  const row = (a, b) => `<li><b>${a}</b><span>${b}</span></li>`;
  const way = [["First amateur", "No org, no salaries, no contracts."], ["Then semi-pro", "A first local sponsor."], ["At last an org", "Contracts, sponsors and the whole market."]];
  return `<div class="restart-sure"><header>${logoHTML(team)}<h2>${t("Leave {from} for {to}?", { from: esc(mine.name), to: esc(team.name) })}</h2></header>
    <div class="restart-two"><section><h3>${t("You leave")}</h3><ul>${row(esc(mine.name), t("run by the AI, so an opponent"))}${row(facts(mine).cash, t("stays at the club"))}${state.career.academy ? row(t("The academy"), t(young === 1 ? "1 young player" : "{n} young players", { n: young })) : ""}</ul></section>
      <section><h3>${t("You keep")}</h3><ul>${row(t("Your reputation"), `${managerReputation().total} / 100`)}${row(t("Your {n} world titles", { n: titles }), t("in the Hall of fame"))}${row(t("Your best players"), t("in the Hall of fame"))}</ul></section></div>
    ${isOrg(team) ? "" : `<ol class="restart-way">${way.map(([a, b]) => `<li><b>${tr(a)}</b><p>${tr(b)}</p></li>`).join("")}</ol>`}
    <footer><p>${t("This choice is final.")}</p><button type="button" class="btn btn--secondary" data-step="gap">${t("Cancel")}</button><button type="button" class="btn btn--primary" data-take="${esc(team.id)}">${t("Take {team}", { team: esc(team.name) })}</button></footer></div>`;
}

function draw() {
  const teams = restartOffers(state.career).map(teamById).filter(Boolean), mine = teamById(state.career.userTeamId);
  const team = teams.find((x) => x.id === at.pick) ?? teams[0];
  if (!dialog || !team) return;
  dialog.className = `restart-dialog is-${at.step}`;
  dialog.innerHTML = at.step === "inbox" ? inboxHTML(teams, team, mine) : at.step === "gap" ? gapHTML(teams, team, mine) : sureHTML(team, mine);
}

/** Branche l'enveloppe. onTake(id) : prend l'équipe, sauvegarde et redessine. */
export function initRestart(onTake) {
  document.addEventListener("click", (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    if (el.closest?.("[data-restart]")) {
      dialog ??= document.body.appendChild(document.createElement("dialog"));
      at = { step: "inbox", pick: "" };
      draw();
      return void dialog.showModal();
    }
    if (!dialog?.open || !dialog.contains(el)) return;
    const { pick, step, take, close } = el.closest("button")?.dataset ?? {};
    if (take) {
      dialog.close();
      return void onTake(take);
    }
    if (close != null) return void dialog.close();
    if (!pick && !step) return;
    at = { step: step ?? at.step, pick: pick ?? at.pick };
    draw();
    // Le bouton cliqué vient d'être redessiné : le clavier reste au même endroit.
    /** @type {HTMLElement | null} */ (dialog.querySelector(pick ? '[aria-pressed="true"]' : ".btn--primary"))?.focus();
  });
}
