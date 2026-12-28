// @ts-check
// Équipe académique de l'utilisateur (cahier des charges, point 13 puis section 5), rangée dans career.academy,
// et branchement des académies IA (career.aiAcademies, sim/aiAcademies.js) et du circuit académique
// (career.academyCircuit, sim/academyCircuit.js) sur la carrière. Règles et montants : ACADEMY (data/economy.js).
// Les jeunes ne jouent pas les RLCS : ils s'entraînent à l'intersaison, jouent le circuit académique (potentiel seulement),
// montent dans le roster pendant une fenêtre de transferts (13 ans minimum), ou remplacent un titulaire blessé
// le temps de sa blessure (promotion d'urgence, quel que soit leur âge).
// Façade : importer depuis ce fichier reste possible partout. Le code est réparti par sujet.
export {
  academyOf, aiAcademies, academyRegion, academyPrices, academyFoundingCost, academyUpkeep, cheapestFoundingCost, canFoundAcademy, academyCost, foundAcademy, academyMoveCost, moveRefusal, moveAcademy,
} from "./academyCore.js";
export {
  fundableClubs, fundingCost, fundingState, fundAcademy, handOverAcademy, isSmallTeam, paySponsors, sponsoredAcademies, sponsoringCost, stopSponsoring, yearlyCostFor,
} from "./fundedAcademies.js";
export {
  academyScouting, prospectList, youngProTerms, youngProTargets, signYoungPro, rivalFor, bidForYoung, counterOffers, counterChance, counterTargets, counterOfferYoung,
} from "./academyRecruiting.js";
export {
  agedOutKids, academyLeavers, setAgedExitMorale, agedRefusalChance, releaseFromAcademy, closeAcademy, closingFates, closingRefusal, shutAcademy, promoteFromAcademy, academyGraduates, graduateBuyers, graduateLoanHosts, sellGraduate, loanGraduate, resolveGraduates, resolveAgedOut, academyCoachCandidates, hireAcademyCoach, releaseAcademyCoach,
} from "./academyExits.js";
export {
  callUpNeeds, calledUpPlayers, callUpFromAcademy, sendBackToAcademy, endAcademyCallUps, academyRoles, userAcademyLineup, setAcademyRole, resetAcademyRoles, academyCircuit, circuitOverview, academyAfterStep, finishAcademySeason, academyOffseason,
} from "./academySeason.js";
