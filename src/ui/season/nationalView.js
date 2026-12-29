// Sélectionneur national : l'affiche de l'offre, la liste en grandes cartes puis la Coupe tour par tour
// (domain/competition/national.js). Une seule fenêtre plein écran, qui montre l'étape où en est la campagne.
import { esc, rangeText, topText } from "../../shared/format.js";
import { getLang, t, tr } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { campaignOf, nationPool, nationalOffer, nationsAvailable, squadSize } from "../../domain/competition/national.js";
import { placeRange } from "../../domain/competition/placeRange.js";
import { managerReputation } from "../../domain/clubs/reputation.js";
import { ovrOf } from "../../domain/players/players.js";
import { seasonYear } from "../../domain/history/honours.js";
import { liveRun } from "../../app/liveSeason.js";
import { faceHTML } from "../components/face.js";
import { nationName } from "../components/flag.js";

const PER_PAGE = 12;
// Maillots de sélection (maillot, bandes) ; les autres pays jouent en bleu.
const KITS = { fr: "#1f4fd6 #ffffff", "gb-eng": "#f2f2f2 #c8102e", us: "#14295c #c8102e", br: "#f4d13d #12803a", de: "#f2f2f2 #111111", es: "#c8102e #f4d13d", au: "#f4c12d #12603a", ca: "#c8102e #ffffff", sa: "#12803a #ffffff", za: "#12603a #f4c12d", be: "#c8102e #111111", nl: "#f2720c #ffffff", jp: "#1d2f6f #ffffff", ar: "#7cc4ee #ffffff" };
const OBJECTIVES = { 2: "Reach the final", 4: "Reach the semi-finals", 8: "Win at least one match" };
const ROUNDS = { 8: "Round of 16", 4: "Quarter-finals", 2: "Semi-finals", 1: "Final" };

// En français, le titre de l'affiche prend l'article du pays ; les autres langues et pays s'en passent.
const FRENCH = { fr: "La France", be: "La Belgique", ch: "La Suisse", ca: "Le Canada", br: "Le Brésil", us: "Les États-Unis", de: "L'Allemagne", es: "L'Espagne", it: "L'Italie", nl: "Les Pays-Bas", au: "L'Australie", za: "L'Afrique du Sud", sa: "L'Arabie saoudite", jp: "Le Japon", ar: "L'Argentine", cl: "Le Chili", "gb-eng": "L'Angleterre", ma: "Le Maroc", pt: "Le Portugal", dk: "Le Danemark", se: "La Suède", fi: "La Finlande" };
const callTitle = (code) => (getLang() === "fr" && FRENCH[code] ? `${FRENCH[code]} ${code === "us" || code === "nl" ? "t'appellent" : "t'appelle"}` : t("{country} is calling you", { country: nationName(code) }));

let dialog = null, act = null, picks = [], page = 0, notice = "";

// Titre de la liste : « Ta liste pour la France ».
const squadTitle = (code) => (getLang() === "fr" && FRENCH[code] ? `Ta liste pour ${FRENCH[code].replace(/^(La|Le|Les) /, (a) => a.toLowerCase()).replace(/^L'/, "l'")}` : t("Your squad for {country}", { country: nationName(code) }));

const flag = (code, cls = "flag") => `<img class="${cls}" src="assets/flags/${esc(code)}.svg" alt="" onerror="this.remove()">`;
const face = (p, nation) => faceHTML(p, "xl", { kit: KITS[nation] ?? KITS.fr });
const ovr = (p) => Math.round(ovrOf(p));
const event = () => state.career?.offCircuit?.events.find((e) => e.id === "nations");

/** Étape à montrer, ou null : "nation", "offer", "squad", "cup", "done". */
export function nationalStep() {
  const { career } = state, cup = event();
  if (!career || !cup || liveRun()) return null;
  const run = campaignOf(career);
  if (run?.status === "accepted") return cup.done ? "done" : cup.alive ? "cup" : "squad";
  if (run || cup.done || cup.alive) return null;
  if (!career.nation) return managerReputation().total >= 10 ? "nation" : null;
  return nationalOffer(career, { players: state.players }, managerReputation().total) ? "offer" : null;
}

/** Libellé du bouton qui rouvre la fenêtre. */
export function nationalLabel() {
  const step = nationalStep();
  if (!step) return "";
  const nation = campaignOf(state.career)?.nation ?? state.career.nation;
  if (step === "nation") return t("A national team job?");
  if (step === "offer") return t("{country} wants you as coach", { country: nationName(nation) });
  return t({ squad: "Pick your squad", cup: "Continue the Nations Cup", done: "Your Nations Cup" }[step]);
}

