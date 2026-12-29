// Façade de la carrière : importer depuis ce fichier reste possible partout. Le code est réparti par sujet.
export {
  salaryCost, runSeason, lastSeason, mustWatchFirst,
} from "./world.js";
export {
  finishUserWindow, openMidSeasonWindow, openWorldsWindow, startCareer, windowIsOpen, mustHandleMarket, mustFinishMarket,
} from "./marketWindow.js";
export {
  toggleListed, toggleLoanListed, changeLinePosition, acceptLoan, refuseLoan, answerExit, acceptTransfer, drawSurpriseOffer, refuseTransfer, signRecruit, bidForPlayer, pitchToPlayer, acceptCounterOffer, cancelTalks, takeLastTalks, proposeContract, releaseFromRoster, releaseTeamCoach, changeSquadRole, loanPlayer, hireStaffCoach, renewContract, updatePreContracts, proposePreContract, letGo,
} from "./marketActions.js";
export {
  answerPressQuestion, replyOnSocial, replyToMessage, chooseDilemma, playCup, closeCups, nationalAction, setupCareer, inventDatabase, changeDatabase, changeTraining, chooseCaptain, talkToPlayer, watchPlayer, observePlayer, trialPlayer,
} from "./careerActions.js";
export {
  createAcademy, turnProAction, bidAcademyPlayer, releaseAcademyPlayer, hireAcademyCoachAction, hireRetireeAction, releaseAcademyCoachAction, callUpAcademyPlayer, sendBackAcademyPlayer, setAcademyRoleAction, resetAcademyRolesAction, promoteAcademyPlayer, signYoungProAction, counterYoungAction, bidAcademyKidAction, openOutpostAction, viewAcademy, viewedAcademy, moveAcademyAction, closeAcademyAction, fundAcademyAction, sendAmbassadorAction, stopSponsoringAction, academyExitAction,
} from "./academyActions.js";
export {
  titlesOf, awardsOf, awardCount, eventPrize, progressDuringSeason,
} from "./seasonRewards.js";
export {
  acceptJob, declineJobs, officeAction, applySeason,
} from "./seasonEnd.js";
