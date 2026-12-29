// Récapitulatif du bracket de l'événement en cours, dans une fenêtre (dialog) :
// phase suisse, groupes, play-in et playoffs, onglet par onglet.
// N'affiche que les matchs déjà joués (pas de spoiler sur les matchs à venir).
import { placedNameHTML } from "./eventPlace.js";
import { teamById } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { groupStandings } from "../../domain/competition/tournament/engine.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { bracketHTML } from "./bracket.js";
import { ewcTrophySvg } from "../components/ewcTrophy.js";
import { ewcPanelHTML } from "./ewcView.js";
import { cupPresentedHTML, cupSwissPanelHTML, cupSwissTableHTML, cupTitleHTML } from "./cupView.js";
import { isQualifierLine, qualifierBracketHTML, miniMatchHTML } from "./qualifierView.js";

/** Étapes affichées selon le type d'événement, dans l'ordre où elles se jouent. */
const STAGES_BY_KIND = {
  open: ["qualifier", "swiss", "groups", "playoffs"], // qualifs ouvertes (double élimination, Suisse), puis l'Open
  kickoff: ["playoffs"],
  major: ["tiebreak", "groups", "playoffs"],
  ewc: ["ewcLcq", "groups", "playoffs"],
  lcq: ["tiebreak", "qualifier", "swiss", "groups", "playoffs"],
  challengers: ["swiss", "playoffs"],
  worlds: ["playIn", "groups", "playoffs"],
  promotion: ["promotion"],
};
const STAGE_TITLES = { tiebreak: "Tie-break", qualifier: "Qualifiers", swiss: "Swiss stage", groups: "Groups", ewcLcq: "LCQ", playIn: "Play-in", playoffs: "Playoffs", promotion: "Licences at stake" };
/** Victoires (ou défaites) qui terminent la phase suisse. */
const SWISS_TARGET = 3;

/** Étape d'un match d'après son identifiant (voir tournament/). */
export function stageOf(line) {
  const id = line.id ?? "";
  if (/^tb\d$/.test(id)) return "tiebreak"; // barrage avant un Major ou le LCQ (season/tiebreak.js)
  if (/^rel\d$/.test(id)) return "promotion"; // barrage de la ligue des partenaires
  if (isQualifierLine(line)) return "qualifier";
  if (/-swiss-r\d+-/.test(id) || /^Round \d+$/.test(line.label)) return "swiss";
  if (/^[A-D]-\d+$/.test(id) || line.label.startsWith("Group ")) return "groups";
  if (/^p(u|us|l|ls)\d$/.test(id)) return "playIn";
  if (/^e([qs]\d|f)$/.test(id)) return "ewcLcq"; // LCQ de l'Esports World Cup (formats/ewc.js)
  return "playoffs";
}

let dialog = null;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "bracket-dialog";
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) dialog.close();
    const tab = e.target.closest("[data-stage]");
    if (tab) selectStage(tab.dataset.stage);
  });
  document.body.append(dialog);
  return dialog;
}

function selectStage(stage) {
  dialog.querySelectorAll("[data-stage]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.stage === stage)));
  dialog.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== stage));
}

/**
 * Ouvre le récapitulatif.
 * @param {{ kind: string, eventName: string }} view étape affichée (season/liveSeason.js)
 * @param {object[]} lines matchs à montrer (déjà joués)
 * @param {string} uid équipe de l'utilisateur
 * @param {() => void} [onClose]
 * @param {object[]} [upcoming] affiches du tour à venir, montrées sans score dans les playoffs
 */
export function openBracket(view, lines, uid, onClose, upcoming = []) {
  const d = ensureDialog();
  const { stages, byStage, current: played } = splitStages(view.kind, lines);
  const current = upcoming.length ? stageOf(upcoming[0]) : played;
  const next = (s) => upcoming.filter((l) => stageOf(l) === s).map((l) => ({ ...l, pending: true }));

  const tabs = stages
    .map((s) => `<button type="button" role="tab" data-stage="${s}" aria-selected="${s === current}">${t(STAGE_TITLES[s])}<small>${t("{n} played", { n: byStage[s].length })}</small></button>`)
    .join("");
  const panels = stages
    .map((s) => `<section data-panel="${s}"${s === current ? "" : " hidden"}>${stageHTML(s, byStage[s], view, uid, next(s))}</section>`)
    .join("");
  const cup = view.kind === "challengers";
  d.innerHTML = `<div class="bd-bar"><h2 tabindex="-1" autofocus>${cup ? cupTitleHTML() : view.kind === "ewc" ? `${ewcTrophySvg(2.9)}<span>${placedNameHTML(view.eventName)}</span>` : placedNameHTML(view.eventName ?? "")}</h2>
      <div class="bd-tabs" role="tablist">${tabs}</div>${cup ? cupPresentedHTML() : ""}
      <button type="button" class="btn btn--quiet" data-close>${t("Close")}</button></div>
    <div class="bd-body">${panels}</div>`;
  d.classList.toggle("show-regions", ["kickoff", "major", "ewc", "challengers", "worlds"].includes(view.kind)); // région à côté des noms
  d.onclose = () => onClose?.();
  d.showModal();
}

