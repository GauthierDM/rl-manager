// @ts-check
// Bureau du club de l'utilisateur (docs/design.md, section 16) : conseil de direction, supporters, sponsors, installations,
// staff, stages et comptes. Seulement pour une org. État : career.office. Règles : OFFICE (rules/officeRules.js).
import { OFFICE } from "../rules/officeRules.js";
import { ovrOf, isOrg } from "../players/players.js";
import { clubRevenue } from "./clubs.js";

/** @typedef {import("../market/offseason.js").Team} Team */
/** @typedef {"house" | "training" | "mental"} Facility */
/** @typedef {{ id: string, name: string, kind: string, fixed: number, major: number, title: number, seasons: number, prestige?: number }} Sponsor montants en K$ ; prestige : % gagnés grâce aux titres et aux stars */
/**
 * @typedef {{ season: number, start: number, end: number, lines: Record<string, number> }} Account lines : montants par poste, + ou −
 * @typedef {{
 *   confidence: number, fans: number, sponsor: Sponsor | null, sponsorOffers: Sponsor[],
 *   facilities: Record<Facility, number>, staff: string[], bootcamp: string | null,
 *   ledger: Record<string, number>, seasonStart: number | null, accounts: Account[], scale?: number
 * }} Office
 *   scale : facteur de prix du club (officePrice) ;
 *   bootcamp : étape de saison préparée par un stage (major1, major2, worlds) ; ledger : postes déjà comptés de la saison
 */

const clamp = (/** @type {number} */ v) => Math.max(0, Math.min(100, Math.round(v)));

/** @returns {Office} */
export const officeOf = (/** @type {any} */ career) =>
  (career.office ??= {
    confidence: OFFICE.board.start, fans: OFFICE.fans.start, sponsor: null, sponsorOffers: [],
    facilities: { house: 0, training: 0, mental: 0 }, staff: [], bootcamp: null, ledger: {}, seasonStart: null, accounts: [],
  });

/** Staff déjà en place dans un club à l'arrivée du manager : complet dans les plus gros, personne dans les petits. */
export const startingStaff = (/** @type {Team} */ team) => (isOrg(team) ? OFFICE.startingStaff.find((x) => clubRevenue(team) >= x.revenue)?.roles ?? [] : []);

/** Arrivée dans un club (début de carrière ou changement de poste) : son bureau, avec son staff, payé en fin de saison. */
export function openOffice(/** @type {any} */ career, /** @type {Team} */ team) {
  const fresh = !career.office;
  const office = officeOf(career);
  office.scale ??= scaleOf(team);
  if (fresh) office.staff = [...startingStaff(team)];
  return office;
}

export const hasStaff = (/** @type {any} */ career, /** @type {string} */ role) => Boolean(career?.office?.staff.includes(role));
export const facilityLevel = (/** @type {any} */ career, /** @type {Facility} */ key) => career?.office?.facilities[key] ?? 0;

/** Paie ou encaisse une somme du club, notée dans les comptes de la saison. */
export function bookMoney(/** @type {any} */ career, /** @type {string} */ line, /** @type {number} */ amount) {
  const office = officeOf(career);
  career.budgets[career.userTeamId] = (career.budgets[career.userTeamId] ?? 0) + amount;
  office.ledger[line] = Math.round((office.ledger[line] ?? 0) + amount);
}
/** Prix à la taille du club : une petite org paie ses installations et son staff bien moins cher qu'une grosse. */
export const officePrice = (/** @type {Office} */ office, /** @type {number} */ amount) => Math.max(5, Math.round((amount * (office.scale ?? 1)) / 5) * 5);
const scaleOf = (/** @type {Team} */ team) => Math.max(0.2, Math.min(1.2, clubRevenue(team) / 700));

const canPay = (/** @type {any} */ career, /** @type {number} */ cost) => (career.budgets[career.userTeamId] ?? 0) >= cost;

// ---------- Installations, staff, stages ----------

/** Prix du niveau suivant, ou null au maximum. */
export function facilityCost(/** @type {Office} */ office, /** @type {Facility} */ key) {
  const cost = OFFICE.facilities.costs[office.facilities[key]];
  return cost == null ? null : officePrice(office, cost);
}

export function upgradeFacility(/** @type {any} */ career, /** @type {Facility} */ key) {
  const office = officeOf(career);
  if (!(key in office.facilities)) return { error: "Unknown facility." };
  const cost = facilityCost(office, key);
  if (cost == null) return { error: "Already at the top level." };
  if (!canPay(career, cost)) return { error: "Not enough budget." };
  bookMoney(career, "facilities", -cost);
  office.facilities[key]++;
  return null;
}

export function toggleStaff(/** @type {any} */ career, /** @type {string} */ role) {
  const office = officeOf(career);
  const rule = OFFICE.staff[role];
  if (!rule) return { error: "Unknown staff role." };
  if (office.staff.includes(role)) {
    office.staff = office.staff.filter((x) => x !== role);
    return null;
  }
  const salary = officePrice(office, rule.salary);
  if (!canPay(career, salary)) return { error: "Not enough budget." };
  bookMoney(career, "staff", -salary);
  office.staff.push(role);
  return null;
}

