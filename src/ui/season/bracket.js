// Bracket des playoffs (choix de Gauthier, 26/12/2026) : Upper en haut, Lower en bas, un trait vers le match suivant.
// Chaque gagnant est à la couleur de son équipe, le chemin du vainqueur du tournoi est en or, et la finale montre les joueurs.
// Deux tailles : "full" (fenêtre Bracket, saison terminée) et "compact" (panneau à côté du match). Unités : em.
import { state, teamById } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { clubStats } from "../../domain/clubs/seasonClubs.js";
import { bracketColors } from "../components/teamColor.js";
import { faceHTML } from "../components/face.js";
import { trophySvg } from "../components/cupTrophy.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { findPerson } from "../../domain/history/people.js";
import { rosterGroups } from "../club/teamSheet.js";
import { CUP_NAME } from "../../domain/rules/cupName.js";
import { BO } from "../../domain/competition/tournament/core.js";

/** @typedef {{ a: string, b: string, scoreA: number, scoreB: number, winnerId: string | null, pending?: boolean, label?: string, bestOf?: number }} Line */
/** @typedef {"open" | "lcq" | "major" | "worlds" | "kickoff" | "ewc" | "ewcLcq" | "challengers" | "playIn"} BracketKind */
/**
 * at : colonne et hauteur de chaque match. next : où va le gagnant. drop : où repart un perdant de l'Upper.
 * dropNote : ce que veut dire la flèche d'un perdant.
 * heads : titre au-dessus d'une colonne [titre, colonne, hauteur]. final : le match qui montre les joueurs, à droite.
 * @typedef {{ at: Record<string, [number, number]>, next: Record<string, string>, drop?: Record<string, string>, dropNote?: string, compact?: Partial<Tree>, heads: [string, number, number][], final?: string, labels: Record<string, string> }} Tree
 */

const H = 4.6; // hauteur d'une case
/** Carte de la finale : largeur selon le nombre de colonnes avant elle, puis hauteur de l'en-tête, des visages, des noms et du pied. */
const FINAL = { w: { 2: 41, 3: 32, 4: 26 }, top: 2.2, head: 2.6, faces: { 2: 12.2, 3: 10.4, 4: 9.4 }, names: 2.9, foot: 3.7 };
const COMPACT_W = 35; // largeur du panneau à côté du match, en em (styles/bracket.css)
const LABELS = {
  uq1: "Upper QF 1", uq2: "Upper QF 2", lr1a: "Lower R1 · 1", lr1b: "Lower R1 · 2", lr1c: "Lower R1 · 3", lr1d: "Lower R1 · 4", lr2a: "Lower R2 · 1", lr2b: "Lower R2 · 2",
  lqf1: "Lower QF 1", lqf2: "Lower QF 2", sf1: "Semi 1", sf2: "Semi 2", gf: "Grand final",
};
const DROP = { uq1: "lqf1", uq2: "lqf2" };

