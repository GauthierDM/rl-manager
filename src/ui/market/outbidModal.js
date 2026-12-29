// @ts-check
// Pop-up « Surenchéri ! » (demande de Gauthier, 01/12/2026) : une équipe IA a pris un joueur que l'utilisateur voulait.
// Le tampon OUTBID tombe sur la carte, la barre de l'offre rivale dépasse la vôtre, le logo du rival arrive.
// Une file comme les adieux (ui/retirementModal.js) : une carte par surenchère, « Suivant » passe à la prochaine.
// Données : career.outbids (sim/outbids.js), remplie par l'académie (enchère sous pli) et la phase 3 du mercato.
// Si une autre pop-up est ouverte (événements de club, retraites, « Qui va où ? »), elle attend sa fermeture.
// Académie (Gauthier 04/12/2026) : l'offre du rival est révélée une fois l'enchère perdue, et une contre-proposition
// est possible (une fois, chance très faible et jamais affichée : academy.js, counterOfferYoung).
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { pendingOutbids, clearOutbids } from "../../domain/market/outbids.js";
import { counterTargets, eachAcademy } from "../../domain/academy/academy.js";
import { windowIsOpen } from "../../app/career.js";
import { playerNameHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { faceHTML } from "../components/face.js";
import { tierClass } from "../components/teamLink.js";

/** @typedef {import("../../domain/market/outbids.js").Outbid} Outbid */

/** @type {HTMLDialogElement | null} */
let dialog = null;
/** @type {((id: string, amount: number) => Promise<{ signed?: boolean, error?: string }>) | null} */
let onCounter = null;

/** Branche la contre-proposition (main.js : action, sauvegarde, réaffichage). */
export const initOutbidCounter = (/** @type {NonNullable<typeof onCounter>} */ fn) => void (onCounter = fn);

/** Montants de contre-proposition encore possibles pour ce jeune (fenêtre ouverte, pas encore tenté), sinon []. */
const counterAmounts = (/** @type {Outbid} */ o) =>
  o.kind === "academy" && onCounter && windowIsOpen() ? eachAcademy(counterTargets).flat().find((b) => b.playerId === o.playerId)?.offers ?? [] : [];

/** Largeur des barres d'offres, en % de la plus haute. Offre secrète : barre pleine (au moins égale à la vôtre). */
export function offerWidths(/** @type {Outbid} */ o) {
  if (o.theirOffer == null) return { yours: o.yourOffer > 0 ? 72 : 8, theirs: 100 };
  const top = Math.max(o.yourOffer, o.theirOffer, 1);
  return { yours: Math.max(8, Math.round((o.yourOffer / top) * 100)), theirs: Math.max(8, Math.round((o.theirOffer / top) * 100)) };
}

/** Montant affiché : contrat d'attente par saison pour l'académie, indemnité de transfert pour le mercato pro. */
function amountText(/** @type {Outbid} */ o, /** @type {number | null} */ value) {
  if (value == null) return t("Sealed bid");
  return o.kind === "academy" ? t("{cost} per season", { cost: formatMoney(value) }) : formatMoney(value);
}

/** Phrase principale : qui a pris le joueur, et ce qu'on sait de son offre. */
function storyText(/** @type {Outbid} */ o) {
  if (o.kind === "academy") {
    if (o.theirOffer == null) return t("{name} signs for the {team} academy. Sealed bid: their offer was at least as high as yours.", { name: o.name, team: o.rivalName });
    return t("{name} signs for the {team} academy, who offered him {offer}.", { name: o.name, team: o.rivalName, offer: t("{cost} per season", { cost: formatMoney(o.theirOffer) }) });
  }
  return t("{team} signed {name} while you were still negotiating. Transfer fee: {fee}.", { name: o.name, team: o.rivalName, fee: formatMoney(o.theirOffer ?? 0) });
}

/** Duel des offres : votre barre, puis celle du rival qui la dépasse. */
function duelHTML(/** @type {Outbid} */ o) {
  const w = offerWidths(o);
  const rival = teamById(o.rivalId);
  const crest = rival ? logoHTML(rival) : "";
  const label = o.kind === "academy" ? t("Waiting contract") : t("Transfer fee");
  return `<div class="ob-duel" role="group" aria-label="${esc(label)}">
    <p class="ob-duel-head">${esc(label)}</p>
    <div class="ob-row is-you"><span class="ob-who">${esc(t("You"))}</span><span class="ob-bar" style="--w:${w.yours}%"></span><b>${esc(amountText(o, o.yourOffer))}</b></div>
    <div class="ob-row is-rival${o.theirOffer == null ? " is-sealed" : ""}"><span class="ob-who">${crest}<span>${esc(o.rivalName)}</span></span><span class="ob-bar" style="--w:${w.theirs}%"></span><b>${esc(amountText(o, o.theirOffer))}</b></div>
  </div>`;
}

/** Contre-proposition au jeune qui vient de signer chez le rival : quelques montants, sans le taux de réussite. */
function counterHTML(/** @type {Outbid} */ o) {
  const amounts = counterAmounts(o);
  if (!amounts.length) return "";
  const buttons = amounts
    .map((a) => `<button value="counter:${a}" class="btn btn--secondary">${esc(t("Offer {cost}", { cost: t("{cost} per season", { cost: formatMoney(a) }) }))}</button>`)
    .join("");
  return `<div class="ob-counter">
    <p class="event-rest">${esc(t("Counter-offer: he has just signed, changing his mind would be a surprise. One try only."))}</p>
    <div class="ob-counter-actions">${buttons}</div>
  </div>`;
}

/** Réponse du jeune à la contre-proposition (refus ; une réussite passe par la pop-up « Accord trouvé »). */
function counterResultHTML(/** @type {Outbid} */ o, /** @type {{ signed?: boolean, error?: string }} */ res, /** @type {boolean} */ last) {
  const text = res.error ? res.error : t("{name} turns down your counter-offer and stays at the {team} academy.", { name: o.name, team: o.rivalName });
  return `<form method="dialog" class="ob-card">
    <p class="event-tag ob-tag"><span>${t("Counter-offer")}</span></p>
    <p class="ob-name">${playerNameHTML({ id: o.playerId, name: o.name, nationality: o.nationality, region: o.region }, { link: false })}</p>
    <p class="event-text">${esc(t(text))}</p>
    <div class="event-actions"><button value="next" class="btn btn--primary" autofocus>${last ? t("Continue") : t("Next")}</button></div>
  </form>`;
}

/** Une carte de surenchère (exportée pour les tests). */
export function cardHTML(/** @type {Outbid} */ o, /** @type {number} */ index, /** @type {number} */ count) {
  const last = index === count - 1;
  const p = { id: o.playerId, name: o.name, nationality: o.nationality, region: o.region };
  const figures = [[t("Age"), o.age], ["OVR", o.ovr], [t("Pot."), o.potential]]
    .map(([label, value]) => `<div><dt>${esc(String(label))}</dt><dd${label === t("Age") ? "" : ` class="${tierClass(Number(value))}"`}>${esc(String(value))}</dd></div>`)
    .join("");
  return `<form method="dialog" class="ob-card">
    <p class="event-tag ob-tag"><span>${t("Outbid")}</span>${count > 1 ? `<span class="event-count">${index + 1} / ${count}</span>` : ""}</p>
    <p class="event-kicker">${o.kind === "academy" ? t("Academy") : t("Transfer window")}</p>
    <h2 class="ob-stamp" aria-label="${esc(t("Outbid!"))}"><span>${esc(t("Outbid!"))}</span></h2>
    <div class="face-center">${faceHTML({ ...p, age: o.age }, "m")}</div>
    <p class="ob-name">${playerNameHTML(p, { link: false })}</p>
    <dl class="ob-figures">${figures}</dl>
    ${duelHTML(o)}
    <p class="event-text">${esc(storyText(o))}</p>
    ${counterHTML(o)}
    <div class="event-actions">
      <button value="next" class="btn btn--primary" autofocus>${last ? t("Continue") : t("Next")}</button>
    </div>
  </form>`;
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "outbid-dialog";
  dialog.setAttribute("aria-live", "assertive");
  document.body.append(dialog);
  return dialog;
}

/** Ouvre la file des surenchères pas encore vues. À appeler après chaque rendu de l'accueil. */
export function showOutbids() {
  if (dialog?.open || !state.career) return;
  const list = [...pendingOutbids(state.career)];
  if (!list.length) return;
  const other = /** @type {HTMLDialogElement | null} */ (document.querySelector("dialog[open]"));
  if (other && other !== dialog) {
    // Les autres files se ferment puis se rouvrent à chaque carte : on revérifie juste après la fermeture.
    other.addEventListener("close", () => setTimeout(showOutbids, 0), { once: true });
    return;
  }
  // Vue dès l'ouverture (sauvegardée avec la carrière au prochain enregistrement).
  clearOutbids(state.career);
  const d = ensureDialog();
  let i = 0;
  const showCard = () => {
    d.innerHTML = cardHTML(list[i], i, list.length);
    d.dataset.kind = list[i].kind;
  };
  const reopen = () => {
    d.returnValue = "";
    d.showModal();
  };
  d.onclose = async () => {
    const value = d.returnValue;
    if (value.startsWith("counter:") && onCounter) {
      const o = list[i];
      const res = await onCounter(o.playerId, Number(value.slice("counter:".length)));
      if (res.signed) {
        // Réussite : la pop-up « Accord trouvé » l'annonce ; la file reprend ensuite.
        if (++i < list.length) {
          showCard();
          reopen();
        }
        return;
      }
      d.innerHTML = counterResultHTML(o, res, i === list.length - 1);
      return reopen();
    }
    if (value === "next" && ++i < list.length) {
      showCard();
      reopen();
    }
  };
  showCard();
  d.returnValue = "";
  d.showModal();
}
