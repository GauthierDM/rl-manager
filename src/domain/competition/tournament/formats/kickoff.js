import { Bracket, BO, byDiff } from "../core.js";

// Kick-Off (règlement RLCS 2026, 2.2.3) : les 4 premiers de l'Open 1 en EU et en NA, élimination directe.
// Les 1ers entrent en demi-finale, les 2es en quart. BO5 jusqu'aux quarts, BO7 ensuite.
export class KickoffStage {
  /** @param {string[]} eu 4 premiers de l'Open 1 EU @param {string[]} na 4 premiers de l'Open 1 NA */
  constructor(eu, na) {
    this.keys = Object.fromEntries([...eu.map((id, i) => [`EU${i + 1}`, id]), ...na.map((id, i) => [`NA${i + 1}`, id])]);
    this.bracket = new Bracket("kickoff", "elimination");
  }

  play(playSeries, onMatch) {
    const b = this.bracket;
    b.add("ko1", "Round 1 · 1", 1, BO.group, "EU4", "NA3");
    b.add("ko2", "Round 1 · 2", 1, BO.group, "NA4", "EU3");
    b.add("kq1", "Quarter-final 1", 2, BO.group, "EU2", "W:ko1");
    b.add("kq2", "Quarter-final 2", 2, BO.group, "NA2", "W:ko2");
    b.add("ks1", "Semi-final 1", 3, BO.playoffs, "NA1", "W:kq1");
    b.add("ks2", "Semi-final 2", 3, BO.playoffs, "EU1", "W:kq2");
    b.add("kf", "Grand final", 4, BO.playoffs, "W:ks1", "W:ks2");
    b.play(this.keys, playSeries, onMatch);
    return this;
  }

  get ranking() {
    const lost = (/** @type {string[]} */ ...ids) => byDiff(ids.map((id) => this.bracket.get(id).loserId), this.bracket.matches);
    return [this.bracket.get("kf").winnerId, ...lost("kf"), ...lost("ks1", "ks2"), ...lost("kq1", "kq2"), ...lost("ko1", "ko2")];
  }
}
