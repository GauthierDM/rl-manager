// Coaching confié au coach : ce qu'il gère (tactiques, banc, entraînements), son tempérament et ses choix en match.
// Règles : domain/clubs/headCoach.js ; appliqué par app/liveSeason.js (handOverCoaching), branché par main.js et le direct.
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { bossOf } from "../../app/liveSeason.js";
import { COACH_JOBS, goodCallChance, temperOf } from "../../domain/clubs/headCoach.js";
import { playerNameHTML } from "../components/flag.js";

const JOB_LABEL = { tactics: "Tactics", bench: "Timeouts and substitutions", training: "Training" };
const STYLE_NAME = { balanced: "Balanced", aggressive: "Aggressive", counter: "Counter-attack", boostControl: "Boost control" };
const TEMPER = {
  bold: { label: "Bold", quote: "We attack first. We think later.", help: "Attacks, trains hard, fires up a player during timeouts." },
  methodical: { label: "Methodical", quote: "Relax, I have a spreadsheet for that.", help: "Calculates, balances work and rest, takes few risks." },
  protective: { label: "Protective", quote: "Nobody gets tired on my watch.", help: "Rests the players early and keeps everyone calm." },
  gambler: { label: "Gambler", quote: "Heads we win, tails we never speak of it.", help: "Loves big gambles, above all in deciding games." },
};
const nameOf = (id) => esc(state.players[id]?.name ?? "");

/**
 * Réglage du coaching. jobs : travaux proposés (en match, l'entraînement n'a rien à y faire).
 * @param {{ jobs?: import("../../domain/clubs/headCoach.js").CoachJob[], intro?: boolean }} [options] intro : le coach et son tempérament
 */
export function coachChargeHTML({ jobs = COACH_JOBS, intro = true } = {}) {
  const team = teamById(state.career.userTeamId);
  const coach = team.coachId ? state.players[team.coachId] : null;
  if (!coach) return intro ? `<section class="coach-charge"><h4>${t("Who runs the coaching?")}</h4><p class="hint">${t("You do: there is no coach to hand it over to. Hire one on the transfer market.")}</p></section>` : "";
  const temper = TEMPER[temperOf(coach)];
  const all = jobs.every((j) => bossOf(j));
  const boxes = jobs.map((j) => `<label><input type="checkbox" data-coach-job="${j}"${bossOf(j) ? " checked" : ""}> ${t(JOB_LABEL[j])}</label>`).join("");
  return `<section class="coach-charge">
      ${intro ? `<h4>${t("Who runs the coaching?")}</h4>
      <p>${playerNameHTML(coach)} · ${t(temper.label)} · ${t("{n} % good calls", { n: Math.round(100 * goodCallChance(coach)) })}</p>
      <p class="coach-quote">« ${t(temper.quote)} »</p><p class="hint">${t(temper.help)}</p>` : ""}
      <fieldset><legend>${t("Left to the coach")}</legend>${boxes}</fieldset>
      <button type="button" class="btn btn--secondary" data-coach-all="${all ? "off" : "on"}" data-coach-jobs="${jobs.join(" ")}">${t(all ? "I'll take it from here" : "You sort it out, coach")}</button>
    </section>`;
}

/** Bouton seul : tout confier au coach, ou tout reprendre. */
export function coachAllButton() {
  const all = COACH_JOBS.every((j) => bossOf(j));
  return `<button type="button" class="btn btn--secondary" data-coach-all="${all ? "off" : "on"}" data-coach-jobs="${COACH_JOBS.join(" ")}">${t(all ? "I'll take it from here" : "You sort it out, coach")}</button>`;
}

/** Réglage lu sur la case ou le bouton touché : [travail, confié au coach]. Vide si l'élément n'en est pas un. */
export function readCoachCharge(el) {
  if (el?.dataset.coachJob) return [[el.dataset.coachJob, el.checked]];
  return el?.dataset.coachAll ? el.dataset.coachJobs.split(" ").map((j) => [j, el.dataset.coachAll === "on"]) : [];
}

/** Un choix du coach pendant une série, en une phrase. */
export function coachCallText(call) {
  if (call.type === "style") return t("New style: {style}.", { style: t(STYLE_NAME[call.style]) });
  if (call.type === "sub") return t("{in} comes in for {out}.", { in: nameOf(call.inId), out: nameOf(call.outId) });
  if (call.type === "motivate") return t("Timeout: {player} is fired up.", { player: nameOf(call.playerId) });
  return t(call.type === "calm" ? "Timeout: the team calms down." : "All-in on the deciding game!");
}

/** Choix du coach pendant une série terminée. */
export function coachReportHTML(series) {
  if (!series.coachCalls?.length) return "";
  return `<section class="coach-report"><h4>${t("Your coach's calls")}</h4><ul class="life-list">${series.coachCalls.map((c) => `<li><span>${t("Game {n}", { n: c.game + 1 })}</span> <span>${coachCallText(c)}</span></li>`).join("")}</ul></section>`;
}
