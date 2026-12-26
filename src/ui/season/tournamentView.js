import { esc, rangeText, topText } from "../../shared/format.js";
import { eventRange } from "../../domain/competition/placeRange.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { teamById } from "../../app/state.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { matchCardHTML } from "../components/matchCard.js";
import { treeHTML, MAJOR_TREE, WORLDS_TREE, PLAYIN_TREE, OPEN_TREE } from "./bracketTree.js";
import { qualifierBracketHTML } from "./qualifierView.js";
import { swissHTML as swissBracketHTML } from "./bracketModal.js";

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

// Playoffs d'un Open ou d'un LCQ : tableau style Liquipedia.
function openPlayoffsHTML(rounds, uid) {
  const direct = rounds.length === 3; // élimination directe, avant le 26/12/2026
  const names = direct ? ["qf1", "qf2", "qf3", "qf4", "sf1", "sf2", "final"] : ["uq1", "uq2", "lr1a", "lr1b", "lqf1", "lqf2", "sf1", "sf2", "gf"];
  const flat = rounds.flat();
  if (!flat.length) return `<p>${t("No matches.")}</p>`;
  const byId = {};
  flat.forEach((m, i) => {
    if (names[i]) byId[names[i]] = fromLegacy(m, names[i], "", 5, 0);
  });
  return treeHTML(direct ? OPEN_TREE : MAJOR_TREE, byId, uid);
}

// Classement final d'un Open, 1er à 16e, avec les points.
function rankingHTML(open, uid) {
  const items = open.ranking
    .map((id, i) => {
      const t = teamById(id);
      const mine = id === uid ? " mine" : "";
      return `<li class="${mine.trim()}"><span>${rangeText(eventRange("open", open, i + 1))}</span>${logoHTML(t)}<span>${teamLinkHTML(t)}</span><span class="pts">${open.points ? `${open.points[id] ?? 0} pts` : id === open.winnerId ? tr("Worlds play-in") : ""}</span></li>`;
    })
    .join("");
  return `<ol class="ranking">${items}</ol>`;
}

// Match compact des qualifs ([équipe A, équipe B, score A, score B], season/tournaments.js) vers une ligne de bracket.
const qualifierLine = (/** @type {any[]} */ [a, b, scoreA, scoreB]) => ({ a, b, scoreA, scoreB, winnerId: scoreA > scoreB ? a : b });

// Qualifs ouvertes d'un Open (64 équipes) : tableau à double élimination puis phase suisse. Repliées par défaut.
// Sans détail des matchs (autre région), seulement le format et les équipes qualifiées.
function qualifierHTML(q, uid) {
  if (!q) return "";
  const hint = `<p class="hint">${t("{n} teams start: the pro teams and the amateur teams of the region. Double elimination: 2 losses and you are out.", { n: q.size })} ${q.size === 72 ? `${t("The 8 best seeds go straight to the Swiss stage.")} ` : ""}${t("Then 2 Swiss groups of 16: 3 wins to reach the groups, 3 losses to go out.")}</p>`;
  if (!q.bracket) return `<details><summary>${t("Open qualifiers ({n} teams)", { n: q.size })}</summary>${hint}</details>`;
  const bracket = q.bracket.map(([id, ...m]) => ({ id, ...qualifierLine(m) }));
  // Phase suisse : 2 groupes de 16 ([groupe, ronde, ...match]).
  const groups = [[], []];
  (q.swissMatches ?? []).forEach(([g, round, ...m], i) => groups[g]?.push({ id: `q-swiss-r${round}-${i}`, label: "Qualifier", round, ...qualifierLine(m) }));
  const swiss = groups
    .filter((lines) => lines.length)
    .map((lines, g) => `<h5>${t("Swiss group {id}", { id: "AB"[g] })}</h5>${swissBracketHTML(lines, uid)}`)
    .join("");
  return `<details><summary>${t("Open qualifiers ({n} teams)", { n: q.size })}</summary>${hint}
    <h5>${t("Double elimination")}</h5>${qualifierBracketHTML(bracket, uid)}
    ${swiss}
  </details>`;
}

