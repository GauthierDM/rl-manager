// @ts-check
// Sorties de l'académie : promotion, vente, prêt, limite d'âge, et coach d'académie.
import { state } from "../../app/state.js";
import { ACADEMY, LOANS } from "../rules/economy.js";
import { PERSONALITY, PRO_MIN_AGE } from "../rules/playerRules.js";
import { academyLoyalRoll, markFirstClub, traitOf } from "../players/personality.js";
import { moraleOf } from "../players/morale.js";
import { homegrownDemand } from "./homegrownPay.js";
import { isOrg, newContract, ovrOf } from "../players/players.js";
import { lineupIds, rosterTarget, teamRating } from "../clubs/lineup.js";
import { academyCoachChoices, addAlumnus, asFreeProspect, freeAcademyCoach, hireAcademyCoachFrom, isGraduate } from "./academyShared.js";
import { transferFee } from "../market/marketShared.js";
import { loanRefusal, startLoan } from "../market/loans.js";
import { academyRecordsOf, recordPromotion } from "./academyRecords.js";
import { academyOf, keepLists, liveWorld, userTeam } from "./academyCore.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./academyShared.js").Academy} Academy */

/** Jeunes qui ont dépassé l'âge de l'académie (ACADEMY.maxAge) : à signer ou à laisser partir pendant le mercato. */
export const agedOutKids = () => academyOf()?.players.filter((p) => p.age > ACADEMY.maxAge) ?? [];

/** Jeunes sur le point de quitter l'académie, trop âgés ou trop forts : l'utilisateur décide avant la fin du mercato. */
export const academyLeavers = () => academyOf()?.players.filter((p) => p.age > ACADEMY.maxAge || isGraduate(p)) ?? [];

/**
 * Moral d'un jeune à l'âge limite : temps de jeu sur le circuit pendant sa dernière saison (comparé au jeune
 * qui a le plus joué), et fidélité. Posé sur p.morale (fiche joueur, choix de le signer).
 * @param {Player[]} aged
 * @param {Player[]} squad toute l'académie (référence de temps de jeu)
 */
export function setAgedExitMorale(aged, squad) {
  const logs = squad.flatMap((p) => /** @type {any} */ (p).academyLog ?? []);
  const last = Math.max(0, ...logs.map((l) => l.season));
  const played = (/** @type {any} */ p) => (p.academyLog ?? []).filter((/** @type {any} */ l) => l.season === last).length;
  const most = Math.max(1, ...squad.map(played));
  const { baseMorale, play, loyalBonus } = ACADEMY.agedExit;
  for (const p of aged) {
    const loyal = traitOf(p) === "loyal" ? loyalBonus : 0;
    /** @type {any} */ (p).morale = Math.max(0, Math.min(100, Math.round(baseMorale + (play * played(p)) / most + loyal)));
  }
}

/** Chance cachée qu'un jeune à l'âge limite refuse de signer, selon son moral (nulle à partir de calmMorale). */
export function agedRefusalChance(/** @type {Player} */ p) {
  const { calmMorale, maxRefusal } = ACADEMY.agedExit;
  return Math.max(0, Math.min(1, (calmMorale - moraleOf(p)) / calmMorale)) * maxRefusal;
}

/** Libère un jeune de l'académie : il redevient un prospect libre (sortie validée s'il a passé l'âge limite). */
export function releaseFromAcademy(/** @type {string} */ id) {
  const academy = academyOf();
  const p = academy?.players.find((/** @type {Player} */ x) => x.id === id);
  if (!academy || !p) return { error: "Unknown academy player." };
  academy.players = academy.players.filter((x) => x !== p);
  addAlumnus(academy, p, state.career.season, p.age > ACADEMY.maxAge ? "aged" : "released");
  (state.career.prospects ??= []).push(asFreeProspect(p));
  return {};
}

/**
 * Monte un jeune de l'académie dans le roster principal (contrat pro à ses prétentions : finances du club et mentalité).
 * Verrou : 13 ans minimum (limite Psyonix) ; un plus jeune ne joue qu'en promotion d'urgence sur blessure.
 */
