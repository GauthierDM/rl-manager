// Avenir d'un jeune de l'académie (Gauthier, 28/12/2026) : une seule fenêtre pour le promouvoir, le garder plus cher, le prêter,
// le vendre ou le libérer. Elle s'ouvre depuis l'onglet Académie et, pour chaque jeune à décider, quand l'utilisateur termine son
// mercato ; fermée sans réponse, le mercato reste ouvert et la saison attend. Règles : everyLeaver (domain/academy/academyExits.js).
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { teamById, state } from "../../app/state.js";
import { academyExitAction, windowIsOpen } from "../../app/career.js";
import { academyKindOf, everyLeaver, graduateBuyers, inAcademy, inOutpost, pendingYouthOffer, youthLoanBlocker, youthLoanHosts, youthLoanSalary } from "../../domain/academy/academy.js";
import { isGraduate, keepSalaryOf, mustLeave, needsDecision } from "../../domain/academy/academyShared.js";
import { homegrownDemand } from "../../domain/academy/homegrownPay.js";
import { ovrOf } from "../../domain/players/players.js";
import { ACADEMY } from "../../domain/rules/economy.js";
import { PRO_MIN_AGE } from "../../domain/rules/playerRules.js";
import { faceHTML } from "../components/face.js";
import { playerNameHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { potPill } from "../components/potential.js";
import { ratingPill } from "../components/teamLink.js";
import { TRAIT_LABEL } from "../market/marketView.js";

const CLUBS_SHOWN = 8; // clubs proposés dans chaque menu

let dialog = null;

const perSeason = (salary) => t("{cost} per season", { cost: esc(formatMoney(salary)) });

/** Un choix : titre, explication, puis menu des clubs et bouton. Sans bouton, l'explication dit pourquoi c'est impossible. */
function choiceHTML({ kind, title, text, options = "", label = title, primary = false, blocked = "" }) {
  const menu = options && !blocked ? `<select data-young-club="${kind}" aria-label="${esc(title)}">${options}</select>` : "";
  return `<li class="${blocked ? "is-off" : ""}"><div><h3>${title}</h3><p>${blocked || text}</p></div>${menu}
    ${blocked ? "" : `<button value="${kind}" class="btn ${primary ? "btn--primary" : "btn--secondary"}">${label}</button>`}</li>`;
}

/** Gros chèque d'un club riche : accepter, demander plus une fois, ou refuser. */
function chequeChoice(p) {
  const offer = pendingYouthOffer();
  if (offer?.p.id !== p.id) return "";
  const cost = (k) => `<b>${esc(formatMoney(k))}</b>`;
  const more = offer.asked ? `<p>${t("You have already asked for more: this is their final offer.")}</p>` : "";
  return `<li class="young-cheque">${logoHTML(teamById(offer.teamId))}<div><h3>${t("{team} offers {fee} for him", { team: esc(offer.teamName), fee: cost(offer.fee) })}</h3>
    <p>${t("He would join their academy. A normal fee for him: {price}.", { price: cost(offer.price) })}</p>${more}</div>
    <div class="young-cheque-actions"><button value="offerYes" class="btn btn--primary">${t("Accept the offer")}</button>${offer.asked ? "" : `<button value="offerMore" class="btn btn--secondary">${t("Ask for more")}</button>`}<button value="offerNo" class="btn btn--quiet">${t("Refuse")}</button></div></li>`;
}

function keepChoice(p) {
  const salary = keepSalaryOf(p);
  if (!isGraduate(p) || !needsDecision(p) || mustLeave(p)) return "";
  const poor = (state.career.budgets?.[state.career.userTeamId] ?? 0) < salary;
  return choiceHTML({
    kind: "keep", title: t("Keep him in the academy"), label: t("Keep him"),
    text: t("{cost} per season instead of {now}: at his level, the others want him.", { cost: esc(formatMoney(salary)), now: esc(formatMoney(p.contract.salary)) }),
    blocked: poor ? t("Your club cannot afford {cost} per season.", { cost: esc(formatMoney(salary)) }) : "",
  });
}

function loanChoice(p) {
  const blocker = youthLoanBlocker(p);
  if (p.age > ACADEMY.maxAge) return "";
  const hosts = youthLoanHosts(p).slice(0, CLUBS_SHOWN);
  return choiceHTML({
    kind: "loan", title: t("Loan him for a season"), label: t("Loan him"),
    text: t("He starts for them and comes back at the end of the season. They pay his whole salary ({cost}), he keeps his place here.", { cost: esc(formatMoney(youthLoanSalary(p))) }),
    options: hosts.map((h) => `<option value="${esc(h.teamId)}">${esc(t("{team} ({region}), +{gain} OVR for them", { team: h.name, region: h.region, gain: h.gain }))}</option>`).join(""),
    blocked: blocker ? esc(tr(blocker)) : hosts.length ? "" : t("No club would put him in its starting three right now."),
  });
}

function sellChoice(p) {
  if (!isGraduate(p) || inOutpost()) return "";
  const buyers = graduateBuyers(p).slice(0, CLUBS_SHOWN);
  return choiceHTML({
    kind: "sell", title: t("Sell him"), text: t("He leaves for good, the fee goes to your club."),
    options: buyers.map((b) => `<option value="${esc(b.teamId)}">${esc(`${b.name} (${b.region}), ${formatMoney(b.fee)}`)}</option>`).join(""),
    blocked: buyers.length ? "" : t("No club can buy him right now."),
  });
}

function promoteChoice(p) {
  const { salary, trait } = homegrownDemand(p, teamById(state.career.userTeamId));
  return choiceHTML({
    kind: "promote", title: t("Promote him to the first team"), label: t("Promote"), primary: true,
    text: t("Pro contract at {cost} per season. Mentality: {trait}.", { cost: esc(formatMoney(salary)), trait: esc(t(TRAIT_LABEL[trait])) }),
    blocked: p.age < PRO_MIN_AGE ? t("Too young: from {age} years old.", { age: PRO_MIN_AGE }) : "",
  });
}

function whyHTML(p, open) {
  if (!open) return t("The transfer window is closed: you can only release him.");
  if (p.age > ACADEMY.maxAge) return t("At {age}, he is over the academy age limit ({max}).", { age: p.age, max: ACADEMY.maxAge });
  if (mustLeave(p)) return t("At {ovr} OVR, he has outgrown the academy.", { ovr: ACADEMY.leaveOvr });
  if (needsDecision(p)) return t("At {ovr} OVR, he costs much more to keep.", { ovr: Math.round(ovrOf(p)) });
  return isGraduate(p) ? t("He stays at {cost} this season.", { cost: perSeason(p.contract.salary) }) : "";
}

/** Contenu de la fenêtre (exporté pour les tests), selon l'académie où il est. */
export const youngChoiceHTML = (p, open = windowIsOpen()) => inAcademy(academyKindOf(p.id), () => choicesHTML(p, open));

function choicesHTML(p, open) {
  const why = whyHTML(p, open);
  return `<form method="dialog" class="release-form">
    <header class="young-choice-head"><span class="fx">${faceHTML(p, "xl")}</span><div><h2>${t("What next for {player}?", { player: playerNameHTML(p) })}</h2>
      <p>${t("{age} y.o.", { age: p.age })} · OVR ${ratingPill(Math.round(ovrOf(p)))} · ${t("Potential")} ${potPill(p)}</p>${why ? `<p class="summary-why">${why}</p>` : ""}</div></header>
    <ul class="young-choices">${open ? chequeChoice(p) + promoteChoice(p) + keepChoice(p) + loanChoice(p) + sellChoice(p) : ""}
      ${choiceHTML({ kind: "release", title: t("Release him"), text: t("He leaves for free. Another academy or club can sign him.") })}</ul>
    <div class="release-actions"><button value="later" class="btn btn--quiet" autofocus>${t("Not yet")}</button></div>
  </form>`;
}

/**
 * Affiche la fenêtre d'un jeune. Le libérer demande un deuxième clic.
 * @returns {Promise<string | null>} choix « id|sort|club » pour academyExitAction, ou null si elle est fermée sans décision
 */
export async function askYoungFuture(p) {
  dialog ??= document.body.appendChild(Object.assign(document.createElement("dialog"), { className: "release-dialog young-exit-dialog" }));
  dialog.innerHTML = youngChoiceHTML(p);
  const release = dialog.querySelector('button[value="release"]');
  release.addEventListener("click", (e) => {
    if (release.dataset.sure) return;
    e.preventDefault();
    release.dataset.sure = "1";
    release.textContent = t("Confirm: he leaves");
    release.classList.add("btn--danger");
  });
  await new Promise((done) => {
    dialog.onclose = () => done(undefined);
    dialog.returnValue = "";
    dialog.showModal();
  });
  const kind = dialog.returnValue;
  if (!kind || kind === "later") return null;
  return [p.id, kind, dialog.querySelector(`select[data-young-club="${kind}"]`)?.value ?? ""].join("|");
}

/**
 * Demande une décision pour chaque jeune qui l'attend, et une réponse au gros chèque reçu. À appeler avant de fermer le mercato.
 * @returns {Promise<boolean>} vrai si plus aucun jeune n'attend de décision
 */
export async function settleYoungExits() {
  const next = () => pendingYouthOffer()?.p ?? everyLeaver()[0];
  for (let p = next(); p; p = next()) {
    const choice = await askYoungFuture(p);
    if (!choice) return false;
    const error = academyExitAction(choice);
    if (error) alert(tr(error));
  }
  return true;
}
