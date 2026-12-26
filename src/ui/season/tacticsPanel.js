// Avant le match : rapport sur l'adversaire, style de jeu et consignes. Entre deux manches : temps mort, changement, style.
// Après : statistiques de la série. Règles : domain/competition/match/tactics.js, choix appliqués par app/liveSeason.js.
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { amateurPlayer } from "../../domain/competition/season/amateurs.js";
import { STYLE_KEYS, PLAY_STYLES, TACTICS } from "../../domain/rules/matchRules.js";
import { favouriteStyle, styleFit, styleEdge } from "../../domain/competition/match/tactics.js";
import { seriesStats } from "../../domain/competition/match/seriesStats.js";
import { hasStaff } from "../../domain/clubs/clubOffice.js";
import { lineupIds } from "../../domain/clubs/lineup.js";
import { bossOf, tacticsNow, userTactics, lineupNow, styleNow, allInNow, availableSubs, timeoutUsed, canGoAllIn } from "../../app/liveSeason.js";
import { playerNameHTML, playerNameByIdHTML } from "../components/flag.js";
import { coachCallText, coachChargeHTML, coachReportHTML } from "../club/coachCharge.js";

export const STYLE_LABEL = { balanced: "Balanced", aggressive: "Aggressive", counter: "Counter-attack", boostControl: "Boost control" };
const STYLE_HELP = {
  balanced: "No risk: neither good nor bad against any style.",
  aggressive: "Constant pressure. Beats boost control, loses to the counter-attack.",
  counter: "Wait, then strike fast. Beats the aggressive style, loses to boost control.",
  boostControl: "Starve them of boost. Beats the counter-attack, loses to pressure.",
};
const STAT_LABEL = { attack: "Attack", mechanics: "Mechanics", defense: "Defense", gameSpeed: "Game speed", mental: "Mental", goalkeeping: "Goalkeeping" };
const personOf = (id) => state.players[id] ?? amateurPlayer(id);
const trioOf = (team) => (team.amateur ? team.playerIds : lineupIds(team, state.players)).map(personOf).filter(Boolean);
const signed = (v) => (Math.abs(v) < 0.05 ? "0" : `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}`);
const statMean = (players, k) => players.reduce((s, p) => s + (p.stats[k] ?? 0), 0) / Math.max(1, players.length);

/** Rapport sur l'adversaire : style favori, points forts et faibles face à ton trio, joueur en forme. */
export function scoutReportHTML(opponent, team, exactStyle = null) {
  const theirs = trioOf(opponent);
  const mine = trioOf(team);
  if (!theirs.length) return "";
  const gaps = Object.keys(STAT_LABEL).map((k) => ({ k, gap: statMean(theirs, k) - statMean(mine, k) })).sort((a, b) => b.gap - a.gap);
  const known = hasStaff(state.career, "analyst") && exactStyle;
  const favourite = known || favouriteStyle(theirs);
  const answer = STYLE_KEYS.find((k) => PLAY_STYLES[k].beats === favourite);
  const inForm = theirs.filter((p) => p.recent?.length).sort((a, b) => b.recent.at(-1) - a.recent.at(-1))[0];
  const line = (label, html) => `<li><span>${t(label)}</span> <b>${html}</b></li>`;
  return `<section class="tac-report"><h3>${t("Opponent report")}</h3><ul>
      ${line(known ? "Style for this match (analyst)" : "Favourite style", esc(t(STYLE_LABEL[favourite])))}
      ${line("Style that beats it", esc(t(STYLE_LABEL[answer])))}
      ${line("Their strong point", `${esc(t(STAT_LABEL[gaps[0].k]))} (${signed(gaps[0].gap)})`)}
      ${line("Their weak point", `${esc(t(STAT_LABEL[gaps.at(-1).k]))} (${signed(gaps.at(-1).gap)})`)}
      ${inForm ? line("Player in form", `${playerNameHTML(inForm)} ${inForm.recent.at(-1).toFixed(1)}`) : ""}
    </ul></section>`;
}

/** Plan de jeu du coach, quand l'utilisateur lui laisse les tactiques. */
function coachPlanHTML() {
  const plan = tacticsNow();
  const line = (label, value) => `<li><span>${t(label)}</span> <b>${value}</b></li>`;
  const who = (id) => (id && personOf(id) ? playerNameHTML(personOf(id)) : t("No instruction"));
  return `<section class="tac-report"><h3>${t("Your coach's game plan")}</h3><ul>${line("Play style", t(STYLE_LABEL[plan.style]))}
      ${line("Takes the kickoff", who(plan.kickoff))}${line("Stays last man", who(plan.lastMan))}${line("Hunts demolitions", who(plan.demolisher))}</ul></section>`;
}

