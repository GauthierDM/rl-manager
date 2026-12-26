import { BO } from "../core.js";

// Tableaux du règlement RLCS 2026. Chaque fonction ajoute ses matchs à un Bracket ; les places viennent des têtes de série,
// sans tirage au sort. Un perdant de l'Upper retombe en quart du Lower.

/** Playoffs à 8 d'un Open ou d'un LCQ (2.2.2.1). S1 à S8 : A1, B1, A2, B2, A3, B3, A4, B4. */
export const addOpenPlayoffs = (b) => addHybrid(b, ["S1", "S4"], ["S2", "S3"], ["S6", "S7"], ["S5", "S8"]);

/** Playoffs à 8 du Major 1 (2.2.4) : 1ers de groupe en Upper, 2es en Lower. */
export const addMajorPlayoffs = (b) => addHybrid(b, ["A1", "D1"], ["B1", "C1"], ["C2", "B2"], ["D2", "A2"]);

/** Affiches : 1 contre 4 et 2 contre 3 en Upper, 6 contre 7 et 5 contre 8 en Lower. */
function addHybrid(b, upper1, upper2, lower1, lower2) {
  const bo = BO.playoffs;
  b.add("uq1", "Upper QF 1", 1, bo, ...upper1);
  b.add("uq2", "Upper QF 2", 1, bo, ...upper2);
  b.add("lr1a", "Lower R1 · 1", 1, bo, ...lower1);
  b.add("lr1b", "Lower R1 · 2", 1, bo, ...lower2);
  b.add("lqf1", "Lower QF 1", 2, bo, "L:uq1", "W:lr1a");
  b.add("lqf2", "Lower QF 2", 2, bo, "L:uq2", "W:lr1b");
  b.add("sf1", "Semi 1", 3, bo, "W:uq2", "W:lqf1");
  b.add("sf2", "Semi 2", 3, bo, "W:uq1", "W:lqf2");
  b.add("gf", "Grand final", 4, bo, "W:sf1", "W:sf2");
}

/** Playoffs à 12 du Major 2 et des Worlds (2.2.5, 2.2.7) : 1ers en Upper, 2es et 3es en Lower (7-9, 6-12, 8-10, 5-11). */
export function addTwelvePlayoffs(b) {
  const bo = BO.playoffs;
  b.add("uq1", "Upper QF 1", 1, bo, "A1", "D1");
  b.add("uq2", "Upper QF 2", 1, bo, "B1", "C1");
  b.add("lr1a", "Lower R1 · 1", 1, bo, "B2", "A3");
  b.add("lr1b", "Lower R1 · 2", 1, bo, "C2", "D3");
  b.add("lr1c", "Lower R1 · 3", 1, bo, "A2", "B3");
  b.add("lr1d", "Lower R1 · 4", 1, bo, "D2", "C3");
  b.add("lr2a", "Lower R2 · 1", 2, bo, "W:lr1a", "W:lr1b");
  b.add("lr2b", "Lower R2 · 2", 2, bo, "W:lr1c", "W:lr1d");
  b.add("lqf1", "Lower QF 1", 3, bo, "L:uq1", "W:lr2a");
  b.add("lqf2", "Lower QF 2", 3, bo, "L:uq2", "W:lr2b");
  b.add("sf1", "Semi 1", 4, bo, "W:uq2", "W:lqf1");
  b.add("sf2", "Semi 2", 4, bo, "W:uq1", "W:lqf2");
  b.add("gf", "Grand final", 5, bo, "W:sf1", "W:sf2");
}

/** Play-in des Worlds : un groupe GSL de 8. P1 à P8 : têtes de série 1-8, 4-5, 2-7, 3-6. */
export function addPlayIn(b) {
  b.add("pu1", "Upper QF 1", 1, BO.playIn, "P1", "P8");
  b.add("pu2", "Upper QF 2", 1, BO.playIn, "P4", "P5");
  b.add("pu3", "Upper QF 3", 1, BO.playIn, "P2", "P7");
  b.add("pu4", "Upper QF 4", 1, BO.playIn, "P3", "P6");
  b.add("pus1", "Upper SF 1", 2, BO.playIn, "W:pu1", "W:pu2");
  b.add("pus2", "Upper SF 2", 2, BO.playIn, "W:pu3", "W:pu4");
  b.add("pl1", "Lower QF 1", 2, BO.playIn, "L:pu1", "L:pu2");
  b.add("pl2", "Lower QF 2", 2, BO.playIn, "L:pu3", "L:pu4");
  b.add("pls1", "Lower SF 1", 3, BO.playIn, "L:pus2", "W:pl1");
  b.add("pls2", "Lower SF 2", 3, BO.playIn, "L:pus1", "W:pl2");
}
