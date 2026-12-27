// Offre surprise (Gauthier, 27/12/2026) : quand l'utilisateur termine son mercato, un club peut tenter une dernière offre.
// Accepter ou refuser sur place ; fermée sans réponse, elle attend dans « Offres reçues ». Règle : surpriseOffer (domain/market/transferWindow.js).
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { acceptTransfer, drawSurpriseOffer, refuseTransfer } from "../../app/career.js";
import { faceHTML } from "../components/face.js";
import { playerNameHTML } from "../components/flag.js";
import { logoHTML } from "../components/logo.js";
import { teamLinkHTML } from "../components/teamLink.js";

let dialog = null;

/** Tire l'offre surprise et attend la réponse. À appeler juste avant de fermer le mercato. */
export async function askSurpriseOffer() {
  const offer = drawSurpriseOffer();
  if (!offer) return;
  const p = state.players[offer.playerId], club = teamById(offer.toTeamId);
  dialog ??= document.body.appendChild(Object.assign(document.createElement("dialog"), { className: "release-dialog surprise-dialog" }));
  dialog.innerHTML = `<form method="dialog" class="release-form">
    <div class="surprise-top"><span class="fx">${faceHTML(p, "xl")}</span>${logoHTML(club)}</div>
    <h2>${t("Wait! {club} wants {player}", { club: teamLinkHTML(club), player: playerNameHTML(p) })}</h2>
    <p>${t("One last offer before your transfer window closes: {total} for you ({fee} of fee and {salary} of salary paid back).", { total: `<b>${esc(formatMoney(offer.total))}</b>`, fee: esc(formatMoney(offer.fee)), salary: esc(formatMoney(offer.salaryLeft)) })}</p>
    <div class="release-actions"><button value="refuse" class="btn btn--secondary" autofocus>${t("Refuse")}</button><button value="accept" class="btn btn--primary">${t("Accept")}</button></div>
  </form>`;
  await new Promise((done) => {
    dialog.onclose = () => done(undefined);
    dialog.returnValue = "";
    dialog.showModal();
  });
  const answer = { accept: acceptTransfer, refuse: refuseTransfer }[dialog.returnValue];
  const error = answer?.(offer.id);
  if (error) alert(tr(error));
}
