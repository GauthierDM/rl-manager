import { state, teamById } from "../core/state.js";
import { esc, ordinal, sortByPoints, topText } from "../core/format.js";
import { PLACE_MEDALS } from "../data/constants.js";
import { overall } from "../data/loader.js";
import { noteOf } from "../sim/stats.js";

// Médaille et libellé "Top N" d'une équipe dans un classement (1er en premier).
export function placement(ranking, id) {
  const i = ranking.indexOf(id);
  if (i < 0) return { medal: "", text: "Not qualified" };
  return { medal: PLACE_MEDALS[i] ?? "", text: topText(i + 1) };
}

// Explique en clair pourquoi l'équipe est ou n'est pas qualifiée pour les Worlds.
export function whyHTML(result, team) {
  const status = result.worlds.qualifiedVia[team.id];
  const regionTeams = sortByPoints(state.teams.filter((t) => t.region === team.region), result.totals);
  const rank = regionTeams.findIndex((t) => t.id === team.id) + 1;
  const quota = result.worlds.quota[team.region] ?? 0;
  const total = result.totals[team.id] ?? 0;

  if (status === "direct") {
    return `<p>You have ${total} season points. You are ${ordinal(rank)} in ${esc(team.region)}, which has ${quota} Worlds qualifier(s). The 12 best qualifiers by season points go straight to the groups, so you qualify directly.</p>`;
  }
  if (status === "play_in") {
    return `<p>You have ${total} season points. You are ${ordinal(rank)} in ${esc(team.region)}. You are not among the 12 best qualifiers, so you play the Worlds play-in: 4 of the 8 play-in teams reach the groups.</p>`;
  }
  return `<p>You have ${total} season points and are ${ordinal(rank)} in ${esc(team.region)}. ${esc(team.region)} has ${quota} Worlds qualifier(s), and you did not earn one.</p>`;
}

export function summaryHTML(result, team) {
  const status = result.worlds.qualifiedVia[team.id];
  const worldsText =
    status === "direct" ? "Qualified for Worlds (direct)"
    : status === "play_in" ? "Worlds play-in"
    : "Not qualified for Worlds";

  const splitRows = result.splits
    .map((s) => {
      const p = placement(s.major.ranking, team.id);
      const pts = s.splitPoints[team.id] ?? 0;
      return `<div class="row"><span class="medal">${p.medal}</span><b>${esc(s.major.name)}</b> : ${p.text} | split points: ${pts}</div>`;
    })
    .join("");

  const w = placement(result.worlds.ranking, team.id);
  const wRow = status ? `<div class="row"><span class="medal">${w.medal}</span><b>World Championship</b> : ${w.text}</div>` : "";

  const mvp = result.mvp;
  const mvpBox = mvp
    ? `<div class="mvp-box">🏆 Season MVP: <b>${esc(state.players[mvp]?.name ?? "?")}</b> (${esc(state.players[mvp]?.teamName ?? "")}) | note ${noteOf(result.players[mvp])} / 10</div>`
    : "";

  return `<p>Season ${result.season} champion: <b>${esc(teamById(result.champion).name)}</b></p>
    <p>Season total points: <b>${result.totals[team.id] ?? 0}</b> | ${worldsText}</p>
    ${whyHTML(result, team)}
    ${mvpBox}${splitRows}${wRow}`;
}

export function rosterHTML(team, sp) {
  const head = `<tr><th>Player</th><th>OVR</th><th>Pressure</th><th>Salary ($K)</th><th>Worlds</th><th>Goals</th><th>Saves</th><th>Points</th><th>Note</th></tr>`;
  const rows = team.playerIds
    .map((id) => {
      const p = state.players[id];
      const s = sp[id];
      return `<tr><td>${esc(p.name)}</td><td>${Math.round(overall(p))}</td><td>${p.stats.pressure}</td><td>${p.salary}</td><td>${state.career.worlds?.[id] ?? 0}</td><td>${s?.goals ?? 0}</td><td>${s?.saves ?? 0}</td><td>${s?.points ?? 0}</td><td>${noteOf(s)}</td></tr>`;
    })
    .join("");
  return head + rows;
}

export function leadersHTML(sp) {
  const rows = Object.entries(sp)
    .filter(([, s]) => s.games > 0)
    .map(([id, s]) => ({
      name: state.players[id]?.name ?? id,
      goals: s.goals,
      saves: s.saves,
      points: s.points,
      note: s.score / s.games,
    }));
  const block = (title, key, fmt) => {
    const top = [...rows].sort((a, b) => b[key] - a[key]).slice(0, 5);
    return `<div><h4>${title}</h4><ol>${top.map((r) => `<li>${esc(r.name)} : ${fmt(r)}</li>`).join("")}</ol></div>`;
  };
  return (
    block("Note", "note", (r) => r.note.toFixed(2)) +
    block("Points", "points", (r) => r.points) +
    block("Goals", "goals", (r) => r.goals) +
    block("Saves", "saves", (r) => r.saves)
  );
}

// Trié par note de saison si une saison a été jouée, puis par OVR.
export function allPlayersHTML(sp) {
  const seasonNote = (id) => (sp[id]?.games ? sp[id].score / sp[id].games : -1);
  const list = Object.values(state.players).sort(
    (a, b) => seasonNote(b.id) - seasonNote(a.id) || overall(b) - overall(a)
  );
  const head = `<tr><th>Player</th><th>Team</th><th>OVR</th><th>Worlds</th><th>Note</th></tr>`;
  const rows = list
    .map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.teamName)}</td><td>${Math.round(overall(p))}</td><td>${state.career.worlds?.[p.id] ?? 0}</td><td>${noteOf(sp[p.id])}</td></tr>`)
    .join("");
  return head + rows;
}