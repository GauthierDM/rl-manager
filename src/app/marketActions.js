// Actions de l'utilisateur au mercato : offres, contrats, prêts, listes, pré-contrats.
import { state } from "./state.js";
import { ovrOf } from "../domain/players/players.js";
import { snapshotWorld } from "../infra/persistence/careerStore.js";
import { coachingOf } from "../domain/clubs/coachInfluence.js";
import {
  acceptCounter, acceptLoanOffer, acceptOffer, cancelBid, surpriseOffer, hireCoach, letContractExpire, loanOut, offerContract, offerPreContract, offerRenewal, openPreContracts, pitchProject, placeBid, refuseLoanOffer, refuseOffer, releaseCoach, releasePlayer, runAiPreContracts, scoutListedPlayer, setLinePosition, setSquadRole, signCandidate, toggleLoanList,
} from "../domain/market/transfers.js";
import { answerExitRequest, toggleTransferList } from "../domain/players/morale.js";
import { dealFor, recordDeal, recordTalksFailure } from "../domain/market/deals.js";
import { keepLists, liveWorld } from "./world.js";
import { windowIsOpen } from "./marketWindow.js";

// Action sur son effectif possible à tout moment (onglet Roster) : rosters resauvegardés, message d'erreur ou null.
const squadAction = (action) => {
  const world = liveWorld();
  const error = action(world, windowIsOpen() ? state.career.market : null)?.error ?? null;
  keepLists(world);
  snapshotWorld(state.career);
  return error;
};

// Liste des transferts (sim/morale.js), à tout moment. Pendant la fenêtre, les IA regardent aussitôt le joueur listé.
export const toggleListed = (playerId) =>
  squadAction((w, market) => {
    const res = toggleTransferList(w, state.career.userTeamId, playerId, market);
    if (!res && market && w.players[playerId]?.transferListed) scoutListedPlayer(w, market, playerId, budgets());
    return res;
  });

// Liste des prêts (sim/transfers.js), à tout moment ; demandes des clubs aussitôt si la fenêtre est ouverte.
export const toggleLoanListed = (playerId) =>
  squadAction((w, market) => toggleLoanList(w, state.career.userTeamId, playerId, { market, budgets: budgets() }));

// Poste tenu (1er, 2e, 3e homme), à tout moment : échange avec le titulaire qui tenait ce poste.
export const changeLinePosition = (playerId, position) => squadAction((w) => setLinePosition(w, state.career.userTeamId, playerId, position));

/** Offre surprise au moment de terminer son mercato, ou null. */
export function drawSurpriseOffer() {
  let offer = null;
  if (state.career.market) onMarket((w, m) => (offer = surpriseOffer(w, m, budgets())));
  return offer;
}

// Demandes de prêt reçues pour les joueurs listés : accepter (il part jusqu'à la fin de la saison) ou refuser.
export const acceptLoan = (offerId) => guarded((w, m) => acceptLoanOffer(w, m, offerId, budgets()));

export const refuseLoan = (offerId) => guarded((w, m) => refuseLoanOffer(w, m, offerId, budgets()));

export const answerExit = (playerId, accept) => guarded((w) => answerExitRequest(w, state.career.userTeamId, playerId, accept));

// Actions de l'utilisateur sur la fenêtre en cours. Les rosters sont resauvegardés ensuite.
function onMarket(action) {
  const world = liveWorld();
  action(world, state.career.market);
  keepLists(world);
  snapshotWorld(state.career);
}

/** Accepte une offre. Renvoie un message si elle n'est plus possible, sinon null. */
export function acceptTransfer(offerId) {
  let message = null;
  onMarket((w, m) => (message = acceptOffer(w, m, offerId, state.career.budgets)?.error ?? null));
  return message;
}

// Club en dette : le conseil interdit de refuser une offre (message renvoyé, sinon null).
export function refuseTransfer(offerId) {
  let message = null;
  onMarket((_, m) => (message = refuseOffer(m, offerId, state.career.budgets)?.error ?? null));
  return message;
}

export const signRecruit = (candidateId) => onMarket((w, m) => signCandidate(w, m, candidateId));

// Accord signé chez l'utilisateur (transfert, coach, prolongation) : lu sur le contrat tout juste écrit.
function recordSignedDeal(w, m, playerId, kind, { fromName, fee }) {
  const p = w.players[playerId];
  const team = w.teams.find((x) => x.id === m.userTeamId);
  if (!p || !team) return;
  const isCoach = p.role === "coach";
  recordDeal(state.career, dealFor(p, {
    kind, ovr: isCoach ? coachingOf(p) : ovrOf(p), teamId: team.id, teamName: team.name, fromName, fee,
    salary: p.contract.salary, seasons: p.contract.seasonsLeft, position: p.contract.position ?? null,
    bench: Boolean(p.contract.benchClause), season: state.career.season,
  }));
}

