// @ts-check
// Pop-up « Accord trouvé ! » (demande de Gauthier, 01/12/2026) : une négociation de contrat de l'utilisateur a réussi.
// Pendant positif de « Surenchéri ! » (ui/outbidModal.js) : tampon vert qui se pose, filet doré qui se trace,
// puis la fiche du contrat (club vendeur -> votre club, indemnité, salaire, durée, poste) ligne par ligne.
// Données : career.deals (sim/deals.js), remplie par le mercato pro, les prolongations et l'académie.
// Si une autre pop-up est ouverte (événements de club, retraites, surenchères…), elle attend sa fermeture.
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { POSITIONS, PRO_MIN_AGE } from "../../domain/rules/playerRules.js";
import { pendingDeals, clearDeals } from "../../domain/market/deals.js";
import { playerNameHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { faceHTML } from "../components/face.js";
import { tierClass } from "../components/teamLink.js";

/** @typedef {import("../../domain/market/deals.js").Deal} Deal */

/** @type {HTMLDialogElement | null} */
let dialog = null;

/** Sous-titre : d'où vient l'accord. */
function kickerText(/** @type {Deal} */ d) {
  if (d.kind === "academy") return t("Academy");
  if (d.kind === "renewal") return t("Contract extension");
  return t("Transfer window");
}

/** Phrase principale (exportée pour les tests). */
export function storyText(/** @type {Omit<Deal, "id">} */ d) {
  const vars = { name: d.name, team: d.teamName, from: d.fromName ?? "" };
  switch (d.kind) {
    case "academy":
      return d.fromName
        ? t("{name} joins the {team} academy. Your offer beat the {from} academy's sealed bid.", vars)
        : t("{name} joins the {team} academy.", vars);
    case "renewal":
      return d.isCoach ? t("{name} stays on as coach of {team}.", vars) : t("{name} extends his stay at {team}.", vars);
    case "coach":
      return d.fromName ? t("{name} leaves {from} to coach {team}.", vars) : t("{name} is the new coach of {team}.", vars);
    default:
      return d.fromName ? t("{name} joins {team} from {from}.", vars) : t("{name} joins {team} as a free agent.", vars);
  }
}

/** Durée affichée : nombre de saisons, ou contrat d'attente jusqu'à l'âge pro pour l'académie. */
function lengthText(/** @type {Deal} */ d) {
  if (d.kind === "academy") return t("Until age {age}", { age: PRO_MIN_AGE });
  return t(d.seasons === 1 ? "{n} season" : "{n} seasons", { n: d.seasons });
}

/** Lignes de la fiche du contrat : [libellé, valeur, mise en avant dorée]. */
function termRows(/** @type {Deal} */ d) {
  /** @type {[string, string, boolean][]} */
  const rows = [];
  if (d.kind === "transfer" || d.kind === "coach") rows.push([t("Transfer fee"), d.fee > 0 ? formatMoney(d.fee) : t("Free agent"), d.fee > 0]);
  rows.push([d.kind === "academy" ? t("Waiting contract") : t("Salary"), t("{cost} per season", { cost: formatMoney(d.salary) }), true]);
  rows.push([t("Length"), lengthText(d), false]);
  const label = d.position ? /** @type {Record<string, string>} */ (POSITIONS.label)[d.position] : undefined;
  if (label) rows.push([t("Position"), t(label), false]);
  if (d.bench) rows.push([t("Bench clause"), t("Yes"), false]);
  return rows;
}

/** Bandeau des clubs : vendeur -> votre club (votre club seul pour une prolongation ou un agent libre). */
function clubsHTML(/** @type {Deal} */ d) {
  const mine = teamById(d.teamId);
  const to = `<span class="dl-club is-mine">${mine ? logoHTML(mine) : ""}<span>${esc(d.teamName)}</span></span>`;
  if (!d.fromName || d.kind === "renewal") return `<div class="dl-clubs">${to}</div>`;
  return `<div class="dl-clubs"><span class="dl-club is-from"><span>${esc(d.fromName)}</span></span><span class="dl-arrow" aria-hidden="true"></span>${to}</div>`;
}

/** Une carte d'accord (exportée pour les tests). */
export function cardHTML(/** @type {Deal} */ d, /** @type {number} */ index, /** @type {number} */ count) {
  const last = index === count - 1;
  const p = { id: d.playerId, name: d.name, nationality: d.nationality, region: d.region };
  const figures = (d.isCoach ? [[t("Age"), d.age], [t("Coaching"), d.ovr]] : [[t("Age"), d.age], ["OVR", d.ovr], [t("Pot."), d.potential]])
    .map(([label, value]) => `<div><dt>${esc(String(label))}</dt><dd${label === t("Age") ? "" : ` class="${tierClass(Number(value))}"`}>${esc(String(value))}</dd></div>`)
    .join("");
  const terms = termRows(d)
    .map(([label, value, gold], i) => `<div class="dl-term${gold ? " is-gold" : ""}" style="--i:${i}"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`)
    .join("");
  return `<form method="dialog" class="dl-card">
    <p class="event-tag dl-tag"><span>${t("Deal agreed")}</span>${count > 1 ? `<span class="event-count">${index + 1} / ${count}</span>` : ""}</p>
    <p class="event-kicker">${esc(kickerText(d))}</p>
    <h2 class="dl-stamp" aria-label="${esc(t("Deal agreed!"))}"><span>${esc(t("Deal agreed!"))}</span></h2>
    <span class="dl-rule" aria-hidden="true"></span>
    <div class="face-center">${faceHTML(p, "m")}</div>
    <p class="dl-name">${playerNameHTML(p, { link: false })}</p>
    <dl class="dl-figures">${figures}</dl>
    ${clubsHTML(d)}
    <dl class="dl-terms" aria-label="${esc(t("Contract"))}">${terms}</dl>
    <p class="event-text">${esc(storyText(d))}</p>
    <div class="event-actions">
      <button value="next" class="btn btn--primary" autofocus>${last ? t("Continue") : t("Next")}</button>
    </div>
  </form>`;
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "deal-dialog";
  dialog.setAttribute("aria-live", "polite");
  document.body.append(dialog);
  return dialog;
}

/** Ouvre la file des accords pas encore vus. À appeler après chaque rendu de l'accueil. */
export function showDeals() {
  if (dialog?.open || !state.career) return;
  const list = [...pendingDeals(state.career)];
  if (!list.length) return;
  const other = /** @type {HTMLDialogElement | null} */ (document.querySelector("dialog[open]"));
  if (other && other !== dialog) {
    // Les autres files se ferment puis se rouvrent à chaque carte : on revérifie juste après la fermeture.
    other.addEventListener("close", () => setTimeout(showDeals, 0), { once: true });
    return;
  }
  // Vu dès l'ouverture (sauvegardé avec la carrière au prochain enregistrement).
  clearDeals(state.career);
  const d = ensureDialog();
  let i = 0;
  const showCard = () => {
    d.innerHTML = cardHTML(list[i], i, list.length);
    d.dataset.kind = list[i].kind;
  };
  d.onclose = () => {
    if (d.returnValue === "next" && ++i < list.length) {
      showCard();
      d.returnValue = "";
      d.showModal();
    }
  };
  showCard();
  d.returnValue = "";
  d.showModal();
}
