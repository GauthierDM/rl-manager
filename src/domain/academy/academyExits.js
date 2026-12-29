// @ts-check
// Sorties de l'académie : promotion, vente, départ libre, limite d'âge, et coach d'académie. Prêts : academyLoans.js.
import { state } from "../../app/state.js";
import { ACADEMY, LOANS } from "../rules/economy.js";
import { PERSONALITY, PRO_MIN_AGE } from "../rules/playerRules.js";
import { academyLoyalRoll, markFirstClub } from "../players/personality.js";
import { homegrownDemand } from "./homegrownPay.js";
import { isOrg, newContract, ovrOf } from "../players/players.js";
import { rosterTarget, teamRating } from "../clubs/lineup.js";
import { academyCoachChoices, addAlumnus, asFreeProspect, freeAcademyCoach, hireAcademyCoachFrom, isGraduate, keepSalaryOf, mustLeave, needsDecision } from "./academyShared.js";
import { transferFee } from "../market/marketShared.js";
import { weakestStarter } from "../market/loans.js";
import { retirees, starCondition } from "./retirees.js";
import { academyRecordsOf, recordExit, recordFormerCoach, recordPromotion } from "./academyRecords.js";
import { academyOf, academyTeamId, eachAcademy, inAcademy, inOutpost, keepLists, liveWorld, userTeam } from "./academyCore.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("./academyShared.js").Academy} Academy */

/** Jeunes qui ont dépassé l'âge de l'académie (ACADEMY.maxAge) : à signer ou à laisser partir pendant le mercato. */
export const agedOutKids = () => academyOf()?.players.filter((p) => p.age > ACADEMY.maxAge) ?? [];

/** Jeunes pour qui l'utilisateur doit décider avant la fin du mercato : trop âgés, trop forts, ou plus chers à garder. */
export const academyLeavers = () => academyOf()?.players.filter(needsDecision) ?? [];

/** Les mêmes, antenne comprise. */
export const everyLeaver = () => eachAcademy(academyLeavers).flat();

/** Note le départ d'un jeune de l'utilisateur : ancien de l'académie (carnet complet) et bilan du club. */
export function noteExit(/** @type {Academy} */ academy, /** @type {Player} */ p, /** @type {import("./academyRecords.js").ExitKind} */ kind, /** @type {{ toTeamId?: string, fee?: number }} */ deal = {}) {
  const { season } = state.career;
  addAlumnus(academy, p, season, kind);
  recordExit(academyRecordsOf(state.career), academyTeamId(), p, { season, kind, ovr: ovrOf(p), ...deal });
}