// Offres de l'utilisateur aux autres équipes. Renvoient un message à afficher (erreur ou réponse), ou null.
const guarded = (action) => {
  if (!windowIsOpen()) return "The transfer window is closed.";
  let message = null;
  onMarket((w, m) => (message = action(w, m)?.error ?? null));
  return message;
};

const budgets = () => state.career.budgets;

/** value : indemnité, ou { fee, deal } avec un montage (domain/market/dealTerms.js). */
export const bidForPlayer = (playerId, value) =>
  guarded((w, m) => {
    const { fee, deal } = typeof value === "object" ? value : { fee: value, deal: null };
    const res = placeBid(w, m, playerId, fee, budgets(), deal);
    if ("error" in res) return res;
    const name = w.players[playerId]?.name ?? w.prospects.find((p) => p.id === playerId)?.name ?? w.coachPool.find((c) => c.id === playerId)?.name;
    if (res.status === "signed") return { error: `${name} joins your amateur team, without a contract.` };
    // Joueur de ranked : il pose ses conditions (objectif à atteindre pour rester), la pop-up de contrat s'ouvre (marketView.js).
    if (res.status === "agreed" && res.amateur) return { error: `${name} sets his conditions: promise him an objective for your team.` };
    if (res.status === "pitch") return { error: `${name} plays in a trio without an org: convince him to leave his teammates first.` };
    if (res.status === "agreed") return { error: `Deal agreed with the club. Now offer ${name} a contract.` };
    if (res.status === "countered") return { error: `The club wants ${res.asking}K.` };
    return { error: "The club refused and stops talking about this player." };
  });

// Joueur d'un trio sans org : une tentative par fenêtre pour le convaincre de quitter son projet.
export const pitchToPlayer = (bidId) =>
  guarded((w, m) => {
    const res = pitchProject(w, m, bidId);
    if ("error" in res) return res;
    return { error: res.status === "agreed" ? "He is convinced by your project. Now offer him a contract." : "He stays with his teammates. Try again next window." };
  });

/** Arrête une négociation sans rien payer. */
export const cancelTalks = (bidId) => guarded((w, m) => cancelBid(m, bidId));

export const acceptCounterOffer = (bidId) => guarded((w, m) => {
  const res = acceptCounter(w, m, bidId, budgets());
  return "error" in res ? res : { error: "Deal agreed with the club. Now offer a contract." };
});

// Négociation ratée : pop-up avec la raison (ui/market/talksFailedModal.js, Gauthier 03/12/2026).
function noteTalksFailure(p, kind, res, terms) {
  lastTalks = { playerId: p?.id ?? null, status: "error" in res ? "error" : res.status, demand: "error" in res ? 0 : res.demand, terms };
  // Contre-offre : pas un échec, la pop-up de contrat se rouvre avec son prix (ui/market/marketView.js).
  if (!p || lastTalks.status === "countered") return;
  recordTalksFailure(state.career, {
    kind, playerId: p.id, name: p.name, nationality: p.nationality, region: p.region, isCoach: p.role === "coach",
    status: "error" in res ? "error" : res.status, offer: Math.max(0, Math.round(Number(terms?.salary) || 0)),
    demand: "error" in res ? 0 : res.demand, message: "error" in res ? res.error : "", season: state.career.season,
  });
}

const personIn = (w, id) => w.players[id] ?? w.prospects.find((p) => p.id === id) ?? w.coachPool.find((c) => c.id === id) ?? null;

/** Réponse à la dernière offre de contrat (lue par la pop-up : contre-offre), remise à zéro par takeLastTalks. */
let lastTalks = null;

export const takeLastTalks = () => {
  const res = lastTalks;
  lastTalks = null;
  return res;
};

// Contrat proposé au joueur ou au coach (durée, salaire, poste) après l'accord avec le club.
export const proposeContract = (bidId, terms) =>
  guarded((w, m) => {
    const bid = m.bids?.find((b) => b.id === bidId);
    const seller = bid?.fromTeamId ? w.teams.find((x) => x.id === bid.fromTeamId) : null;
    const person = bid ? personIn(w, bid.playerId) : null;
    const res = offerContract(w, m, bidId, terms, budgets());
    if (bid?.amateur && !("error" in res)) return promiseAnswer(person, res, terms);
    if ("error" in res || res.status !== "signed") noteTalksFailure(person, "transfer", res, terms);
    if ("error" in res) return res;
    if (res.status === "signed") {
      // Pop-up « Accord trouvé » (ui/dealModal.js) : indemnité payée au club vendeur, contrat signé par le joueur.
      recordSignedDeal(w, m, bid.playerId, bid.kind === "coach" ? "coach" : "transfer", { fromName: seller?.name ?? null, fee: seller ? bid.fee : 0 });
      return { error: "Contract signed. Welcome to the team!" };
    }
    if (res.status === "refusesBench") return { error: "He would be a starter in your team: he refuses the bench clause. Offer a contract without it." };
    if (res.bluff) return { error: `His agent says another club offers more: he now wants ${res.demand}K per season.` };
    if (res.status === "countered") return { error: `Not enough: asks for ${res.demand}K per season.` };
    if (res.status === "tooLow") return { error: "Far from what he expects. Raise your offer (or change the terms)." };
    return { error: "Offer too low: talks are over for this window." };
  });

