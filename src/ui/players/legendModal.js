// @ts-check
// Animation de légende (docs/design.md, section 8) : un joueur devient légende du club, ou gagne son 2e ou 3e titre mondial.
// Son maillot monte sous le projecteur, puis une étoile par titre se pose au-dessus. Même décor que les adieux
// (retirementModal.js). Une carte par joueur, une seule fois par intersaison (career.legendsSeen).
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
import { playerNameHTML } from "../components/flag.js";
import { legendReason } from "../club/legendText.js";
import { teamLinkHTML } from "../components/teamLink.js";
import { jerseyHTML, spotlightHTML } from "./retirementModal.js";
import { faceHTML } from "../components/face.js";

/** @typedef {import("../../domain/players/legends.js").Legend} Legend */

/** @type {HTMLDialogElement | null} */
let dialog = null;

const STAR = '<svg viewBox="0 0 24 24"><path d="m12 2 3 6.6 7.1.8-5.3 4.8 1.5 7.1L12 17.7l-6.3 3.6 1.5-7.1L1.9 9.4 9 8.6z"/></svg>';

/** Une étoile par titre ; la dernière, celle qui vient d'être gagnée, se pose plus fort. */
function starsHTML(/** @type {number} */ count) {
  const stars = Array.from({ length: count }, (_, i) => `<span style="--i:${i}"${i === count - 1 ? ` class="is-new"` : ""}>${STAR}</span>`);
  return `<div class="lg-stars" role="img" aria-label="${esc(t("{n} world titles", { n: count }))}">${stars.join("")}</div>`;
}

/** Phrase principale. Le nom du club reste cliquable. */
function storyHTML(/** @type {Legend} */ l) {
  if (!l.titles) return `${teamLinkHTML(l.teamId, { fallback: l.teamName })} · ${esc(legendReason(l))}`;
  const mark = "\u0001team\u0001";
  const text = l.titles >= 3
    ? t("{name} wins a third world title. Nobody at {team} will forget this name.", { name: l.name, team: mark })
    : t("{name} wins a second world title and writes a page of the history of {team}.", { name: l.name, team: mark });
  return esc(text).replace(mark, teamLinkHTML(l.teamId, { fallback: l.teamName }));
}

/** Départ à la retraite : le joueur s'arrête sur ce titre, ou la promesse du jour où il partira. */
const farewell = (/** @type {Legend} */ l) => (state.career.retired?.[l.id]
  ? l.titles ? t("Retires as a world champion: the shirt goes up to the rafters today.") : t("He retires today: his shirt goes up to the rafters.")
  : l.reasons ? t("On the day of retirement, this shirt will hang from the club's rafters.") : "");

/** Une carte de légende (exportée pour tests/players/legends.test.js). */
export function legendCardHTML(/** @type {Legend} */ l, index = 0, count = 1) {
  return `<form method="dialog" class="rm-card is-legend">
    <p class="event-tag rm-tag"><span>${t(l.reasons ? "Club legend" : "World champion again")}</span>${count > 1 ? `<span class="event-count">${index + 1} / ${count}</span>` : ""}</p>
    ${l.titles ? starsHTML(l.titles) : ""}
    ${jerseyHTML(l)}
    <h2 class="rm-title">${t(!l.titles ? "A new club legend" : l.titles >= 3 ? "Three times world champion" : "Two times world champion")}</h2>
    <div class="face-center">${faceHTML(l, "m")}</div>
    <p class="rm-name">${playerNameHTML(l)}</p>
    <p class="event-text">${storyHTML(l)}</p>
    ${l.titles && l.reasons ? `<p class="event-text">${esc(t("Club legend"))} : ${esc(legendReason(l))}</p>` : ""}
    ${farewell(l) ? `<p class="rm-next"><b>${esc(farewell(l))}</b></p>` : ""}
    <div class="event-actions">
      <button value="next" class="btn btn--primary" autofocus>${index === count - 1 ? t("Continue") : t("Next")}</button>
    </div>
  </form>`;
}

/** Ouvre la file des légendes de l'intersaison, si elle n'a pas encore été vue. À appeler après chaque rendu de l'accueil. */
export function showLegends() {
  const career = state.career;
  const last = career?.history?.at(-1);
  if (dialog?.open || !last?.legends?.length || career.market?.window !== "postWorlds" || career.legendsSeen === last.season) return;
  const other = document.querySelector("dialog[open]");
  if (other) {
    other.addEventListener("close", () => setTimeout(showLegends, 0), { once: true });
    return;
  }
  career.legendsSeen = last.season;
  openQueue(last.legends);
}

function openQueue(/** @type {Legend[]} */ list) {
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "retirement-dialog legend-dialog";
    dialog.dataset.legend = "true";
    document.body.append(dialog);
  }
  const d = dialog;
  let i = 0;
  const showCard = () => {
    d.innerHTML = spotlightHTML() + legendCardHTML(list[i], i, list.length);
    d.returnValue = "";
    d.showModal();
  };
  d.onclose = () => {
    if (d.returnValue === "next" && ++i < list.length) showCard();
  };
  showCard();
}