/** Libère un jeune de l'académie : il redevient un prospect libre (sortie validée s'il a passé l'âge limite). */
export function releaseFromAcademy(/** @type {string} */ id, /** @type {{ closing?: boolean }} */ { closing = false } = {}) {
  const academy = academyOf();
  const p = academy?.players.find((/** @type {Player} */ x) => x.id === id);
  if (!academy || !p) return { error: "Unknown academy player." };
  academy.players = academy.players.filter((x) => x !== p);
  noteExit(academy, p, closing ? "closed" : p.age > ACADEMY.maxAge ? "aged" : "released");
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
  // Effectif illimité : au-delà des 3 titulaires et du remplaçant, il commence en réserve (sim/lineup.js).
  academy.players = academy.players.filter((x) => x !== p);
  addAlumnus(academy, p, state.career.season, "promoted");
  recordPromotion(academyRecordsOf(state.career), academyTeamId(), p, state.career.season, ovrOf(p)); // bilan de l'académie (fiche équipe)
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

// ---------- Jeune fort : gardé plus cher, vendu ou promu (Gauthier, 28/12/2026) ; prêté : academyLoans.js ----------

/**
 * Clubs IA prêts à acheter un jeune diplômé, le plus intéressé d'abord : une org qui peut payer l'indemnité et une saison
 * de salaire, avec de la place (réserve comprise) ; d'abord celles où il serait titulaire, puis les plus riches.
 * @param {Player} p
 * @returns {{ teamId: string, name: string, region: string, fee: number, salary: number, starter: boolean }[]}
 */
export function graduateBuyers(p) {
  if (inOutpost()) return []; // l'antenne forme pour le club ou pour sa région : pas de vente
  const userId = state.career.userTeamId;
  const budgets = state.career.budgets ?? {};
  const fee = Math.round(transferFee(p) * ACADEMY.graduateSaleFactor);
  return state.teams
    .filter((t) => t.id !== userId && isOrg(t) && t.playerIds.length < rosterTarget(t) + LOANS.aiReserveMax)
    .map((t) => ({
      teamId: t.id, name: t.name, region: t.region, fee, salary: newContract(() => 0, p, t.id, true, t.region).salary,
      starter: t.playerIds.length < rosterTarget(t) || ovrOf(p) > weakestStarter(/** @type {any} */ (t), state.players), budget: budgets[t.id] ?? 0,
    }))
    .filter((b) => b.budget >= b.fee + b.salary)
    .sort((a, b) => Number(b.starter) - Number(a.starter) || b.budget - a.budget)
    .map(({ budget, ...b }) => b);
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
  noteExit(academy, p, "sold", { toTeamId: buyer.id, fee: offer.fee });
  p.teamId = buyer.id;
  p.teamName = buyer.name;
  p.contract = newContract(rng, p, buyer.id, true, buyer.region);
  state.players[p.id] = p;
  buyer.playerIds.push(p.id);
  buyer.rating = teamRating(buyer, state.players);
  return { fee: offer.fee, buyerName: buyer.name };
}

/**
 * Garde à l'académie un jeune fort en lui payant ACADEMY.keepSalaries, jusqu'à ce qu'il progresse encore ou doive partir.
 * @param {string} id
 */
export function keepInAcademy(id) {
  const p = academyOf()?.players.find((x) => x.id === id);
  if (!p) return { error: "Unknown academy player." };
  if (mustLeave(p)) return { error: "He can no longer stay in the academy." };
  const salary = keepSalaryOf(p);
  if ((state.career.budgets?.[state.career.userTeamId] ?? 0) < salary) return { error: "Your club cannot afford this salary." };
  p.contract = { ...p.contract, salary: Math.max(p.contract.salary, salary) };
  return {};
}

/**
 * Fin du mercato (app/career.js finishUserWindow), pour les jeunes forts sans décision : gardés au salaire demandé s'ils peuvent
 * l'être, sinon vendus au club le plus intéressé, ou promus dans le roster (réserve) si personne n'en veut.
 */
export function resolveGraduates(rng = Math.random) {
  /** @type {{ id: string, name: string, kind: "kept" | "sold" | "promoted", team: string, fee: number }[]} */
  const done = [];
  for (const p of academyLeavers().filter(isGraduate)) {
    if (!("error" in keepInAcademy(p.id))) {
      done.push({ id: p.id, name: p.name, kind: "kept", team: userTeam()?.name ?? "", fee: 0 });
      continue;
    }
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
  if (!inOutpost() && state.career.outpost) return "Close your second academy first.";
  return state.career.currentRun || !["preseason", "postWorlds"].includes(state.career.market?.window) ? "The academy can only close between two seasons." : null;
}

/** Ferme l'académie : jeunes restants et coach libres. Les anciens sont gardés pour une réouverture (academyPast), le palmarès est à part. */
export function shutAcademy() {
  const { career } = state, academy = academyOf();
  if (!academy) return;
  for (const p of [...academy.players]) releaseFromAcademy(p.id, { closing: true });
  const world = liveWorld();
  noteCoachExit(academy);
  freeAcademyCoach(world, academy);
  keepLists(world);
  if (inOutpost()) {
    // Ses anciens rejoignent ceux de l'académie principale ; son palmarès garde sa ligne (academyTeamId).
    const main = inAcademy("main", academyOf);
    if (main && academy.alumni) main.alumni = [...(main.alumni ?? []), ...academy.alumni];
    career.outpostRegion = academy.region;
    career.outpost = null;
    return;
  }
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

/** Aspirants proposés pour l'académie (les meilleurs et le moins cher). */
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
  academy.coachSince = state.career.season;
  keepLists(world);
  return {};
}

/** Engage un ancien pro du registre des retraités (retirees.js) : prime payée tout de suite, puis son salaire chaque saison. */
export function hireRetiree(/** @type {string} */ id) {
  const academy = academyOf();
  if (!academy) return { error: "Found the academy first." };
  if (academy.coach) return { error: "Your academy already has a coach." };
  const found = retirees(state.career, state.players).find((r) => r.id === id);
  if (!found) return { error: "This coach is no longer available." };
  if (found.star && !starCondition(state.career, state.teams).met) return { error: "He will not come to your club yet." };
  const { budgets, userTeamId } = state.career;
  if (found.fee > (budgets[userTeamId] ?? 0)) return { error: "Not enough cash for the signing bonus." };
  if (found.fee) budgets[userTeamId] -= found.fee;
  const world = liveWorld();
  hireAcademyCoachFrom(world, academy, found.coach);
  academy.coachSince = state.career.season;
  keepLists(world);
  return {};
}

/** Garde la trace du coach qui s'en va (palmarès de l'académie). */
function noteCoachExit(/** @type {Academy} */ academy) {
  const { season } = state.career;
  const same = academy.coachSince === season; // engagé puis libéré pendant le même mercato : rien à retenir
  if (academy.coach && !same) recordFormerCoach(academyRecordsOf(state.career), academyTeamId(), academy.coach, { from: academy.coachSince ?? 1, to: season, kind: "left" });
}

/** Diplômé formé ici, que le club peut engager avant les autres jusqu'à la fin de son mercato. */
export const ownGraduate = () => /** @type {any[]} */ (state.career?.coachPool ?? []).find((c) => c.reservedFor === state.career.userTeamId) ?? null;

/** Le coach d'académie s'en va (il redevient un coach libre). */
export function releaseAcademyCoach() {
  const academy = academyOf();
  if (!academy?.coach) return { error: "Your academy has no coach." };
  const world = liveWorld();
  noteCoachExit(academy);
  freeAcademyCoach(world, academy);
  keepLists(world);
  return {};
}