/** Prépare un Major ou les Worlds par un stage : payé tout de suite, une fois par événement. */
export function bookBootcamp(/** @type {any} */ career, /** @type {string} */ stepId) {
  const office = officeOf(career);
  if (!["major1", "major2", "worlds"].includes(stepId)) return { error: "A bootcamp prepares a Major or the Worlds." };
  if (office.bootcamp === stepId) return { error: "This bootcamp is already booked." };
  const cost = officePrice(office, OFFICE.bootcamp.cost);
  if (!canPay(career, cost)) return { error: "Not enough budget." };
  bookMoney(career, "bootcamps", -cost);
  office.bootcamp = stepId;
  return null;
}

/**
 * Points de note du bureau pendant un événement : stage, suivi mental sous pression (0 pour les autres équipes).
 * @param {any} career
 * @param {string} teamId
 * @param {number} pressure
 */
export function officeBonus(career, teamId, pressure) {
  if (!career?.office || career.userTeamId !== teamId) return 0;
  const stepId = career.currentRun?.pending?.stepId ?? null;
  const camp = stepId && career.office.bootcamp === stepId ? OFFICE.bootcamp.rating : 0;
  return camp + (pressure > 0 ? facilityLevel(career, "mental") * OFFICE.facilities.mental.pressure : 0);
}

/** Effets des installations, du staff et du stage sur l'entraînement après un événement (teamLife.js, afterEvent). */
export function trainingEffects(/** @type {any} */ career, /** @type {string} */ stepId) {
  const F = OFFICE.facilities;
  return {
    gainFactor: 1 + facilityLevel(career, "training") * F.training.gain,
    recovery: facilityLevel(career, "house") * F.house.recovery,
    burnoutFactor: Math.max(0, 1 - facilityLevel(career, "mental") * F.mental.burnout),
    extraFatigue: career?.office?.bootcamp === stepId ? OFFICE.bootcamp.fatigue : 0,
    moraleGain: hasStaff(career, "psychologist") ? OFFICE.effects.psychologistMorale : 0,
  };
}

// ---------- Sponsors ----------

const SPONSOR_NAMES = ["Nitrova", "Voltique", "Karbon Drinks", "Orbital Gear", "Pixelane", "Helix Chairs", "Lumio", "Astrabank", "Kestrel Wear", "Polar Keys", "Zephyr Auto", "Mintwave", "Radiant Audio", "Cobalt PC", "Yuzu Fizz"];

/** Bonus des offres de sponsor pour les titres récents du club et ses stars (0 à OFFICE.sponsorPrestige.max). */
export function sponsorPrestige(/** @type {any} */ career, /** @type {Team} */ team) {
  const P = OFFICE.sponsorPrestige;
  /** @type {any[]} */ const past = career.history ?? [];
  const worlds = past.slice(-P.worldSeasons).filter((h) => h.champion === team.id).length;
  const majors = past.slice(-P.majorSeasons).flatMap((h) => h.splits ?? []).filter((s) => s.major?.ranking?.[0] === team.id).length;
  const stars = team.playerIds.filter((id) => career.titles?.[id]?.worlds || career.awards?.[id]?.seasonMvp).length;
  return Math.min(P.max, worlds * P.world + majors * P.major + stars * P.star);
}

/** Trois offres de sponsor, une par profil (noms inventés). */
export function drawSponsorOffers(/** @type {any} */ career, /** @type {Team} */ team, /** @type {() => number} */ rng = Math.random) {
  const office = officeOf(career);
  const revenue = clubRevenue(team);
  office.scale = scaleOf(team);
  const names = [...SPONSOR_NAMES].sort(() => rng() - 0.5);
  const prestige = sponsorPrestige(career, team);
  const appeal = (0.75 + office.fans / 200) * (hasStaff(career, "manager") ? OFFICE.effects.managerIncome : 1) * (1 + prestige);
  office.sponsorOffers = Object.entries(OFFICE.sponsors).map(([kind, s], i) => {
    const amount = (/** @type {number} */ share) => Math.round(revenue * share * appeal * (0.9 + rng() * 0.2));
    return { id: `${career.season}-${kind}`, name: names[i], kind, fixed: amount(s.fixed), major: amount(s.major), title: amount(s.title), seasons: s.seasons, prestige: Math.round(prestige * 100) };
  });
}

export function signSponsor(/** @type {any} */ career, /** @type {string} */ id) {
  const office = officeOf(career);
  const offer = office.sponsorOffers.find((o) => o.id === id);
  if (!offer) return { error: "This sponsor is no longer available." };
  if (office.sponsor) return { error: "You already have a main sponsor." };
  office.sponsor = { ...offer };
  office.sponsorOffers = [];
  bookMoney(career, "sponsor", offer.fixed);
  return null;
}

// ---------- Après un événement ----------

/**
 * Supporters, confiance et primes de sponsor après un événement de l'utilisateur.
 * @param {any} career
 * @param {{ kind: string, place: number | null, played: boolean }} event place : 1 = vainqueur ; played : l'équipe y était
 * @param {{ goal?: string | null }} [ctx] objectif de la saison
 */
