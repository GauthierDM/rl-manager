// Vie de l'équipe, sous l'onglet Effectif : forme, moral, fatigue, entraînement, discussions, capitaine, entente et promesses.
// Règles : domain/clubs/teamLife.js ; actions branchées par main.js.
import { $ } from "../../shared/dom.js";
import { esc } from "../../shared/format.js";
import { t, tr, getLang } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { lineupIds } from "../../domain/clubs/lineup.js";
import { TEAM_LIFE, TRAINING_STATS } from "../../domain/rules/teamLifeRules.js";
import { teamLifeOf, fatigueOf, fatigueMalus, trainingOf, chemistryBonus, captainBonus, pairsOf, sharedLanguages } from "../../domain/clubs/teamLife.js";
import { moraleOf } from "../../domain/players/morale.js";
import { playerNameHTML } from "../components/flag.js";
import { coachChargeHTML } from "./coachCharge.js";
import { bossOf } from "../../app/liveSeason.js";
import { optionHTML, playerOption } from "../components/dropdown.js";

const LOAD_LABEL = { rest: "Rest", normal: "Normal", hard: "Intense" };
export const TRAINING_LABEL = { mechanics: "Mechanics", gameSpeed: "Game speed", attack: "Attack", defense: "Defense", goalkeeping: "Goalkeeping", mental: "Mental", pressure: "Pressure" };
const TALKS = { reassure: "Reassure him", praise: "Praise him", scold: "Tell him off", promiseStarter: "Promise him a starting place", promiseMajor: "Promise him the next Major" };
const signed = (v) => `${v < -0.04 ? "−" : v > 0.04 ? "+" : ""}${Math.abs(v).toFixed(1)}`;
let notice = "";
let act = null;
let redraw = () => {};

/** Forme du moment : les dernières notes d'événement, la plus récente à droite. */
export function formHTML(p) {
  const notes = p.recent ?? [];
  if (!notes.length) return `<span class="dim">-</span>`;
  const label = t("Last events: {list}", { list: notes.map((n) => n.toFixed(1)).join(", ") });
  return `<span class="form-strip" role="img" aria-label="${esc(label)}" title="${esc(label)}">${notes.map((n) => `<i class="${n >= 7 ? "is-good" : n < 5.5 ? "is-bad" : ""}">${n.toFixed(1)}</i>`).join("")}</span>`;
}

