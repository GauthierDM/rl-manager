// @ts-check
// Textes des événements de club (domain/economy/clubEvents.js) : nouvelles du mercato, fenêtre d'événement, tableau des transferts.
import { state, teamById } from "../../app/state.js";
import { t } from "../../shared/i18n/i18n.js";
import { nationName } from "../components/flag.js";
import { seasonYear } from "../../domain/history/honours.js";
import { CUP_NAME } from "../../domain/rules/cupName.js";
import { CHALLENGERS_SIZE } from "../../domain/competition/tournament/formats/challengers.js";
import { formatMoney } from "../../shared/format.js";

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
  // Org vendue et retirée de l'esport, puis son retour après un grand titre.
  orgSold: "{org} has been sold. The new owners pull the org out of esports: the players carry on without an org as {orgless}.",
  orgSoldUser: "Your org has been sold. The new owners pull it out of esports: all your money is gone, the academy closes and your team is amateur again. Your starters stay without salary; your sub and reserve are free but can come back. Turn pro again with your cash prizes, or win a Major or the Worlds and the org will come back, with you as CEO.",
  ceoReturn: "After a big title without an org, {team}'s org returns to Rocket League with a small budget.",
  ceoReturnUser: "Your orgless team won a big title: the org returns to Rocket League and names you CEO again. Salaries and revenue are back, with an underdog's budget.",
  // Titre mondial : place aux Worlds et élan de la région (competition/season/slots.js, economy/regionBoost.js).
  worldsPlace: "The title of {team} gives {to} a Worlds place taken from {from}: {last} finished last of the regions that had one to lose.",
  regionBoost: "{team} puts {region} on the map: {n} other orgs of the region receive ${cash}K each, earn more for {seasons} seasons, sign players and open academies.",
  regionBoostUser: "Your title puts {region} on the map: {n} other orgs of the region receive ${cash}K each, earn more for {seasons} seasons, sign players and open academies. You can also pay for one of these academies at half price, in the Academy tab.",
  academyFunding: "World champions! Until {year}, you can pay half the price of an academy for another team of your region, even a team without an org. Go to the Academy tab during a transfer window.",
  academyClosed: "{team} is short of money and closes its academy. Reopening it is now its main goal: it will buy fewer players until then.",
  academyReopened: "{team} has saved enough: its academy is open again.",
  richOutpost: "{team} is too rich for its rivals: it has to open a second academy in {region} for {seasons} seasons, with 3 young players (${cost}K). {n} clubs of the region receive ${cash}K each.",
  // Âges d'or par pays (regions/goldenAges.js) : déclic et sa cause, début, fin.
  golden_title: "{player} is world champion, and {country} dreams of doing the same. A generation is growing up there: it will arrive in 2 or 3 years ({region}).",
  golden_streamer: "The streamer {name} gets the whole of {country} playing. A generation is growing up there: it will arrive in 2 or 3 years ({region}).",
  golden_major: "The Major in {city} fills the arena and the servers. A generation is growing up in {country}: it will arrive in 2 or 3 years ({region}).",
  golden_star: "Since {player} joined {club}, the kids of {country} only play Rocket League. A generation is growing up there: it will arrive in 2 or 3 years ({region}).",
  golden_celebrity: "{name}, a celebrity in {country}, founds an esports org for young players. A generation is growing up there: it will arrive in 2 or 3 years ({region}).",
  golden_ambassador: "The ambassador of {club} has done a good job. A generation is growing up in {country}: it will arrive in 2 or 3 years ({region}).",
  farewell: "{player} leaves {from} for one last season at {team} ({region}), at twice the market salary. A sponsor pays ${sponsor}K of it.",
  farewellUser: "{player} leaves {from} for one last season with you ({region}). A sponsor pays ${sponsor}K of his salary. He stops at the end of the season.",
  majorCities: "In {year}, the Majors will be played in {city1} and {city2}. For 3 years, more players come from a country that hosts a Major.",
  worldsCity: "In {year}, the Worlds will be played in {city}, at the {arena}.",
  ewcCity: "In {year}, the Esports World Cup will be played in {city}, at the {arena}.",
  cupSponsor: "{cup} {year}: the sponsor is {brands}. The 32 teams share {pool} equally, on top of the TV rights.",
  goldenStart: "The generation is ready: it signs at {clubs}. These players do not want to leave {region} for now.",
  goldenEnd: "After five years at the top, the generation is running out of steam. Its players are open to clubs from other regions again.",
  // Équipe amateur (clubs/amateurTalks.js) : objectif promis à un joueur de ranked raté.
  promiseBroken: "{name} leaves your team: you promised him this objective and missed it ({goal}).",
};

/** Clé du texte d'un événement : variante « User » pour le club de l'utilisateur, sinon le texte général. */
export function clubEventKey(/** @type {{ kind: string, params?: Record<string, string | number> }} */ e) {
  return e.params?.user && `${e.kind}User` in CLUB_EVENT_TEXT ? `${e.kind}User` : e.kind;
}

/**
 * Paramètres du texte d'un événement : team, nom actuel de l'équipe, puis ceux de l'événement. Un retrait d'org affiche
 * l'ancien nom (org) et le nom généré (orgless) ; les retraits des anciennes sauvegardes n'ont ni l'un ni l'autre,
 * on les retrouve dans career.withdrawnOrgs.
 * @param {{ kind: string, teamId: string, params?: Record<string, string | number> }} e
 * @returns {Record<string, string | number>}
 */
export function clubEventParams(e) {
  const team = teamById(e.teamId)?.name ?? e.teamId;
  /** @type {Record<string, string | number>} */
  const params = { team, ...e.params };
  for (const key of ["city", "city1", "city2"]) if (params[key]) params[key] = t(String(params[key]));
  if (params.season) params.year = seasonYear(Number(params.season));
  if (params.country) params.country = nationName(String(params.country));
  if (e.kind === "cupSponsor") {
    params.cup = t(CUP_NAME.full);
    params.brands = String(params.brands).split(" & ").join(` ${t("and")} `);
    params.pool = formatMoney(Number(params.amount) * CHALLENGERS_SIZE);
  }
  if (e.kind === "promiseBroken" && typeof params.goal === "string") params.goal = t(params.goal);
  if (e.kind === "orgSold") {
    params.org ??= state.career?.withdrawnOrgs?.[e.teamId]?.name ?? team;
    params.orgless ??= team;
  }
  return params;
}
