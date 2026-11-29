// Onglet Qualification : classements de la saison en cours (points du split et total),
// puis tableaux définitifs de la saison précédente.
import { state } from "../core/state.js";
import { esc, sortByPoints } from "../core/format.js";
import { t } from "../core/i18n.js";
import { REGION_ORDER } from "../data/constants.js";
import { seasonYear } from "../data/honours.js";
import { majorTablesHTML, worldsTablesHTML } from "./qualifyTables.js";
import { logoHTML } from "./logo.js";
import { teamLinkHTML } from "./teamSheet.js";
import { regionReviewHTML } from "./regionReviewView.js";

const regionsInPlay = () => REGION_ORDER.filter((r) => state.teams.some((team) => team.region === r));

// Classement en direct d'une région : les `slots` premiers aux points du split sont en zone Major.
function liveRegionCard(run, split, region, uid) {
  const slots = run.slots?.[region] ?? 0;
  const list = sortByPoints(state.teams.filter((team) => team.region === region), split.splitPoints);
  const rows = list
    .map((team, i) => {
      const cls = [team.id === uid && "mine", i < slots && "qualified"].filter(Boolean).join(" ");
      return `<tr${cls ? ` class="${cls}"` : ""}><td>${i + 1}</td><td><span class="cell-team">${logoHTML(team)} ${teamLinkHTML(team)}</span></td><td class="num">${split.splitPoints[team.id] ?? 0}</td><td class="num">${run.totals[team.id] ?? 0}</td></tr>`;
    })
    .join("");
  return `<div class="region">
    <h4>${esc(region)}</h4>
    <p class="hint">${t("{slots} slot(s) at the Major. Highlighted: in the qualifying zone right now.", { slots })}</p>
    <div class="scroll"><table>
      <thead><tr><th>#</th><th>${t("Team")}</th><th class="num">${t("Split pts")}</th><th class="num">${t("Total")}</th></tr></thead><tbody>${rows}</tbody>
    </table></div>
  </div>`;
}

function liveHTML(run, uid) {
  const split = run.splits.find((s) => !s.major) ?? run.splits.at(-1);
  const tables = regionsInPlay().map((r) => liveRegionCard(run, split, r, uid)).join("");
  return `<h3>${t("{year}, split {split}: live standings", { year: seasonYear(run.season), split: split.split })}</h3>
    <div class="tables">${tables}</div>`;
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
  // Bilan des régions (slots de chaque région), sous les classements.
  return (live || past ? `${live}${past}` : `<p class="hint">${t("No season played yet.")}</p>`) + regionReviewHTML();
}