export function promoteFromAcademy(/** @type {string} */ id, rng = Math.random) {
  const academy = academyOf();
  const team = userTeam();
  const p = academy?.players.find((/** @type {Player} */ x) => x.id === id);
  if (!academy || !team || !p) return { error: "Unknown academy player." };
  if (p.age < PRO_MIN_AGE) return { error: `Too young to sign a pro contract (${PRO_MIN_AGE} minimum).` };
  // À l'âge limite, son moral décide : malheureux à l'académie, il peut refuser et partir (Gauthier 04/12/2026).
  if (p.age > ACADEMY.maxAge && rng() < agedRefusalChance(p)) {
    releaseFromAcademy(p.id);
    return { error: `${p.name} refuses to sign: unhappy with his time at the academy, he leaves as a free agent.` };
  }
  // Effectif illimité : au-delà des 3 titulaires et du remplaçant, il commence en réserve (sim/lineup.js).
  academy.players = academy.players.filter((x) => x !== p);
  addAlumnus(academy, p, state.career.season, "promoted");
  recordPromotion(academyRecordsOf(state.career), team.id, p, state.career.season, ovrOf(p)); // bilan de l'académie (fiche équipe)
  p.teamId = team.id;
  p.teamName = team.name;
  // Prétentions alignées sur les finances du club et sa mentalité (homegrownPay.js), calculées avant qu'il devienne pro.
  const { salary } = homegrownDemand(p, team);
  p.contract = { ...newContract(rng, p, team.id, true, team.region), salary };
  // Formé dans ton académie : ton équipe est son club formateur, et il y devient souvent fidèle (tirage fixe, affiché avant).
  markFirstClub(p, team.id, () => academyLoyalRoll(p), PERSONALITY.academyLoyalChance, true);
  state.players[p.id] = p;
  team.playerIds.push(p.id);
  team.rating = teamRating(team, state.players);
  return {};
}

// ---------- Sortie à 75 d'OVR : promu, prêté ou vendu (Gauthier 03/12/2026) ----------

/** Jeunes de l'utilisateur trop forts pour l'académie (ACADEMY.graduateOvr) : ils doivent la quitter pendant la fenêtre. */
export const academyGraduates = () => academyOf()?.players.filter(isGraduate) ?? [];

/** OVR du plus faible titulaire d'une équipe (0 sans titulaire). */
const weakestStarterOvr = (/** @type {any} */ team) => {
  const ovrs = lineupIds(team, state.players).map((id) => ovrOf(state.players[id]));
  return ovrs.length ? Math.min(...ovrs) : 0;
};

/**
 * Clubs IA prêts à acheter un jeune diplômé, le plus intéressé d'abord : une org qui peut payer l'indemnité et une saison
 * de salaire, avec de la place (réserve comprise) ; d'abord celles où il serait titulaire, puis les plus riches.
 * @param {Player} p
 * @returns {{ teamId: string, name: string, region: string, fee: number, salary: number, starter: boolean }[]}
 */
export function graduateBuyers(p) {
  const userId = state.career.userTeamId;
  const budgets = state.career.budgets ?? {};
  const fee = Math.round(transferFee(p) * ACADEMY.graduateSaleFactor);
  return state.teams
    .filter((t) => t.id !== userId && isOrg(t) && t.playerIds.length < rosterTarget(t) + LOANS.aiReserveMax)
    .map((t) => ({
      teamId: t.id, name: t.name, region: t.region, fee, salary: newContract(() => 0, p, t.id, true, t.region).salary,
      starter: t.playerIds.length < rosterTarget(t) || ovrOf(p) > weakestStarterOvr(t), budget: budgets[t.id] ?? 0,
    }))
    .filter((b) => b.budget >= b.fee + b.salary)
    .sort((a, b) => Number(b.starter) - Number(a.starter) || b.budget - a.budget)
    .map(({ budget, ...b }) => b);
}

/** Contrat pro que le jeune signerait chez l'utilisateur (prêt), sans toucher au joueur. */
const userProContract = (/** @type {Player} */ p, rng = Math.random) => newContract(rng, p, state.career.userTeamId, true, userTeam()?.region);