/** Répartit les matchs par étape ; l'étape courante est la dernière commencée. */
function splitStages(kind, lines) {
  const stages = (STAGES_BY_KIND[kind] ?? ["playoffs"]).filter((s) => s !== "tiebreak" || lines.some((l) => stageOf(l) === s));
  const byStage = Object.fromEntries(stages.map((s) => [s, []]));
  for (const l of lines) (byStage[stageOf(l)] ??= []).push(l);
  const current = [...stages].reverse().find((s) => byStage[s].length) ?? stages[0];
  return { stages, byStage, current };
}

/**
 * Panneau latéral compact : l'étape en cours de l'événement, équipe de l'utilisateur surlignée.
 * @param {object[]} lines matchs déjà joués
 * @param {object[]} upcoming matchs du même tour que le prochain match de l'utilisateur (affichés sans score)
 */
export function bracketPanelHTML(view, lines, upcoming, uid) {
  const { byStage, current: played } = splitStages(view.kind, lines);
  // Si le prochain match ouvre une nouvelle étape (ex. playoffs après la phase suisse), c'est elle qu'on montre.
  const current = upcoming.length ? stageOf(upcoming[0]) : played;
  const done = byStage[current] ?? [];
  if (current === "swiss" && view.kind === "challengers") return cupSwissPanelHTML(done, upcoming, uid);
  let body;
  if (current === "tiebreak") body = `${tiebreakHTML(done, uid)}${upcomingHTML(upcoming, uid)}`;
  else if (current === "promotion") body = `${promotionHTML(done, uid)}${upcomingHTML(upcoming, uid)}`;
  else if (current === "qualifier") body = `${qualifierBracketHTML(done, uid, { mineOnly: true })}${upcomingHTML(upcoming, uid)}`;
  else if (current === "swiss") body = swissPanelHTML(done, upcoming, uid);
  else if (current === "groups") body = groupsPanelHTML(done, upcoming, uid, formatOf(view), view.kind !== "ewc"); // Esports World Cup : l'enjeu du match prend la place
  else body = treePanelHTML(["playIn", "ewcLcq"].includes(current) ? current : formatOf(view), done, upcoming, uid);
  if (view.kind === "ewc") return ewcPanelHTML({ stage: current, title: t(STAGE_TITLES[current]), body, next: upcoming[0]?.id ?? null, uid });
  const kicker = upcoming.length ? t("Live bracket") : "Bracket";
  return `<aside class="flow-bracket">
      <div class="fb-head"><div><p class="flow-kicker">${kicker}</p><h3>${t(STAGE_TITLES[current])}</h3></div>
        <button class="btn btn--quiet" data-act="bracket">${t("Full bracket")}</button></div>
      ${body}
    </aside>`;
}

/** Groupes d'un tournoi arrivé aux playoffs, pour l'onglet à côté du bracket ; vide avant. */
export function pastGroupsHTML(view, lines, upcoming, uid) {
  const { byStage } = splitStages(view.kind, lines);
  return upcoming.length && stageOf(upcoming[0]) === "playoffs" && byStage.groups?.length ? `<aside class="flow-bracket">${groupsPanelHTML(byStage.groups, [], uid, formatOf(view))}</aside>` : "";
}

/** Barrage : les matchs dans l'ordre, sans arbre (il change avec le nombre d'équipes et de places). */
const tiebreakHTML = (lines, uid) =>
  `<p class="hint">${t("Tied on points: these teams play for the last places.")}</p><div class="fb-matches">${lines.map((l) => miniMatchHTML(l, uid)).join("")}</div>`;

/** Barrages de la ligue : le premier club de chaque match défend sa licence. */
const promotionHTML = (lines, uid) =>
  `<p class="hint">${t("One licence at stake in each match.")}</p><div class="fb-matches">${lines.map((l) => miniMatchHTML(l, uid)).join("")}</div>`;

