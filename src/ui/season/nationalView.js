// Sélectionneur national : l'affiche de l'offre, la liste, les qualifications, les groupes puis le tableau
// (domain/competition/national.js). Une seule fenêtre plein écran, qui montre l'étape où en est la campagne.
import { esc, rangeText, topText } from "../../shared/format.js";
import { getLang, t, tr } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { campaignOf, closeQualification, cupSeasonOf, isQualifying, busyTeams, nationPool, nationalOffer, nationsAvailable, qualificationOf, squadSize } from "../../domain/competition/national.js";
import { continentalBusy, fifaeOf, fifaeOffer, isContinental } from "../../domain/competition/fifae.js";
import { placeRange } from "../../domain/competition/placeRange.js";
import { managerReputation } from "../../domain/clubs/reputation.js";
import { ovrOf } from "../../domain/players/players.js";
import { positionMalus, positionOf } from "../../domain/players/positions.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { seasonYear } from "../../domain/history/honours.js";
import { liveRun } from "../../app/liveSeason.js";
import { GROUP_DAYS, QUALIFIER_STEPS, arranged, decidersOf, groupTable, qualifierSides, regionOf } from "../../domain/competition/nationsCup.js";
import { ratingPill } from "../components/teamLink.js";
import { faceHTML } from "../components/face.js";
import { nationName } from "../components/flag.js";
import { elbow } from "./bracket.js";
import { nationPlayer } from "../../domain/competition/nationFillers.js";
import { cupFixture, posterHTML, qualifierFixture } from "./nationalPoster.js";

const PER_PAGE = 12;
// Maillots de sélection (maillot, bandes) ; les autres pays jouent en bleu.
const KITS = { fr: "#1f4fd6 #ffffff", "gb-eng": "#f2f2f2 #c8102e", us: "#14295c #c8102e", br: "#f4d13d #12803a", de: "#f2f2f2 #111111", es: "#c8102e #f4d13d", au: "#f4c12d #12603a", ca: "#c8102e #ffffff", sa: "#12803a #ffffff", za: "#12603a #f4c12d", be: "#c8102e #111111", nl: "#f2720c #ffffff", jp: "#1d2f6f #ffffff", ar: "#7cc4ee #ffffff" };
const OBJECTIVES = { 2: "Reach the final", 4: "Reach the semi-finals", 8: "Reach the quarter-finals", 16: "Get out of the group", 48: "Qualify for the Cup" };
const FIFAE_GOALS = { 4: "Reach the semi-finals", 8: "Reach the quarter-finals", 16: "Qualify for the World Cup" };
const REGION_NAMES = { EU: "Europe", NA: "North America", SAM: "South America", MENA: "Middle East and North Africa", AF: "Africa", APAC: "Asia-Pacific" };
const ROUNDS = { 8: "Round of 16", 4: "Quarter-finals", 2: "Semi-finals", 1: "Final" };

// En français, le titre de l'affiche prend l'article du pays ; les autres langues et pays s'en passent.
const FRENCH = { fr: "La France", be: "La Belgique", ch: "La Suisse", ca: "Le Canada", br: "Le Brésil", us: "Les États-Unis", de: "L'Allemagne", es: "L'Espagne", it: "L'Italie", nl: "Les Pays-Bas", au: "L'Australie", za: "L'Afrique du Sud", sa: "L'Arabie saoudite", jp: "Le Japon", ar: "L'Argentine", cl: "Le Chili", "gb-eng": "L'Angleterre", ma: "Le Maroc", pt: "Le Portugal", dk: "Le Danemark", se: "La Suède", fi: "La Finlande" };
const callTitle = (code) => (getLang() === "fr" && FRENCH[code] ? `${FRENCH[code]} ${code === "us" || code === "nl" ? "t'appellent" : "t'appelle"}` : t("{country} is calling you", { country: nationName(code) }));

let dialog = null, act = null, picks = [], page = 0, notice = "", slot = 0, full = false; // full : le tableau complet au lieu de l'affiche

// Titre de la liste : « Ta liste pour la France ».
const squadTitle = (code) => (getLang() === "fr" && FRENCH[code] ? `Ta liste pour ${FRENCH[code].replace(/^(La|Le|Les) /, (a) => a.toLowerCase()).replace(/^L'/, "l'")}` : t("Your squad for {country}", { country: nationName(code) }));

const flag = (code, cls = "flag") => `<img class="${cls}" src="assets/flags/${esc(code)}.svg" alt="" onerror="this.remove()">`;
const face = (p, nation, away) => faceHTML(p, "xl", { kit: KITS[nation] ?? (away ? "#f2f2f2 #33415c" : KITS.fr) });
const ovr = (p) => Math.round(ovrOf(p));
const postOf = (i) => (i < 3 ? t(POSITIONS.label[POSITIONS.list[i]]) : t("Substitute"));
const event = () => state.career?.offCircuit?.events.find((e) => e.id === "nations");