/** Plan de jeu avant un match : le tien (gardé d'un match à l'autre) ou celui du coach, et qui gère quoi. */
export const tacticsHTML = (team) => `<div>${coachChargeHTML()}${gamePlanHTML(team)}</div>`;
/** Plan de jeu seul, sans le réglage du coaching. */
export const gamePlanHTML = (team) => (bossOf("tactics") ? coachPlanHTML() : ownTacticsHTML(team));

function ownTacticsHTML(team) {
  const tactics = userTactics();
  const trio = trioOf(team);
  const styles = STYLE_KEYS.map((k) => {
    const fit = styleFit(k, trio);
    return `<label class="tac-style" title="${esc(t(STYLE_HELP[k]))}"><input type="radio" name="tac-style" value="${k}" data-tactic="style"${tactics.style === k ? " checked" : ""}>
      <b>${t(STYLE_LABEL[k])}</b><small>${esc(t(STYLE_HELP[k]))}</small><span class="tac-fit${fit < 0 ? " is-neg" : ""}">${t("Your trio {value}", { value: signed(fit) })}</span></label>`;
  }).join("");
  const role = (key, label, help, stats) => {
    const options = trio.map((p) => `<option value="${esc(p.id)}"${tactics[key] === p.id ? " selected" : ""}>${esc(p.name)} · ${Math.round(stats.reduce((s, k) => s + p.stats[k], 0) / stats.length)}</option>`).join("");
    return `<label title="${esc(t(help))}">${t(label)} <select data-tactic="${key}"><option value="">${t("No instruction")}</option>${options}</select></label>`;
  };
  return `<section class="tac-form"><h3>${t("Your game plan")}</h3>
    <div class="tac-styles" role="radiogroup" aria-label="${t("Play style")}">${styles}</div>
    <div class="tac-roles">
      ${role("kickoff", "Takes the kickoff", "Fast and technical: he wins the first touch.", ["gameSpeed", "mechanics"])}
      ${role("lastMan", "Stays last man", "Your best defender keeps the net.", ["defense", "goalkeeping"])}
      ${role("demolisher", "Hunts demolitions", "He goes for far more demolitions.", ["gameSpeed", "attack"])}
    </div></section>`;
}

/** Enregistre un réglage changé dans le formulaire. */
export function applyTactic(input) {
  const tactics = userTactics();
  tactics[input.dataset.tactic] = input.value || (input.dataset.tactic === "style" ? "balanced" : null);
}

/** Le coach gère tout le match : inutile d'attendre l'utilisateur entre deux manches. */
export const coachRunsMatch = () => Boolean(bossOf("tactics") && bossOf("bench"));

/** Choix entre deux manches : ceux de l'utilisateur, et ce que fait le coach sur ce qui lui est confié. seen : nombre de manches jouées. */
export function benchHTML(series, seen) {
  const lineup = lineupNow(seen);
  const current = styleNow(seen);
  const theirs = series.theirStyle;
  const used = timeoutUsed(seen);
  const styles = STYLE_KEYS.map((k) => `<option value="${k}"${k === current ? " selected" : ""}>${t(STYLE_LABEL[k])}${styleEdge(k, theirs) > 0 ? ` · ${t("beats them")}` : styleEdge(k, theirs) < 0 ? ` · ${t("loses to them")}` : ""}</option>`).join("");
  const person = (id) => `<option value="${esc(id)}">${esc(personOf(id).name)} · ${Math.round(overall(personOf(id)))}</option>`;
  const subs = availableSubs(seen);
  const mine = { tactics: !bossOf("tactics"), bench: !bossOf("bench") };
  const calls = (series.coachCalls ?? []).filter((c) => c.game === seen).map(coachCallText);
  const coach = mine.tactics && mine.bench ? "" : `<p class="coach-says"><b>${t("Coach")}</b> ${calls.length ? calls.join(" ") : t("No change, we carry on like this.")}</p>`;
  return `${coach}<div class="bench-grid">
      ${mine.tactics ? `<label>${t("They play: {style}. Your style", { style: t(STYLE_LABEL[theirs]) })} <select data-bench="style">${styles}</select></label>` : ""}
      ${mine.bench ? `<div class="bench-group"><span>${t(used ? "Timeout already used" : "Timeout (one per series)")}</span>
        <button type="button" class="btn btn--secondary" data-bench="calm"${used ? " disabled" : ""} title="${esc(t("Breaks their momentum and steadies your team for the next game."))}">${t("Calm the team")}</button>
        <span class="bench-pair"><select data-bench-player aria-label="${t("Player to motivate")}"${used ? " disabled" : ""}>${lineup.map(person).join("")}</select>
        <button type="button" class="btn btn--secondary" data-bench="motivate"${used ? " disabled" : ""} title="${esc(t("He plays above his level for the next {n} games.", { n: TACTICS.timeout.motivateGames }))}">${t("Motivate")}</button></span></div>` : ""}
      ${mine.bench && subs.length ? `<div class="bench-group"><span>${t("Substitution (−{cost} team rating, chemistry)", { cost: TACTICS.subCost })}</span><span class="bench-pair"><select data-bench-out aria-label="${t("Player going out")}">${lineup.map(person).join("")}</select>
        <select data-bench-in aria-label="${t("Player coming in")}">${subs.map(person).join("")}</select><button type="button" class="btn btn--secondary" data-bench="sub">${t("Substitute")}</button></span></div>` : ""}
      ${mine.tactics && canGoAllIn(series, seen) ? `<div class="bench-group"><span>${t("Deciding game: ±{n} team rating, heads or tails", { n: TACTICS.allIn })}</span><button type="button" class="btn ${allInNow(seen) ? "btn--primary" : "btn--secondary"}" data-bench="allIn" aria-pressed="${allInNow(seen)}">${t(allInNow(seen) ? "All-in: on" : "Go all-in")}</button></div>` : ""}
    </div>${coachChargeHTML({ jobs: ["tactics", "bench"], intro: false })}`;
}

