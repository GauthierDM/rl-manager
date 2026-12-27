// Jeune de l'académie sur le point de partir, à cause de son âge ou de son général (Gauthier, 27/12/2026).
// Une pop-up par jeune quand l'utilisateur termine son mercato : le signer, le vendre, le prêter ou le laisser partir.
// Fermée sans réponse, le mercato reste ouvert et la saison attend. Règle : academyLeavers (domain/academy/academyExits.js).
import { esc, formatMoney } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { teamById, state } from "../../app/state.js";
import { academyExitAction, promoteAcademyPlayer, releaseAcademyPlayer } from "../../app/career.js";
import { academyLeavers, agedRefusalChance, graduateBuyers, graduateLoanHosts } from "../../domain/academy/academy.js";
import { isGraduate } from "../../domain/academy/academyShared.js";
import { homegrownDemand } from "../../domain/academy/homegrownPay.js";
import { ovrOf } from "../../domain/players/players.js";
import { ACADEMY } from "../../domain/rules/economy.js";
import { faceHTML } from "../components/face.js";
import { playerNameHTML } from "../components/flag.js";
import { potPill } from "../components/potential.js";
import { ratingPill } from "../components/teamLink.js";

const CLUBS_SHOWN = 6; // clubs proposés dans le menu, pour la vente et pour le prêt

let dialog = null;

/** Clubs prêts à acheter ou à accueillir un jeune trop fort, en options de menu (valeur « sell|club » ou « loan|club »). */
export function exitOptionsHTML(p) {
  const sales = graduateBuyers(p).slice(0, CLUBS_SHOWN)
    .map((b) => `<option value="sell|${esc(b.teamId)}">${esc(t("Sell to {team} ({region}) for {fee}", { team: b.name, region: b.region, fee: formatMoney(b.fee) }))}</option>`);
  const loans = graduateLoanHosts(p).slice(0, CLUBS_SHOWN)
    .map((h) => `<option value="loan|${esc(h.teamId)}">${esc(t("Loan to {team} ({region})", { team: h.name, region: h.region }))}</option>`);
  return [...sales, ...loans].join("");
}

function exitHTML(p) {
  const strong = isGraduate(p);
  const why = strong
    ? t("With {ovr} OVR, he is too strong for the academy. The season resumes once you have decided.", { ovr: Math.round(ovrOf(p)) })
    : t("At {age}, he is over the academy age limit ({max}). The season resumes once you have decided.", { age: p.age, max: ACADEMY.maxAge });
  const mayRefuse = p.age > ACADEMY.maxAge && agedRefusalChance(p) > 0;
  const clubs = strong ? exitOptionsHTML(p) : "";
  const { salary } = homegrownDemand(p, teamById(state.career.userTeamId));
  return `<form method="dialog" class="release-form">
    <div class="surprise-top"><span class="fx">${faceHTML(p, "xl")}</span></div>
    <h2>${t("{player} is about to leave your academy", { player: playerNameHTML(p) })}</h2>
    <p>${t("{age} y.o.", { age: p.age })} · OVR ${ratingPill(Math.round(ovrOf(p)))} · ${t("Potential")} ${potPill(p)}</p>
    <p>${why}</p>
    ${mayRefuse ? `<p class="release-warning">${t("He is not happy at the academy: he may refuse to sign and leave.")}</p>` : ""}
    ${clubs ? `<div class="young-exit-clubs"><select name="club" aria-label="${esc(t("Sale or loan of {name}", { name: p.name }))}">${clubs}</select><button value="club" class="btn btn--secondary">${t("Confirm")}</button></div>` : ""}
    <div class="release-actions">
      <button value="later" class="btn btn--quiet" autofocus>${t("Not yet")}</button>
      <button value="release" class="btn btn--secondary">${t("Let him go")}</button>
      <button value="sign" class="btn btn--primary">${t("Sign him for {cost} per season", { cost: esc(formatMoney(salary)) })}</button>
    </div>
  </form>`;
}

/** Affiche la pop-up d'un jeune et applique le choix. Renvoie faux si elle est fermée sans décision. */
async function askYoungExit(p) {
  dialog ??= document.body.appendChild(Object.assign(document.createElement("dialog"), { className: "release-dialog young-exit-dialog" }));
  dialog.innerHTML = exitHTML(p);
  await new Promise((done) => {
    dialog.onclose = () => done(undefined);
    dialog.returnValue = "";
    dialog.showModal();
  });
  const club = dialog.querySelector("select")?.value;
  const actions = {
    sign: () => promoteAcademyPlayer(p.id),
    release: () => releaseAcademyPlayer(p.id),
    club: () => academyExitAction(`${p.id}|${club}`),
  };
  const act = actions[dialog.returnValue];
  if (!act) return false;
  const error = act();
  if (error) alert(tr(error));
  return true;
}

/**
 * Demande une décision pour chaque jeune sur le point de partir. À appeler avant de fermer le mercato.
 * @returns {Promise<boolean>} vrai si plus aucun jeune n'attend de décision
 */
export async function settleYoungExits() {
  for (let p = academyLeavers()[0]; p; p = academyLeavers()[0]) if (!(await askYoungExit(p))) return false;
  return true;
}
