// Commentaires du direct, selon le score, l'enjeu et l'histoire entre les deux équipes. Affichage seulement.
import { t } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";

const LINES = {
  first: ["First blood!", "The deadlock is broken.", "What a way to open the score."],
  equal: ["All square again!", "They are back in it.", "Everything has to be done again."],
  lead: ["The lead changes hands.", "They take control.", "Now the pressure is on the other side."],
  away: ["They are running away with it.", "This is turning into a lesson.", "No answer from the other side."],
  hope: ["Hope is back.", "It is not over.", "One goal can change everything."],
  late: ["At the very end! Unbelievable!", "With seconds left, what a moment!"],
  golden: ["Golden goal! It is over!", "Overtime is settled, what a finish!"],
};

/** Phrase pour un but. seed : même but, même phrase. */
export function goalLine(e, { regulation }) {
  const mine = e.side === 0 ? e.scoreA : e.scoreB;
  const other = e.side === 0 ? e.scoreB : e.scoreA;
  const kind = e.t > regulation ? "golden" : regulation - e.t < 20 && Math.abs(mine - other) <= 1 ? "late" : mine + other === 1 ? "first"
    : mine === other ? "equal" : mine === other + 1 && other > 0 ? "lead" : mine > other ? "away" : "hope";
  const list = LINES[kind];
  return t(list[Math.round(e.t * 10 + mine) % list.length]);
}

/** Phrase d'avant-match : rivalité, enjeu, équilibre. */
export function openingLine(series, view) {
  const uid = state.career.userTeamId;
  const r = state.career.rivals?.[series.a === uid ? series.b : series.a];
  if (r && r.w + r.l >= 3) return t("Old acquaintances: {w} series won, {l} lost against them.", { w: r.w, l: r.l });
  if (/final/i.test(series.label)) return t("A final. Nights like this are why they play.");
  if (view?.kind === "worlds") return t("The Worlds: every mistake will be remembered.");
  if (view?.kind === "major") return t("A Major crowd, and no room for nerves.");
  if (view?.kind === "ewc") return t("The Esports World Cup: the biggest first prize of the season.");
  return t("The players are in their cars. Here we go.");
}
