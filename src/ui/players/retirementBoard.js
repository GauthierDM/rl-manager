// @ts-check
// Pop-up « Retraites de l'intersaison » : tous les joueurs et coachs qui arrêtent, sur le modèle de « Qui va où ? »
// (ui/transferBoard.js), avec ce que devient chaque retraité (retraite complète, reconversion coach, engagé par un club).
// S'ouvre à la demande : bouton du panneau du mercato (fenêtre d'après-Worlds) et bouton de la pop-up d'adieu
// du club de l'utilisateur (ui/retirementModal.js). Affichage seulement : les retraites sont tirées dans sim/offseason.js.
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { seasonYear } from "../../domain/history/honours.js";
import { clubLegends } from "../../domain/history/clubLegends.js";
import { retirementRecap } from "../../domain/players/retirements.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { playerNameHTML } from "../components/flag.js";

/** @typedef {import("../../domain/players/retirements.js").Retiree} Retiree */
/** @typedef {import("../../domain/players/retirements.js").RetirementRecap} RetirementRecap */
/** @typedef {"region" | "all"} RecapFilter */

/** Libellé de ce que devient le retraité (badge de la carte). */
export const FATE_LABEL = {
  retired: "Retires for good",
  coachHired: "Now coach of {team}",
  coachFree: "Becomes a coach (free agent)",
  trainee: "Wants to coach, looks for an academy",
  coach: "Becomes a coach",
};

const FILTER_LABEL = { region: "{region} ({n})", all: "All regions ({n})" };

/** @type {HTMLDialogElement | null} */
let dialog = null;
/** @type {RecapFilter} */
let filter = "region";

/** Récap des retraites de la dernière intersaison jouée (null avant la première). */
export function lastRetirementRecap() {
  const career = state.career;
  const last = career?.history?.at(-1);
  if (!last) return null;
  const recap = retirementRecap({
    season: last.season,
    offseason: last.offseason,
    retired: career.retired ?? {},
    players: state.players,
    coachPool: career.coachPool ?? [],
    userTeamId: career.userTeamId,
  });
  // Une légende du club a droit aux mêmes adieux qu'une star (domain/history/clubLegends.js).
  const hall = new Set(clubLegends(career, career.userTeamId).map((l) => l.id));
  for (const r of recap.players) if (hall.has(r.id)) r.legend = true;
  return recap;
}

/** Nombre de retraites de la dernière intersaison (bouton du panneau du mercato). */
export function retirementCount() {
  const recap = lastRetirementRecap();
  return recap ? recap.players.length + recap.coaches.length : 0;
}

/** Texte de ce que devient le retraité. */
export function fateText(/** @type {Retiree} */ r) {
  const team = r.fateTeamId ? teamById(r.fateTeamId) : null;
  return t(FATE_LABEL[r.fate], { team: team?.name ?? "" });
}

/** Ligne « âge · OVR · saisons pro » (joueur) ou « âge · coaching » (coach). */
export function retireeMeta(/** @type {Retiree} */ r) {
  const parts = [t("{age} y.o.", { age: r.age })];
  if (r.ovr != null) parts.push(t("OVR {ovr}", { ovr: r.ovr }));
  if (r.coaching != null) parts.push(t("Coaching {n}", { n: r.coaching }));
  if (r.proYears) parts.push(t("{n} seasons as a pro", { n: r.proYears }));
  return parts.join(" · ");
}

/** Dernier club : logo + nom cliquable, ou étiquette quand il n'y en a pas (coach libre, club disparu). */
function lastClubHTML(/** @type {Retiree} */ r) {
  const team = r.teamId ? teamById(r.teamId) : null;
  if (team) return `<span class="tb-club">${logoHTML(team)}<span class="tb-club-text">${teamLinkHTML(team)}<small>${esc(team.region ?? "")}</small></span></span>`;
  const label = r.teamName || t(r.kind === "coach" ? "Without a club" : "No club");
  return `<span class="tb-club is-none"><span class="tb-dot" aria-hidden="true"></span><span>${esc(label)}</span></span>`;
}

