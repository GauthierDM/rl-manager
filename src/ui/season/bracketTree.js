import { teamById } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { tr } from "../../shared/i18n/i18n.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";

// Structures d'arbres. Chaque colonne = un tour, titre au-dessus, cases dessous.
// upper : colonne haute posée au-dessus de la colonne d'index `col`.

export const MAJOR_TREE = {
  columns: [
    { title: "Lower Bracket Round 1", ids: ["lr1a", "lr1b"] },
    { title: "Lower Bracket Quarterfinals", ids: ["lqf1", "lqf2"] },
    { title: "Semifinals", ids: ["sf1", "sf2"] },
    { title: "Grand Final", ids: ["gf"] },
  ],
  upper: { title: "Upper Bracket Quarterfinals", ids: ["uq1", "uq2"], col: 1 },
};

export const WORLDS_TREE = {
  columns: [
    { title: "Lower Bracket Round 1", ids: ["lr1a", "lr1b", "lr1c", "lr1d"] },
    { title: "Lower Bracket Round 2", ids: ["lr2a", "lr2b"] },
    { title: "Lower Bracket Quarterfinals", ids: ["lqf1", "lqf2"] },
    { title: "Semifinals", ids: ["sf1", "sf2"] },
    { title: "Grand Final", ids: ["gf"] },
  ],
  upper: { title: "Upper Bracket Quarterfinals", ids: ["uq1", "uq2"], col: 2 },
};

export const PLAYIN_TREE = {
  columns: [
    { title: "Upper Bracket Quarterfinals", ids: ["pu1", "pu2", "pu3", "pu4"] },
    { title: "Upper Bracket Semifinals", ids: ["pus1", "pus2"] },
    { title: "Lower Bracket Quarterfinals", ids: ["pl1", "pl2"] },
    { title: "Lower Bracket Semifinals", ids: ["pls1", "pls2"] },
  ],
};

// LCQ régional, et Opens d'avant le 26/12/2026.
export const OPEN_TREE = {
  columns: [
    { title: "Quarterfinals", ids: ["qf1", "qf2", "qf3", "qf4"] },
    { title: "Semifinals", ids: ["sf1", "sf2"] },
    { title: "Final", ids: ["final"] },
  ],
};

// Une case : deux lignes, le gagnant en surbrillance.
function boxHTML(m, uid) {
  const aWon = m.winnerId === m.teamA;
  const row = (id, score, won) => {
    const t = teamById(id);
    const mine = id === uid ? " mine" : "";
    return `<div class="bx-row${won ? " won" : ""}${mine}">${logoHTML(t)}<span class="bx-name">${teamLinkHTML(t)}</span><b class="bx-score">${score}</b></div>`;
  };
  return `<div class="bx">${row(m.teamA, m.scoreA, aWon)}${row(m.teamB, m.scoreB, !aWon)}</div>`;
}

function columnHTML(title, ids, byId, uid, extra = "") {
  const boxes = ids.map((id) => byId[id]).filter(Boolean).map((m) => boxHTML(m, uid)).join("");
  return `<div class="bk-col${extra}"><div class="bk-title">${esc(tr(title))}</div>${boxes}</div>`;
}

// Rend un arbre. byId : { [matchId]: match } au format moteur.
export function treeHTML(tree, byId, uid) {
  const stacks = tree.columns.map((col, i) => {
    const up = tree.upper && tree.upper.col === i
      ? columnHTML(tree.upper.title, tree.upper.ids, byId, uid, " bk-upper")
      : "";
    return `<div class="bk-stack">${up}${columnHTML(col.title, col.ids, byId, uid)}</div>`;
  });
  return `<div class="bk-wrap"><div class="bk">${stacks.join("")}</div></div>`;
}
