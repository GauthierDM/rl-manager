import { teamById } from "../../app/state.js";
import { esc } from "../../shared/format.js";
import { t, tr } from "../../shared/i18n/i18n.js";
import { logoHTML } from "./logo.js";
import { teamLinkHTML } from "./teamLink.js";

// Ligne de match compacte (Open, groupes) : équipe A, score, équipe B.
// m : { label, bestOf, teamA, teamB, scoreA, scoreB, winnerId }
export function matchCardHTML(m, uid, status = "", showLabel = true) {
  const a = teamById(m.teamA), b = teamById(m.teamB);
  const aWon = m.winnerId === m.teamA;
  const mine = m.teamA === uid || m.teamB === uid;
  const lost = mine && m.winnerId && m.winnerId !== uid;
  const sweep = Math.min(m.scoreA, m.scoreB) === 0;
  const meta = [`Bo${m.bestOf}`, status || (sweep ? t("Clean sweep") : "")].filter(Boolean).join(", ");

  const side = (t, cls, won) =>
    `<div class="mcard-side ${cls}${won ? " won" : ""}">${logoHTML(t)}<span class="mcard-team">${teamLinkHTML(t)}</span></div>`;

  const head = showLabel ? `<div class="mcard-head"><span>${esc(tr(m.label))}</span><span>${esc(meta)}</span></div>` : "";
  return `<div class="mcard${mine ? " mine" : ""}${lost ? " is-lost" : ""}" title="${esc(meta)}">
    ${head}
    <div class="mcard-body">
      ${side(a, "a", aWon)}
      <div class="mcard-score">
        <span class="${aWon ? "" : "dim"}">${m.scoreA}</span><i>-</i><span class="${aWon ? "dim" : ""}">${m.scoreB}</span>
      </div>
      ${side(b, "b", !aWon)}
    </div>
  </div>`;
}