/** Une carte : le retraité, son dernier club, ce qu'il devient. */
function retireeHTML(/** @type {Retiree} */ r) {
  const p = { id: r.id, name: r.name, nationality: r.nationality, region: r.region };
  const fateCls = r.fate === "retired" ? "" : " is-coach";
  const badges = [
    r.legend ? `<span class="tb-badge rb-legend">${t("Legend")}</span>` : "",
    r.kind === "coach" ? `<span class="tb-badge">${t("Coach")}</span>` : "",
  ].join("");
  return `<li class="tb-move rb-card${r.mine ? " is-mine" : ""}">
    <div class="tb-player"><b>${playerNameHTML(p)}</b><span>${esc(retireeMeta(r))}</span></div>
    <div class="rb-route">${lastClubHTML(r)}<span class="rb-fate${fateCls}">${esc(fateText(r))}</span></div>
    ${badges ? `<div class="tb-badges">${badges}</div>` : ""}
  </li>`;
}

/** Le retraité vient-il de la région de l'utilisateur ? */
const inRegion = (/** @type {Retiree} */ r, /** @type {string} */ region) => r.region === region;

function sectionHTML(/** @type {string} */ title, /** @type {Retiree[]} */ list) {
  if (!list.length) return "";
  return `<section class="tb-section"><h3>${esc(title)} <span class="rb-count">${list.length}</span></h3><ul class="tb-moves">${list.map(retireeHTML).join("")}</ul></section>`;
}

/** Contenu de la pop-up (exporté pour sim/testRetirements.js). */
export function boardHTML(/** @type {RetirementRecap} */ recap) {
  const region = teamById(state.career.userTeamId)?.region ?? "";
  const all = [...recap.players, ...recap.coaches];
  const n = { region: all.filter((r) => inRegion(r, region)).length, all: all.length };
  if (filter === "region" && !n.region && n.all) filter = "all";
  const keep = (/** @type {Retiree[]} */ list) => (filter === "region" ? list.filter((r) => inRegion(r, region)) : list);
  const mine = all.filter((r) => r.mine);
  const players = keep(recap.players.filter((r) => !r.mine));
  const coaches = keep(recap.coaches.filter((r) => !r.mine));
  const reconverted = recap.players.filter((r) => r.fate.startsWith("coach")).length;
  const filters = /** @type {RecapFilter[]} */ (["region", "all"])
    .map((f) => `<button type="button" class="seg-btn" data-recap-filter="${f}" aria-pressed="${f === filter}">${esc(t(FILTER_LABEL[f], { region, n: n[f] }))}</button>`)
    .join("");
  const body = all.length
    ? `${sectionHTML(t("Your club"), mine)}
      <div class="seg tb-filters" role="group" aria-label="${t("Show retirements")}">${filters}</div>
      ${sectionHTML(t("Players"), players)}${sectionHTML(t("Coaches"), coaches)}
      ${!players.length && !coaches.length ? `<p class="hint">${t("Nobody else retired here this off-season.")}</p>` : ""}`
    : `<p class="hint">${t("Nobody retired this off-season.")}</p>`;
  return `<form method="dialog" class="tb-card">
    <header class="tb-head">
      <div><p class="tb-kicker">${t("Off-season {year}", { year: seasonYear(recap.season) })}</p><h2>${t("Retirements")}</h2></div>
      <button value="close" class="btn btn--quiet tb-close" aria-label="${t("Close")}" autofocus>✕</button>
    </header>
    <p class="rb-summary">${esc(t("{players} players and {coaches} coaches hang up this off-season; {coachesNew} players move into coaching.", { players: recap.players.length, coaches: recap.coaches.length, coachesNew: reconverted }))}</p>
    ${body}
    <p class="hint tb-help">${t("Players usually stop between 23 and 27, sooner when their level drops; great results keep them going until 24. Legends often become coaches, other players more rarely. Coaches can retire from 50. A new coach waits among the free coaches until a club hires them.")}</p>
    <div class="tb-actions"><button value="close" class="btn btn--primary">${t("Close")}</button></div>
  </form>`;
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "transfer-board retirement-board";
  dialog.addEventListener("click", (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    if (!dialog) return;
    if (target === dialog) return dialog.close(); // clic sur le fond
    const f = target.closest?.("[data-recap-filter]")?.getAttribute("data-recap-filter");
    if (!f) return;
    filter = /** @type {RecapFilter} */ (f);
    const recap = lastRetirementRecap();
    if (recap) dialog.innerHTML = boardHTML(recap);
    /** @type {HTMLElement | null} */ (dialog.querySelector(`[data-recap-filter="${f}"]`))?.focus();
  });
  document.body.append(dialog);
  return dialog;
}

/** Ouvre le récap des retraites de la dernière intersaison. */
export function openRetirementBoard() {
  const recap = lastRetirementRecap();
  if (!recap) return;
  const d = ensureDialog();
  filter = "region";
  d.innerHTML = boardHTML(recap);
  if (!d.open) d.showModal();
}