const world = () => ({ teams: state.teams, players: state.players });

/** Étape à montrer, ou null : "nation", "offer", "squad", "direct", "qualify", "groups", "cup", "done". */
function fifaeStep() {
  const { career } = state;
  const continental = isContinental(career), run = fifaeOf(career);
  if (!continental && liveRun()) return null;
  if (!run) return fifaeOffer(career, world(), managerReputation().total) ? "f-offer" : null;
  if (run.status !== "accepted") return null;
  if (continental) return run.ready || run.place ? "f-qualify" : "f-squad";
  if (run.cup) return run.cup.alive ? "f-cup" : "f-done";
  return run.q.field?.includes(run.nation) ? "f-squad" : null;
}

/** Une Coupe des nations à montrer passe avant la FIFAe, sauf son résultat une fois lu. */
export function nationalStep() {
  if (!state.career) return null;
  const enc = encStep();
  if (enc && enc !== "done") return enc;
  return fifaeStep() ?? enc;
}

function encStep() {
  const { career } = state;
  if (!career) return null;
  const qualifying = isQualifying(career), cup = event();
  if (qualifying ? !qualificationOf(career, world()) : !cup || liveRun()) return null;
  if (!qualifying && !cup.done && !cup.alive) closeQualification(career, world()); // la phase finale a besoin des 48 pays
  const run = campaignOf(career);
  if (run?.status === "accepted") {
    if (qualifying) {
      const q = career.nations;
      if (run.place) return "qualify";
      if (q.direct.includes(run.nation)) return "direct";
      return run.picks.length || !squadSize(world(), run.nation, busyTeams(career)) ? "qualify" : "squad";
    }
    if (cup.done) return run.place && run.place < 49 ? "done" : null;
    if (cup.alive) return cup.groups && cup.day < GROUP_DAYS ? "groups" : "cup";
    return career.nations.field.includes(run.nation) ? "squad" : null;
  }
  if (run || (!qualifying && (cup.done || cup.alive))) return null;
  if (!career.nation) return managerReputation().total >= 10 ? "nation" : null;
  return nationalOffer(career, world(), managerReputation().total) ? "offer" : null;
}

/** Libellé du bouton qui rouvre la fenêtre. */
export function nationalLabel() {
  const step = nationalStep();
  if (!step) return "";
  const nation = campaignOf(state.career)?.nation ?? state.career.nation;
  if (step === "f-offer") return t("{country} wants you for the FIFAe Continental", { country: nationName(nation) });
  if (step[0] === "f") return t({ "f-squad": "Pick your FIFAe squad", "f-qualify": "Continental Championship", "f-cup": "Continue the FIFAe World Cup", "f-done": "Your FIFAe World Cup" }[step]);
  if (step === "nation") return t("A national team job?");
  if (step === "offer") return t("{country} wants you as coach", { country: nationName(nation) });
  return t({ squad: "Pick your squad", direct: "Your national team", qualify: "Nations Cup qualifiers", groups: "Continue the Nations Cup", cup: "Continue the Nations Cup", done: "Your Nations Cup" }[step]);
}

const year = () => seasonYear(cupSeasonOf(state.career));

/** Le calendrier réel des sélections, avec la compétition en cours. */
function calendarHTML(now) {
  const enc = cupSeasonOf(state.career) % 2 === 0;
  const items = [...(enc ? [["july", "Jul", "Nations Cup qualifiers"]] : []), ["continental", "Sep", "Continental Championship"], ...(enc ? [["enc", "Nov", "Nations Cup"]] : []), ["world", "Dec", "FIFAe World Cup"]];
  return `<ol class="nat-calendar">${items.map(([key, month, label]) => `<li${key === now ? ' aria-current="step"' : ""}><b>${t(month)}</b><span>${t(label)}</span></li>`).join("")}</ol>`;
}

