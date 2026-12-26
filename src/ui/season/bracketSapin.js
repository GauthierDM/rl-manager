// Arbre de playoffs couché (« sapin de côté ») : chaque match est centré entre les matchs qui l'alimentent,
// reliés par des traits. Positions calculées en JS, boîtes en absolu, traits en SVG.
import { teamById } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";

/**
 * Structure de chaque arbre : racines (de haut en bas), matchs alimentés par les vainqueurs (W:) d'autres matchs,
 * et libellés pour les matchs pas encore joués. Les perdants (L:) ne sont pas dessinés : ce n'est pas un trait de l'arbre.
 * Doit rester aligné sur tournament/formats/playoffs.js.
 */
const DOUBLE_ELIM = {
  roots: ["gf"],
  feeders: { gf: ["sf1", "sf2"], sf1: ["uq2", "lqf1"], sf2: ["uq1", "lqf2"], lqf1: ["lr1a"], lqf2: ["lr1b"] },
  labels: {
    gf: "Grand final", sf1: "Semi 1", sf2: "Semi 2", uq1: "Upper QF 1", uq2: "Upper QF 2",
    lqf1: "Lower QF 1", lqf2: "Lower QF 2", lr1a: "Lower R1 · 1", lr1b: "Lower R1 · 2",
  },
};

/** Top 8 à élimination directe : playoffs des Opens et LCQ d'avant le 26/12/2026. */
const TOP8 = {
  roots: ["final"],
  feeders: { final: ["sf1", "sf2"], sf1: ["qf1", "qf2"], sf2: ["qf3", "qf4"] },
  labels: {
    final: "Final", sf1: "Semi-final 1", sf2: "Semi-final 2",
    qf1: "Quarter-final 1", qf2: "Quarter-final 2", qf3: "Quarter-final 3", qf4: "Quarter-final 4",
  },
};

export const SAPIN_TREES = {
  open: DOUBLE_ELIM,
  major: DOUBLE_ELIM,
  lcq: DOUBLE_ELIM,
  worlds: {
    roots: ["gf"],
    feeders: {
      ...DOUBLE_ELIM.feeders,
      lqf1: ["lr2a"], lqf2: ["lr2b"], lr2a: ["lr1a", "lr1b"], lr2b: ["lr1c", "lr1d"],
    },
    labels: {
      ...DOUBLE_ELIM.labels,
      lr2a: "Lower R2 · 1", lr2b: "Lower R2 · 2", lr1c: "Lower R1 · 3", lr1d: "Lower R1 · 4",
    },
  },
  kickoff: {
    roots: ["kf"],
    feeders: { kf: ["ks1", "ks2"], ks1: ["kq1"], ks2: ["kq2"], kq1: ["ko1"], kq2: ["ko2"] },
    labels: {
      kf: "Grand final", ks1: "Semi-final 1", ks2: "Semi-final 2", kq1: "Quarter-final 1", kq2: "Quarter-final 2", ko1: "Round 1 · 1", ko2: "Round 1 · 2",
    },
  },
  playIn: {
    roots: ["pus1", "pus2", "pls1", "pls2"],
    feeders: { pus1: ["pu1", "pu2"], pus2: ["pu3", "pu4"], pls1: ["pl1"], pls2: ["pl2"] },
    labels: {
      pus1: "Upper SF 1", pus2: "Upper SF 2", pu1: "Upper QF 1", pu2: "Upper QF 2", pu3: "Upper QF 3", pu4: "Upper QF 4",
      pls1: "Lower SF 1", pls2: "Lower SF 2", pl1: "Lower QF 1", pl2: "Lower QF 2",
    },
  },
};

/** Gabarits en pixels : fenêtre Bracket (large) et panneau de droite (compact). Doivent suivre liveMatch.css (.sp-*). */
const SIZES = {
  full: { colW: 196, gap: 34, rowH: 84, boxH: 68, maxCols: Infinity },
  // Panneau : 3 tours au plus (les plus récents), les premiers restent dans la fenêtre Bracket.
  compact: { colW: 150, gap: 22, rowH: 66, boxH: 56, maxCols: 3 },
};

/** Côté du bracket d'après l'identifiant (voir tournament/formats/playoffs.js). */
const sideOf = (id) => (/^(uq|pu)/.test(id) ? "upper" : /^(l|pl)/.test(id) ? "lower" : "");

/**
 * Place chaque match : colonne = distance à la racine (la racine à droite), ligne = feuilles dans l'ordre,
 * un match parent au milieu de ses matchs d'origine.
 */
