// Onglet Qualification : bilan des régions en haut, puis les deux classements de la saison en cours
// (classement Major : points du split ; classement Worlds : total de la saison), puis la saison précédente.
import { state } from "../../app/state.js";
import { esc, sortByPoints } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { REGION_ORDER } from "../../domain/rules/constants.js";
import { seasonYear } from "../../domain/history/honours.js";
import { majorTablesHTML, worldsTablesHTML } from "./qualifyTables.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { regionReviewHTML } from "./regionReviewView.js";
import { bestRegionAtMajors, lcqRegions } from "../../domain/competition/season/qualification.js";
import { WORLDS_BONUS_SLOTS, LCQ_ENTRANTS } from "../../domain/competition/season/config.js";

const regionsInPlay = () => REGION_ORDER.filter((r) => state.teams.some((team) => team.region === r));

/** Zone de qualification d'une ligne : "qualified" (Major ou Worlds), "lcq" (place au LCQ régional). */
const rowHTML = (team, i, uid, pts, zone, extra = "") => {
  const cls = [team.id === uid && "mine", zone].filter(Boolean).join(" ");
  return `<tr${cls ? ` class="${cls}"` : ""}><td>${i + 1}</td><td><span class="cell-team">${logoHTML(team)} ${teamLinkHTML(team)}</span></td><td class="num">${pts}</td>${extra}</tr>`;
};

// Classement Major d'une région : points des Opens du split en cours seulement (remis à zéro à chaque split).
function majorRaceCard(run, split, region, uid) {
  const slots = run.slots?.[region] ?? 0;
  const list = sortByPoints(state.teams.filter((team) => team.region === region), split.splitPoints);
  const rows = list.map((team, i) => rowHTML(team, i, uid, split.splitPoints[team.id] ?? 0, i < slots && "qualified")).join("");
  return `<div class="region">
    <h4>${esc(region)}</h4>
    <p class="hint">${t("{slots} slot(s) at the Major. Highlighted: in the qualifying zone right now.", { slots })}</p>
    <div class="scroll"><table>
      <thead><tr><th>#</th><th>${t("Team")}</th><th class="num">${t("Split pts")}</th></tr></thead><tbody>${rows}</tbody>
    </table></div>
  </div>`;
}

// Classement Worlds d'une région : total de la saison (Opens + Majors). Quota régional, puis zone LCQ si la région en a un.
function worldsRaceCard(run, region, uid, bonusRegion, lcq) {
  const quota = (run.worldsQuota?.[region] ?? 0) + (region === bonusRegion ? WORLDS_BONUS_SLOTS : 0);
  const list = sortByPoints(state.teams.filter((team) => team.region === region), run.totals);
  const rows = list
    .map((team, i) => {
      const zone = i < quota ? "qualified" : lcq.has(region) && i < quota + LCQ_ENTRANTS ? "lcq" : "";
      return rowHTML(team, i, uid, run.totals[team.id] ?? 0, zone, `<td class="num">${run.majorPoints?.[team.id] ?? 0}</td>`);
    })
    .join("");
  const bonus = region === bonusRegion ? ` ${t("(includes the bonus slot)")}` : "";
  const lcqText = lcq.has(region) ? ` ${t("Next {n}: LCQ.", { n: LCQ_ENTRANTS })}` : "";
  return `<div class="region">
    <h4>${esc(region)}</h4>
    <p class="hint">${t("{quota} Worlds place(s) on points{bonus}.", { quota, bonus })}${lcqText}</p>
    <div class="scroll"><table>
      <thead><tr><th>#</th><th>${t("Team")}</th><th class="num">${t("Total")}</th><th class="num">${t("Majors")}</th></tr></thead><tbody>${rows}</tbody>
    </table></div>
  </div>`;
}

function liveHTML(run, uid) {
  const regions = regionsInPlay();
  const byRegion = Object.fromEntries(regions.map((r) => [r, state.teams.filter((team) => team.region === r)]));
  const anyMajor = Object.values(run.majorPoints ?? {}).some((p) => p > 0);
  // Avant le premier Major, le slot bonus et les LCQ ne sont pas encore attribués.
  const bonusRegion = anyMajor ? bestRegionAtMajors(run.majorPoints, byRegion) : null;
  const lcq = new Set(anyMajor ? lcqRegions(run.majorPoints, byRegion) : []);
  const split = run.splits.find((s) => !s.major);
  const year = seasonYear(run.season);
  const major = split
    ? `<section class="qualif-race"><h3>${t("Major {n} ranking ({year})", { n: split.split, year })}</h3>
        <p class="hint">${t("Points from the Opens of this split only. Back to zero for the next Major.")}</p>
        <div class="tables">${regions.map((r) => majorRaceCard(run, split, r, uid)).join("")}</div></section>`
    : "";
  const worlds = `<section class="qualif-race"><h3>${t("Worlds ranking ({year})", { year })}</h3>
      <p class="hint">${t("Total of the season: every Open and both Majors. The best region at the Majors gets a bonus place; the 4 best regions hold an LCQ.")}</p>
      <div class="tables">${regions.map((r) => worldsRaceCard(run, r, uid, bonusRegion, lcq)).join("")}</div></section>`;
  return `${major}${worlds}`;
}

function lastSeasonHTML(result, team) {
  const majors = result.splits.map((s) => majorTablesHTML(result, s, team)).join("");
  return `<h3>${t("{year}: final qualification", { year: seasonYear(result.season) })}</h3>${worldsTablesHTML(result, team)}${majors}`;
}

/** Contenu de l'onglet. last = dernière saison terminée (ou null). */
export function qualificationHTML(team, last) {
  const run = state.career?.currentRun?.run;
  // Classement en direct dès qu'au moins une étape de la saison a été jouée.
  const live = run?.splits && run.stepIndex > 0 ? liveHTML(run, team.id) : "";
  // Saison précédente : dépliée seule, repliée sous le classement en direct pour éviter une page trop longue.
  const past = !last ? "" : live ? `<details class="qualif-past"><summary>${t("{year}: final qualification", { year: seasonYear(last.season) })}</summary>${lastSeasonHTML(last, team)}</details>` : lastSeasonHTML(last, team);
  // Bilan des régions (slots de chaque région) en haut de l'onglet (cahier des charges, section 1).
  return regionReviewHTML() + (live || past ? `${live}${past}` : `<p class="hint">${t("No season played yet.")}</p>`);
}