const nationHTML = () => `<div class="nat-ask"><h1>${t("Which country are you from?")}</h1><p>${t("A national federation may offer you its team for the Nations Cup.")}</p>
  <select data-nat-code aria-label="${t("Your nationality")}">${nationsAvailable(world()).map((c) => [c, nationName(c)]).sort((a, b) => a[1].localeCompare(b[1])).map(([c, n]) => `<option value="${esc(c)}"${c === "fr" ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>
  <div class="actions"><button type="button" class="btn btn--primary" data-nat="nation">${t("Confirm")}</button><button type="button" class="btn btn--quiet" data-nat="close">${t("Later")}</button></div></div>`;

function offerHTML() {
  const offer = nationalOffer(state.career, world(), managerReputation().total);
  const invited = qualificationOf(state.career, world()).direct.includes(offer.nation);
  const best = nationPool(world(), offer.nation, busyTeams(state.career)).slice(0, 3);
  const trio = [best[1], best[0], best[2]].filter(Boolean);
  const fact = (label, value) => `<li><span>${label}</span><b>${value}</b></li>`;
  return `<div class="nat-offer"><div class="nat-text">${flag(offer.nation, "nat-bigflag")}<h1>${esc(callTitle(offer.nation))}</h1>
    <ul class="nat-facts">${fact(t("Competition"), t("Nations Cup {year}, 48 countries", { year: year() }))}
      ${fact(t("Road to the finals"), t(invited ? "Invited by ranking" : "Regional qualifiers"))}
      ${fact(t("Federation goal"), t(OBJECTIVES[offer.objective]))}
      ${fact(t("Contract"), t(offer.renewed ? "Renewed after your last Cup" : "One edition, renewed if you reach the goal"))}
      ${fact(t("Your job at {team}", { team: esc(teamById(state.career.userTeamId).name) }), t("Kept"))}</ul>
    <div class="actions"><button type="button" class="btn btn--primary" data-nat="accept" autofocus>${t("Accept the job")}</button><button type="button" class="btn btn--quiet" data-nat="refuse">${t("Refuse")}</button><button type="button" class="btn btn--quiet" data-nat="close">${t("Later")}</button></div></div>
    <div class="nat-trio">${trio.map((p) => `<figure>${face(p, offer.nation)}<figcaption>${esc(p.name)} <b>${ovr(p)}</b></figcaption></figure>`).join("")}</div></div>`;
}

function squadHTML(fifae = false) {
  const run = fifae ? fifaeOf(state.career) : campaignOf(state.career);
  const busy = fifae ? continentalBusy(state.career) : busyTeams(state.career);
  const now = fifae ? (isContinental(state.career) ? "continental" : "world") : isQualifying(state.career) ? "july" : "enc";
  const pool = nationPool(world(), run.nation, busy), size = squadSize(world(), run.nation, busy);
  if (!picks.length && (!fifae || isContinental(state.career))) picks = [...run.picks]; // World Cup : liste vierge, les stars sont revenues
  picks = Array.from({ length: size }, (_, i) => (pool.some((p) => p.id === picks[i]) ? picks[i] : null));
  if (slot >= size) slot = 0;
  const chosen = picks.filter(Boolean).length;
  const slots = picks.map((id, i) => {
    const p = id && nationPlayer(state.players, id), malus = p && i < 3 ? Math.round(positionMalus(p, POSITIONS.list[i])) : 0;
    return `<button type="button" class="nat-post" data-nat="slot" data-id="${i}" aria-pressed="${i === slot}"><small>${postOf(i)}</small><b>${p ? esc(p.name) : t("Choose a player")}</b>${p ? `<strong>${ovr(p) - malus}</strong>` : ""}${malus ? `<em>${t("Out of position: -{n}", { n: malus })}</em>` : ""}</button>`;
  }).join("");
  const pages = Math.ceil(pool.length / PER_PAGE);
  page = Math.min(page, pages - 1);
  const cards = pool.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((p) => {
    const at = picks.indexOf(p.id);
    return `<button type="button" class="nat-card${at >= 0 ? " is-on" : ""}" data-nat="pick" data-id="${esc(p.id)}" aria-pressed="${at >= 0}">${at >= 0 ? `<em>${postOf(at)}</em>` : ""}${face(p, run.nation)}<span><b>${esc(p.name)}</b><strong>${ovr(p)}</strong></span><small>${t(POSITIONS.label[positionOf(p)])} · ${t("{age} y.o.", { age: p.age })}${p.teamId === state.career.userTeamId ? ` · ${t("your club")}` : ""}</small></button>`;
  }).join("");
  const pager = pages > 1 ? `<button type="button" class="btn btn--quiet" data-nat="page" data-id="-1"${page ? "" : " disabled"}>${t("Previous")}</button><span>${page + 1} / ${pages}</span><button type="button" class="btn btn--quiet" data-nat="page" data-id="1"${page < pages - 1 ? "" : " disabled"}>${t("Next")}</button>` : "";
  return `${calendarHTML(now)}<header class="nat-head">${flag(run.nation)}<h1>${esc(squadTitle(run.nation))}</h1>
    <p>${t("{n} of {size} chosen", { n: chosen, size })}${busy.length ? `. ${t("Players whose team is going to the Worlds are not available.")}` : ""}</p>${pager}<button type="button" class="btn btn--quiet" data-nat="close">${t("Later")}</button><button type="button" class="btn btn--primary" data-nat="${fifae ? "f-start" : "start"}"${chosen === size ? "" : " disabled"}>${t("Confirm the squad")}</button></header>
    <div class="nat-posts">${slots}</div><div class="nat-grid">${cards}</div>`;
}

// Couleur de chaque pays dans l'arbre : ses cases gagnées et le trait qu'il suit.
const COLORS = { fr: "#3d74ff", "gb-eng": "#e8485c", us: "#8f6bff", br: "#2fbf5b", es: "#ff7a2f", au: "#e9b824", ca: "#ff5d8f", sa: "#16a57f", za: "#9dbf3b", de: "#a9b4c8", nl: "#ff9a1f", be: "#d9603b", cl: "#d7475f", jp: "#e76fd0", ar: "#5cc3ee", dk: "#c94b4b", se: "#4bb4d9", fi: "#6f93d6" };
const colorOf = (code) => COLORS[code] ?? `oklch(70% 0.14 ${[...code].reduce((n, c) => n * 31 + c.charCodeAt(0), 0) % 360})`;

/** Une ligne d'un match : le pays, à sa couleur s'il a gagné. */
function rowHTML(key, score, won, mine, champion = false) {
  if (!key) return `<div class="bk-row is-tbd"><i></i><span>${t("TBD")}</span></div>`;
  const cls = ["bk-row", won && "is-won", champion && "is-champion", mine && "is-mine"].filter(Boolean).join(" ");
  return `<div class="${cls}" style="--team:${colorOf(key)}" title="${esc(nationName(key))}"><i>${flag(key)}</i><span>${esc(nationName(key))}</span><b>${score}</b></div>`;
}

// Arbre à 16 en deux moitiés qui se rejoignent au centre. Unités : em (largeur totale 91).
const W = 11.8, GAP = 1.4, H = 4.8;
const TOPS = [[2.6, 10.6, 20.6, 28.6], [6.6, 24.6], [15.6], [15.6]];
/** Place du match n° k du tour r (1 à 4) : colonne et hauteur. */
const place = (r, k) => {
  if (r === 4) return { col: 3, top: TOPS[3][0] };
  const half = TOPS[r - 1].length, right = k >= half;
  return { col: right ? 7 - r : r - 1, top: TOPS[r - 1][k % half], right };
};

function treeHTML(cup) {
  const mine = cup.entries.findIndex((e) => e.coached);
  const rounds = [1, 2, 3, 4].map((r) => cup.matches.filter((m) => m.round === r));
  const winner = (r, k) => { const m = rounds[r - 1][k]; return m ? (m.sa > m.sb ? m.a : m.b) : null; };
  /** Équipes du match : celles jouées, sinon les vainqueurs déjà connus (tableau fixe). */
  const teams = (r, k) => {
    const m = rounds[r - 1][k];
    if (m) return [[m.a, m.sa, m.sa > m.sb], [m.b, m.sb, m.sb > m.sa]];
    const ids = r === 1 ? [cup.alive[2 * k], cup.alive[2 * k + 1]] : [winner(r - 1, 2 * k), winner(r - 1, 2 * k + 1)];
    return ids.map((i) => [i ?? null, "", false]);
  };
  const champion = winner(4, 0);
  const row = ([i, score, won]) => rowHTML(i == null ? null : cup.entries[i].key, score, won, i === mine, won && i === champion);
  let boxes = "";
  const paths = [];
  [8, 4, 2, 1].forEach((count, n) => {
    const r = n + 1;
    for (let k = 0; k < count; k++) {
      const at = place(r, k), x = at.col * (W + GAP);
      boxes += `<div class="bk-match" style="left:${x}em;top:${at.top}em;width:${W}em;height:${H}em">${teams(r, k).map(row).join("")}</div>`;
      if (r === 4) continue;
      const to = place(r + 1, Math.floor(k / 2)), tx = to.col * (W + GAP), id = winner(r, k);
      const x1 = at.right ? x : x + W, x2 = at.right ? tx + W : tx;
      // La finale reçoit les deux moitiés de part et d'autre ; ailleurs le trait coude au milieu de l'intervalle.
      const d = elbow(0, at.top + H / 2, GAP / 2, to.top + H / 2, GAP, id == null ? "" : id === champion ? "is-champion" : "is-run", id == null || id === champion ? "" : `stroke:${colorOf(cup.entries[id].key)}`);
      // elbow ne trace que vers la droite : la moitié droite est son image en miroir.
      paths.push(at.right ? `<g transform="translate(${x1} 0) scale(-1 1)">${d}</g>` : `<g transform="translate(${Math.min(x1, x2)} 0)">${d}</g>`);
    }
  });
  const head = (r, col) => `<div class="bk-head" style="left:${col * (W + GAP)}em;top:${TOPS[r - 1][0] - 2.2}em;width:${W}em">${t(ROUNDS[[8, 4, 2, 1][r - 1]])}</div>`;
  const heads = [head(1, 0), head(2, 1), head(3, 2), head(4, 3), head(3, 4), head(2, 5), head(1, 6)].join("");
  const crown = champion == null ? "" : `<div class="nat-champion" style="left:${3 * (W + GAP)}em;top:${TOPS[3][0] + H + 1}em;width:${W}em">${flag(cup.entries[champion].key, "nat-champflag")}<b>${esc(nationName(cup.entries[champion].key))}</b></div>`;
  return `<div class="nat-tree"><div class="bk" style="width:91em;height:34em"><svg viewBox="0 0 91 34" aria-hidden="true">${paths.join("")}</svg>${heads}${boxes}${crown}</div></div>`;
}

/** En-tête commun : titre, objectif, bouton pour jouer la suite. */
function fifaeHead(run, done, title, next) {
  return `<header class="nat-head">${flag(run.nation)}<h1>${title} ${year()}</h1><p>${t("Federation goal")} : <b>${t(FIFAE_GOALS[run.objective])}</b></p>
    <button type="button" class="btn ${done ? "btn--primary" : "btn--quiet"}" data-nat="close">${t(done ? "Close" : "Later")}</button>${done || !next ? "" : `<button type="button" class="btn btn--primary" data-nat="f-round" autofocus>${next}</button>`}</header>`;
}

function fifaeOfferHTML() {
  const offer = fifaeOffer(state.career, world(), managerReputation().total);
  const best = nationPool(world(), offer.nation, continentalBusy(state.career)).slice(0, 3);
  const trio = [best[1], best[0], best[2]].filter(Boolean);
  const fact = (label, value) => `<li><span>${label}</span><b>${value}</b></li>`;
  return `${calendarHTML("continental")}<div class="nat-offer"><div class="nat-text">${flag(offer.nation, "nat-bigflag")}<h1>${esc(callTitle(offer.nation))}</h1>
    <ul class="nat-facts">${fact(t("Competition"), `${t("Continental Championship")} ${year()}`)}
      ${fact(t("Road to the finals"), t("Win a place for the FIFAe World Cup"))}
      ${fact(t("Federation goal"), t(FIFAE_GOALS[offer.objective]))}
      ${fact(t("Your job at {team}", { team: esc(teamById(state.career.userTeamId).name) }), t("Kept"))}</ul>
    <div class="actions"><button type="button" class="btn btn--primary" data-nat="f-accept" autofocus>${t("Accept the job")}</button><button type="button" class="btn btn--quiet" data-nat="f-refuse">${t("Refuse")}</button><button type="button" class="btn btn--quiet" data-nat="close">${t("Later")}</button></div></div>
    <div class="nat-trio">${trio.map((p) => `<figure>${face(p, offer.nation)}<figcaption>${esc(p.name)} <b>${ovr(p)}</b></figcaption></figure>`).join("")}</div></div>`;
}

function continentalHTML() {
  const run = fifaeOf(state.career), q = run.q;
  const out = run.place === 17, done = Boolean(q.field) || out;
  const places = q.places[regionOf(run.nation)];
  const verdict = out ? t("{country} did not qualify. Goal missed.", { country: nationName(run.nation) }) : q.field ? t("{country} is going to the FIFAe World Cup, in December.", { country: nationName(run.nation) })
    : t("Qualifiers in {region}: {n} places for eight countries.", { region: t(REGION_NAMES[regionOf(run.nation)]), n: places });
  return `${fifaeHead(run, done, t("Continental Championship"), t("Play the next round"))}${calendarHTML("continental")}<p class="nat-verdict" role="status">${esc(verdict)}</p>${qualifierTree(q, run.nation)}${squadCards(run, false)}`;
}

function worldCupHTML(done) {
  const run = fifaeOf(state.career), cup = run.cup;
  const next = done ? "" : t("Play: {round}", { round: t(ROUNDS[Math.floor(cup.alive.length / 2)]) });
  const verdict = done ? `${t("You finished {place}.", { place: topText(placeRange("cup", run.place)) })} ${t(run.place <= run.objective ? "Goal reached: the federation keeps you." : "Goal missed.")}` : "";
  return `${fifaeHead(run, done, t("FIFAe World Cup"), next)}${calendarHTML("world")}<p class="nat-verdict" role="status">${verdict}</p>${treeHTML(cup)}${squadCards(run, false)}`;
}

function headHTML(run, done, next) {
  return `<header class="nat-head">${flag(run.nation)}<h1>${t("Nations Cup {year}", { year: year() })}</h1><p>${t("Federation goal")} : <b>${t(OBJECTIVES[run.objective])}</b></p>
    <button type="button" class="btn ${done ? "btn--primary" : "btn--quiet"}" data-nat="close">${t(done ? "Close" : "Later")}</button>${done || !next ? "" : `<button type="button" class="btn btn--primary" data-nat="round" autofocus>${next}</button>`}</header>`;
}

/** Les joueurs retenus, sous le tableau. */
function squadCards(run, canSwap) {
  const cards = run.picks.map((id, i) => {
    const p = nationPlayer(state.players, id);
    const swap = canSwap && run.picks.length > 3 && i < 3 ? `<button type="button" class="btn btn--quiet" data-nat="swap" data-id="${esc(id)}" aria-label="${esc(t("Take off {name}", { name: p?.name ?? "" }))}">${t("Take off")}</button>` : "";
    return p ? `<li class="${i < 3 ? "is-starter" : "is-sub"}">${face(p, run.nation)}<div><b>${esc(p.name)}</b><small>${postOf(i)}</small>${swap}</div>${ratingPill(ovr(p))}</li>` : "";
  }).join("");
  return `<ul class="nat-squad" aria-label="${esc(t("Your national team"))}">${cards}</ul>`;
}

function cupHTML(done) {
  const cup = event(), run = campaignOf(state.career);
  const still = !done && cup.alive.includes(cup.entries.findIndex((e) => e.coached));
  const next = done ? "" : t("Play: {round}", { round: t(ROUNDS[Math.floor(cup.alive.length / 2)]) });
  const verdict = done ? `${t("You finished {place}.", { place: topText(placeRange("cup", run.place)) })} ${t(run.place <= run.objective ? "Goal reached: the federation keeps you." : "Goal missed.")}` : still ? "" : t("Your team is out. Watch the rest of the Cup.");
  return `${headHTML(run, done, next)}${calendarHTML("enc")}<p class="nat-verdict" role="status">${verdict}</p>${treeHTML(cup)}${squadCards(run, still)}`;
}

function groupsHTML() {
  const cup = event(), run = campaignOf(state.career);
  const mine = cup.entries.findIndex((e) => e.coached);
  const last = cup.matches.filter((m) => m.day === cup.day - 1 && (m.a === mine || m.b === mine))[0];
  const name = (i) => nationName(cup.entries[i].key);
  const verdict = last ? `${name(last.a)} ${last.sa} – ${last.sb} ${name(last.b)}` : t("Two teams per group reach the round of 16.");
  const own = cup.groups.findIndex((g) => g.includes(mine));
  const tables = cup.groups.map((_, g) => {
    const rows = groupTable(cup, g).map((r) => {
      const key = cup.entries[r.i].key;
      return `<tr class="${r.i === mine ? "is-mine" : ""}" style="--team:${colorOf(key)}"><th scope="row">${flag(key)}<span>${esc(nationName(key))}</span></th><td>${r.w}-${r.l}</td><td>${r.diff > 0 ? "+" : ""}${r.diff}</td></tr>`;
    }).join("");
    return `<table class="nat-group${g === own ? " is-own" : ""}"><caption>${t("Group {letter}", { letter: "ABCDEFGH"[g] })}</caption><tbody>${rows}</tbody></table>`;
  }).join("");
  return `${headHTML(run, false, t("Play matchday {n}", { n: cup.day + 1 }))}${calendarHTML("enc")}<p class="nat-verdict" role="status">${esc(verdict)}</p><div class="nat-groups">${tables}</div>${squadCards(run, true)}`;
}

// Qualifications à 8 : colonne et hauteur de chaque match, et vers quel match va son gagnant.
const Q_AT = { u1: [0, 2.4], u2: [0, 8], u3: [0, 13.6], u4: [0, 19.2], u5: [1, 5.2], u6: [1, 16.4], l1: [0, 28], l2: [0, 34], l3: [1, 28], l4: [1, 34], l5: [2, 31] };
const Q_NEXT = { u1: "u5", u2: "u5", u3: "u6", u4: "u6", l1: "l3", l2: "l4", l3: "l5", l4: "l5" };
const Q_W = 17, Q_STEP = 24.6;

function qualifierTree(q, nation) {
  const region = q.regions[regionOf(nation)];
  const places = q.places?.[regionOf(nation)];
  const deciders = decidersOf(regionOf(nation), places), four = deciders.length === 4, two = places === 2;
  const x = (col) => col * Q_STEP, cy = (top) => top + H / 2;
  let boxes = "";
  const paths = [];
  const line = (col, top, toCol, toTop, key) => paths.push(`<g transform="translate(${x(col) + Q_W} 0)">${elbow(0, cy(top), (Q_STEP - Q_W) / 2, cy(toTop), x(toCol) - x(col) - Q_W, key ? "is-run" : "", key ? `stroke:${colorOf(key)}` : "")}</g>`);
  for (const [id, a, b] of QUALIFIER_STEPS.flat().filter(([id]) => (two ? id[0] === "u" : !four || id !== "l5"))) {
    const [col, top] = Q_AT[id], m = region.matches.find((y) => y.id === id);
    const sides = m ? [[m.a, m.sa, m.sa > m.sb], [m.b, m.sb, m.sb > m.sa]] : [a, b].map((from) => [qualifierSides(region, from), "", false]);
    boxes += `<div class="bk-match" style="left:${x(col)}em;top:${top}em;width:${Q_W}em;height:${H}em">${sides.map(([key, score, won]) => rowHTML(key, score, won, key === nation)).join("")}</div>`;
    const winner = qualifierSides(region, `W${id}`);
    if (Q_NEXT[id] && !deciders.includes(id)) line(col, top, ...Q_AT[Q_NEXT[id]], winner);
    if (deciders.includes(id)) {
      line(col, top, 3, top, winner);
      boxes += `<div class="bk-match nat-slot" style="left:${x(3)}em;top:${top + H / 4}em;width:${Q_W}em;height:${H / 2}em">${rowHTML(winner, "", Boolean(winner), winner === nation)}</div>`;
    }
  }
  const heads = [["Upper quarterfinals", 0, 0], ["Qualification matches", 1, 3], ...(two ? [] : [["Lower round 1", 0, 25.6], ["Lower round 2", 1, 25.6]]), ...(four || two ? [] : [["Lower final", 2, 28.8]]), ["Qualified", 3, 4.2]]
    .map(([title, col, top]) => `<div class="bk-head" style="left:${x(col)}em;top:${top}em;width:${Q_W}em">${t(title)}</div>`).join("");
  return `<div class="nat-tree"><div class="bk" style="width:91em;height:39em;--rows:39"><svg viewBox="0 0 91 39" aria-hidden="true">${paths.join("")}</svg>${heads}${boxes}</div></div>`;
}

function qualifyHTML() {
  const run = campaignOf(state.career), q = state.career.nations;
  const out = run.place === 49, done = Boolean(q.field) || out;
  const verdict = out ? t("{country} did not qualify. Goal missed.", { country: nationName(run.nation) }) : q.field ? t("{country} is going to the finals, after the Worlds.", { country: nationName(run.nation) })
    : t("Qualifiers in {region}: {n} places for eight countries.", { region: t(REGION_NAMES[regionOf(run.nation)]), n: decidersOf(regionOf(run.nation)).length });
  return `${headHTML(run, done, t("Play the next round"))}${calendarHTML("july")}<p class="nat-verdict" role="status">${esc(verdict)}</p>${qualifierTree(q, run.nation)}${squadCards(run, !done)}`;
}

/** Pays invité : rien à jouer avant la phase finale. */
function directHTML() {
  const run = campaignOf(state.career), q = state.career.nations;
  const list = q.direct.map((key) => `<li class="${key === run.nation ? "is-mine" : ""}">${flag(key)}<span>${esc(nationName(key))}</span></li>`).join("");
  return `${headHTML(run, true)}${calendarHTML("july")}<p class="nat-verdict" role="status">${esc(t("{country} is invited by ranking: no qualifiers to play. You will pick your squad before the finals, after the Worlds.", { country: nationName(run.nation) }))}</p><ol class="nat-direct">${list}</ol>`;
}

/** L'affiche du prochain match, ou le tableau complet s'il n'y en a pas (ou à la demande). */
function withPoster(tableHTML, { run, fixture, competition, goals, action, view, calendar, busy = [] }) {
  if (!fixture || !run.ready && !run.picks.length) return tableHTML();
  if (full) return `<div class="nat-back"><button type="button" class="btn btn--quiet" data-nat="view">${t("Back to the match")}</button></div>${tableHTML()}`;
  const card = (id, nation) => { const p = nationPlayer(state.players, id); return { face: face(p, nation, nation !== run.nation), name: p.name, ovr: ovr(p), post: "" }; };
  const theirs = fixture.ids ?? arranged(nationPool(world(), fixture.opp, busy).slice(0, 3)).map((p) => p.id);
  const mine = run.picks.length ? run.picks.slice(0, 3) : nationPool(world(), run.nation, busy).slice(0, 3).map((p) => p.id);
  return posterHTML({ fixture, nation: run.nation, competition, goal: goals[run.objective], reached: fixture.size != null && fixture.size <= run.objective,
    mine: mine.map((id, i) => ({ ...card(id, run.nation), post: postOf(i) })), theirs: theirs.map((id, i) => ({ ...card(id, fixture.opp), post: postOf(i) })), colors: [colorOf(run.nation), colorOf(fixture.opp)], flag, action, view, calendar });
}

const fifaePoster = (qualif) => {
  const run = fifaeOf(state.career);
  const base = { run, goals: FIFAE_GOALS, action: "f-round", view: "See the bracket" };
  return qualif
    ? withPoster(continentalHTML, { ...base, fixture: run.place ? null : qualifierFixture(run.q, run.nation), competition: `${t("Continental Championship")} ${year()}`, calendar: calendarHTML("continental"), busy: continentalBusy(state.career) })
    : withPoster(() => worldCupHTML(false), { ...base, fixture: cupFixture(run.cup), competition: `${t("FIFAe World Cup")} ${year()}`, calendar: calendarHTML("world") });
};

function encPoster(step) {
  const run = campaignOf(state.career), competition = t("Nations Cup {year}", { year: year() });
  const base = { run, goals: OBJECTIVES, action: "round", competition, calendar: calendarHTML(step === "qualify" ? "july" : "enc") };
  if (step === "qualify") return withPoster(qualifyHTML, { ...base, view: "See the bracket", fixture: run.place ? null : qualifierFixture(state.career.nations, run.nation), busy: busyTeams(state.career) });
  return withPoster(step === "groups" ? groupsHTML : () => cupHTML(false), { ...base, view: step === "groups" ? "See the groups" : "See the bracket", fixture: cupFixture(event()) });
}

function draw() {
  // Redessiner efface le bouton qui avait le focus : on le retrouve ensuite (clavier).
  const had = dialog.contains(document.activeElement) && document.activeElement.dataset.nat ? { ...document.activeElement.dataset } : null;
  const step = nationalStep();
  if (!step) return dialog.close();
  const screens = { nation: nationHTML, offer: offerHTML, squad: () => squadHTML(), "f-offer": fifaeOfferHTML, "f-squad": () => squadHTML(true), "f-qualify": () => fifaePoster(true), "f-cup": () => fifaePoster(false), "f-done": () => worldCupHTML(true), direct: directHTML, qualify: () => encPoster("qualify"), groups: () => encPoster("groups"), cup: () => encPoster("cup"), done: () => cupHTML(true) };
  const body = screens[step]();
  dialog.innerHTML = `${notice ? `<p class="nat-notice" role="alert">${esc(tr(notice))}</p>` : ""}${body}`;
  if (had) dialog.querySelector(`[data-nat="${had.nat}"]${had.id ? `[data-id="${CSS.escape(had.id)}"]` : ""}:not(:disabled)`)?.focus();
}

export function openNational() {
  if (!nationalStep()) return;
  full = false;
  dialog.open || dialog.showModal();
  draw();
}

/** S'ouvre toute seule une fois par intersaison, quand la fédération appelle. */
export function showNational() {
  const step = nationalStep();
  const seen = `${cupSeasonOf(state.career)}${step}`;
  if (!["offer", "nation", "f-offer"].includes(step) || state.career.nationalSeen === seen || document.querySelector("dialog[open]")) return;
  state.career.nationalSeen = seen;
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
    if (nat === "view") { full = !full; return draw(); }
    notice = "";
    if (nat === "pick") {
      const fifae = nationalStep()[0] === "f";
      const size = fifae ? squadSize(world(), fifaeOf(state.career).nation, continentalBusy(state.career)) : squadSize(world(), campaignOf(state.career).nation, busyTeams(state.career));
      const at = picks.indexOf(id);
      if (at >= 0) { picks[at] = null; slot = at; }
      else {
        picks[slot] = id;
        const free = picks.findIndex((x, i) => !x && i < size);
        if (free >= 0) slot = free;
      }
    } else if (nat === "slot") slot = Number(id);
    else if (nat === "page") page += Number(id);
    else {
      const value = nat === "nation" ? dialog.querySelector("[data-nat-code]").value : nat === "start" || nat === "f-start" ? picks : id;
      notice = act(nat, value) ?? "";
      if (nat === "refuse" || nat === "f-refuse") return dialog.close();
      if (nat.endsWith("start") && !notice) { picks = []; slot = 0; }
    }
    draw();
  });
}
