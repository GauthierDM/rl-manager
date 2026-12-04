import { esc, ordinal, topText } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { teamById } from "../../app/state.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { matchCardHTML } from "../components/matchCard.js";
import { treeHTML, MAJOR_TREE, WORLDS_TREE, PLAYIN_TREE, OPEN_TREE } from "./bracketTree.js";

// Adapte un match d'Open (ancien format : a, b, winner) vers le format du moteur.
function fromLegacy(m, id, label, bestOf, round) {
  return { id, label, round, bestOf, teamA: m.a, teamB: m.b, scoreA: m.scoreA, scoreB: m.scoreB, winnerId: m.winner };
}

// Phase suisse d'un Open : une carte par match, groupée par round.
function swissHTML(matches, uid) {
  const byRound = {};
  for (const m of matches) (byRound[m.round] ??= []).push(m);
  return Object.entries(byRound)
    .map(([round, list]) => {
      const cards = list
        .map((m, i) => matchCardHTML(fromLegacy(m, `s${round}-${i}`, `Round ${round}`, 3, +round), uid, "", false))
        .join("");
      return `<div class="round-block"><div class="rb-title">${t("Round {n}", { n: round })}</div><div class="cards">${cards}</div></div>`;
    })
    .join("");
}

const swissGridHTML = (matches, uid) => `<div class="swiss-grid">${swissHTML(matches, uid)}</div>`;

// Playoffs d'un Open (Top 8) : tableau style Liquipedia.
function openPlayoffsHTML(rounds, uid) {
  const names = ["qf1", "qf2", "qf3", "qf4", "sf1", "sf2", "final"];
  const flat = rounds.flat();
  if (!flat.length) return `<p>${t("No matches.")}</p>`;
  const byId = {};
  flat.forEach((m, i) => {
    if (names[i]) byId[names[i]] = fromLegacy(m, names[i], "", 5, 0);
  });
  return treeHTML(OPEN_TREE, byId, uid);
}

// Classement final d'un Open, 1er à 16e, avec les points.
function rankingHTML(open, uid) {
  const items = open.ranking
    .map((id, i) => {
      const t = teamById(id);
      const mine = id === uid ? " mine" : "";
      return `<li class="${mine.trim()}"><span>${i + 1}.</span>${logoHTML(t)}<span>${teamLinkHTML(t)}</span><span class="pts">${open.points[id] ?? 0} pts</span></li>`;
    })
    .join("");
  return `<ol class="ranking">${items}</ol>`;
}

// Un Open complet. expanded = toutes les parties ouvertes par défaut.
export function openCard(open, uid, expanded = false) {
  const place = open.ranking.indexOf(uid) + 1;
  const o = expanded ? " open" : "";
  return `<details class="open"${o}>
    <summary><span>${t("Your result")}</span><span class="open-result">${ordinal(place)}, ${topText(place)}, ${open.points[uid] ?? 0} pts</span></summary>
    <p class="hint">${t(open.groups ? "Format: 16 teams. 4 GSL groups of 4 (BO3, double elimination, top 2 advance), then single-elimination playoffs (BO5, final BO7). Group 3rd places finish 9th to 12th, 4th places 13th to 16th." : "Format: 16 teams. Swiss BO3 (top 8 advance), then single-elimination playoffs (BO5, final BO7). Teams 9 to 16 are ranked by their Swiss record.")}</p>
    <details${o}><summary>${t("Final ranking and points")}</summary>${rankingHTML(open, uid)}</details>
    ${open.groups
      ? `<details${o}><summary>${t("Group stage (GSL, BO3)")}</summary><div class="groups">${open.groups.map((g) => groupHTML(g, uid, 2)).join("")}</div></details>`
      : `<details${o}><summary>${t("Swiss stage (BO3)")}</summary>${swissGridHTML(open.swissMatches ?? [], uid)}</details>`}
    <details${o}><summary>${t("Playoffs (BO5, final BO7)")}</summary>${openPlayoffsHTML(open.playoffRounds, uid)}</details>
  </details>`;
}

// Table d'un groupe de 4 et ses cartes de match. Vert = Upper QF, jaune = Lower R1, rouge = éliminé.
// qualified (Open) : les N premiers passent (vert), les autres sont éliminés.
function groupHTML(g, uid, qualified = 0) {
  const rows = g.standings
    .map((r, i) => {
      const t = teamById(r.id);
      const cls = qualified ? (i < qualified ? "adv-upper" : "elim") : i === 0 ? "adv-upper" : i < 3 ? "adv-lower" : "elim";
      const mine = r.id === uid ? " mine" : "";
      const diff = r.gw - r.gl;
      return `<tr class="${cls}${mine}"><td>${i + 1}</td><td><span class="cell-team">${logoHTML(t)} ${teamLinkHTML(t)}</span></td><td class="num">${r.w}-${r.l}</td><td class="num">${diff > 0 ? "+" : ""}${diff}</td></tr>`;
    })
    .join("");
  const cards = g.matches.map((m) => matchCardHTML(m, uid)).join("");
  return `<div class="group">
    <h5>${t("Group {id}", { id: esc(g.id) })}</h5>
    <table class="group-table"><thead><tr><th>#</th><th>${t("Team")}</th><th class="num">${t("W-L")}</th><th class="num">${t("Games")}</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="cards group-cards">${cards}</div>
  </div>`;
}

// Arbre des playoffs : Worlds ou Major, selon la présence du tour lr2a.
export function playoffsHTML(matches, uid, tree = MAJOR_TREE) {
  const byId = Object.fromEntries(matches.map((m) => [m.id, m]));
  return treeHTML(tree, byId, uid);
}

// Groupes puis playoffs (Major, et Worlds sans play-in).
export function groupsPlayoffsHTML(stage, uid, _title) {
  const groups = stage.groups.map((g) => groupHTML(g, uid)).join("");
  const tree = stage.playoffs.matches.some((m) => m.id === "lr2a") ? WORLDS_TREE : MAJOR_TREE;
  return `<div class="stage-view">
    <h3>${t("Group stage")}</h3>
    <p class="group-key"><span>${t("<b>1st</b> Upper bracket")}</span><span>${t("2nd and 3rd: Lower bracket")}</span><span>${t("4th: eliminated")}</span></p>
    <div class="groups">${groups}</div>
    <h3>Playoffs</h3>
    ${playoffsHTML(stage.playoffs.matches, uid, tree)}
  </div>`;
}

// Play-in des Worlds (8 équipes, 4 montent aux groupes).
export function playInHTML(stage, uid) {
  if (!stage.playIn) return `<p>${t("No play-in data.")}</p>`;
  return `<div class="stage-view">
    ${playoffsHTML(stage.playIn.matches, uid, PLAYIN_TREE)}
    <p class="hint">${t("The 4 play-in winners of the upper and lower brackets reach the groups.")}</p>
  </div>`;
}

// Résumé de tous les LCQ régionaux de la saison.
export function lcqSummaryHTML(result, uid) {
  if (!result.worlds.lcq?.length) return `<p>${t("No LCQ this season.")}</p>`;
  return result.worlds.lcq
    .map(
      (l) => `<div class="lcq-block">
        <h4>LCQ ${esc(l.region)}</h4>
        <p class="hint">${t("Winner: {team}", { team: teamLinkHTML(l.winnerId) })}</p>
        ${playoffsHTML(l.bracket.matches, uid, OPEN_TREE)}
      </div>`
    )
    .join("");
}

// Utilisé par viewer.js pour la page LCQ de l'utilisateur.
export const LCQ_COLUMNS = OPEN_TREE;