function layout(tree, maxCols) {
  const pos = {};
  let slot = 0;
  let maxDepth = 0;
  let trimmed = false;
  const visit = (id, depth) => {
    maxDepth = Math.max(maxDepth, depth);
    const all = tree.feeders[id] ?? [];
    const kids = depth + 1 < maxCols ? all : [];
    if (kids.length < all.length) trimmed = true;
    const ys = kids.map((k) => visit(k, depth + 1));
    const y = ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : slot++;
    pos[id] = { depth, y };
    return y;
  };
  for (const r of tree.roots) visit(r, 0);
  for (const p of Object.values(pos)) p.col = maxDepth - p.depth;
  return { pos, cols: maxDepth + 1, rows: slot, trimmed };
}

/**
 * @param {keyof SAPIN_TREES} kind
 * @param {Record<string, object>} byId matchs connus (format ligne de liveSeason : a, b, scoreA, scoreB, winnerId) ;
 *   un match avec `pending: true` montre ses équipes sans score
 * @param {string} uid équipe de l'utilisateur (surlignée, et son chemin dans l'arbre)
 * @param {"full" | "compact"} size
 */
export function sapinHTML(kind, byId, uid, size = "full") {
  const tree = byId.qf1 ? TOP8 : SAPIN_TREES[kind]; // Open ou LCQ commencé avant le 26/12/2026
  if (!tree) return "";
  const { colW, gap, rowH, boxH, maxCols } = SIZES[size];
  const { pos, cols, rows, trimmed } = layout(tree, maxCols);
  const width = cols * colW + (cols - 1) * gap;
  const height = rows * rowH;
  const cx = (id) => pos[id].col * (colW + gap);
  const cy = (id) => pos[id].y * rowH + rowH / 2;

  // Traits en coude : sortie à droite du match d'origine, entrée à gauche du match suivant.
  const paths = Object.entries(tree.feeders)
    .filter(([parent]) => pos[parent])
    .flatMap(([parent, kids]) =>
      kids.filter((kid) => pos[kid]).map((kid) => {
        const x1 = cx(kid) + colW;
        const x2 = cx(parent);
        const mid = x2 - gap / 2;
        const m = byId[kid];
        const path = !m?.pending && m?.winnerId === uid && uid != null;
        return `<path class="${path ? "is-mine" : ""}" d="M${x1} ${cy(kid)}H${mid}V${cy(parent)}H${x2}"/>`;
      }),
    )
    .join("");

  const boxes = Object.keys(pos)
    .map((id) => {
      const style = `left:${cx(id)}px;top:${cy(id) - boxH / 2}px;width:${colW}px;height:${boxH}px`;
      return `<div class="sp-box ${sideOf(id) && `is-${sideOf(id)}`}" style="${style}">${boxHTML(byId[id], tree.labels[id] ?? id, uid)}</div>`;
    })
    .join("");

  const ids = Object.keys(pos);
  const legend = ids.some((id) => sideOf(id) === "lower") && ids.some((id) => sideOf(id) === "upper")
    ? `<span class="sp-key is-upper">${t("Upper bracket")}</span><span class="sp-key is-lower">${t("Lower bracket")}</span>`
    : "";
  const note = trimmed ? `<span>${t("Earlier rounds: Full bracket.")}</span>` : "";
  return `<div class="sp-wrap"><div class="sp sp--${size}" style="width:${width}px;height:${height}px">
      <svg class="sp-lines" width="${width}" height="${height}" aria-hidden="true">${paths}</svg>${boxes}
    </div>${legend || note ? `<p class="sp-legend">${legend}${note}</p>` : ""}</div>`;
}

function boxHTML(m, label, uid) {
  const title = `<div class="sp-label">${esc(tr(m?.label || label))}</div>`;
  if (!m) return `${title}<div class="sp-row is-tbd"><span>${t("TBD")}</span></div><div class="sp-row is-tbd"><span>${t("TBD")}</span></div>`;
  const row = (id, score) => {
    const team = teamById(id);
    const won = !m.pending && m.winnerId === id;
    const cls = ["sp-row", won ? "won" : "", id === uid ? "mine" : ""].join(" ").trim();
    return `<div class="${cls}">${logoHTML(team)}<span>${team ? teamLinkHTML(team) : esc(t("TBD"))}</span><b>${m.pending ? "" : score}</b></div>`;
  };
  return `${title}${row(m.a, m.scoreA)}${row(m.b, m.scoreB)}`;
}
