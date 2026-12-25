// Potentiel affiché : exact pour les joueurs connus, fourchette pour les autres (domain/market/scouting.js).
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state } from "../../app/state.js";
import { knownPotential, estimatedPotential } from "../../domain/market/scouting.js";
import { ratingPill } from "./teamLink.js";

const homeRegion = () => state.teams.find((x) => x.id === state.career?.userTeamId)?.region ?? null;
const rangeOf = (p) => knownPotential(state.career, p, homeRegion());

/** « 91 », ou « 84–92 » pour un joueur peu connu. */
export function potText(p) {
  const r = rangeOf(p);
  return r.exact ? String(r.lo) : `${r.lo}–${r.hi}`;
}
/** Même valeur dans la pastille colorée des notes. */
export function potPill(p) {
  const r = rangeOf(p);
  if (r.exact) return ratingPill(r.lo);
  return `<span class="ovr pot-range" title="${esc(t("Estimate: a scout or a trial makes it more precise."))}">${r.lo}–${r.hi}</span>`;
}
export const potSort = (p) => estimatedPotential(state.career, p, homeRegion());
export const potKnown = (p) => rangeOf(p).exact;
