import { state, teamById } from "../../app/state.js";
import { esc, sortByPoints } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { majorRace, worldsRace } from "../../domain/competition/season/qualification.js";
import { REGION_ORDER } from "../../domain/rules/constants.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";

// Surligne l'équipe de l'utilisateur et les qualifiés.
function rowCls(t, team, qualified) {
  const c = [];
  if (t.id === team.id) c.push("mine");
  if (qualified) c.push("qualified");
  return c.length ? ` class="${c.join(" ")}"` : "";
}

function regionCard(title, hint, headers, rows) {
  return `<div class="region">
    <h4>${title}</h4>
    <p class="hint">${hint}</p>
    <div class="scroll"><table>
      <thead><tr>${headers.map((h) => `<th${/pts|Total|Majors/.test(h) ? ` class="num"` : ""}>${t(h)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody>
    </table></div>
  </div>`;
}

// Tableau de qualification Major d'une région, avec les points du split seulement.
function majorRegionCard(result, split, team, region) {
  const field = new Set(split.major.field);
  const { teams, points } = majorRace(result, split, state.teams);
  const list = sortByPoints(teams.filter((t) => t.region === region), points);
  const rows = list
    .map((t, i) => {
      const q = field.has(t.id);
      return `<tr${rowCls(t, team, q)}><td>${i + 1}</td><td><span class="cell-team">${logoHTML(t)} ${teamLinkHTML(t)}</span></td><td class="num">${points[t.id] ?? 0}</td><td>${q ? "Major" : ""}</td></tr>`;
    })
    .join("");
  const slots = result.slots[region] ?? 0;
  return regionCard(
    esc(region),
    t("{slots} slot(s) at this Major. Split {split} points only.", { slots, split: split.split }),
    ["#", "Team", "Split pts", "Status"],
    rows
  );
}

// Tableau de qualification Worlds d'une région, avec le total de saison.
function worldsRegionCard(result, team, region) {
  const q = result.worlds.qualifiedVia;
  const { teams, points } = worldsRace(result, state.teams);
  const playInLabel = t("Play-in");
  const list = sortByPoints(teams.filter((t) => t.region === region), points);
  const rows = list
    .map((t, i) => {
      const status = q[t.id] === "direct" ? "Worlds" : q[t.id] === "play_in" ? playInLabel : "";
      return `<tr${rowCls(t, team, !!status)}><td>${i + 1}</td><td><span class="cell-team">${logoHTML(t)} ${teamLinkHTML(t)}</span></td><td class="num">${points[t.id] ?? 0}</td><td class="num">${result.majorPoints[t.id] ?? 0}</td><td>${status}</td></tr>`;
    })
    .join("");
  const quota = result.worlds.quota[region] ?? 0;
  const bonus = result.worlds.bonusRegion === region ? ` ${t("(includes the bonus slot)")}` : "";
  return regionCard(
    esc(region),
    t("{quota} Worlds qualifier(s){bonus}. Top 12 qualifiers go direct, the others play the play-in. Total = 6 Opens + 2 Majors.", { quota, bonus }),
    ["#", "Team", "Total", "Majors", "Worlds"],
    rows
  );
}

export function worldsTablesHTML(result, team) {
  const tables = REGION_ORDER.filter((r) => state.teams.some((t) => t.region === r))
    .map((r) => worldsRegionCard(result, team, r))
    .join("");
  return `<h4>${t("Worlds qualification (total season points)")}</h4><div class="tables">${tables}</div>`;
}

export function majorTablesHTML(result, split, team) {
  const tables = REGION_ORDER.filter((r) => state.teams.some((t) => t.region === r))
    .map((r) => majorRegionCard(result, split, team, r))
    .join("");
  return `<h4>${t("Major {n} qualification (split {n} points)", { n: split.split })}</h4><div class="tables">${tables}</div>`;
}