/** Choix lu sur un bouton ou une liste du banc, prêt pour decideBetweenGames. */
export function readBench(root, el) {
  const type = el.dataset.bench;
  const val = (sel) => root.querySelector(sel)?.value;
  if (type === "style") return { type, style: el.value };
  if (type === "motivate") return { type, playerId: val("[data-bench-player]") };
  if (type === "sub") return { type, outId: val("[data-bench-out]"), inId: val("[data-bench-in]") };
  return { type };
}

/** Carte des tirs : les deux équipes attaquent vers l'extérieur, un disque plein est un but. */
function shotMapHTML(stats, names) {
  const W = 320;
  const H = 150;
  const dots = stats.shots.map((s) => {
    const x = W / 2 + (s.side === 0 ? 1 : -1) * (s.x * (W / 2 - 12));
    const y = H / 2 + s.y * (H / 2 - 12);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(3 + s.xg * 8).toFixed(1)}" class="shot shot--${s.side}${s.goal ? " is-goal" : ""}"/>`;
  }).join("");
  return `<figure class="shot-map"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t("Shot map: {a} attack to the right, {b} to the left", { a: names[0], b: names[1] }))}"><rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="14"/><path d="M${W / 2} 6V${H - 6}"/>${dots}</svg>
    <figcaption>${t("Full dot: goal. Bigger dot: better chance.")}</figcaption></figure>`;
}

/** Statistiques de la série qui vient de se terminer (vide sans timeline). */
export function seriesStatsHTML(series) {
  const stats = seriesStats(series.games);
  if (!stats) return coachReportHTML(series);
  const names = [teamById(series.a)?.name ?? series.a, teamById(series.b)?.name ?? series.b];
  const [a, b] = stats.sides;
  const row = (label, va, vb, fmt = (v) => v) => {
    const share = va + vb ? (100 * va) / (va + vb) : 50;
    return `<tr><td class="num"><b>${fmt(va)}</b></td><th scope="row">${t(label)}<span class="stat-bar" aria-hidden="true"><i style="width:${share.toFixed(0)}%"></i></span></th><td class="num"><b>${fmt(vb)}</b></td></tr>`;
  };
  return `${coachReportHTML(series)}<details class="series-stats" open><summary>${t("Match statistics")}</summary>
    <div class="series-stats-body"><table><thead><tr><th>${esc(names[0])}</th><td></td><th>${esc(names[1])}</th></tr></thead><tbody>
      ${row("Expected goals", a.xg, b.xg, (v) => v.toFixed(1))}${row("Goals", a.goals, b.goals)}${row("Shots", a.shots, b.shots)}${row("Saves", a.saves, b.saves)}${row("Possession", a.possession, b.possession, (v) => `${v} %`)}${row("Demolitions", a.demos, b.demos)}
    </tbody></table>${shotMapHTML(stats, names)}</div>
    <p class="hint">${stats.mvpId ? `${t("Player of the match")} : <b>${playerNameByIdHTML(stats.mvpId)}</b>` : ""}${stats.comeback ? ` · ${t("Comeback from two games down")}` : ""}</p></details>`;
}
