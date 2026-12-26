import { BO } from "../core.js";

// Chaque fonction ajoute ses matchs à un Bracket fourni.
// Les places (S1..S8, A1..D3) sont remplies après un tirage au sort par chapeaux (DRAWS, core.js drawBracketKeys) :
// la structure de l'arbre est fixe, mais pas qui va où.

/** Chapeaux et affiches du premier tour de chaque arbre, pour le tirage au sort. */
export const DRAWS = {
  // Top 8 à élimination directe (LCQ régional ; Opens jusqu'au 26/12/2026) : les 4 mieux classés contre les 4 suivants, places tirées au sort.
  top8: {
    pots: [["S1", "S2", "S3", "S4"], ["S5", "S6", "S7", "S8"]],
    pairs: [["S1", "S8"], ["S4", "S5"], ["S2", "S7"], ["S3", "S6"]],
  },
  // Major : vainqueurs de groupe en upper, deuxièmes en lower.
  major: {
    pots: [["A1", "B1", "C1", "D1"], ["A2", "B2", "C2", "D2"]],
    pairs: [["A1", "D1"], ["B1", "C1"], ["B2", "C2"], ["A2", "D2"]],
  },
  // Worlds : vainqueurs en upper ; un deuxième contre un troisième d'un autre groupe en lower.
  worlds: {
    pots: [["A1", "B1", "C1", "D1"], ["A2", "B2", "C2", "D2"], ["A3", "B3", "C3", "D3"]],
    pairs: [["A1", "D1"], ["B1", "C1"], ["B2", "A3"], ["C2", "D3"], ["A2", "B3"], ["C3", "D2"]],
  },
};

export function addTop8(b) {
  const o = BO.open;
  b.add("qf1", "Quarter-final 1", 1, o.qf, "S1", "S8");
  b.add("qf2", "Quarter-final 2", 1, o.qf, "S4", "S5");
  b.add("qf3", "Quarter-final 3", 1, o.qf, "S2", "S7");
  b.add("qf4", "Quarter-final 4", 1, o.qf, "S3", "S6");
  b.add("sf1", "Semi-final 1", 2, o.sf, "W:qf1", "W:qf2");
  b.add("sf2", "Semi-final 2", 2, o.sf, "W:qf3", "W:qf4");
  b.add("final", "Final", 3, o.final, "W:sf1", "W:sf2");
}

/**
 * Open (règlement RLCS 2026, « Open Hybrid Elimination Bracket ») : têtes de série fixes, 1 contre 4 et 2 contre 3 en upper,
 * 5 contre 8 et 6 contre 7 en lower. Un perdant de l'upper garde une seconde chance en quart du lower.
 */
export function addOpenPlayoffs(b) {
  addHybrid(b, BO.open, ["S1", "S4"], ["S2", "S3"], ["S5", "S8"], ["S6", "S7"]);
}

export function addMajorPlayoffs(b) {
  addHybrid(b, BO.major, ["A1", "D1"], ["B1", "C1"], ["B2", "C2"], ["A2", "D2"]);
}

/** Playoffs à 8 : 4 équipes en upper, 4 en lower. */
function addHybrid(b, m, upper1, upper2, lower1, lower2) {
  b.add("uq1", "Upper QF 1", 1, m.upperQf, ...upper1);
  b.add("uq2", "Upper QF 2", 1, m.upperQf, ...upper2);
  b.add("lr1a", "Lower R1 · 1", 1, m.lowerR1, ...lower1);
  b.add("lr1b", "Lower R1 · 2", 1, m.lowerR1, ...lower2);
  b.add("lqf1", "Lower QF 1", 2, m.lowerQf, "L:uq1", "W:lr1a");
  b.add("lqf2", "Lower QF 2", 2, m.lowerQf, "L:uq2", "W:lr1b");
  b.add("sf1", "Semi 1", 3, m.semi, "W:uq2", "W:lqf1");
  b.add("sf2", "Semi 2", 3, m.semi, "W:uq1", "W:lqf2");
  b.add("gf", "Grand final", 4, m.grand, "W:sf1", "W:sf2");
}

export function addWorldsPlayoffs(b) {
  const w = BO.worlds;
  b.add("uq1", "Upper QF 1", 1, w.upperQf, "A1", "D1");
  b.add("uq2", "Upper QF 2", 1, w.upperQf, "B1", "C1");
  b.add("lr1a", "Lower R1 · 1", 1, w.lowerR1, "B2", "A3");
  b.add("lr1b", "Lower R1 · 2", 1, w.lowerR1, "C2", "D3");
  b.add("lr1c", "Lower R1 · 3", 1, w.lowerR1, "A2", "B3");
  b.add("lr1d", "Lower R1 · 4", 1, w.lowerR1, "C3", "D2");
  b.add("lr2a", "Lower R2 · 1", 2, w.lowerR2, "W:lr1a", "W:lr1b");
  b.add("lr2b", "Lower R2 · 2", 2, w.lowerR2, "W:lr1c", "W:lr1d");
  b.add("lqf1", "Lower QF 1", 3, w.lowerQf, "L:uq1", "W:lr2a");
  b.add("lqf2", "Lower QF 2", 3, w.lowerQf, "L:uq2", "W:lr2b");
  b.add("sf1", "Semi 1", 4, w.semi, "W:uq2", "W:lqf1");
  b.add("sf2", "Semi 2", 4, w.semi, "W:uq1", "W:lqf2");
  b.add("gf", "Grand final", 5, w.grand, "W:sf1", "W:sf2");
}

export function addPlayIn(b) {
  const p = BO.playIn;
  b.add("pu1", "Upper QF 1", 1, p.upperQf, "P1", "P2");
  b.add("pu2", "Upper QF 2", 1, p.upperQf, "P3", "P4");
  b.add("pu3", "Upper QF 3", 1, p.upperQf, "P5", "P6");
  b.add("pu4", "Upper QF 4", 1, p.upperQf, "P7", "P8");
  b.add("pus1", "Upper SF 1", 2, p.upperSemi, "W:pu1", "W:pu2");
  b.add("pus2", "Upper SF 2", 2, p.upperSemi, "W:pu3", "W:pu4");
  b.add("pl1", "Lower QF 1", 2, p.lowerQf, "L:pu1", "L:pu2");
  b.add("pl2", "Lower QF 2", 2, p.lowerQf, "L:pu3", "L:pu4");
  b.add("pls1", "Lower SF 1", 3, p.lowerSemi, "L:pus2", "W:pl1");
  b.add("pls2", "Lower SF 2", 3, p.lowerSemi, "L:pus1", "W:pl2");
}

export function addLcqPlayoffs(b) {
  const l = BO.lcq;
  b.add("uq1", "Upper QF 1", 1, l.upperQf, "A1", "B2");
  b.add("uq2", "Upper QF 2", 1, l.upperQf, "B1", "A2");
  b.add("lr1a", "Lower R1 · 1", 1, l.lowerR1, "A3", "B4");
  b.add("lr1b", "Lower R1 · 2", 1, l.lowerR1, "B3", "A4");
  b.add("lqf1", "Lower QF 1", 2, l.lowerQf, "L:uq1", "W:lr1a");
  b.add("lqf2", "Lower QF 2", 2, l.lowerQf, "L:uq2", "W:lr1b");
  b.add("sf1", "Semi 1", 3, l.semi, "W:uq2", "W:lqf1");
  b.add("sf2", "Semi 2", 3, l.semi, "W:uq1", "W:lqf2");
  b.add("gf", "Grand final", 4, l.grand, "W:sf1", "W:sf2");
}