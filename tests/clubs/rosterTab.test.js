// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/testRosterTab.js
// Onglet Roster (02/12/2026) : poste de chaque joueur à tout moment, listes des transferts et des prêts,
// offres et demandes de prêt acceptées depuis le Roster.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LOANS } from "../../src/domain/rules/economy.js";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { toggleListed, toggleLoanListed, changeLinePosition, acceptLoan, refuseLoan, acceptTransfer } from "../../src/app/career.js";
import { openTransferWindow, pendingLoanOffers, pendingOffers, isLoanListed, scoutListedPlayer } from "../../src/domain/market/transfers.js";
import { isListed } from "../../src/domain/players/morale.js";
import { lineupIds } from "../../src/domain/clubs/lineup.js";
import { assignedPosition } from "../../src/domain/players/positions.js";
import { ovrOf } from "../../src/domain/players/players.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
const world = () => ({ players: state.players, teams: state.teams, prospects: (state.career.prospects ??= []), retired: (state.career.retired ??= {}), coachPool: (state.career.coachPool ??= []) });
const USER = "karmine-corp";
const newCareer = () => {
  buildBaseData(readJson("teams.json"), readJson("stats.json"));
  state.formerTeams = [];
  state.career = {
    season: 1, userTeamId: USER, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
    worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
  };
  snapshotWorld(state.career);
};
const team = () => /** @type {any} */ (state.teams.find((t) => t.id === USER));
/** Fenêtre d'après-Worlds ouverte (windowIsOpen : pas de saison en cours). */
const openWindow = () => {
  state.career.market = openTransferWindow(world(), { window: "postWorlds", season: 1, userTeamId: USER, budgets: state.career.budgets });
  state.career.market.phase = 2;
};

// Poste : hors fenêtre, échange avec le titulaire qui tenait ce poste.
{
  newCareer();
  const [a, b] = lineupIds(team(), state.players).map((id) => state.players[id]);
  const posA = assignedPosition(a);
  const posB = assignedPosition(b);
  assert.notEqual(posA, posB);
  assert.equal(changeLinePosition(a.id, posB), null, "changement de poste sans fenêtre ouverte");
  assert.equal(assignedPosition(a), posB);
  assert.equal(assignedPosition(b), posA, "l'autre titulaire prend l'ancien poste");
  assert.equal(state.career.players[a.id].contract.position, posB, "poste sauvegardé dans la carrière");
  assert.ok(changeLinePosition(a.id, "goalie"), "poste inconnu refusé");
}

// Liste des transferts hors fenêtre : possible, pas d'offre tant que la fenêtre n'ouvre pas.
{
  newCareer();
  const id = team().playerIds[0];
  assert.equal(toggleListed(id), null);
  assert.ok(isListed(state.players[id]));
  assert.equal(toggleListed(id), null);
  assert.ok(!isListed(state.players[id]), "retiré de la liste");
}

// Liste des transferts pendant la fenêtre : les IA le regardent une seule fois.
{
  newCareer();
  openWindow();
  const m = state.career.market;
  m.offers = [];
  const id = [...team().playerIds].sort((x, y) => ovrOf(state.players[y]) - ovrOf(state.players[x]))[0];
  const always = () => 0; // tirage toujours réussi
  /** @type {any} */ (state.players[id]).transferListed = true;
  const offer = scoutListedPlayer(world(), m, id, state.career.budgets, always);
  assert.ok(offer, "un joueur de KC listé reçoit une offre");
  assert.equal(scoutListedPlayer(world(), m, id, state.career.budgets, always), null, "pas de second tirage dans la même fenêtre");
  assert.equal(pendingOffers(m).length, 1);
  acceptTransfer(offer.id);
  assert.ok(!team().playerIds.includes(id), "offre acceptée depuis le Roster : il part");
}

// Liste des prêts : demande d'un club pendant la fenêtre, acceptée -> il part en prêt, même titulaire.
{
  newCareer();
  openWindow();
  // Un joueur qui renforcerait un club : le meilleur de KC.
  const id = [...team().playerIds].sort((x, y) => ovrOf(state.players[y]) - ovrOf(state.players[x]))[0];
  assert.equal(toggleLoanListed(id), null);
  assert.ok(isLoanListed(state.players[id]));
  const requests = pendingLoanOffers(state.career.market, world());
  assert.ok(requests.length >= 1 && requests.length <= LOANS.listRequests, "des clubs demandent le prêt aussitôt");
  assert.equal(acceptLoan(requests[0].id), null);
  const p = /** @type {any} */ (state.players[id]);
  assert.equal(p.loan?.fromTeamId, USER, "prêté par KC");
  assert.ok(!team().playerIds.includes(id), "il quitte l'effectif jusqu'à la fin de la saison");
  assert.ok(!isLoanListed(p), "plus sur la liste des prêts");
  assert.ok(toggleLoanListed(id), "un joueur déjà prêté ne peut pas être listé");
}

// Refus d'une demande, retrait de la liste : plus de demande en attente.
{
  newCareer();
  openWindow();
  const id = [...team().playerIds].sort((x, y) => ovrOf(state.players[y]) - ovrOf(state.players[x]))[0];
  toggleLoanListed(id);
  const [req] = pendingLoanOffers(state.career.market, world());
  assert.ok(req);
  assert.equal(refuseLoan(req.id), null);
  assert.ok(!pendingLoanOffers(state.career.market, world()).some((o) => o.hostId === req.hostId), "demande refusée : ce club ne redemande pas");
  assert.ok(isLoanListed(state.players[id]), "il reste sur la liste");
  toggleLoanListed(id);
  assert.ok(!isLoanListed(state.players[id]));
}

// Joueur listé avant la fenêtre : la demande arrive à l'ouverture.
{
  newCareer();
  const id = [...team().playerIds].sort((x, y) => ovrOf(state.players[y]) - ovrOf(state.players[x]))[0];
  toggleLoanListed(id);
  openWindow();
  assert.ok(pendingLoanOffers(state.career.market, world()).filter((o) => o.playerId === id).length >= 1, "demande à l'ouverture de la fenêtre");
}

console.log("testRosterTab OK");
