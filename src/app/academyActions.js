// Actions de l'académie et primes de performance.
import { state } from "./state.js";
import { turnPro } from "../domain/clubs/myTeam.js";
import { snapshotWorld } from "../infra/persistence/careerStore.js";
import { ROSTER } from "../domain/rules/playerRules.js";
import {
  academyKindOf, academyOf, acceptYouthOffer, bidForAcademyKid, bidForYoung, callUpFromAcademy, closeAcademy, counterOfferYoung, foundAcademy, fundAcademy, hireAcademyCoach, hireRetiree, inAcademy, keepInAcademy, loanKid, moveAcademy, openOutpost, promoteFromAcademy, raiseYouthOffer, refuseYouthOffer, releaseAcademyCoach, releaseFromAcademy, resetAcademyRoles, sellGraduate, sendBackToAcademy, setAcademyRole, signYoungPro, stopSponsoring,
} from "../domain/academy/academy.js";
import { sendAmbassador } from "../domain/regions/ambassador.js";
import { windowIsOpen } from "./marketWindow.js";

// ---------- Académie (sim/academy.js) ----------

/** Académie affichée dans l'onglet : la principale ou l'antenne. Les actions de l'onglet portent sur elle. @type {"main" | "outpost"} */
let viewed = "main";
export const viewAcademy = (/** @type {"main" | "outpost"} */ kind) => void (viewed = kind);
export const viewedAcademy = () => (viewed === "outpost" && state.career?.outpost ? "outpost" : "main");

// Une action qui renvoie { error } ; les rosters sont resauvegardés ensuite. Renvoie le message d'erreur, ou null.
const clubAction = (action, kind = viewedAcademy()) => {
  const res = inAcademy(kind, action);
  snapshotWorld(state.career);
  return res?.error ?? null;
};

// region : région où l'académie recrute (absente : celle de l'équipe).
export const createAcademy = (region) => clubAction(() => foundAcademy(region));

// Passage pro de l'équipe My Team (domain/clubs/myTeam.js).
export const turnProAction = (orgName) => clubAction(() => turnPro({ orgName }));

// Recruter ou promouvoir change l'effectif : seulement pendant une fenêtre de transferts. Libérer un jeune, tout le temps.
// Offre pour un jeune (prospect de moins de 13 ans ou jeune de 13 ans et plus) : contrat d'attente de `salary` par saison.
export const bidAcademyPlayer = (id, salary) => (windowIsOpen() ? clubAction(() => bidForYoung(id, salary)) : "The transfer window is closed.");

export const releaseAcademyPlayer = (id) => clubAction(() => releaseFromAcademy(id), academyKindOf(id));

export const hireAcademyCoachAction = (id) => (windowIsOpen() ? clubAction(() => hireAcademyCoach(id)) : "The transfer window is closed.");

export const hireRetireeAction = (id) => (windowIsOpen() ? clubAction(() => hireRetiree(id)) : "The transfer window is closed.");

export const releaseAcademyCoachAction = () => clubAction(() => releaseAcademyCoach());

// Promotion d'urgence : seulement pendant la saison (hors fenêtre), pour un titulaire blessé (verrou dans sim/academyShared.js).
export const callUpAcademyPlayer = (id) =>
  windowIsOpen() ? "During a transfer window, promote or sign a player instead." : clubAction(() => callUpFromAcademy(id));

export const sendBackAcademyPlayer = (id) => clubAction(() => sendBackToAcademy(id));

// Titulaires / banc au circuit académique, à tout moment : value = "id|rôle" (rôle vide = automatique).
export const setAcademyRoleAction = (value) => {
  const [id, role] = value.split("|");
  return clubAction(() => setAcademyRole(id, role ?? ""));
};

export const resetAcademyRolesAction = () => clubAction(() => resetAcademyRoles());

export function promoteAcademyPlayer(id) {
  if (!windowIsOpen()) return "The transfer window is closed.";
  return clubAction(() => {
    const res = promoteFromAcademy(id);
    // Roster complet : plus besoin des recrues proposées par la fenêtre (elles bloqueraient la saison).
    const team = state.teams.find((t) => t.id === state.career.userTeamId);
    if (!res.error && state.career.market && team.playerIds.length >= ROSTER.starters) state.career.market.candidates = [];
    return res;
  }, academyKindOf(id));
}

