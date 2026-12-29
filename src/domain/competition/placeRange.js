// @ts-check
// Places partagées (Gauthier, 26/12/2026) : les équipes sorties au même tour ont la même place, sans départage.
// L'ordre interne d'un `ranking` reste celui du moteur ; ici, la tranche à afficher.

/** @typedef {"open" | "openLong" | "openDirect" | "major" | "worlds" | "kickoff" | "ewc" | "challengers" | "cup"} EventKind cup : tournoi hors circuit, élimination directe */

/** Dernière place de chaque tranche. */
const ENDS = /** @type {Record<EventKind, number[]>} */ ({
  // Playoffs comme au Major. Puis Lower tours 2 et 1 des groupes, phase suisse des qualifs, leurs deux tours de Lower.
  open: [1, 2, 4, 6, 8, 12, 16, 32, 48, 64],
  // Opens 2, 3, 5 et 6 : 72 équipes, un tour de Lower de plus en qualifs.
  openLong: [1, 2, 4, 6, 8, 12, 16, 32, 40, 56, 72],
  // Opens joués avant le 26/12/2026 : élimination directe, rien ne départage les quatre perdants des quarts.
  openDirect: [1, 2, 4, 8, 12, 16, 32, 48, 64],
  // Playoffs à double élimination : quart du Lower (5-6), tour 1 du Lower (7-8), 3es puis 4es de groupe.
  major: [1, 2, 4, 6, 8, 12, 16],
  worlds: [1, 2, 4, 6, 8, 12, 16, 18, 20],
  kickoff: [1, 2, 4, 6, 8],
  // Esports World Cup : petite finale, quarts, puis les deux tours de Lower des groupes.
  ewc: [1, 2, 3, 4, 8, 12, 16],
  // Utopia Cup : au-delà du top 8, le classement de la phase suisse départage tout le monde.
  challengers: [1, 2, 4, 8, ...Array.from({ length: 24 }, (_, i) => i + 9)],
  cup: [1, 2, 4, 8, 16],
});

/** Tranche d'une place (1 = vainqueur). @returns {[number, number]} */
export function placeRange(/** @type {EventKind} */ kind, /** @type {number} */ place) {
  const i = ENDS[kind].findIndex((end) => place <= end);
  return i < 0 ? [place, place] : [i ? ENDS[kind][i - 1] + 1 : 1, ENDS[kind][i]];
}

/** Tranche d'une place dans un tournoi joué. @param {EventKind} kind @param {any} event @param {number} place */
export function eventRange(kind, event, place) {
  if (kind !== "open") return placeRange(kind, place);
  return placeRange(!event?.hybrid ? "openDirect" : event.qualifier?.size === 72 ? "openLong" : "open", place);
}