/**
 * Réponse d'un joueur de ranked à l'objectif promis par l'équipe amateur (domain/clubs/amateurTalks.js) : message du panneau,
 * et pop-up « Pas d'accord » s'il met fin aux discussions (contre-offre : la pop-up de contrat se rouvre avec son exigence).
 */
function promiseAnswer(p, res, terms) {
  lastTalks = { playerId: p?.id ?? null, status: res.status, demand: 0, goal: res.goal, terms };
  if (res.status === "signed") return { error: "He joins your amateur team. Reach the promised objective this season, or he leaves at the end of it." };
  if (res.status === "countered") return { error: "He wants a more ambitious objective: promise at least what he asks." };
  if (res.status === "refusesBench") return { error: "He would be a starter in your team: he refuses the bench. Offer him a place without it." };
  if (p) {
    recordTalksFailure(state.career, {
      kind: "transfer", playerId: p.id, name: p.name, nationality: p.nationality, region: p.region, isCoach: false,
      status: "walkedAway", offer: 0, demand: 0, message: "", season: state.career.season,
      promise: { offered: terms?.goal ?? "", demand: res.goal },
    });
  }
  return { error: "Your promise is far from what he expects: talks are over for this window." };
}

export const releaseFromRoster = (playerId) => guarded((w, m) => releasePlayer(w, m, playerId, budgets()));

export const releaseTeamCoach = () => guarded((w, m) => releaseCoach(w, m, budgets()));

// Rôle dans l'effectif (titulaire, remplaçant, réserve, ou "" = automatique) : à tout moment, même fenêtre fermée.
export function changeSquadRole(playerId, role) {
  const world = liveWorld();
  const error = setSquadRole(world, state.career.userTeamId, playerId, role)?.error ?? null;
  snapshotWorld(state.career);
  return error;
}

// Prêt d'un joueur de la réserve jusqu'à la fin de la saison (fenêtre ouverte).
export const loanPlayer = (playerId, hostId) => guarded((w, m) => loanOut(w, m, playerId, hostId, budgets()));

export const hireStaffCoach = (coachId) => guarded((w, m) => hireCoach(w, m, coachId, budgets()));

// Fin de contrat de ses propres joueurs : prolonger (durée, salaire, poste) ou laisser partir.
export const renewContract = (playerId, terms) =>
  guarded((w, m) => {
    const person = w.players[playerId] ?? null;
    const res = offerRenewal(w, m, playerId, terms);
    if ("error" in res || res.status !== "signed") noteTalksFailure(person, "renewal", res, terms);
    if ("error" in res) return res;
    if (res.status === "signed") {
      recordSignedDeal(w, m, playerId, "renewal", { fromName: null, fee: 0 });
      return { error: "Contract extended." };
    }
    if (res.status === "refusesBench") return { error: "He is one of your 3 best players: he refuses the bench clause. Offer a contract without it." };
    if (res.status === "countered") return { error: `Not enough: asks for ${res.demand}K per season to stay.` };
    if (res.status === "tooLow") return { error: "Far from what he expects. Raise your offer (or change the terms)." };
    return { error: "He felt undervalued and left as a free agent." };
  });

// Pré-contrats (domain/market/preContracts.js) : ouverts dès que des équipes sont éliminées de la course aux Worlds.
export function updatePreContracts(outIds, round) {
  if (!outIds) return;
  openPreContracts(state.career, outIds);
  if (round === "lcq" || round === "worlds") runAiPreContracts(liveWorld(), state.career, round);
}

/** Pré-contrat ou prolongation anticipée : message à afficher ; la réponse détaillée se lit avec takeLastTalks. */
export function proposePreContract(playerId, terms) {
  const p = state.players[playerId];
  const own = p?.teamId === state.career.userTeamId;
  const res = offerPreContract(liveWorld(), state.career, playerId, terms);
  if ("error" in res || res.status !== "signed") noteTalksFailure(p, own ? "renewal" : "transfer", res, terms);
  snapshotWorld(state.career);
  if ("error" in res) return res.error;
  if (res.status === "signed") return own ? "Contract extended." : "Pre-contract signed: he joins you after the Worlds.";
  if (res.status === "refusesBench") return "He would be a starter in your team: he refuses the bench clause. Offer a contract without it.";
  if (res.status === "countered") return `Not enough: asks for ${res.demand}K per season.`;
  if (res.status === "tooLow") return "Far from what he expects. Raise your offer (or change the terms).";
  return "Offer too low: he will not talk again before the next transfer window.";
}


export const letGo = (playerId) => guarded((w, m) => letContractExpire(w, m, playerId));
