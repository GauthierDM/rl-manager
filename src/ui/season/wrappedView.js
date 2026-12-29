// Fin de saison en plein écran, une image à la fois (Gauthier, 26/12/2026 : « une espèce de Spotify Wrapped »).
// Clic, espace, Entrée ou flèches pour avancer. Les chiffres viennent de domain/history/seasonRecap.js.
import { t, tr } from "../../shared/i18n/i18n.js";
import { esc, formatMoney, ordinal, topText } from "../../shared/format.js";
import { state, teamById } from "../../app/state.js";
import { seasonYear } from "../../domain/history/honours.js";
import { findPerson } from "../../domain/history/people.js";
import { mateTraits, seasonRecap } from "../../domain/history/seasonRecap.js";
import { SEASON_STEPS } from "../../domain/competition/season/seasonRunner.js";
import { OFFICE } from "../../domain/rules/officeRules.js";
import { amateurTeam } from "../../domain/competition/season/amateurs.js";
import { faceHTML, faceThen } from "../components/face.js";
import { logoHTML } from "../components/logo.js";
import { ACCOUNT_LABEL } from "../club/officeView.js";
import { AWARD_LABELS } from "../club/homeView.js";
import { everyLeaver } from "../../domain/academy/academy.js";
import { academyYear } from "../../domain/academy/academyHonours.js";
import { academyRecordsOf } from "../../domain/academy/academyRecords.js";
import { cup } from "../club/historyView.js";
import { academyCupSvg } from "../components/academyCup.js";
import { downloadSeasonCard, drawSeasonCard } from "./seasonCard.js";

const person = (id) => findPerson(id)?.person;
const name = (id) => esc(person(id)?.name ?? "");
const face = (season, id) => `<span class="fx">${person(id) ? faceHTML(person(id), "xl", faceThen(season, id)) : ""}</span>`;
const clubOf = (id) => teamById(id) ?? amateurTeam(id);

const TRAIT = {
  goals: (v) => t("{n} % of the team's goals.", { n: v }), saves: () => t("The most saves in the team."), assists: () => t("The most assists in the team."),
  games: (v) => t("{n} % of the team's goals.", { n: v }), note: (v) => t("{n} saves to keep the team alive.", { n: v }),
};
/** Hauteur d'une barre selon la place : la victoire en haut, un échec en qualifications tout en bas. */
const heightOf = (range) => (range ? Math.max(8, 100 - 17 * Math.log2(range[1])) : 2);

function coverHTML(season, r) {
  return { tone: "blue", cls: "wr-cover", html: `<h2>${t("Your {year} season", { year: seasonYear(season.season) })}</h2><p>${t("{steps} stages, {games} games, {goals} goals. Let's rewind.", { steps: SEASON_STEPS.length, games: r.games, goals: r.goals })}</p><div class="wr-trio">${r.mates.map((m) => face(season, m.id)).join("")}</div>` };
}

function trioHTML(season, r) {
  if (!r.mates.length) return null;
  const traits = mateTraits(r.mates);
  // Le meilleur est en tête (seasonRecap) : cadre doré.
  const stats = (m) => `<dl>${[["Goals", m.goals], ["Assists", m.assists], ["Saves", m.saves], ["Games", m.games]].map(([k, v]) => `<div><dd>${v}</dd><dt>${t(k)}</dt></div>`).join("")}</dl>`;
  const header = (m) => `<header><h3>${name(m.id)}</h3><b>${m.note.toFixed(2)}</b></header>`;
  const cards = r.mates.slice(0, 3).map((m, i) => `<article class="${i ? "" : "is-mvp"}">${i ? "" : `<em>${t("Team MVP")}</em>`}${face(season, m.id)}<div>${header(m)}
      ${stats(m)}<p>${TRAIT[traits[m.id].key](traits[m.id].value)}</p></div></article>`).join("");
  // Remplaçants, partis en cours de saison, coach entré en jeu : une rangée de cartes plus petites sous le trio.
  const others = r.mates.slice(3).map((m) => `<article>${face(season, m.id)}<div>${header(m)}${stats(m)}</div></article>`).join("");
  // Jusqu'à cinq sur une ligne ; au-delà deux lignes, sinon les noms sont coupés.
  const n = r.mates.length - 3, cols = n > 5 ? Math.ceil(n / 2) : Math.max(3, n);
  const title = others ? t("Everyone who played for you") : t("Your trio, player by player");
  return { tone: "blue", cls: `wr-mates${others ? " has-others" : ""}`, html: `<h2>${title}</h2><div class="wr-cards">${cards}</div>${others ? `<div class="wr-others" style="--cols:${cols}">${others}</div>` : ""}` };
}