/** Playoffs à 8 : Open, LCQ, Major 1. @type {Tree} */
const EIGHT = {
  at: { uq2: [1, 2.2], uq1: [1, 9.2], lr1a: [0, 21.6], lr1b: [0, 31], lqf1: [1, 21.6], lqf2: [1, 31], sf1: [2, 2.2], sf2: [2, 9.2], gf: [3, 0] },
  next: { uq2: "sf1", uq1: "sf2", lr1a: "lqf1", lr1b: "lqf2", lqf1: "sf1", lqf2: "sf2", sf1: "gf", sf2: "gf" },
  drop: DROP, final: "gf", labels: LABELS,
  heads: [["Upper quarterfinals", 1, 0], ["Semifinals", 2, 0], ["Lower round 1", 0, 19.4], ["Lower quarterfinals", 1, 19.4]],
};
/** Playoffs à 12 : Major 2 et Worlds. @type {Tree} */
const TWELVE = {
  at: {
    uq2: [2, 2.2], uq1: [2, 7.8], lr1a: [0, 17], lr1b: [0, 22.2], lr1c: [0, 27.8], lr1d: [0, 33], lr2a: [1, 19.6], lr2b: [1, 30.4],
    lqf1: [2, 19.6], lqf2: [2, 30.4], sf1: [3, 2.2], sf2: [3, 7.8], gf: [4, 0],
  },
  next: { ...EIGHT.next, lr1a: "lr2a", lr1b: "lr2a", lr1c: "lr2b", lr1d: "lr2b", lr2a: "lqf1", lr2b: "lqf2" },
  drop: DROP, final: "gf", labels: LABELS,
  heads: [["Upper quarterfinals", 2, 0], ["Semifinals", 3, 0], ["Lower round 1", 0, 14.8], ["Lower round 2", 1, 14.8], ["Lower quarterfinals", 2, 14.8]],
};
/** Utopia Cup, et Opens et LCQ d'avant le 26/12/2026 : élimination directe à 8. @type {Tree} */
const DIRECT = {
  at: { qf1: [0, 2.2], qf2: [0, 9], qf3: [0, 17.6], qf4: [0, 24.4], sf1: [1, 5.6], sf2: [1, 21], final: [2, 0] },
  next: { qf1: "sf1", qf2: "sf1", qf3: "sf2", qf4: "sf2", sf1: "final", sf2: "final" },
  final: "final",
  labels: { final: "Final", sf1: "Semi-final 1", sf2: "Semi-final 2", qf1: "Quarter-final 1", qf2: "Quarter-final 2", qf3: "Quarter-final 3", qf4: "Quarter-final 4" },
  heads: [["Quarterfinals", 0, 0], ["Semifinals", 1, 0]],
};
/** Esports World Cup : la même élimination directe, plus une petite finale. @type {Tree} */
const WITH_THIRD = {
  ...DIRECT, at: { ...DIRECT.at, third: [1, 33.2] }, drop: { sf1: "third", sf2: "third" }, dropNote: "Beaten in the semifinals, the team plays for third place",
  labels: { ...DIRECT.labels, third: "Third place" }, heads: [...DIRECT.heads, ["Third place", 1, 31]],
  // À côté du match : sous la finale, pour laisser la place à l'enjeu du match.
  compact: { at: { ...DIRECT.at, third: [2, 24.4] }, heads: [...DIRECT.heads, ["Third place", 2, 22.2]] },
};
/** Son LCQ : 8 équipes, une place. @type {Tree} */
const EWC_LCQ = {
  at: { eq1: [0, 2.2], eq2: [0, 9], eq3: [0, 17.6], eq4: [0, 24.4], es1: [1, 5.6], es2: [1, 21], ef: [2, 13.3] },
  next: { eq1: "es1", eq2: "es1", eq3: "es2", eq4: "es2", es1: "ef", es2: "ef" },
  labels: { ef: "Final", es1: "Semi-final 1", es2: "Semi-final 2", eq1: "Quarter-final 1", eq2: "Quarter-final 2", eq3: "Quarter-final 3", eq4: "Quarter-final 4" },
  heads: [...DIRECT.heads, ["Final", 2, 11.1]],
};
/** @type {Record<BracketKind, Tree>} */
const TREES = {
  ewc: WITH_THIRD, ewcLcq: EWC_LCQ,
  open: EIGHT, lcq: EIGHT, major: EIGHT, worlds: TWELVE, challengers: DIRECT,
  kickoff: {
    at: { ko1: [0, 5.6], ko2: [0, 21], kq1: [1, 5.6], kq2: [1, 21], ks1: [2, 5.6], ks2: [2, 21], kf: [3, 0] },
    next: { ko1: "kq1", ko2: "kq2", kq1: "ks1", kq2: "ks2", ks1: "kf", ks2: "kf" },
    final: "kf",
    labels: { kf: "Grand final", ks1: "Semi-final 1", ks2: "Semi-final 2", kq1: "Quarter-final 1", kq2: "Quarter-final 2", ko1: "Round 1 · 1", ko2: "Round 1 · 2" },
    heads: [["Round 1", 0, 3.4], ["Quarterfinals", 1, 3.4], ["Semifinals", 2, 3.4]],
  },
  // Play-in : les 4 gagnants de droite vont aux groupes.
  playIn: {
    at: { pu1: [0, 2.2], pu2: [0, 7.6], pu3: [0, 13.4], pu4: [0, 18.8], pus1: [1, 4.9], pus2: [1, 16.1], pl1: [1, 25.6], pl2: [1, 31], pls1: [2, 25.6], pls2: [2, 31] },
    next: { pu1: "pus1", pu2: "pus1", pu3: "pus2", pu4: "pus2", pl1: "pls1", pl2: "pls2" },
    drop: { pu1: "pl1", pu2: "pl1", pu3: "pl2", pu4: "pl2", pus1: "pls2", pus2: "pls1" },
    labels: { pus1: "Upper SF 1", pus2: "Upper SF 2", pu1: "Upper QF 1", pu2: "Upper QF 2", pu3: "Upper QF 3", pu4: "Upper QF 4", pls1: "Lower SF 1", pls2: "Lower SF 2", pl1: "Lower QF 1", pl2: "Lower QF 2" },
    heads: [["Upper quarterfinals", 0, 0], ["Upper semifinals", 1, 0], ["Lower quarterfinals", 1, 23.4], ["Lower semifinals", 2, 23.4]],
  },
};

