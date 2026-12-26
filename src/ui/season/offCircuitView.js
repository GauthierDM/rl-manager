// Onglet Hors circuit : tournois d'intersaison (domain/competition/offCircuit.js), inscriptions et résultats.
import { $ } from "../../shared/dom.js";
import { esc, formatMoney, rangeText, topText } from "../../shared/format.js";
import { placeRange } from "../../domain/competition/placeRange.js";
import { t, tr, getLang } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { OFF_CIRCUIT, isInvited, soloRating } from "../../domain/competition/offCircuit.js";
import { isInjured } from "../../domain/players/injuries.js";
import { liveRun } from "../../app/liveSeason.js";
import { playerOption } from "../components/dropdown.js";

const EVENT_LABEL = { solo: "1v1 Masters", duo: "2v2 Masters", summer: "Summer Cup", nations: "Nations Cup" };
const EVENT_HELP = {
  solo: "Sixteen players, one on one. Pure technique.",
  duo: "Sixteen duos. Technique and trust.",
  summer: "Eight invited clubs, best of 7, the biggest prize of the summer.",
  nations: "The three best players of each country, every two seasons. Your players may be called up.",
};
let notice = "";

const nation = (code) => {
  const special = { "gb-eng": "England", "gb-sct": "Scotland", "gb-wls": "Wales" };
  if (special[code]) return t(special[code]);
  try {
    return new Intl.DisplayNames([getLang()], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
};
const flag = (code) => `<img class="flag" src="assets/flags/${esc(code)}.svg" alt="" width="20" height="15" onerror="this.remove()">`;
const names = (e) => e.playerIds.map((id) => state.players[id]?.name ?? state.career.retired?.[id]?.name ?? "").join(", ");
const entryHTML = (e, id) => (id === "nations" ? `${flag(e.key)} ${esc(nation(e.key))} <small class="dim">${esc(names(e))}</small>` : `${esc(e.name)}${e.teamId && id !== "summer" ? ` <small class="dim">${esc(teamById(e.teamId)?.name ?? "")}</small>` : ""}`);

function resultHTML(event) {
  const place = event.ranking.findIndex((i) => event.entries[i].mine) + 1;
  const rows = event.ranking.slice(0, 8).map((i, k) => `<li class="${event.entries[i].mine ? "mine" : ""}"><span>${rangeText(placeRange("cup", k + 1))}</span><span>${entryHTML(event.entries[i], event.id)}</span></li>`).join("");
  const last = event.matches.at(-1);
  const final = last ? `<p>${t("Final:")} <b>${last.sa} – ${last.sb}</b></p>` : "";
  return `${place ? `<p class="summary-why">${t("Your result: {place}.", { place: topText(placeRange("cup", place)) })}${event.prize ? ` ${t("Prize: {amount}.", { amount: formatMoney(event.prize) })}` : ""}</p>` : ""}${final}<ol class="flow-ranking cup-ranking">${rows}</ol>`;
}

function entryForm(event, team) {
  const rule = OFF_CIRCUIT[event.id];
  const players = team.playerIds.map((id) => state.players[id]).filter((p) => p && !isInjured(p)).sort((a, b) => soloRating(b) - soloRating(a));
  const options = (skip) => players.map((p, i) => playerOption(p, { number: Math.round(soloRating(p)), selected: i === skip })).join("");
  const selects = players.length >= rule.picks ? Array.from({ length: rule.picks }, (_, i) => `<select data-cup-pick aria-label="${t("Player")}">${options(i)}</select>`).join("") : "";
  const can = event.id === "summer" ? isInvited(state.career, team) : rule.picks > 0 && Boolean(selects);
  const enter = can ? `${selects}<button type="button" class="btn btn--primary" data-cup="${event.id}" data-enter>${t("Enter (+{n} fatigue)", { n: rule.fatigue })}</button>` : "";
  const why = event.id === "summer" && !can ? `<p class="hint">${t("Not invited: finish in the top 12 of the Worlds or reach 60 in popularity.")}</p>` : "";
  return `${why}<div class="actions">${enter}<button type="button" class="btn btn--quiet" data-cup="${event.id}">${t(can ? "Play without us" : "See the results")}</button></div>`;
}

export function renderOffCircuit() {
  const cups = state.career.offCircuit;
  const team = teamById(state.career.userTeamId);
  if (!cups) return ($("off-circuit").innerHTML = `<p class="hint">${t("Summer tournaments open after the Worlds.")}</p>`);
  $("off-circuit").innerHTML = `${notice ? `<p class="summary-why" role="status">${esc(tr(notice))}</p>` : ""}<p class="hint">${t("Between two seasons: money, fans and glory, but your players start the season more tired. No RLCS points.")}</p>
    <div class="office-grid">${cups.events.map((e) => `<section class="office-card"><h3>${t(EVENT_LABEL[e.id])}</h3><p class="hint">${t(EVENT_HELP[e.id])}</p>${e.done ? resultHTML(e) : liveRun() ? "" : entryForm(e, team)}</section>`).join("")}</div>`;
}

/** Tournois où l'utilisateur peut encore s'inscrire (pastille). */
export const openCups = () => (state.career?.offCircuit && !liveRun() ? state.career.offCircuit.events.filter((e) => !e.done).length : 0);

/** onPlay(id, picks) : joue, sauvegarde, redessine ; renvoie un message ou null. */
export function initOffCircuit(onPlay) {
  $("off-circuit").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cup]");
    if (!btn) return;
    const picks = !btn.hasAttribute("data-enter") ? [] : btn.dataset.cup === "summer" ? ["team"] : [...btn.closest(".office-card").querySelectorAll("[data-cup-pick]")].map((s) => s.value);
    notice = onPlay(btn.dataset.cup, picks) ?? "";
    renderOffCircuit();
  });
}