// Jeune pro d'un autre club envoyé dans l'académie (une tentative par fenêtre, il peut refuser).
export const signYoungProAction = (id) => (windowIsOpen() ? clubAction(() => signYoungPro(id)) : "The transfer window is closed.");

/**
 * Contre-proposition à un jeune qui vient de signer dans une académie IA (Gauthier 04/12/2026) : value = "id|montant".
 * Renvoie { signed } (true : il rejoint votre académie) ou { error }.
 */
export function counterYoungAction(/** @type {string} */ value) {
  if (!windowIsOpen()) return { error: "The transfer window is closed." };
  const [id, amount] = value.split("|");
  // La pop-up « Surenchéri » peut s'ouvrir hors de l'onglet : l'académie est celle qui a perdu l'enchère.
  const lost = inAcademy("outpost", academyOf)?.lostBids?.some((b) => b.playerId === id && !b.tried);
  const res = inAcademy(lost ? "outpost" : "main", () => counterOfferYoung(id, Number(amount)));
  snapshotWorld(state.career);
  return res;
}

/** Gros chèque pour un jeune d'une académie IA : value = "id|numéro de l'offre". Renvoie { signed } ou { error }. */
export function bidAcademyKidAction(/** @type {string} */ value) {
  if (!windowIsOpen()) return { error: "The transfer window is closed." };
  const [id, index] = value.split("|");
  const res = bidForAcademyKid(id, Number(index));
  snapshotWorld(state.career);
  return res;
}

// Payer l'académie d'une autre équipe de la région (club champion du monde), pendant une fenêtre : id du club.
export const fundAcademyAction = (teamId) => (windowIsOpen() ? clubAction(() => fundAcademy(teamId)) : "The transfer window is closed.");

// Envoyer un ambassadeur dans un pays, une fois par saison, à tout moment : code du pays.
export const sendAmbassadorAction = (country) => clubAction(() => sendAmbassador(state.career, state.teams.find((t) => t.id === state.career.userTeamId), country));

// Arrêter de payer l'entretien et le coach de l'académie d'une petite équipe, à tout moment : id de l'équipe.
export const stopSponsoringAction = (teamId) => clubAction(() => stopSponsoring(teamId));

// Déménager l'académie (une fois par saison, pendant une fenêtre) : région d'arrivée.
export const moveAcademyAction = (region) => (windowIsOpen() ? clubAction(() => moveAcademy(region)) : "The transfer window is closed.");

// Ouvrir l'antenne (academy/outpost.js), pendant une fenêtre : région à développer.
export const openOutpostAction = (region) => (windowIsOpen() ? clubAction(() => openOutpost(region), "main") : "The transfer window is closed.");

// Fermer l'académie, entre deux saisons : value = sort de chaque jeune, « id:promote,id:sell » (les autres partent libres).
export const closeAcademyAction = (value) => clubAction(() => closeAcademy(Object.fromEntries(value.split(",").filter(Boolean).map((x) => x.split(":")))));

/**
 * Avenir d'un jeune de l'académie (ui/academy/youngExitModal.js) : value = "id|promote", "id|keep", "id|loan|club",
 * "id|sell|club", "id|release", ou réponse au gros chèque d'un club : "id|offerYes", "id|offerMore", "id|offerNo". Libérer est possible à tout moment, le reste pendant une fenêtre.
 */
export function academyExitAction(/** @type {string} */ value) {
  const [id, kind, teamId] = value.split("|");
  if (kind === "release") return releaseAcademyPlayer(id);
  if (!windowIsOpen()) return "The transfer window is closed.";
  if (kind === "promote") return promoteAcademyPlayer(id);
  const actions = { keep: () => keepInAcademy(id), loan: () => loanKid(id, teamId), sell: () => sellGraduate(id, teamId), offerYes: acceptYouthOffer, offerMore: () => raiseYouthOffer(), offerNo: refuseYouthOffer };
  const action = actions[/** @type {keyof typeof actions} */ (kind)];
  return action ? clubAction(action, academyKindOf(id)) : "Unknown action.";
}
