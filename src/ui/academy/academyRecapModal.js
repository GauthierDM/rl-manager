// @ts-check
// Fenêtre « Academy info » ouverte depuis la fiche équipe (ui/teamSheet.js) : titres du circuit académique,
// jeunes promus et leur saison actuelle (club, OVR, stats). Données : sim/academyRecap.js. Affichage seulement.
import { state } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { seasonYear } from "../../domain/history/honours.js";
import { noteOf } from "../../domain/competition/match/stats.js";
import { academyRecap, hasAcademyRecap } from "../../domain/academy/academyRecap.js";
import { liveRun } from "../../app/liveSeason.js";
import { lastSeason } from "../../app/career.js";
import { playerNameHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { ratingPill, teamLinkHTML } from "../components/teamLink.js";

/** @typedef {import("../../domain/academy/academyRecap.js").AcademyRecap} AcademyRecap */
/** @typedef {import("../../domain/academy/academyRecap.js").PromotedAlumnus} PromotedAlumnus */

/** Libellés des titres du circuit académique, par type. */
const KIND_LABEL = { open: "Academy Opens won", major: "Academy Majors won", worlds: "Academy Worlds won" };

/** Stats affichées : saison en cours dès qu'elle a commencé, sinon la dernière jouée (comme la fiche équipe). */
function shownSeason() {
  const live = liveRun()?.seasonStats;
  return live ? { stats: live, label: t("Current season") } : { stats: lastSeason()?.players ?? {}, label: t("Last season") };
}

/** Pastille « i » de la case (SVG, pas d'emoji). */
const INFO_ICON = `<svg class="ts-academy-icon" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5"/><path d="M10 9v5M10 6.2v.1"/></svg>`;

/**
 * Case « Academy info » de la fiche équipe : cliquable si le club a une académie (ou en a eu une),
 * sinon grisée avec « No academy ».
 * @param {any} team
 */
export function academyInfoButtonHTML(team) {
  if (!hasAcademyRecap(team.id)) {
    return `<button type="button" class="ts-academy" disabled title="${esc(t("This club has no academy."))}">${INFO_ICON}<span><b>${t("Academy")}</b><small>${t("No academy")}</small></span></button>`;
  }
  const r = academyRecap(team.id);
  const meta = [
    t("{n} titles", { n: r.titles.total }),
    t("{n} promoted", { n: r.promoted.length }),
    ...(r.active ? [] : [t("Closed")]),
  ].join(" · ");
  const label = t("Open the {team} academy recap", { team: team.name });
  return `<button type="button" class="ts-academy" data-academy-recap="${esc(team.id)}" title="${esc(label)}">${INFO_ICON}<span><b>${t("Academy info")}</b><small>${esc(meta)}</small></span></button>`;
}

/** Ligne « où il est maintenant » d'un ancien jeune. */
function nowHTML(/** @type {PromotedAlumnus} */ a) {
  if (a.status === "club" && a.teamId) return teamLinkHTML(a.teamId);
  if (a.status === "coach") return a.teamId ? `${esc(t("Coach"))} · ${teamLinkHTML(a.teamId)}` : esc(t("Free coach"));
  if (a.status === "retired") return `<span class="dim">${esc(t("Retired"))}</span>`;
  if (a.status === "free") return `<span class="dim">${esc(t("Free agent"))}</span>`;
  return `<span class="dim">-</span>`;
}

function promotedRow(/** @type {PromotedAlumnus} */ a) {
  const person = { id: a.id, name: a.name, nationality: /** @type {any} */ (state.players)[a.id]?.nationality };
  const s = a.stats;
  const at = [
    String(seasonYear(a.promotedSeason)),
    ...(a.promotedAge != null ? [t("{age} y.o.", { age: a.promotedAge })] : []),
    ...(a.promotedOvr != null ? [`${a.promotedOvr} OVR`] : []),
  ].join(" · ");
  const num = (/** @type {number | undefined} */ v) => `<td class="num">${s ? v ?? 0 : `<span class="dim">-</span>`}</td>`;
  return `<tr><td><b>${state.players[a.id] ? playerNameHTML(state.players[a.id]) : playerNameHTML(person)}</b></td><td class="ar-when">${esc(at)}</td><td>${nowHTML(a)}</td><td class="num">${a.age ?? "-"}</td><td class="num">${a.ovr != null ? ratingPill(a.ovr) : `<span class="dim">-</span>`}</td>${num(s?.games)}${num(s?.goals)}${num(s?.saves)}${num(s?.mvps)}<td class="num">${noteOf(s)}</td></tr>`;
}

function titlesHTML(/** @type {AcademyRecap} */ r) {
  if (!r.titleList.length) return `<p class="hint">${t("No academy circuit title yet.")}</p>`;
  const items = r.titleList
    .map((x) => `<li class="ar-title ar-title--${x.kind}"><span class="ar-year">${seasonYear(x.season)}</span> ${esc(tr(x.title))}</li>`)
    .join("");
  return `<ul class="ar-titles">${items}</ul>`;
}

/** Contenu de la fenêtre. */
export function academyRecapHTML(/** @type {string} */ teamId) {
  const team = state.teams.find((x) => x.id === teamId) ?? /** @type {any} */ (state).formerTeams?.find((/** @type {any} */ x) => x.id === teamId);
  if (!team) return "";
  const shown = shownSeason();
  const r = academyRecap(teamId, shown.stats);
  const sub = r.active
    ? [
        r.founded != null ? t("Founded in {year}", { year: seasonYear(r.founded) }) : "",
        r.region ? t("Recruits in {region}", { region: r.region }) : "",
        t("{n} young players", { n: r.players }),
      ].filter(Boolean).join(" · ")
    : t("Academy closed: its record is kept.");
  const fig = (/** @type {string} */ label, /** @type {number} */ value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const rows = r.promoted.map(promotedRow).join("");
  const table = rows
    ? `<div class="scroll"><table class="sheet ar-table">
        <thead><tr><th>${t("Player")}</th><th>${t("Promoted")}</th><th>${t("Now")}</th><th class="num">${t("Age")}</th><th class="num">OVR</th><th class="num">${t("Games")}</th><th class="num">${t("Goals")}</th><th class="num">${t("Saves")}</th><th class="num">MVP</th><th class="num">${t("Note")}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <p class="hint">${t("Stats: {season}. Click a name to open the player sheet.", { season: shown.label })}</p>`
    : `<p class="hint">${t("No player promoted from this academy yet.")}</p>`;
  return `<header class="ts-head">
      ${logoHTML(team)}
      <div class="ts-id">
        <h2>${t("{team} academy", { team: esc(team.name) })}${r.isUser ? ` <span class="tag">${t("Your club")}</span>` : ""}</h2>
        <p class="dim">${esc(sub)}</p>
      </div>
      <button type="button" class="btn btn--quiet ts-close" data-close autofocus aria-label="${t("Close")}">✕</button>
    </header>
    <dl class="summary-figures ts-figures">
      ${fig(t(KIND_LABEL.open), r.titles.open)}
      ${fig(t(KIND_LABEL.major), r.titles.major)}
      ${fig(t(KIND_LABEL.worlds), r.titles.worlds)}
      ${fig(t("Players promoted"), r.promoted.length)}
    </dl>
    <section class="ar-block"><h3>${t("Academy circuit titles")}</h3>${titlesHTML(r)}</section>
    <section class="ar-block"><h3>${t("Promoted to the first team")}</h3>${table}</section>`;
}

/** @type {HTMLDialogElement | null} */
let dialog = null;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "team-dialog academy-recap-dialog";
  dialog.addEventListener("click", (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    if (el === dialog || el.closest?.("[data-close]")) return dialog?.close();
    // Nom d'équipe : la fiche équipe (dessous) est redessinée, on ferme le récap pour la laisser voir.
    if (el.closest?.("[data-team-id]")) dialog?.close();
  });
  document.body.append(dialog);
  return dialog;
}

/** Ouvre le récap de l'académie d'une équipe (par id), au-dessus de la fiche équipe. */
export function openAcademyRecap(/** @type {string} */ teamId) {
  const html = academyRecapHTML(teamId);
  if (!html) return;
  const d = ensureDialog();
  d.innerHTML = html;
  if (d.open) d.close();
  d.showModal();
  d.scrollTop = 0;
}