export function officeAfterEvent(career, { kind, place, played }, { goal = null } = {}) {
  const office = officeOf(career);
  const F = OFFICE.fans;
  const B = OFFICE.board;
  const won = place === 1;
  const top4 = place != null && place <= 4;
  let fans = 0;
  if (kind === "open") fans = won ? F.openWon : top4 ? F.openTop4 : 0;
  if (kind === "major") fans = won ? F.majorWon : top4 ? F.majorTop4 : played ? 1 : F.majorMissed;
  if (kind === "worlds") fans = won ? F.worldsWon : top4 ? F.worldsTop4 : played ? 2 : F.worldsMissed;
  office.fans = clamp(office.fans + fans);
  // Un club populaire ne pardonne pas une absence.
  const expected = goal !== "notLast" && goal !== "openTop8";
  if (kind === "major") office.confidence = clamp(office.confidence + (won ? B.majorWon : !played && expected ? B.majorMissed - office.fans * B.popularPressure * 0.5 : 0));
  if (kind === "worlds" && won) office.confidence = clamp(office.confidence + B.worldsWon);
  if (office.sponsor && (kind === "major" || kind === "worlds")) {
    const prime = won ? office.sponsor.title : played ? office.sponsor.major : 0;
    if (prime) bookMoney(career, "sponsor", prime);
  }
  if ((kind === "major" || kind === "worlds") && office.bootcamp) office.bootcamp = null;
}

// ---------- Fin de saison ----------

/**
 * Recettes et dépenses du bureau, puis avis du conseil. À appeler avant l'intersaison, une fois les comptes ordinaires passés.
 * @param {any} career
 * @param {Team} team
 * @param {Record<string, any>} players
 * @param {{ goalMet: boolean | undefined }} ctx
 */
export function closeOfficeSeason(career, team, players, { goalMet }) {
  const office = officeOf(career);
  if (!isOrg(team)) return;
  const F = OFFICE.fans;
  const revenue = clubRevenue(team);
  const boost = hasStaff(career, "manager") ? OFFICE.effects.managerIncome : 1;
  // Une star attire du monde : chaque point d'OVR au-dessus de 85 des trois meilleurs.
  const stars = team.playerIds.map((id) => ovrOf(players[id])).sort((a, b) => b - a).slice(0, 3).reduce((s, o) => s + Math.max(0, o - 85), 0);
  office.fans = clamp(office.fans + stars * F.star * 0.5 - office.fans * F.decay);
  bookMoney(career, "merch", Math.round(revenue * F.merchShare * (office.fans / 100) * boost));
  const levels = Object.values(office.facilities).reduce((a, b) => a + b, 0);
  if (levels) bookMoney(career, "facilities", -levels * officePrice(office, OFFICE.facilities.upkeep));
  const wages = office.staff.reduce((s, r) => s + officePrice(office, OFFICE.staff[r]?.salary ?? 0), 0);
  if (wages) bookMoney(career, "staff", -wages);
  if (office.sponsor && --office.sponsor.seasons <= 0) office.sponsor = null;
  else if (office.sponsor) bookMoney(career, "sponsor", office.sponsor.fixed);
  const B = OFFICE.board;
  const verdict = goalMet === true ? B.goalMet : goalMet === false ? B.goalFailed - office.fans * B.popularPressure : 0;
  const debt = (career.budgets[team.id] ?? 0) < 0 ? B.debt : 0;
  office.confidence = clamp(office.confidence + verdict + debt);
}

/** Club fondé par le manager : il est son propre conseil, personne ne peut le remercier. */
export const ownsClub = (/** @type {any} */ career) => [career.userOrg?.teamId, career.myTeam?.teamId].includes(career.userTeamId);

/** Le conseil remercie-t-il le manager ? Jamais dans un club qu'il a fondé, ni si le licenciement est désactivé. */
export const boardFires = (/** @type {any} */ career, /** @type {Team} */ team) =>
  isOrg(team) && career.settings?.sacking !== false && !ownsClub(career)
  && officeOf(career).confidence < OFFICE.board.fire;

/**
 * Range les comptes de la saison : postes notés, et le reste (transferts, primes versées, libérations) par différence.
 * @param {any} career
 * @param {Record<string, number>} known postes calculés ailleurs (salaires, revenus, prix, académie...)
 */
export function closeAccounts(career, known) {
  const office = officeOf(career);
  const end = Math.round(career.budgets[career.userTeamId] ?? 0);
  const start = office.seasonStart ?? end - Object.values({ ...known, ...office.ledger }).reduce((a, b) => a + b, 0);
  const lines = Object.fromEntries(Object.entries({ ...known, ...office.ledger }).map(([k, v]) => [k, Math.round(v)]).filter(([, v]) => v));
  const rest = end - start - Object.values(lines).reduce((a, b) => a + Number(b), 0);
  if (Math.abs(rest) >= 1) lines.transfers = Math.round(rest);
  office.accounts = [...office.accounts, { season: career.season, start: Math.round(start), end, lines }].slice(-30);
  office.ledger = {};
  office.seasonStart = end;
}