// Résultat de l'utilisateur : place à l'Open, ou place dans les qualifs (17e à 64e, sans points).
function openResultText(open, uid) {
  const place = open.ranking.indexOf(uid) + 1;
  if (place) return `${topText(eventRange("open", open, place))}${open.points ? `, ${open.points[uid] ?? 0} pts` : ""}`;
  const out = open.qualifier?.eliminated?.indexOf(uid) ?? -1;
  return out >= 0 ? t("Out in the qualifiers ({place}), 0 pts", { place: topText(eventRange("open", open, 17 + out)) }) : t("Did not play");
}

// Un Open complet. expanded = toutes les parties ouvertes par défaut (sauf les qualifs, très longues).
export function openCard(open, uid, expanded = false) {
  const o = expanded ? " open" : "";
  return `<details class="open"${o}>
    <summary><span>${t("Your result")}</span><span class="open-result">${openResultText(open, uid)}</span></summary>
    <p class="hint">${t(open.rules ? "2 GSL groups of 8 in BO5: 2 wins to go through, 2 losses to go out. Playoffs in BO7: the first 2 of each group start in the upper bracket and get a second chance, the 3rd and 4th start in the lower bracket." : open.hybrid ? "Format: 16 teams. 2 GSL groups of 8 (BO3, upper final BO5, top 4 advance). In the playoffs (BO5, final BO7), the top 2 of each group start in the upper bracket and get a second chance; the 3rd and 4th start in the lower bracket. 5th-6th lose in the lower quarterfinals, 7th-8th in lower round 1." : open.groups ? "Format: 16 teams. 2 GSL groups of 8 (BO3, upper final BO5, double elimination, top 4 advance), then single-elimination playoffs (BO5, final BO7). Teams out in lower round 2 finish 9th to 12th, those out in lower round 1 13th to 16th." : "Format: 16 teams. Swiss BO3 (top 8 advance), then single-elimination playoffs (BO5, final BO7). Teams 9 to 16 are ranked by their Swiss record.")}</p>
    ${qualifierHTML(open.qualifier, uid)}
    <details${o}><summary>${t("Final ranking and points")}</summary>${rankingHTML(open, uid)}</details>
    ${open.groups
      ? `<details${o}><summary>${t("Group stage")}</summary><div class="groups">${open.groups.map((g) => groupHTML(g, uid, g.standings.length / 2)).join("")}</div></details>`
      : `<details${o}><summary>${t("Swiss stage")}</summary>${swissGridHTML(open.swissMatches ?? [], uid)}</details>`}
    <details${o}><summary>${t("Playoffs")}</summary>${openPlayoffsHTML(open.playoffRounds, uid)}</details>
  </details>`;
}

// Table d'un groupe de 4 et ses cartes de match. Vert = Upper QF, jaune = Lower R1 (jusqu'à `through`), rouge = éliminé.
// qualified (Open) : les N premiers passent (vert), les autres sont éliminés.
function groupHTML(g, uid, qualified = 0, through = 3) {
  const rows = g.standings
    .map((r, i) => {
      const t = teamById(r.id);
      const cls = qualified ? (i < qualified ? "adv-upper" : "elim") : i === 0 ? "adv-upper" : i < through ? "adv-lower" : "elim";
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
  const twelve = stage.playoffs.matches.some((m) => m.id === "lr2a"); // Major 2 et Worlds : 3 équipes par groupe
  const groups = stage.groups.map((g) => groupHTML(g, uid, 0, twelve ? 3 : 2)).join("");
  const tree = twelve ? WORLDS_TREE : MAJOR_TREE;
  return `<div class="stage-view">
    <h3>${t("Group stage")}</h3>
    <p class="group-key"><span>${t("<b>1st</b> Upper bracket")}</span><span>${t(twelve ? "2nd and 3rd: Lower bracket" : "2nd: Lower bracket")}</span><span>${t(twelve ? "4th: eliminated" : "3rd and 4th: eliminated")}</span></p>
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
        ${l.bracket ? playoffsHTML(l.bracket.matches, uid, OPEN_TREE) : openPlayoffsHTML(l.playoffRounds, uid)}
      </div>`
    )
    .join("");
}

// Utilisé par viewer.js pour la page LCQ de l'utilisateur.
export const LCQ_COLUMNS = OPEN_TREE;
