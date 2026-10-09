import { esc, ordinal, topText } from "../core/format.js";
import { teamById } from "../core/state.js";
import { logoHTML } from "./logo.js";

const ROUND_NAMES = ["Final", "Semi-finals", "Quarter-finals", "Round of 16"];
function roundName(r, count) {
  return ROUND_NAMES[count - 1 - r] ?? `Round ${r + 1}`;
}

// Match d'un Open (ancien format : { a, b, scoreA, scoreB, winner }).
function matchHTML(m, uid) {
  if (m.bye) {
    const t = teamById(m.a);
    return `<div class="match"><div class="side">${logoHTML(t)}<span class="name">${esc(t.name)}</span><i>bye</i></div></div>`;
  }
  const aWon = m.winner === m.a;
  const row = (id, score, won) => {
    const t = teamById(id);
    return `<div class="side ${won ? "win" : "lose"}">${logoHTML(t)}<span class="name">${esc(t.name)}</span><b>${score}</b></div>`;
  };
  const mine = m.a === uid || m.b === uid ? " mine" : "";
  return `<div class="match${mine}">${row(m.a, m.scoreA, aWon)}${row(m.b, m.scoreB, !aWon)}</div>`;
}

// Bracket d'un Open (Top 8 à élimination directe).
export function bracketHTML(rounds, uid) {
  if (!rounds || !rounds.length) return "<p>No matches.</p>";
  const cols = rounds
    .map((matches, r) => `<div class="round"><h5>${roundName(r, rounds.length)}</h5>${matches.map((m) => matchHTML(m, uid)).join("")}</div>`)
    .join("");
  return `<div class="wide"><div class="bracket">${cols}</div></div>`;
}

// Match du moteur de tournois (teamA, teamB, label, bestOf, winnerId).
export function engineMatchHTML(m, uid) {
  const row = (id, score) => {
    const t = teamById(id);
    const won = m.winnerId === id;
    return `<div class="side ${won ? "win" : "lose"}">${logoHTML(t)}<span class="name">${esc(t.name)}</span><b>${score}</b></div>`;
  };
  const mine = m.teamA === uid || m.teamB === uid ? " mine" : "";
  return `<div class="match${mine}">
    <div class="match-label">${esc(m.label)} · BO${m.bestOf}</div>
    ${row(m.teamA, m.scoreA)}${row(m.teamB, m.scoreB)}
  </div>`;
}

// Phase suisse d'un Open : une ligne par match, groupée par round.
export function swissHTML(matches, uid) {
  const byRound = {};
  for (const m of matches) (byRound[m.round] ??= []).push(m);
  return Object.entries(byRound)
    .map(([round, list]) => {
      const lines = list
        .map((m) => {
          const a = teamById(m.a), b = teamById(m.b);
          const aWon = m.winner === m.a;
          const mine = m.a === uid || m.b === uid ? " mine" : "";
          return `<div class="swiss-game${mine}"><span class="${aWon ? "w" : ""}">${esc(a.name)}</span> ${m.scoreA}-${m.scoreB} <span class="${aWon ? "" : "w"}">${esc(b.name)}</span></div>`;
        })
        .join("");
      return `<div class="swiss-round"><b>Round ${round}</b>${lines}</div>`;
    })
    .join("");
}

// Classement final d'un Open, 1er à 16e, avec les points.
export function rankingHTML(open, uid) {
  const items = open.ranking
    .map((id, i) => {
      const t = teamById(id);
      const mine = id === uid ? " mine" : "";
      return `<li class="${mine.trim()}"><span>${i + 1}.</span>${logoHTML(t)}<span>${esc(t.name)}</span><span class="pts">${open.points[id] ?? 0} pts</span></li>`;
    })
    .join("");
  return `<ol class="ranking">${items}</ol>`;
}

// Un Open complet. expanded = toutes les parties ouvertes par défaut.
export function openCard(open, uid, expanded = false) {
  const place = open.ranking.indexOf(uid) + 1;
  const o = expanded ? " open" : "";
  return `<details class="open"${o}>
    <summary>${esc(open.name)} : ${ordinal(place)}, ${topText(place)} (${open.points[uid] ?? 0} pts)</summary>
    <p class="hint">Format: 16 teams. Swiss BO3 (top 8 advance), then single-elimination playoffs (BO5, final BO7). Teams 9 to 16 are ranked by their Swiss record.</p>
    <details${o}><summary>Final ranking and points</summary>${rankingHTML(open, uid)}</details>
    <details${o}><summary>Swiss stage (BO3)</summary>${swissHTML(open.swissMatches, uid)}</details>
    <details${o}><summary>Playoffs (BO5, final BO7)</summary>${bracketHTML(open.playoffRounds, uid)}</details>
  </details>`;
}

