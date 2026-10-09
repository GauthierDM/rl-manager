import { BO } from "../core.js";

// Chaque fonction ajoute ses matchs à un Bracket fourni.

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

export function addMajorPlayoffs(b) {
  const m = BO.major;
  b.add("uq1", "Upper QF 1", 1, m.upperQf, "A1", "D1");
  b.add("uq2", "Upper QF 2", 1, m.upperQf, "B1", "C1");
  b.add("lr1a", "Lower R1 · 1", 1, m.lowerR1, "B2", "C2");
  b.add("lr1b", "Lower R1 · 2", 1, m.lowerR1, "A2", "D2");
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