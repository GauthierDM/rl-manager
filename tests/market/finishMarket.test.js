// @ts-check
// Run with: npm test finishMarket
// Le match suivant attend que l'utilisateur ait validé la fin de son mercato (demande de Gauthier du 02/12/2026) :
// pré-saison et fenêtre entre les splits bloquent tant que la phase 2 est ouverte ; la fenêtre des Worlds non.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { startCareer, mustFinishMarket, mustHandleMarket, finishUserWindow, windowIsOpen, refuseTransfer, letGo, signRecruit, answerExit } from "../../src/app/career.js";
import { ensureSeason, playNext, skipStep, liveView, seasonFinished, transferWindowUnfinished } from "../../src/app/liveSeason.js";
import { pendingOffers, pendingRenewals } from "../../src/domain/market/transfers.js";
import { pendingExitRequests } from "../../src/domain/players/morale.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"));
state.formerTeams = [];
state.career = {
  season: 1, userTeamId: "karmine-corp", budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
};
snapshotWorld(state.career);
const world = () => ({ players: state.players, teams: state.teams, prospects: state.career.prospects ?? [], retired: state.career.retired ?? {}, coachPool: state.career.coachPool ?? [] });

/** Répond à tout ce qui bloque la fenêtre (offres, fins de contrat, roster, demandes de départ), comme l'interface. */
function unblock() {
  const m = state.career.market;
  for (const o of pendingOffers(m)) refuseTransfer(o.id);
  for (const r of pendingRenewals(m)) letGo(r.playerId);
  for (let i = 0; i < 6 && m.candidates.length; i++) signRecruit(m.candidates[0].id);
  for (const p of pendingExitRequests(world(), state.career.userTeamId)) answerExit(p.id, false);
  assert.ok(!mustHandleMarket(), "fenêtre débloquée");
}

// Pas de mercato ouvert : rien à valider.
assert.ok(!mustFinishMarket(), "sans mercato, rien ne bloque");

// Pré-saison : la phase 2 est ouverte, l'Open 1 attend la validation, même une fois tout réglé.
startCareer();
assert.equal(state.career.market.phase, 2, "pré-saison en phase 2");
assert.ok(mustFinishMarket(), "pré-saison : validation exigée avant l'Open 1");
unblock();
assert.ok(mustFinishMarket(), "tout réglé mais pas validé : l'Open reste bloqué");
assert.ok(transferWindowUnfinished(), "l'écran de saison voit le même blocage");
const before = state.career.market.aiTransfers.length;
assert.ok(finishUserWindow(), "validation : phase 3 jouée");
assert.equal(state.career.market.phase, 3, "fenêtre close après validation");
assert.ok(state.career.market.aiTransfers.length >= before, "réactions des IA ajoutées à la liste");
assert.ok(!mustFinishMarket(), "après validation, l'Open peut se jouer");
assert.ok(!windowIsOpen(), "plus de fenêtre ouverte");

// Fenêtre entre les splits : même règle, et la simulation s'y arrête.
ensureSeason();
let sawWindow = false;
while (!seasonFinished()) {
  playNext();
  skipStep();
  if (liveView()?.kind === "window" && state.career.market?.window === "midSeason" && windowIsOpen()) {
    sawWindow = true;
    assert.ok(mustFinishMarket(), "mi-saison : validation exigée avant l'Open suivant");
    unblock();
    assert.ok(mustFinishMarket(), "mi-saison : tout réglé mais pas validé");
    assert.ok(finishUserWindow(), "mi-saison : phase 3 jouée");
    assert.ok(!mustFinishMarket(), "mi-saison : l'Open suivant peut se jouer");
  }
  // Fenêtre des Worlds (équipe non qualifiée) : pas de bouton de fin, elle ne bloque pas.
  if (state.career.market?.window === "worlds") assert.ok(!mustFinishMarket(), "la fenêtre des Worlds ne bloque pas");
}
assert.ok(sawWindow, "la fenêtre entre les splits a été vue");
console.log("finishMarket : OK");