/** Clubs qui accepteraient le jeune en prêt une fois passé pro (mêmes règles qu'un prêt de la réserve, loans.js). */
export function graduateLoanHosts(/** @type {Player} */ p) {
  const userId = state.career.userTeamId;
  const kid = { ...p, teamId: userId, contract: userProContract(p, () => 0) };
  const world = { players: state.players, teams: state.teams, prospects: [] };
  return state.teams
    .filter((t) => t.id !== userId && !loanRefusal(/** @type {any} */ (world), kid, /** @type {any} */ (t), state.career.budgets ?? {}))
    .sort((a, b) => (a.region === p.region ? 0 : 1) - (b.region === p.region ? 0 : 1) || teamRating(a, state.players) - teamRating(b, state.players))
    .map((t) => ({ teamId: t.id, name: t.name, region: t.region }));
}

/**
 * Vend un jeune diplômé à un club IA (buyerId, sinon le plus intéressé) : il signe un contrat pro chez lui,
 * l'indemnité va au club de l'utilisateur. Renvoie { error } ou { fee, buyerName }.
 */
export function sellGraduate(/** @type {string} */ id, /** @type {string} */ buyerId = "", rng = Math.random) {
  const academy = academyOf();
  const p = academy?.players.find((/** @type {Player} */ x) => x.id === id);
  if (!academy || !p) return { error: "Unknown academy player." };
  if (!isGraduate(p)) return { error: `Only a young player with ${ACADEMY.graduateOvr} OVR or more can be sold from the academy.` };
  const offer = graduateBuyers(p).find((b) => !buyerId || b.teamId === buyerId);
  const buyer = offer && state.teams.find((t) => t.id === offer.teamId);
  if (!offer || !buyer) return { error: "No club wants to buy him right now." };
  const budgets = state.career.budgets;
  budgets[buyer.id] -= offer.fee;
  budgets[state.career.userTeamId] += offer.fee;
  academy.players = academy.players.filter((x) => x !== p);
  addAlumnus(academy, p, state.career.season, "sold");
  p.teamId = buyer.id;
  p.teamName = buyer.name;
  p.contract = newContract(rng, p, buyer.id, true, buyer.region);
  state.players[p.id] = p;
  buyer.playerIds.push(p.id);
  buyer.rating = teamRating(buyer, state.players);
  return { fee: offer.fee, buyerName: buyer.name };
}

/**
 * Prête un jeune diplômé : il passe pro chez l'utilisateur (contrat au prix du marché du club) et part aussitôt
 * jusqu'à la fin de la saison chez hostId (sinon le club le plus intéressé), comme un prêt de la réserve.
 */
export function loanGraduate(/** @type {string} */ id, /** @type {string} */ hostId = "", rng = Math.random) {
  const academy = academyOf();
  const p = academy?.players.find((/** @type {Player} */ x) => x.id === id);
  if (!academy || !p) return { error: "Unknown academy player." };
  if (!isGraduate(p)) return { error: `Only a young player with ${ACADEMY.graduateOvr} OVR or more can be loaned from the academy.` };
  const pick = graduateLoanHosts(p).find((h) => !hostId || h.teamId === hostId);
  const host = pick && state.teams.find((t) => t.id === pick.teamId);
  if (!host) return { error: "No club would take him on loan right now." };
  const res = promoteFromAcademy(id, rng);
  if (res.error) return res;
  const alumnus = academy.alumni?.[0];
  if (alumnus?.id === p.id) alumnus.kind = "loaned"; // parcours : prêté plutôt que promu
  startLoan(/** @type {any} */ ({ players: state.players, teams: state.teams, prospects: state.career.prospects ?? [] }), p, /** @type {any} */ (host), state.career.season);
  return { hostName: host.name };
}

/**
 * Fin du mercato (app/career.js finishUserWindow) : les jeunes diplômés encore à l'académie sont vendus au club
 * le plus intéressé, ou promus dans le roster (réserve) si personne n'en veut. Renvoie ce qui s'est passé.
 */
