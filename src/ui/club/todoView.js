// Accueil : « à faire maintenant » et tutoriel de la première saison. Lecture seule ; chaque ligne mène à son onglet.
import { t } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
import { isOrg } from "../../domain/players/players.js";
import { pendingOffers, pendingRenewals } from "../../domain/market/transfers.js";
import { mustFinishMarket, windowIsOpen } from "../../app/career.js";
import { unreadCount, waitingPlayers } from "../../domain/career/inbox.js";
import { fatigueOf } from "../../domain/clubs/teamLife.js";
import { bossOf } from "../../app/liveSeason.js";
import { TEAM_LIFE } from "../../domain/rules/teamLifeRules.js";
import { proProgress } from "../../domain/clubs/myTeam.js";
import { everyLeaver, pendingYouthOffer } from "../../domain/academy/academy.js";
import { preContractAlertCount } from "../market/preContractView.js";
import { watchAlertCount } from "../market/marketExtras.js";

/** Tâches du moment, les plus pressées d'abord : { text, tab, urgent }. */
export function todos(team) {
  const { career } = state;
  const market = windowIsOpen() ? career.market : null;
  const list = [];
  const add = (when, text, tab, urgent = false) => when && list.push({ text, tab, urgent });
  const offers = market ? pendingOffers(market).length : 0;
  const renewals = market ? pendingRenewals(market).length : 0;
  add(career.fired, t("Choose a new club."), "office", true);
  add(offers, t("Answer the offers for your players ({n}).", { n: offers }), "market", true);
  add(renewals, t("Settle the ending contracts ({n}).", { n: renewals }), "market", true);
  add(market?.candidates.length, t("Complete your roster."), "market", true);
  const cheque = market ? pendingYouthOffer() : null;
  add(cheque, t("Answer the big offer for {kid}, from your academy.", { kid: cheque?.p.name }), "academy", true);
  const leavers = market ? everyLeaver().length : 0;
  add(leavers, t("Decide the future of young academy players ({n}).", { n: leavers }), "academy", true);
  const waiting = waitingPlayers(career, team).length;
  add(waiting, t("Reply to your players ({n}).", { n: waiting }), "inbox", true);
  const press = (career.inbox ?? []).some((m) => m.question && !m.answer);
  add(press, t("The press is waiting for your answer."), "inbox");
  add(preContractAlertCount(), t("Extend your players in their last season before they sign elsewhere."), "market");
  add(isOrg(team) && !career.office?.sponsor && career.office?.sponsorOffers?.length, t("Choose your main sponsor."), "office");
  add(proProgress()?.ready, t("Your team can become an org."), "office");
  const tired = team.playerIds.filter((id) => fatigueOf(state.players[id] ?? {}) > TEAM_LIFE.fatigue.from).length;
  add(tired && !bossOf("training"), t("Rest your tired players ({n}).", { n: tired }), "roster");
  add(watchAlertCount(), t("News about players you follow."), "market");
  add(!press && !waiting && unreadCount(career), t("Read your messages ({n}).", { n: unreadCount(career) }), "inbox");
  add(mustFinishMarket() && !offers && !renewals && !market?.candidates.length, t("Recruit if you want, then finish your transfer window."), "market");
  if (!list.length) list.push({ text: t("Everything is ready: play on."), tab: null, urgent: false });
  return list;
}

/** Étapes de la première saison : faites ou non selon l'état de la carrière. */
const STEPS = [
  { text: "Pick your captain and set the training of your players.", tab: "roster", done: (c) => Boolean(c.teamLife?.captainId) },
  { text: "Sign a main sponsor in the office.", tab: "office", done: (c) => Boolean(c.office?.sponsor), org: true },
  { text: "Look for a player or a coach, then finish your transfer window.", tab: "market", done: (c) => c.market?.phase === 3 || Boolean(c.currentRun) },
  { text: "Choose a play style before your first match, and watch it live.", tab: null, done: (c) => Boolean(c.coachJobs?.tactics) || Boolean(c.tactics && c.tactics.style !== "balanced") || Boolean(c.currentRun?.run.stepIndex > 1) },
  { text: "Follow the race for the Major in the Qualification tab.", tab: "qualification", done: (c) => Boolean(c.currentRun?.run.splits[0].major) },
];

export function tutorialHTML(team) {
  const { career } = state;
  if (career.season > 1 || career.tutorialClosed) return "";
  const steps = STEPS.filter((s) => !s.org || isOrg(team));
  const rows = steps.map((s) => {
    const done = s.done(career);
    return `<li class="${done ? "is-done" : ""}"><span aria-hidden="true">${done ? "✓" : "○"}</span><span>${t(s.text)}</span>${!done && s.tab ? `<button type="button" class="btn btn--quiet" data-goto-tab="${s.tab}">${t("Show me")}</button>` : ""}</li>`;
  }).join("");
  return `<section class="panel tutorial"><h2>${t("Your first season")}</h2><ol class="todo-list">${rows}</ol><button type="button" class="btn btn--quiet" data-close-tutorial>${t("Hide this guide")}</button></section>`;
}