const gauge = (value, bad) => `<span class="life-gauge${bad ? " is-bad" : ""}"><i style="width:${Math.round(value)}%"></i></span><span class="num">${Math.round(value)}</span>`;
/** Nom d'une langue dans la langue du jeu. */
export const languageName = (code) => {
  try {
    return new Intl.DisplayNames([getLang()], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
};

/** Forme, moral, fatigue, entraînement et discussion d'un joueur, dans sa carte (rosterView.js). */
export function playerLifeHTML(p) {
  const { load, focus } = trainingOf(p);
  const malus = fatigueMalus(p);
  const id = esc(p.id);
  const talked = teamLifeOf(state.career).talked.includes(p.id);
  const loads = Object.keys(TEAM_LIFE.loads).map((k) => `<option value="${k}"${k === load ? " selected" : ""}>${t(LOAD_LABEL[k])}</option>`).join("");
  const stats = TRAINING_STATS.map((k) => optionHTML(k, t(TRAINING_LABEL[k]), { number: Math.round(p.stats[k]), selected: k === focus })).join("");
  const byCoach = bossOf("training") ? ` disabled title="${esc(t("Your coach runs the training."))}"` : "";
  const talks = Object.entries(TALKS).map(([k, label]) => `<option value="${k}">${t(label)}</option>`).join("");
  return {
    state: `<dl class="card-life"><div><dt>${t("Form")}</dt><dd>${formHTML(p)}</dd></div>
      <div><dt>${t("Morale")}</dt><dd>${gauge(moraleOf(p), moraleOf(p) < 35)}</dd></div>
      <div><dt>${t("Fatigue")}</dt><dd>${gauge(fatigueOf(p), malus > 0)}${malus ? `<small class="life-malus">${t("{value} rating", { value: `−${malus.toFixed(1)}` })}</small>` : ""}</dd></div></dl>`,
    controls: `<label><span>${t("Training")}</span><select data-life="load" data-id="${id}"${byCoach} aria-label="${t("Training load of {name}", { name: esc(p.name) })}">${loads}</select></label>
      <label><span>${t("Stat to work on")}</span><select data-life="focus" data-id="${id}"${byCoach} aria-label="${t("Stat worked on by {name}", { name: esc(p.name) })}"><option value="">${t("No focus")}</option>${stats}</select></label>
      <label class="is-wide"><span>${t("Talk")}</span>${talked ? `<select disabled><option>${t("Already talked")}</option></select>` : `<select data-life="talk" data-id="${id}" aria-label="${t("Talk to {name}", { name: esc(p.name) })}"><option value="">${t("Talk to him…")}</option>${talks}</select>`}</label>`,
  };
}

/** Bandeau sous les cartes, sur ordinateur : capitaine, entente et note d'équipe. */
export function teamStripHTML(team, players, rating) {
  const life = teamLifeOf(state.career);
  const trio = lineupIds(team, state.players).map((id) => state.players[id]).filter(Boolean);
  return `<label><span>${t("Captain")}</span>${captainSelect(life, players)}</label>
    <dl class="facts"><div><dt>${t("Trio chemistry")}</dt><dd>${signed(chemistryBonus(life, trio))}</dd></div><div><dt>${t("Team rating")}</dt><dd>${rating}</dd></div></dl>`;
}
const captainSelect = (life, players) => `<select data-life="captain" aria-label="${t("Captain")}"><option value="">${t("No captain")}</option>${players.map((p) => playerOption(p, { detail: t("Mental"), number: Math.round(p.stats.mental), selected: p.id === life.captainId })).join("")}</select>`;

function teamHTML(team, players) {
  const life = teamLifeOf(state.career);
  const trio = lineupIds(team, state.players).map((id) => state.players[id]).filter(Boolean);
  const captain = players.find((p) => p.id === life.captainId);
  const pairs = pairsOf(trio).map(({ a, b, value }) => `<li><span>${esc(a.name)} + ${esc(b.name)}</span> <b class="${value < -0.3 ? "is-neg" : ""}">${t(value > 0.45 ? "Friends" : value > 0 ? "Get along" : value > -0.3 ? "Neutral" : "Rivals")}</b></li>`).join("");
  const languages = sharedLanguages(trio);
  const promises = life.promises.map((x) => `<li>${esc(state.players[x.playerId]?.name ?? "")} : ${x.kind === "starter" ? t("starting place, {n} events left", { n: x.left }) : t("reach the next Major")}</li>`).join("");
  return `<div class="life-cards">
      ${coachChargeHTML()}
      <section><h4>${t("Captain")}</h4>${captainSelect(life, players)}
        <p class="hint">${captain ? t("{value} team rating, twice that in Majors, LCQ and Worlds.", { value: signed(captainBonus(captain, 0)) }) : t("A player with a strong mental carries the others, above all under pressure.")}</p></section>
      <section><h4>${t("Trio chemistry")}</h4><p><b class="life-big">${signed(chemistryBonus(life, trio))}</b> ${t("team rating")}</p><ul class="life-list">${pairs}</ul>
        <p class="hint">${languages.length ? t("Common language: {list}.", { list: languages.map(languageName).join(", ") }) : t("No common native language.")} ${t("It grows with every event played together, and drops when a player changes.")}</p></section>
      <section><h4>${t("Promises")}</h4>${promises ? `<ul class="life-list">${promises}</ul>` : `<p class="hint">${t("No promise in progress. A broken promise hurts the whole dressing room.")}</p>`}</section>
    </div>`;
}

export function renderTeamLife() {
  const el = $("team-life");
  const team = teamById(state.career.userTeamId);
  const players = team.playerIds.map((id) => state.players[id]).filter(Boolean);
  el.innerHTML = `<h3>${t("Team life")}</h3>
    <p class="hint">${t("Training happens after each event. Intense work makes a stat grow faster but tires the player: above {n} fatigue he plays worse, and close to 100 he risks a burn-out.", { n: TEAM_LIFE.fatigue.from })}</p>
    ${notice ? `<p class="summary-why" role="status">${esc(notice)}</p>` : ""}
    ${teamHTML(team, players)}`;
}

/** Ce qui s'est passé dans l'équipe pendant l'événement (écran de fin d'étape). */
export function lifeReportHTML(report) {
  if (!report) return "";
  const name = (id) => playerNameHTML(state.players[id] ?? { id, name: id });
  const lines = [
    ...report.gains.map((g) => t("{player} improves in training: {stat} +1.", { player: name(g.playerId), stat: t(TRAINING_LABEL[g.stat]) })),
    ...report.burnouts.map((id) => t("{player} is burnt out and needs rest: out for {n} events.", { player: name(id), n: TEAM_LIFE.fatigue.burnoutEvents })),
    ...report.promises.map((x) => t(x.kept ? "Promise kept to {player}: his morale rises." : "Promise broken to {player}: the dressing room is angry.", { player: name(x.playerId) })),
  ];
  return lines.length ? `<section class="flow-results"><h3>${t("Your team this week")}</h3><ul class="life-list">${lines.map((l) => `<li><span>${l}</span></li>`).join("")}</ul></section>` : "";
}

/** onChange(kind, id, value) : applique le réglage, sauvegarde, renvoie { error } ou { result }. onRedraw : cartes et vie de l'équipe. */
export function initTeamLife(onChange, onRedraw) {
  act = onChange;
  redraw = onRedraw;
  const root = /** @type {HTMLElement} */ (document.querySelector('[data-tab-panel="roster"]'));
  root.addEventListener("change", (e) => {
    const el = e.target.closest("[data-life]");
    if (!el || (el.dataset.life === "talk" && !el.value)) return;
    const res = act(el.dataset.life, el.dataset.id ?? null, el.value);
    const name = state.players[el.dataset.id]?.name ?? "";
    notice = res?.error ? tr(res.error) : res?.result ? `${name} : ${t(res.result, { n: TEAM_LIFE.promises.starterEvents })} (${t("morale")} ${res.delta >= 0 ? "+" : "−"}${Math.abs(res.delta)})` : "";
    const focus = `[data-life="${el.dataset.life}"]${el.dataset.id ? `[data-id="${CSS.escape(el.dataset.id)}"]` : ""}`;
    redraw();
    root.querySelector(focus)?.focus();
  });
}