/** Trophée posé sur chaque tournoi gagné, le même qu'au Panthéon. */
const CUP_OF = { open: "opens", major: "majors", ewc: "ewc", challengers: "challengers", worlds: "worlds" };

function roadHTML(r) {
  if (!r.best) return null;
  const won = r.best.range[1] === 1;
  const trophy = (/** @type {any} */ e) => (e.range?.[1] === 1 && CUP_OF[e.kind] ? cup(CUP_OF[e.kind]) : "");
  const bars = r.events.map((e) => `<li class="${e === r.best ? "is-best" : e.range ? "" : "is-out"}"><b>${trophy(e)}${e.range ? topText(e.range) : t("Absent")}</b><i style="height:${heightOf(e.range).toFixed(1)}%"></i><span>${esc(tr(e.name))}</span></li>`).join("");
  return { tone: "dark", cls: "wr-road", html: `<h2>${t(won ? "Your peak: {event}, won" : "Your peak: {place}, {event}", { event: esc(tr(r.best.name)), place: topText(r.best.range) })}</h2><ol>${bars}</ol>` };
}

function duelHTML(r) {
  const side = (rival, title) => (rival ? `<section><h2>${title}</h2><div>${logoHTML(clubOf(rival.teamId))}<p><b>${rival.w}-${rival.l}</b><strong>${esc(clubOf(rival.teamId)?.name ?? "")}</strong></p></div></section>` : "");
  const html = `${side(r.nemesis, t("Your bogey team in BO"))}${side(r.victim, t("Your favourite victim in BO"))}`;
  return html ? { tone: "red", cls: "wr-duel", html } : null;
}

/** L'académie (Gauthier, 28/12/2026) : ses titres, la progression de chaque jeune et ceux dont l'avenir est à décider. */
function academySlideHTML(season) {
  const { career } = state, team = season.userTeamId ?? career.userTeamId;
  const year = career.academy && team === career.userTeamId ? academyYear(academyRecordsOf(career)[team], season.season, career.academy.players, team) : null;
  if (!year?.kids.length) return null;
  const leaving = new Set(everyLeaver().map((p) => p.id));
  const cups = ["worlds", "major", "open"].filter((k) => year.titles[k]).map((k) => `<span>${academyCupSvg(k, 4)}<b>${year.titles[k] > 1 ? `×${year.titles[k]}` : ""}</b></span>`).join("");
  const cards = year.kids.map(({ kid, from, to, goals, note }) => `<article><span class="fx">${faceHTML(kid, "xl")}</span><div><header><h3>${esc(kid.name)}</h3><b>${from && from !== to ? `<small>${from}</small> ` : ""}${to}</b></header>
      <p>${note == null ? t("On the bench") : t("note {note}, {goals} goals", { note: note.toFixed(2), goals })}</p>${leaving.has(kid.id) ? `<p class="is-warn">${t("His future is to decide")}</p>` : ""}</div></article>`).join("");
  const title = cups ? t("Your academy wins {n} titles", { n: year.titles.open + year.titles.major + year.titles.worlds }) : t("Your academy finishes {place} in the world", { place: ordinal(year.place) });
  return { tone: "blue", cls: "wr-mates wr-academy", html: `<h2>${title}${cups}</h2><div class="wr-cards">${cards}</div>` };
}

function moneyHTML(season) {
  const year = state.career.office?.accounts?.find((a) => a.season === season.season);
  if (!year) return null;
  const lines = Object.entries(year.lines).filter(([, v]) => v).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...lines.map(([, v]) => Math.abs(v)), 1);
  const income = Object.values(year.lines).filter((v) => v > 0).reduce((a, b) => a + b, 0);
  const wages = Math.abs(year.lines.salaries ?? 0);
  const rows = lines.map(([k, v]) => `<li class="${v < 0 ? "is-out" : ""}"><span>${t(ACCOUNT_LABEL[k] ?? k)}</span><b>${v < 0 ? "−" : "+"}${esc(formatMoney(Math.abs(v)))}</b><i style="width:${((100 * Math.abs(v)) / max).toFixed(1)}%"></i></li>`).join("");
  return { tone: "amber", cls: "wr-money", html: `<div><h2>${t("You finish with {amount}", { amount: esc(formatMoney(year.end)) })}</h2>${income && wages ? `<p>${t("Salaries took {n} % of what the club earned.", { n: Math.round((100 * wages) / income) })}</p>` : ""}</div><ul>${rows}</ul>` };
}