/** Bilans victoires/défaites ; les équipes des matchs à venir apparaissent même à 0-0. */
function records(lines, upcoming = []) {
  const rec = {};
  const get = (id) => (rec[id] ??= { id, w: 0, l: 0, gd: 0 });
  for (const l of upcoming) get(l.a), get(l.b);
  for (const l of lines) {
    get(l.winnerId).w++;
    get(l.winnerId === l.a ? l.b : l.a).l++;
    get(l.a).gd += l.scoreA - l.scoreB;
    get(l.b).gd += l.scoreB - l.scoreA;
  }
  return Object.values(rec).sort((a, b) => b.w - a.w || a.l - b.l || b.gd - a.gd);
}

const upcomingHTML = (upcoming, uid) =>
  upcoming.length ? `<div class="bk-title">${t("Up next")}</div><div class="fb-matches">${upcoming.map((l) => miniMatchHTML(l, uid, false)).join("")}</div>` : "";

function swissPanelHTML(lines, upcoming, uid) {
  const rows = records(lines, upcoming)
    .map((r) => teamRowHTML(r.id, uid, `${r.w}-${r.l}`, r.w >= SWISS_TARGET ? "is-up" : r.l >= SWISS_TARGET ? "is-out" : ""))
    .join("");
  return `<div class="bd-standings"><div class="bk-title">${t("Standings")}</div><ol>${rows}</ol></div>${upcomingHTML(upcoming, uid)}`;
}

/** Format affiché : le Major 2 a le même tableau à 12 que les Worlds, le LCQ celui d'un Open (règlement 2026). */
function formatOf(view) {
  if (view.kind === "major" && view.stepId === "major2" && view.rules) return "worlds";
  return view.kind;
}
const isGsl = (/** @type {string} */ format) => ["open", "lcq", "ewc"].includes(format);
/** Équipes d'un groupe qui passent en Upper (toutes en vert en GSL), puis celles qui passent en tout. */
const groupUp = (/** @type {string} */ format) => (isGsl(format) ? 4 : 1);
const groupThrough = (/** @type {string} */ format) => (isGsl(format) ? 4 : format === "worlds" ? 3 : 2);
/** Bilans d'un groupe de 4 dans l'ordre du règlement : matchs entre équipes à égalité d'abord. */
function groupRecords(format, lines, upcoming = []) {
  const rec = records(lines, upcoming);
  if (isGsl(format)) return rec;
  const order = groupStandings(rec.map((r) => r.id), lines.map((l) => ({ teamA: l.a, teamB: l.b, scoreA: l.scoreA, scoreB: l.scoreB, winnerId: l.winnerId, done: true })));
  return order.map((o) => rec.find((r) => r.id === o.id));
}

function groupsPanelHTML(lines, upcoming, uid, kind, showNext = true) {
  const letter = (l) => (l.id?.match(/^([A-D])-/) ?? l.label.match(/^Group ([A-D])/))?.[1] ?? "?";
  const groups = {};
  for (const l of [...lines, ...upcoming]) groups[letter(l)] ??= { done: [], next: [] };
  for (const l of lines) groups[letter(l)].done.push(l);
  for (const l of upcoming) groups[letter(l)].next.push(l);
  const tables = Object.keys(groups)
    .sort()
    .map((g) => {
      const rows = groupRecords(kind, groups[g].done, groups[g].next)
        .map((r, i, all) => teamRowHTML(r.id, uid, `${r.w}-${r.l}`, i < groupUp(kind) && r.w ? "is-up" : (isGsl(kind) ? r.l >= 2 : i >= groupThrough(kind) && r.w + r.l === all.length - 1) ? "is-out" : ""))
        .join("");
      return `<div class="bd-group"><div class="bk-title">${t("Group {id}", { id: g })}</div><ol>${rows}</ol></div>`;
    })
    .join("");
  return `<div class="fb-groups">${tables}</div>${showNext ? upcomingHTML(upcoming, uid) : ""}`;
}

/** Playoffs et play-in : arbre compact ; les affiches du tour à venir y figurent sans score. */
function treePanelHTML(kind, lines, upcoming, uid) {
  const byId = Object.fromEntries([...lines.map((l) => [l.id, l]), ...upcoming.map((l) => [l.id, { ...l, pending: true }])]);
  return bracketHTML(kind, byId, uid, { size: "compact" });
}