const nationHTML = () => `<div class="nat-ask"><h1>${t("Which country are you from?")}</h1><p>${t("A national federation may offer you its team for the Nations Cup.")}</p>
  <select data-nat-code aria-label="${t("Your nationality")}">${nationsAvailable({ players: state.players }).map((c) => [c, nationName(c)]).sort((a, b) => a[1].localeCompare(b[1])).map(([c, n]) => `<option value="${esc(c)}"${c === "fr" ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>
  <div class="actions"><button type="button" class="btn btn--primary" data-nat="nation">${t("Confirm")}</button><button type="button" class="btn btn--quiet" data-nat="close">${t("Later")}</button></div></div>`;

function offerHTML() {
  const offer = nationalOffer(state.career, { players: state.players }, managerReputation().total);
  const best = nationPool({ players: state.players }, offer.nation).slice(0, 3);
  const trio = [best[1], best[0], best[2]].filter(Boolean);
  const fact = (label, value) => `<li><span>${label}</span><b>${value}</b></li>`;
  return `<div class="nat-offer"><div class="nat-text">${flag(offer.nation, "nat-bigflag")}<h1>${esc(callTitle(offer.nation))}</h1>
    <ul class="nat-facts">${fact(t("Competition"), t("Nations Cup {year}, 16 countries", { year: seasonYear(state.career.season) }))}
      ${fact(t("Federation goal"), t(OBJECTIVES[offer.objective]))}
      ${fact(t("Contract"), t(offer.renewed ? "Renewed after your last Cup" : "One edition, renewed if you reach the goal"))}
      ${fact(t("Your job at {team}", { team: esc(teamById(state.career.userTeamId).name) }), t("Kept"))}</ul>
    <div class="actions"><button type="button" class="btn btn--primary" data-nat="accept" autofocus>${t("Accept the job")}</button><button type="button" class="btn btn--quiet" data-nat="refuse">${t("Refuse")}</button><button type="button" class="btn btn--quiet" data-nat="close">${t("Later")}</button></div></div>
    <div class="nat-trio">${trio.map((p) => `<figure>${face(p, offer.nation)}<figcaption>${esc(p.name)} <b>${ovr(p)}</b></figcaption></figure>`).join("")}</div></div>`;
}

function squadHTML() {
  const run = campaignOf(state.career), world = { players: state.players };
  const pool = nationPool(world, run.nation), size = squadSize(world, run.nation);
  picks = picks.filter((id) => pool.some((p) => p.id === id));
  const pages = Math.ceil(pool.length / PER_PAGE);
  page = Math.min(page, pages - 1);
  const cards = pool.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((p) => {
    const at = picks.indexOf(p.id);
    return `<button type="button" class="nat-card${at >= 0 ? " is-on" : picks.length === size ? " is-full" : ""}" data-nat="pick" data-id="${esc(p.id)}" aria-pressed="${at >= 0}">${at >= 0 ? `<em>${t(at < 3 ? "Starter" : "Substitute")}</em>` : ""}${face(p, run.nation)}<span><b>${esc(p.name)}</b><strong>${ovr(p)}</strong></span><small>${t("{age} y.o.", { age: p.age })}${p.teamId === state.career.userTeamId ? ` · ${t("your club")}` : ""}</small></button>`;
  }).join("");
  const pager = pages > 1 ? `<button type="button" class="btn btn--quiet" data-nat="page" data-id="-1"${page ? "" : " disabled"}>${t("Previous")}</button><span>${page + 1} / ${pages}</span><button type="button" class="btn btn--quiet" data-nat="page" data-id="1"${page < pages - 1 ? "" : " disabled"}>${t("Next")}</button>` : "";
  return `<header class="nat-head">${flag(run.nation)}<h1>${esc(squadTitle(run.nation))}</h1>
    <p>${t("{n} of {size} chosen", { n: picks.length, size })}</p>${pager}<button type="button" class="btn btn--quiet" data-nat="close">${t("Later")}</button><button type="button" class="btn btn--primary" data-nat="start"${picks.length === size ? "" : " disabled"}>${t("Confirm the squad")}</button></header>
    <div class="nat-grid">${cards}</div>`;
}

const side = (cup, i, score, won) => {
  const e = cup.entries[i];
  return `<span class="${won ? "is-won" : ""}${e.coached ? " is-mine" : ""}">${flag(e.key)}<span>${esc(nationName(e.key))}</span><b>${score ?? ""}</b></span>`;
};

/** Matchs du tour à venir : 1 contre dernier, comme playRound. */
function nextMatches(alive) {
  const list = alive.length % 2 ? alive.slice(1) : alive;
  return Array.from({ length: list.length / 2 }, (_, i) => [list[i], list[list.length - 1 - i]]);
}

function cupHTML(done) {
  const cup = event(), run = campaignOf(state.career);
  const last = cup.matches.at(-1)?.round ?? 0;
  const played = cup.matches.filter((m) => m.round === last);
  const mine = cup.entries.findIndex((e) => e.coached);
  const still = !done && cup.alive.includes(mine);
  const column = (title, rows) => `<section><h2>${title}</h2><ul class="nat-matches">${rows}</ul></section>`;
  const results = last ? column(t("Results: {round}", { round: t(ROUNDS[played.length]) }), played.map((m) => `<li>${side(cup, m.a, m.sa, m.sa > m.sb)}${side(cup, m.b, m.sb, m.sb > m.sa)}</li>`).join("")) : "";
  const next = done ? "" : column(t(ROUNDS[nextMatches(cup.alive).length]), nextMatches(cup.alive).map(([a, b]) => `<li>${side(cup, a)}${side(cup, b)}</li>`).join(""));
  const squad = run.picks.map((id, i) => {
    const p = state.players[id];
    const swap = still && run.picks.length > 3 && i < 3 ? `<button type="button" class="btn btn--quiet" data-nat="swap" data-id="${esc(id)}">${t("Take off")}</button>` : "";
    return p ? `<li>${face(p, run.nation)}<span><b>${esc(p.name)}</b><small>${t(i < 3 ? "Starter" : "Substitute")}</small></span><strong>${ovr(p)}</strong>${swap}</li>` : "";
  }).join("");
  const verdict = done ? `<p class="nat-verdict">${t("You finished {place}.", { place: topText(placeRange("cup", run.place)) })} ${t(run.place <= run.objective ? "Goal reached: the federation keeps you." : "Goal missed.")}</p>` : still ? "" : `<p class="nat-verdict">${t("Your team is out. Watch the rest of the Cup.")}</p>`;
  const ranking = done ? column(t("Final ranking"), cup.ranking.slice(0, 8).map((i, k) => `<li class="nat-rank"><em>${rangeText(placeRange("cup", k + 1))}</em>${side(cup, i)}</li>`).join("")) : "";
  return `<header class="nat-head">${flag(run.nation)}<h1>${t("Nations Cup {year}", { year: seasonYear(state.career.season) })}</h1><p>${t("Federation goal")} : <b>${t(OBJECTIVES[run.objective])}</b></p>
    <button type="button" class="btn btn--quiet" data-nat="close">${t(done ? "Close" : "Later")}</button>${done ? "" : `<button type="button" class="btn btn--primary" data-nat="round" autofocus>${t("Play the round")}</button>`}</header>
    ${verdict}<div class="nat-cup">${results}${next || ranking}<aside><h2>${t("Your national team")}</h2><ul class="nat-squad">${squad}</ul></aside></div>`;
}

function draw() {
  // Redessiner efface le bouton qui avait le focus : on le retrouve ensuite (clavier).
  const had = dialog.contains(document.activeElement) && document.activeElement.dataset.nat ? { ...document.activeElement.dataset } : null;
  const step = nationalStep();
  if (!step) return dialog.close();
  const body = step === "nation" ? nationHTML() : step === "offer" ? offerHTML() : step === "squad" ? squadHTML() : cupHTML(step === "done");
  dialog.innerHTML = `${notice ? `<p class="nat-notice" role="alert">${esc(tr(notice))}</p>` : ""}${body}`;
  if (had) dialog.querySelector(`[data-nat="${had.nat}"]${had.id ? `[data-id="${CSS.escape(had.id)}"]` : ""}:not(:disabled)`)?.focus();
}

export function openNational() {
  if (!nationalStep()) return;
  dialog.open || dialog.showModal();
  draw();
}

/** S'ouvre toute seule une fois par intersaison, quand la fédération appelle. */
export function showNational() {
  const step = nationalStep();
  if ((step !== "offer" && step !== "nation") || state.career.nationalSeen === state.career.season || document.querySelector("dialog[open]")) return;
  state.career.nationalSeen = state.career.season;
  openNational();
}

/** onAction(kind, value) : fait l'action, sauvegarde, redessine le jeu ; renvoie un message ou null. */
export function initNational(onAction) {
  act = onAction;
  dialog = document.body.appendChild(document.createElement("dialog"));
  dialog.className = "nat-dialog";
  document.addEventListener("click", (e) => e.target.closest("[data-national]") && openNational());
  dialog.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-nat]");
    if (!btn) return;
    const { nat, id } = btn.dataset;
    if (nat === "close") return dialog.close();
    notice = "";
    if (nat === "pick") {
      const size = squadSize({ players: state.players }, campaignOf(state.career).nation);
      picks = picks.includes(id) ? picks.filter((x) => x !== id) : picks.length < size ? [...picks, id] : picks;
    } else if (nat === "page") page += Number(id);
    else {
      const value = nat === "nation" ? dialog.querySelector("[data-nat-code]").value : nat === "start" ? picks : id;
      notice = act(nat, value) ?? "";
      if (nat === "refuse") return dialog.close();
    }
    draw();
  });
}