/** Match du moteur (teamA, teamB) ou de la vue en direct (a, b). @returns {Record<string, Line>} */
export const linesById = (/** @type {any[]} */ matches) => Object.fromEntries(matches.map((m) => [m.id, { ...m, a: m.a ?? m.teamA, b: m.b ?? m.teamB }]));

const ARROW = '<svg class="bk-drop" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5v8M2.5 6.5 6 10l3.5-3.5"/></svg>';
const loserOf = (/** @type {Line | undefined} */ m) => (m && !m.pending && m.winnerId ? (m.winnerId === m.a ? m.b : m.a) : null);

/**
 * @param {BracketKind} kind
 * @param {Record<string, Line>} byId matchs connus ; `pending: true` : affiche à venir, sans score
 * @param {string} uid équipe de l'utilisateur
 * @param {{ size?: "full" | "compact", stats?: Record<string, any> | null, event?: string }} [options] stats : joueurs d'une saison terminée, pour montrer ceux de l'époque ; event : le tournoi, quand kind n'est que la forme de son tableau
 */
export function bracketHTML(kind, byId, uid, { size = "full", stats = null, event = kind } = {}) {
  const full = byId.qf1 && kind !== "ewc" ? DIRECT : TREES[kind];
  if (!full) return "";
  const tree = size === "compact" ? { ...full, ...full.compact } : full;
  const ids = Object.values(byId).flatMap((m) => [m.a, m.b]).filter(Boolean);
  const colors = bracketColors(ids, uid);
  const last = tree.final ? byId[tree.final] : null;
  const champion = last && !last.pending ? last.winnerId : null;
  return treeHTML(tree, byId, { uid, colors, champion, event }, size === "compact", stats);
}

/** Une équipe dans une case. */
function rowHTML(/** @type {string | undefined} */ id, /** @type {number} */ score, /** @type {Line} */ m, ctx, mark = "") {
  const team = id ? teamById(id) : null;
  if (!team) return `<div class="bk-row is-tbd"><i></i><span>${t("TBD")}</span></div>`;
  const cls = ["bk-row", !m.pending && m.winnerId === id && "is-won", id === ctx.champion && "is-champion", id === ctx.uid && "is-mine"].filter(Boolean).join(" ");
  return `<div class="${cls}" style="--team:${ctx.colors[team.id]}"><i>${logoHTML(team)}</i><span>${teamLinkHTML(team)}</span>${mark}<b>${m.pending ? "" : score}</b></div>`;
}

function matchHTML(/** @type {Tree} */ tree, /** @type {string} */ id, byId, ctx) {
  const drop = tree.drop ?? {};
  // Match pas encore connu : les équipes déjà qualifiées pour lui y sont.
  const winners = Object.keys(tree.next).filter((x) => tree.next[x] === id).map((x) => (byId[x]?.pending ? null : byId[x]?.winnerId));
  const known = [...Object.keys(drop).filter((x) => drop[x] === id).map((x) => loserOf(byId[x])), ...winners].filter(Boolean);
  const m = byId[id] ?? { a: known[0], b: known[1], scoreA: 0, scoreB: 0, winnerId: null, pending: true };
  const fell = drop[id] ? loserOf(m) : null;
  const came = Object.keys(drop).filter((x) => drop[x] === id).map((x) => loserOf(byId[x]));
  const mark = (/** @type {string} */ team) => (team === fell || came.includes(team) ? ARROW : "");
  return rowHTML(m.a, m.scoreA, m, ctx, mark(m.a)) + rowHTML(m.b, m.scoreB, m, ctx, mark(m.b));
}