export function resolveGraduates(rng = Math.random) {
  /** @type {{ id: string, name: string, kind: "sold" | "promoted", team: string, fee: number }[]} */
  const done = [];
  for (const p of academyGraduates()) {
    const sold = sellGraduate(p.id, "", rng);
    if (!("error" in sold)) {
      done.push({ id: p.id, name: p.name, kind: "sold", team: sold.buyerName ?? "", fee: sold.fee ?? 0 });
      continue;
    }
    if (!promoteFromAcademy(p.id, rng).error) done.push({ id: p.id, name: p.name, kind: "promoted", team: userTeam()?.name ?? "", fee: 0 });
  }
  return done;
}

/** Fin du mercato : un jeune à l'âge limite que l'utilisateur n'a ni signé ni laissé partir quitte l'académie. */
export function resolveAgedOut() {
  const names = agedOutKids().map((p) => p.name);
  for (const p of agedOutKids()) releaseFromAcademy(p.id);
  return names;
}

// ---------- Fermeture par l'utilisateur, pour faire des économies (Gauthier, 28/12/2026) ----------

/** @typedef {"promote" | "sell" | "release"} KidFate */

/** Ce que l'utilisateur peut faire d'un jeune en fermant : le libérer, le promouvoir (13 ans et plus), ou le vendre s'il est assez fort. @returns {KidFate[]} */
export const closingFates = (/** @type {Player} */ p) => /** @type {KidFate[]} */ ([
  "release", ...(p.age >= PRO_MIN_AGE ? ["promote"] : []), ...(isGraduate(p) && graduateBuyers(p).length ? ["sell"] : []),
]);

/** Pourquoi l'académie ne peut pas fermer, ou null : seulement entre deux saisons, pour ne pas casser le circuit. */
export function closingRefusal() {
  if (!academyOf()) return "Your team has no academy.";
  return state.career.currentRun || !["preseason", "postWorlds"].includes(state.career.market?.window) ? "The academy can only close between two seasons." : null;
}

/** Ferme l'académie : jeunes restants et coach libres. Les anciens sont gardés pour une réouverture (academyPast), le palmarès est à part. */
export function shutAcademy() {
  const { career } = state, academy = academyOf();
  if (!academy) return;
  for (const p of [...academy.players]) releaseFromAcademy(p.id);
  const world = liveWorld();
  freeAcademyCoach(world, academy);
  keepLists(world);
  career.academyPast = { left: academy.left ?? [], ...(academy.alumni ? { alumni: academy.alumni } : {}) };
  career.academy = null;
}

/**
 * Ferme l'académie de l'utilisateur. fates : sort choisi pour chaque jeune ; sans choix, ou si le choix échoue, il part libre.
 * @param {Record<string, KidFate>} [fates]
 */
export function closeAcademy(fates = {}, rng = Math.random) {
  const refusal = closingRefusal();
  if (refusal) return { error: refusal };
  for (const p of [...(academyOf()?.players ?? [])]) {
    if (!closingFates(p).includes(fates[p.id])) continue;
    if (fates[p.id] === "promote") promoteFromAcademy(p.id, rng);
    else if (fates[p.id] === "sell") sellGraduate(p.id, "", rng);
  }
  shutAcademy();
  return {};
}

// ---------- Coach d'académie (2e coach de la structure) ----------

/** Coachs libres proposés pour l'académie (les meilleurs et le moins cher). */
export const academyCoachCandidates = () => (academyOf() && !academyOf()?.coach ? academyCoachChoices(state.career.coachPool ?? []) : []);

/** Engage un coach libre comme coach d'académie. */
export function hireAcademyCoach(/** @type {string} */ id) {
  const academy = academyOf();
  if (!academy) return { error: "Found the academy first." };
  if (academy.coach) return { error: "Your academy already has a coach." };
  const coach = academyCoachCandidates().find((c) => c.id === id);
  if (!coach) return { error: "This coach is no longer available." };
  const world = liveWorld();
  hireAcademyCoachFrom(world, academy, coach);
  keepLists(world);
  return {};
}

/** Le coach d'académie s'en va (il redevient un coach libre). */
export function releaseAcademyCoach() {
  const academy = academyOf();
  if (!academy?.coach) return { error: "Your academy has no coach." };
  const world = liveWorld();
  freeAcademyCoach(world, academy);
  keepLists(world);
  return {};
}