function stageHTML(stage, lines, view, uid, next = []) {
  const kind = formatOf(view);
  if (!lines.length && !next.length) return `<p class="bd-empty">${t("Not started yet.")}</p>`;
  if (stage === "tiebreak") return tiebreakHTML(lines, uid);
  if (stage === "promotion") return promotionHTML(lines, uid);
  if (stage === "qualifier") return qualifierBracketHTML(lines, uid);
  if (stage === "swiss") return kind === "challengers" ? cupSwissTableHTML(lines, uid) : swissGroupsHTML(lines, uid);
  if (stage === "groups") return groupsHTML(lines, uid, kind);
  return bracketHTML(stage === "playIn" || stage === "ewcLcq" ? stage : kind, Object.fromEntries([...lines, ...next].map((l) => [l.id, l])), uid, { event: view.kind });
}

// Qualifs d'un Open : deux groupes suisses de 16 (ids …-A-swiss-r1-1), un bloc par groupe.
function swissGroupsHTML(lines, uid) {
  const groups = {};
  for (const l of lines) (groups[l.id?.match(/-([AB])-swiss-r/)?.[1] ?? ""] ??= []).push(l);
  const keys = Object.keys(groups).sort();
  if (keys.length < 2) return swissHTML(lines, uid);
  return keys.map((g) => `<div class="bk-title">${t("Swiss group {id}", { id: g })}</div>${swissHTML(groups[g], uid)}`).join("");
}

// ---------- Phase suisse : une colonne par round, matchs groupés par bilan ----------
export function swissHTML(lines, uid) {
  const rec = {};
  const get = (id) => (rec[id] ??= { id, w: 0, l: 0, gd: 0 });
  const rounds = {};
  for (const l of lines) (rounds[l.round] ??= []).push(l);

  const columns = Object.keys(rounds)
    .sort((x, y) => x - y)
    .map((r) => {
      // Bilan de chaque équipe avant le round, pour regrouper les matchs comme sur Liquipedia.
      const buckets = {};
      for (const l of rounds[r]) {
        const ra = get(l.a);
        (buckets[`${ra.w}-${ra.l}`] ??= []).push(l);
      }
      for (const l of rounds[r]) {
        const [w, lo] = l.winnerId === l.a ? [l.a, l.b] : [l.b, l.a];
        get(w).w++;
        get(lo).l++;
        get(l.a).gd += l.scoreA - l.scoreB;
        get(l.b).gd += l.scoreB - l.scoreA;
      }
      const groups = Object.entries(buckets)
        .sort(([a], [b]) => b.split("-")[0] - a.split("-")[0] || a.split("-")[1] - b.split("-")[1])
        .map(([key, list]) => `<div class="sw-bucket"><span class="sw-record">${key}</span>${list.map((l) => miniMatchHTML(l, uid)).join("")}</div>`)
        .join("");
      return `<div class="sw-col"><div class="bk-title">${t("Round {n}", { n: r })}</div>${groups}</div>`;
    })
    .join("");

  const rows = Object.values(rec)
    .sort((a, b) => b.w - a.w || a.l - b.l || b.gd - a.gd)
    .map((r) => {
      const status = r.w >= SWISS_TARGET ? "is-up" : r.l >= SWISS_TARGET ? "is-out" : "";
      return teamRowHTML(r.id, uid, `${r.w}-${r.l}`, status);
    })
    .join("");
  return `<div class="bd-split">
      <div class="sw-grid">${columns}</div>
      <aside class="bd-standings"><div class="bk-title">${t("Standings")}</div><ol>${rows}</ol>
        <p class="hint">${t("{n} wins: group stage. {n} losses: out.", { n: SWISS_TARGET })}</p></aside>
    </div>`;
}

// ---------- Groupes ----------
function groupsHTML(lines, uid, kind) {
  const groups = {};
  for (const l of lines) {
    const g = (l.id?.match(/^([A-D])-/) ?? l.label.match(/^Group ([A-D])/))?.[1] ?? "?";
    (groups[g] ??= []).push(l);
  }
  return `<div class="bd-groups">${Object.keys(groups)
    .sort()
    .map((g) => {
      const rows = groupRecords(kind, groups[g])
        .map((r, i) => teamRowHTML(r.id, uid, `${r.w}-${r.l}`, i < groupUp(kind) ? "is-up" : i >= groupThrough(kind) ? "is-out" : ""))
        .join("");
      return `<div class="bd-group"><div class="bk-title">${t("Group {id}", { id: g })}</div><ol>${rows}</ol>${groups[g].map((l) => miniMatchHTML(l, uid)).join("")}</div>`;
    })
    .join("")}</div>`;
}

function teamRowHTML(id, uid, record, status) {
  const t = teamById(id);
  return `<li class="${status}${id === uid ? " mine" : ""}">${logoHTML(t)}<span>${teamLinkHTML(t)}</span><b>${record}</b></li>`;
}