/** Trait en coude aux angles arrondis (aussi celui de la Coupe des nations, nationalView.js). */
export function elbow(x1, y1, xm, y2, x2, cls, style = "") {
  const n = (/** @type {number} */ v) => v.toFixed(2);
  const s = y2 > y1 ? 1 : -1;
  const r = Math.min(0.6, Math.abs(y2 - y1) / 2, xm - x1, x2 - xm);
  const d = Math.abs(y2 - y1) < 0.05 ? `M${n(x1)} ${n(y1)}H${n(x2)}`
    : `M${n(x1)} ${n(y1)}H${n(xm - r)}Q${n(xm)} ${n(y1)} ${n(xm)} ${n(y1 + s * r)}V${n(y2 - s * r)}Q${n(xm)} ${n(y2)} ${n(xm + r)} ${n(y2)}H${n(x2)}`;
  return `<path class="${cls}" d="${d}"${style ? ` style="${style}"` : ""}/>`;
}

/** Le chemin du vainqueur du tournoi ; tant qu'il n'est pas connu, celui de l'utilisateur. */
const wayOf = (/** @type {Line | undefined} */ m, ctx) => (!m || m.pending || !m.winnerId ? "" : m.winnerId === ctx.champion ? "is-champion" : !ctx.champion && m.winnerId === ctx.uid ? "is-mine" : "");
/** Les chemins éclairés passent au-dessus des autres. */
const drawn = (/** @type {string[]} */ paths) => paths.sort((a, b) => Number(/class="is/.test(a)) - Number(/class="is/.test(b))).join("");

/** compact : le même arbre, Upper et Lower compris, en plus petit et sans les visages. */
function treeHTML(tree, byId, ctx, compact, stats) {
  const cols = Math.max(...Object.values(tree.at).map(([c]) => c)) + (tree.final && !compact ? 0 : 1);
  const h = compact ? 2.9 : H;
  const zoom = compact ? 0.66 : 1; // les hauteurs de `at` sont celles du grand bracket
  const gap = compact ? 0.9 : cols > 3 ? 2 : 3;
  const total = compact ? COMPACT_W : 91;
  const showFinal = tree.final && !compact;
  const finalW = FINAL.w[cols];
  const w = Math.min(compact ? 9 : 21, (total - (showFinal ? finalW + gap : 0) - (cols - 1) * gap) / cols);
  const boxes = Object.keys(tree.at).filter((id) => !showFinal || id !== tree.final);
  const sources = Object.keys(tree.next).filter((id) => tree.next[id] === tree.final);
  const top = (id) => (id === tree.final ? sources.reduce((sum, x) => sum + tree.at[x][1], 0) / sources.length : tree.at[id][1]) * zoom;
  const x = (id) => tree.at[id][0] * (w + gap);
  const cy = (id) => top(id) + h / 2;
  // Les deux demi-finales se rejoignent en un point de la carte, centrée sur lui si la place le permet.
  const done = Boolean(tree.final && loserOf(byId[tree.final]));
  const meet = showFinal ? sources.reduce((sum, id) => sum + cy(id), 0) / sources.length : 0;
  const finalH = FINAL.head + FINAL.faces[cols] + FINAL.names + (done ? FINAL.foot : 0);
  const finalTop = Math.max(FINAL.top, meet - finalH / 2);
  const height = Math.max(...boxes.map((id) => top(id) + h), ...(showFinal ? [finalTop + finalH] : []));
  const fx = tree.final ? x(tree.final) : 0;
  const width = showFinal ? fx + finalW : cols * w + (cols - 1) * gap;

  const paths = Object.entries(tree.next).map(([from, to]) => {
    const x1 = x(from) + w, cls = wayOf(byId[from], ctx);
    if (showFinal && to === tree.final) return elbow(x1, cy(from), x1 + gap / 2, meet, fx, cls);
    // Du Lower vers une demi-finale d'en haut : une voie par match, et l'arrivée sur l'équipe du bas.
    const up = from.startsWith("lqf");
    return elbow(x1, cy(from), x1 + gap * (up ? (from === "lqf1" ? 0.3 : 0.7) : 0.5), cy(to) + (up ? h * 0.27 : 0), x(to), cls);
  });
  const finalHead = tree.final ? [["Grand Final", tree.at[tree.final][0], showFinal ? finalTop - 2.2 : top(tree.final) / zoom - 2.2]] : [];
  const heads = [...tree.heads, ...finalHead].map(([title, col, y]) => `<div class="bk-head" style="left:${col * (w + gap)}em;top:${y * zoom}em"><span>${esc(tr(title))}</span></div>`).join("");
  const matches = boxes.map((id) => `<div class="bk-match" style="left:${x(id)}em;top:${top(id)}em;width:${w}em;height:${h}em">${matchHTML(tree, id, byId, ctx)}</div>`).join("");
  const final = showFinal ? `<div class="bk-final${ctx.event === "challengers" ? " is-cup" : ""}${done ? "" : " is-next"}" style="left:${fx}em;top:${finalTop}em;width:${finalW}em;height:${finalH}em;--faces:${FINAL.faces[cols]}em">${finalHTML(tree, byId, ctx, stats)}</div>` : "";
  const fell = !compact && tree.drop && Object.keys(tree.drop).some((id) => loserOf(byId[id]));
  const note = fell ? `<p class="bk-note">${ARROW}${t(tree.dropNote ?? "Beaten in the upper bracket, the team starts again in the lower bracket")}</p>` : "";
  return `<div class="bk-wrap${compact ? ` is-compact${cols > 4 ? " is-tight" : ""}` : ""}"><div class="bk" style="width:${width}em;height:${height}em"><svg viewBox="0 0 ${width} ${height}" aria-hidden="true">${drawn(paths)}</svg>${heads}${matches}${final}</div>${note}</div>`;
}