function boardHTML(r) {
  const b = r.board;
  if (!b) return null;
  const out = b.fired, thin = b.to < OFFICE.board.warn && !b.owner;
  const move = b.to > b.from ? "The board trusted you at {from} %, it goes up to {to} %." : b.to < b.from ? "The board trusted you at {from} %, it goes down to {to} %." : "The board still trusts you at {to} %.";
  return { tone: out || thin ? "red" : "lime", cls: "wr-board", html: `<div><p>${t("The board has voted")}</p><h2>${t(out ? "You are dismissed." : thin ? "You are on thin ice." : "You stay.")}</h2><p>${t(b.met ? "Goal reached: {goal}." : "Goal missed: {goal}.", { goal: esc(tr(b.goal)) })}</p><p>${t(move, { from: b.from, to: b.to })}</p></div><b>${b.to}<small> %</small></b>` };
}

function awardsHTML(season) {
  const list = (season.awards ?? []).filter((a) => person(a.playerId)).slice(0, 5);
  if (!list.length) return null;
  const mine = new Set(Object.entries(season.players ?? {}).filter(([, s]) => s.teamIds?.includes(season.userTeamId)).map(([id]) => id));
  return { tone: "blue", cls: "wr-awards", html: `<h2>${t("The best in the world this year")}</h2><p>${t("{year} champion", { year: seasonYear(season.season) })} : <b>${esc(clubOf(season.champion)?.name ?? "")}</b></p><div class="wr-cards">${list.map((a) => `<article class="${mine.has(a.playerId) ? "is-mine" : ""}">${face(season, a.playerId)}<div><small>${t(AWARD_LABELS[a.kind].label)}</small><h3>${name(a.playerId)}</h3></div></article>`).join("")}</div>` };
}

const cardHTML = (season) => ({
  tone: "dark", cls: "wr-end", html: `<div class="wr-card" role="img" aria-label="${t("Card of the {year} season", { year: seasonYear(season.season) })}"></div><div><h2>${t("Your season in one card")}</h2><p>${t("One per season, kept in your hall of fame.")}</p>
    <div class="actions"><button type="button" class="btn btn--primary" data-wrap="close">${t("Prepare {year}", { year: seasonYear(season.season + 1) })}</button><button type="button" class="btn btn--secondary" data-wrap="save">${t("Download as an image")}</button></div></div>`,
});

let dialog = null;

/** Montre le bilan de la saison. La promesse se tient quand la fenêtre se ferme. */
export function openWrapped(season) {
  const team = teamById(season.userTeamId ?? state.career.userTeamId);
  if (!team || !season.splits) return Promise.resolve();
  const recap = seasonRecap(season, team, state.teams);
  const slides = [coverHTML(season, recap), trioHTML(season, recap), roadHTML(recap), duelHTML(recap), academySlideHTML(season), moneyHTML(season), boardHTML(recap), awardsHTML(season), cardHTML(season)].filter(Boolean);
  let at = 0;
  dialog ??= document.body.appendChild(Object.assign(document.createElement("dialog"), { className: "wrapped" }));
  const d = dialog;
  const show = () => {
    const s = slides[at], last = at === slides.length - 1;
    d.dataset.tone = s.tone;
    d.setAttribute("aria-label", t("Season recap, {n} of {total}", { n: at + 1, total: slides.length }));
    d.innerHTML = `<nav aria-hidden="true">${slides.map((_, i) => `<i class="${i <= at ? "is-on" : ""}"></i>`).join("")}</nav><div class="wr-slide ${s.cls}">${s.html}</div>
      <footer>${last ? "" : `<button type="button" class="btn btn--quiet" data-wrap="close">${t("Skip")}</button>`}${at ? `<button type="button" class="btn btn--quiet" data-wrap="back">${t("Previous")}</button>` : ""}${last ? "" : `<button type="button" class="btn btn--primary" data-wrap="next">${t("Next")}</button>`}</footer>`;
    if (last) drawSeasonCard(season).then((canvas) => d.querySelector(".wr-card")?.replaceChildren(canvas));
    /** @type {HTMLElement | null} */ (d.querySelector(last ? '[data-wrap="close"]' : '[data-wrap="next"]'))?.focus();
  };
  const go = (n) => {
    at = Math.max(0, Math.min(slides.length - 1, at + n));
    show();
  };
  return new Promise((done) => {
    d.onclick = (e) => {
      const act = e.target.closest("[data-wrap]")?.dataset.wrap;
      if (act === "close") return d.close();
      if (act === "save") return void downloadSeasonCard(season);
      go(act === "back" ? -1 : 1);
    };
    d.onkeydown = (e) => {
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    d.onclose = () => {
      d.innerHTML = "";
      done(undefined);
    };
    show();
    d.showModal();
  });
}
