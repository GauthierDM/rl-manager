// @ts-check
// Textes des événements de club (domain/economy/clubEvents.js) : nouvelles du mercato, fenêtre d'événement, tableau des transferts.
import { state, teamById } from "../../app/state.js";
import { t } from "../../shared/i18n/i18n.js";

// Textes des événements financiers (sim/clubEvents.js) ; *User : la version pour le club de l'utilisateur.
export const CLUB_EVENT_TEXT = { // aussi utilisé par ui/clubEventModal.js
  sponsor: "{team} signs a new sponsorship deal (+{pct} % revenue).",
  megaSponsor: "A huge sponsor signs with {team}: it keeps its best player, hires a coach and buys two much stronger players.",
  megaSponsorUser: "A huge sponsor signs with {team}: your revenue is multiplied by 4 and you get a big transfer budget.",
  investor: "A big investor puts money into {team}: +${cash}K for the Rocket League budget.",
  leagueSlot: "{team} buys a {league} slot in {game}: the Rocket League budget loses ${loss}K and revenue drops for {seasons} seasons.",
  otherGameTransfer: "{team} pays a big transfer in {game}: the Rocket League budget loses ${loss}K.",
  bootcampCancelled: "{team} cancels its bootcamp to save money: the team will play a bit worse next season.",
  salaryDelays: "{team} pays its players late: they will play a bit worse next season.",
  bankruptcy: "{team} goes bankrupt: it keeps one veteran on a reduced salary and starts again with young players.",
  bankruptcyUser: "Bankruptcy: your transfer and salary money is gone and your revenue drops to an underdog's.",
  pause: "{org} takes a year off: the org pulls out and its players play on without it as {orgless}. It plans to come back.",
  withdrawal: "{org} leaves Rocket League for a year: its players play on without an org as {orgless}. It plans to come back.",
  comeback: "{team} is back after a year off, with a smaller budget.",
  comebackRoster: "{team} is back after a year off, with a smaller budget, and buys the roster of {roster}.",
  newOrgYouth: "{name} returns to Rocket League with a youth project: it signs the young roster of {roster} ({region}).",
  newOrgOpportunist: "{name} joins Rocket League and signs {roster}, a roster without an org ({region}).",
  newOrgGiant: "{name} lands in {region} with a huge investment (${cash}K): it takes over {roster} and will rebuild with top players.",
  // Drames (section 7) : décès du dirigeant (cause dans la clé), retour de l'org, décès, maladie longue (career.dramas).
  ceoDeath_car: "{org}'s CEO died in a car accident. The new management pulls the org out of esports: the players carry on without an org as {orgless}.",
  ceoDeath_heart: "{org}'s CEO died of a heart attack. The new management pulls the org out of esports: the players carry on without an org as {orgless}.",
  ceoDeathUser_car: "Your CEO died in a car accident. The new management pulls the org out of esports: all your money is gone, the academy closes and your team is amateur again. Your starters stay without salary; your sub and reserve are free but can come back. Turn pro again with your cash prizes, or win a Major or the Worlds and the org will come back, with you as CEO.",
  ceoDeathUser_heart: "Your CEO died of a heart attack. The new management pulls the org out of esports: all your money is gone, the academy closes and your team is amateur again. Your starters stay without salary; your sub and reserve are free but can come back. Turn pro again with your cash prizes, or win a Major or the Worlds and the org will come back, with you as CEO.",
  ceoReturn: "After a big title without an org, {team}'s org returns to Rocket League with a small budget.",
  ceoReturnUser: "Your orgless team won a big title: the org returns to Rocket League and names you CEO again. Salaries and revenue are back, with an underdog's budget.",
  deathPlayer: "In memoriam: {name}, former pro (last club: {club}), has died at the age of {age}.",
  deathPlayerUser: "In memoriam: {name}, who played for your club, has died at the age of {age}.",
  deathCoach: "In memoriam: coach {name} has died at the age of {age}.",
  deathCoachUser: "In memoriam: {name}, a former coach of your club, has died at the age of {age}.",
  deathActiveCoach: "{team}'s coach {name} has died at the age of {age}. The team must find a new coach.",
  deathActiveCoachUser: "Your coach {name} has died at the age of {age}. Hire a new coach in the transfer window.",
  illness: "{name} has a long illness and will miss about {events} events.",
  illnessReturn: "{name} is back after a long illness, but has lost {loss} OVR.",
  // Équipe amateur (clubs/amateurTalks.js) : objectif promis à un joueur de ranked raté.
  promiseBroken: "{name} leaves your team: you promised him this objective and missed it ({goal}).",
};

/**
 * Clé du texte d'un événement : variante « User » pour le club de l'utilisateur, variante « _cause » (décès du dirigeant),
 * sinon le texte général.
 */
export function clubEventKey(/** @type {{ kind: string, params?: Record<string, string | number> }} */ e) {
  const user = e.params?.user ? "User" : "";
  const cause = e.params?.cause ? `_${e.params.cause}` : "";
  return [`${e.kind}${user}${cause}`, `${e.kind}${cause}`, `${e.kind}${user}`, e.kind].find((k) => k in CLUB_EVENT_TEXT) ?? e.kind;
}

/** Arrivées de nouvelles structures : mises en avant dans les nouvelles des clubs. */
export const isArrival = (/** @type {{ kind: string }} */ e) => e.kind.startsWith("newOrg");

/**
 * Paramètres du texte d'un événement : team, nom actuel de l'équipe, puis ceux de l'événement. Un retrait d'org affiche
 * l'ancien nom (org) et le nom généré (orgless) ; les décès de dirigeant des anciennes sauvegardes n'ont ni l'un ni l'autre,
 * on les retrouve dans career.withdrawnOrgs.
 * @param {{ kind: string, teamId: string, params?: Record<string, string | number> }} e
 * @returns {Record<string, string | number>}
 */
export function clubEventParams(e) {
  const team = teamById(e.teamId)?.name ?? e.teamId;
  const params = { team, ...e.params };
  if (e.kind === "promiseBroken" && typeof params.goal === "string") params.goal = t(params.goal);
  if (e.kind === "ceoDeath") {
    params.org ??= state.career?.withdrawnOrgs?.[e.teamId]?.name ?? team;
    params.orgless ??= team;
  }
  return params;
}