/** Les trois joueurs d'une équipe : ceux de la saison regardée, sinon les titulaires d'aujourd'hui. */
function trioOf(team, stats) {
  if (team.amateur) return [];
  const then = Object.entries(stats ?? {}).map(([id, s]) => /** @type {[string, number]} */ ([id, clubStats(s, team.id)?.games ?? 0])).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);
  return (then.length === 3 ? then : rosterGroups(team).starters).map((id) => state.players[id] ?? findPerson(id)?.person).filter(Boolean);
}

/** Titre du gagnant, sous la finale. @type {Record<string, string>} */
const WINNER_LABEL = {
  open: "{team} win the Open", lcq: "{team} win the LCQ", kickoff: "{team} win the Kick-Off", major: "{team} win the Major", ewc: "{team} win the Esports World Cup", worlds: "{team} are world champions", challengers: "{team} win the {cup}",
};

/** La finale : une seule carte, les deux trios face à face, un score et un gagnant ; le battu dans l'ombre. */
function finalHTML(tree, byId, ctx, stats) {
  const m = byId[tree.final];
  const done = Boolean(loserOf(m));
  const sources = Object.keys(tree.next).filter((k) => tree.next[k] === tree.final);
  const sides = sources.map((from, i) => {
    const known = byId[from] && !byId[from].pending ? byId[from].winnerId : null;
    const id = (i ? m?.b : m?.a) ?? known;
    const team = id ? teamById(id) : null;
    if (!team) return `<div class="bk-half is-tbd"><div></div><footer><span>${t("TBD")}</span></footer></div>`;
    const cls = ["bk-half", done && (m.winnerId === id ? "is-champion" : "is-beaten"), id === ctx.uid && "is-mine"].filter(Boolean).join(" ");
    const people = trioOf(team, stats).map((p) => `<span class="fx">${faceHTML(p, "xl")}</span>`).join("");
    return `<div class="${cls}" style="--team:${ctx.colors[team.id]}"><div>${people || logoHTML(team)}</div><footer>${logoHTML(team)}<span>${teamLinkHTML(team)}</span></footer></div>`;
  }).join("");
  const points = (/** @type {number} */ n, /** @type {string} */ id) => `<b${m.winnerId === id ? ` class="is-won"` : ""}>${n}</b>`;
  const score = done ? `<p class="bk-score">${points(m.scoreA, m.a)}<span>${t("to")}</span>${points(m.scoreB, m.b)}</p>` : "";
  const winner = done ? `<p class="bk-won">${ctx.event === "challengers" ? trophySvg(1.8) : ""}<span>${t(WINNER_LABEL[ctx.event] ?? "{team} win the final", { team: teamLinkHTML(m.winnerId), cup: t(CUP_NAME.full) })}</span></p>` : "";
  return `<p class="bk-format">${t("Best of {n}", { n: m?.bestOf ?? BO.playoffs })}</p><div class="bk-sides">${sides}${score}</div>${winner}`;
}
