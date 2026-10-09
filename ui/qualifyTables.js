import { state, teamById } from "../core/state.js";
import { esc, sortByPoints } from "../core/format.js";
import { REGION_ORDER } from "../data/constants.js";
import { logoHTML } from "./logo.js";

// Surligne l'équipe de l'utilisateur et les qualifiés.
function rowCls(t, team, qualified) {
  const c = [];
  if (t.id === team.id) c.push("mine");
  if (qualified) c.push("qualified");
  return c.length ? ` class="${c.join(" ")}"` : "";
}

function regionCard(title, hint, headers, rows) {
  return `<div class="card region">
    <h4>${title}</h4>
    <p class="hint">${hint}</p>
    <div class="scroll"><table>
      <tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr>${rows}
    </table></div>
  </div>`;
}

// Tableau de qualification Major d'une région, avec les points du split seulement.
function majorRegionCard(result, split, team, region) {
  const field = new Set(split.major.field);
  const list = sortByPoints(state.teams.filter((t) => t.region === region), split.splitPoints);
  const rows = list
    .map((t, i) => {
      const q = field.has(t.id);
      return `<tr${rowCls(t, team, q)}><td>${i + 1}</td><td>${logoHTML(t)} ${esc(t.name)}</td><td>${split.splitPoints[t.id] ?? 0}</td><td>${q ? "Major" : ""}</td></tr>`;
    })
    .join("");
  const slots = result.slots[region] ?? 0;
  return regionCard(
    esc(region),
    `${slots} slot(s) at this Major. Split ${split.split} points only.`,
    ["#", "Team", "Split pts", "Status"],
    rows
  );
}

// Tableau de qualification Worlds d'une région, avec le total de saison.
function worldsRegionCard(result, team, region) {
  const q = result.worlds.qualifiedVia;
  const list = sortByPoints(state.teams.filter((t) => t.region === region), result.totals);
  const rows = list
    .map((t, i) => {
      const status = q[t.id] === "direct" ? "Worlds" : q[t.id] === "play_in" ? "Play-in" : "";
      return `<tr${rowCls(t, team, !!status)}><td>${i + 1}</td><td>${logoHTML(t)} ${esc(t.name)}</td><td>${result.totals[t.id] ?? 0}</td><td>${result.majorPoints[t.id] ?? 0}</td><td>${status}</td></tr>`;
    })
    .join("");
  const quota = result.worlds.quota[region] ?? 0;
  const bonus = result.worlds.bonusRegion === region ? " (includes the bonus slot)" : "";
  return regionCard(
    esc(region),
    `${quota} Worlds qualifier(s)${bonus}. Top 12 qualifiers go direct, the others play the play-in. Total = 6 Opens + 2 Majors.`,
    ["#", "Team", "Total", "Majors", "Worlds"],
    rows
  );
}

export function worldsTablesHTML(result, team) {
  const tables = REGION_ORDER.filter((r) => state.teams.some((t) => t.region === r))
    .map((r) => worldsRegionCard(result, team, r))
    .join("");
  return `<h4>Worlds qualification (total season points)</h4><div class="tables">${tables}</div>`;
}

export function majorTablesHTML(result, split, team) {
  const tables = REGION_ORDER.filter((r) => state.teams.some((t) => t.region === r))
    .map((r) => majorRegionCard(result, split, team, r))
    .join("");
  return `<h4>Major ${split.split} qualification (split ${split.split} points)</h4><div class="tables">${tables}</div>`;
}