// Table d'un groupe de 4. Vert = Upper QF, jaune = Lower R1, rouge = éliminé.
function groupHTML(g, uid) {
  const rows = g.standings
    .map((r, i) => {
      const t = teamById(r.id);
      const cls = i === 0 ? "adv-upper" : i < 3 ? "adv-lower" : "elim";
      const mine = r.id === uid ? " mine" : "";
      const diff = r.gw - r.gl;
      return `<tr class="${cls}${mine}"><td>${i + 1}</td><td>${logoHTML(t)} ${esc(t.name)}</td><td>${r.w}-${r.l}</td><td>${diff > 0 ? "+" : ""}${diff}</td></tr>`;
    })
    .join("");
  const matches = g.matches
    .map((m) => {
      const a = teamById(m.teamA), b = teamById(m.teamB);
      const aWin = m.winnerId === m.teamA;
      const mine = m.teamA === uid || m.teamB === uid ? " mine" : "";
      return `<div class="gm${mine}"><span class="gm-r">R${m.round}</span><span class="${aWin ? "w" : ""}">${esc(a.name)}</span><b>${m.scoreA}-${m.scoreB}</b><span class="${aWin ? "" : "w"}">${esc(b.name)}</span></div>`;
    })
    .join("");
  return `<div class="group">
    <h5>Group ${esc(g.id)}</h5>
    <table class="group-table"><tr><th>#</th><th>Team</th><th>W-L</th><th>Games</th></tr>${rows}</table>
    <div class="group-matches">${matches}</div>
  </div>`;
}

// Colonnes des playoffs, dans l'ordre de lecture.
const PO_COLUMNS = [
  ["Upper QF", ["uq1", "uq2"]],
  ["Lower R1", ["lr1a", "lr1b", "lr1c", "lr1d"]],
  ["Lower R2", ["lr2a", "lr2b"]],
  ["Lower QF", ["lqf1", "lqf2"]],
  ["Semifinals", ["sf1", "sf2"]],
  ["Grand Final", ["gf"]],
];

const PLAYIN_COLUMNS = [
  ["Upper QF", ["pu1", "pu2", "pu3", "pu4"]],
  ["Upper SF", ["pus1", "pus2"]],
  ["Lower QF", ["pl1", "pl2"]],
  ["Lower SF", ["pls1", "pls2"]],
];

const LCQ_COLUMNS = [
  ["Quarter-finals", ["qf1", "qf2", "qf3", "qf4"]],
  ["Semifinals", ["sf1", "sf2"]],
  ["Final", ["final"]],
];

export function playoffsHTML(matches, uid, columns = PO_COLUMNS) {
  const byId = Object.fromEntries(matches.map((m) => [m.id, m]));
  const cols = columns
    .map(
      ([title, ids]) =>
        `<div class="po-col"><h5>${title}</h5>${ids.filter((id) => byId[id]).map((id) => engineMatchHTML(byId[id], uid)).join("")}</div>`
    )
    .join("");
  return `<div class="wide"><div class="playoffs">${cols}</div></div>`;
}

// Groupes puis playoffs (Major, et Worlds sans play-in).
export function groupsPlayoffsHTML(stage, uid, title) {
  const groups = stage.groups.map((g) => groupHTML(g, uid)).join("");
  return `<div class="stage-view">
    <h4>${esc(title)} · Group stage</h4>
    <div class="groups">${groups}</div>
    <h4>${esc(title)} · Playoffs</h4>
    ${playoffsHTML(stage.playoffs.matches, uid)}
  </div>`;
}

// Play-in des Worlds (8 équipes, 4 montent aux groupes).
export function playInHTML(stage, uid) {
  if (!stage.playIn) return "<p>No play-in data.</p>";
  return `<div class="stage-view">
    <h4>Play-in</h4>
    ${playoffsHTML(stage.playIn.matches, uid, PLAYIN_COLUMNS)}
    <p class="hint">The 4 play-in winners of the upper and lower brackets reach the groups.</p>
  </div>`;
}

// Résumé de tous les LCQ régionaux de la saison.
export function lcqSummaryHTML(result, uid) {
  if (!result.worlds.lcq?.length) return "<p>No LCQ this season.</p>";
  return result.worlds.lcq
    .map(
      (l) => `<div class="card region">
        <h4>LCQ ${esc(l.region)} · winner: ${esc(teamById(l.winnerId).name)}</h4>
        ${playoffsHTML(l.bracket.matches, uid, LCQ_COLUMNS)}
      </div>`
    )
    .join("");
}

// Colonnes d'un LCQ, exportées pour la vue LCQ de l'utilisateur.
export { LCQ_COLUMNS };