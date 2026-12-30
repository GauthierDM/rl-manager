// @ts-check
// Coupe des nations au format de l'Esports Nations Cup (Gauthier, 29/12/2026 ; docs/design.md, section 21) :
// 48 pays, dont 24 invités au classement, 21 issus de qualifications dans 6 régions à double élimination (entre le Major 1
// et l'Open 4) et 3 invitations ; phase finale en 8 groupes de 6, puis tableau à 16. Fonctions sur des données.
import { ovrOf } from "../players/players.js";
import { nationalityOf } from "../players/nationality.js";
import { isInjured } from "../players/injuries.js";
import { winChance } from "./season/series.js";
import { filled } from "./nationFillers.js";
import { positionMalus } from "../players/positions.js";
import { POSITIONS } from "../rules/playerRules.js";

export const SPREAD = 6;
export const GROUP_DAYS = 5;
/** Les six régions de qualification, comme en juillet 2026 : 4 places pour EU, MENA et AF, 3 pour NA, SAM et APAC. */
export const NATION_REGIONS = /** @type {Record<string, string[]>} */ ({
  EU: ["gb-eng", "fr", "es", "de", "nl", "fi", "se", "be", "dk", "hu", "it", "pt", "ie", "pl", "no", "tr", "ro", "by", "ru", "cz", "at", "ch", "gb-sct", "gb-wls", "gr", "sk"],
  NA: ["us", "ca", "mx", "pr", "tt", "do", "gt", "jm", "sv", "cr", "pa", "cu"],
  SAM: ["br", "ar", "cl", "py", "uy", "co", "pe", "ec", "bo", "ve", "gy", "sr"],
  MENA: ["sa", "kw", "ma", "ye", "iq", "jo", "om", "bh", "eg", "qa", "ae", "dz", "tn", "lb"],
  AF: ["za", "re", "na", "gh", "ly", "ke", "sn", "mu", "tz", "ng", "ci", "cm"],
  APAC: ["au", "nz", "sg", "my", "jp", "in", "kr", "cn", "pk", "th", "id", "ph", "hk", "mv", "vn", "kz", "uz", "mn", "lk", "np", "kh", "mm", "fj", "la"],
});
// Niveau des joueurs inconnus d'un pays qui n'en a pas trois dans le jeu.
const HOSTS = ["sa", "ae", "qa", "kw", "bh", "om"];
export const regionOf = (/** @type {string} */ code) => Object.keys(NATION_REGIONS).find((r) => NATION_REGIONS[r].includes(code)) ?? "EU";
export const mean = (/** @type {number[]} */ l) => l.reduce((s, x) => s + x, 0) / Math.max(1, l.length);

const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
/** Trois joueurs rangés aux postes (1er, 2e, 3e homme) où ils perdent le moins : les pays dirigés par l'IA. */
export function arranged(/** @type {any[]} */ trio) {
  const cost = (/** @type {number[]} */ o) => o.reduce((s, x, i) => s + positionMalus(trio[x], /** @type {any} */ (POSITIONS.list[i])), 0);
  return ORDERS.reduce((best, o) => (cost(o) < cost(best) ? o : best)).map((x) => trio[x]);
}

/** Tous les pays, les plus forts d'abord ; playerIds : leurs 3 meilleurs joueurs du jeu (moins s'il n'y en a pas assez). */
export function nationTeams(/** @type {{ players: Record<string, any> }} */ { players }, /** @type {string[]} */ busy = []) {
  /** @type {Record<string, any[]>} */
  const by = {};
  for (const p of Object.values(players)) if (p.role !== "coach" && p.teamId && !busy.includes(p.teamId) && !isInjured(p)) (by[nationalityOf(p) ?? ""] ??= []).push(p);
  const codes = new Set([...Object.values(NATION_REGIONS).flat(), ...Object.keys(by).filter(Boolean)]);
  return [...codes].map((code) => {
    const trio = arranged(filled(code, (by[code] ?? []).sort((a, b) => ovrOf(b) - ovrOf(a)).slice(0, 3), 3));
    return { key: code, name: code, playerIds: trio.map((p) => p.id), teamId: null, rating: trioRating(code, trio), mine: false };
  }).sort((a, b) => b.rating - a.rating || (a.key < b.key ? -1 : 1));
}

/** Note d'un pays avec ce trio : les places vides sont tenues par des joueurs anonymes. */
export function trioRating(/** @type {string} */ code, /** @type {any[]} */ trio) {
  return mean(filled(code, trio.slice(0, 3), 3).map((p, i) => ovrOf(p) - positionMalus(p, /** @type {any} */ (POSITIONS.list[i]))));
}

/** Une série : score des deux équipes. */
export function playSeries(/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ bestOf, /** @type {number} */ spread, /** @type {() => number} */ rng) {
  const need = Math.ceil(bestOf / 2);
  let [sa, sb] = [0, 0];
  while (sa < need && sb < need) {
    const noise = (rng() - rng()) * spread;
    if (rng() < winChance(a + noise, b)) sa++;
    else sb++;
  }
  return [sa, sb];
}

/** @typedef {{ id: string, a: string, b: string, sa: number, sb: number }} QualifierMatch */
/** @typedef {{ season: number, ratings: Record<string, number>, busy?: string[], places?: Record<string, number>, direct: string[], regions: Record<string, { seeds: string[], matches: QualifierMatch[] }>, step: number, field: string[] | null }} Qualification */

// Double élimination à 8 : les deux finales du haut (u5, u6), puis la finale du bas (l5) pour trois places,
// ou les deux matchs du tour 2 du bas (l3, l4) pour quatre.
// "Wx" : vainqueur du match x, "Lx" : son perdant, un nombre : tête de série de la région.
export const QUALIFIER_STEPS = /** @type {[string, string | number, string | number][][]} */ ([
  [["u1", 0, 7], ["u2", 3, 4], ["u3", 1, 6], ["u4", 2, 5]],
  [["u5", "Wu1", "Wu2"], ["u6", "Wu3", "Wu4"], ["l1", "Lu1", "Lu2"], ["l2", "Lu3", "Lu4"]],
  [["l3", "Wl1", "Lu6"], ["l4", "Wl2", "Lu5"]],
  [["l5", "Wl3", "Wl4"]],
]);
const FOUR_PLACES = ["EU", "MENA", "AF"];
/** Matchs d'une région dont le vainqueur se qualifie. */
export const decidersOf = (/** @type {string} */ region, /** @type {number} */ places = FOUR_PLACES.includes(region) ? 4 : 3) => ["u5", "u6", ...(places === 4 ? ["l3", "l4"] : places === 3 ? ["l5"] : [])];

/** Affiches d'une région : connues dès que les matchs d'avant sont joués, null sinon. */
export function qualifierSides(/** @type {{ seeds: string[], matches: QualifierMatch[] }} */ region, /** @type {string | number} */ from) {
  if (typeof from === "number") return region.seeds[from] ?? null;
  const m = region.matches.find((x) => x.id === from.slice(1));
  if (!m) return null;
  return (m.sa > m.sb) === (from[0] === "W") ? m.a : m.b;
}

export function openQualification(/** @type {{ players: Record<string, any> }} */ world, /** @type {number} */ season, /** @type {string[]} */ busy = []) {
  // Invitations au classement complet ; les notes des matchs sans les joueurs pris par le LCQ.
  const teams = nationTeams(world);
  const ratings = Object.fromEntries(nationTeams(world, busy).map((t) => [t.key, t.rating]));
  const direct = teams.slice(0, 24).map((t) => t.key);
  const regions = Object.fromEntries(Object.keys(NATION_REGIONS).map((r) => [r, { seeds: teams.filter((t) => !direct.includes(t.key) && regionOf(t.key) === r).slice(0, 8).map((t) => t.key), matches: [] }]));
  return /** @type {Qualification} */ ({ season, ratings, busy, direct, regions, step: 0, field: null });
}

/** Le pays joue-t-il les qualifications ? Sinon, avec 24 pays invités, les suivants de sa région regardent. */
export const inQualifiers = (/** @type {Qualification} */ q, /** @type {string} */ nation) => Object.values(q.regions).some((r) => r.seeds.includes(nation));

/** Joue le tour suivant dans les sept régions ; au dernier, les 48 sont connus. */
export function playQualification(/** @type {Qualification} */ q, rng = Math.random) {
  if (q.field) return;
  for (const [name, region] of Object.entries(q.regions)) {
    const places = q.places?.[name], deciders = decidersOf(name, places);
    for (const [id, x, y] of QUALIFIER_STEPS[q.step]) {
      if ((id === "l5" && !deciders.includes(id)) || (places === 2 && id[0] === "l")) continue;
      const a = /** @type {string} */ (qualifierSides(region, x)), b = /** @type {string} */ (qualifierSides(region, y));
      const [sa, sb] = playSeries(q.ratings[a], q.ratings[b], deciders.includes(id) ? 7 : 5, SPREAD, rng);
      region.matches.push({ id, a, b, sa, sb });
    }
  }
  // Les régions à quatre places ont fini au troisième tour.
  if (++q.step < QUALIFIER_STEPS.length) return;
  if (q.places) { // Continental FIFAe : ni invités ni wildcards
    q.field = Object.entries(q.regions).flatMap(([name, r]) => decidersOf(name, q.places?.[name]).map((id) => /** @type {string} */ (qualifierSides(r, `W${id}`))));
    return;
  }
  const field = [...q.direct, ...Object.entries(q.regions).flatMap(([name, r]) => decidersOf(name).map((id) => /** @type {string} */ (qualifierSides(r, `W${id}`))))];
  // Trois invitations : le pays du Golfe le mieux placé (pays hôte), puis un d'Afrique et un d'Asie-Pacifique.
  const rest = Object.keys(q.ratings).filter((c) => !field.includes(c)).sort((a, b) => q.ratings[b] - q.ratings[a]);
  for (const wanted of [(/** @type {string} */ c) => HOSTS.includes(c), (/** @type {string} */ c) => regionOf(c) === "AF", (/** @type {string} */ c) => regionOf(c) === "APAC"]) {
    const pick = rest.find((c) => wanted(c) && !field.includes(c)) ?? rest.find((c) => !field.includes(c));
    if (pick) field.push(pick);
  }
  q.field = field;
}

/** Huit groupes de six, têtes de série réparties en serpentin. @returns {number[][]} rangs dans entries */
export function drawGroups(/** @type {{ rating: number }[]} */ entries) {
  const seeded = entries.map((_, i) => i).sort((a, b) => entries[b].rating - entries[a].rating);
  /** @type {number[][]} */
  const groups = Array.from({ length: 8 }, () => []);
  seeded.forEach((i, k) => groups[Math.floor(k / 8) % 2 ? 7 - (k % 8) : k % 8].push(i));
  return groups;
}

export const GROUP_SCHEDULE = [[[0, 5], [1, 4], [2, 3]], [[0, 4], [5, 3], [1, 2]], [[0, 3], [4, 2], [5, 1]], [[0, 2], [3, 1], [4, 5]], [[0, 1], [2, 5], [3, 4]]];

/** Classement d'un groupe : victoires, écart de manches, puis note. */
export function groupTable(/** @type {any} */ event, /** @type {number} */ g) {
  return event.groups[g].map((/** @type {number} */ i) => {
    let [w, l, diff] = [0, 0, 0];
    for (const m of event.matches) {
      if (m.group !== g || (m.a !== i && m.b !== i)) continue;
      const d = m.a === i ? m.sa - m.sb : m.sb - m.sa;
      if (d > 0) w++; else l++;
      diff += d;
    }
    return { i, w, l, diff };
  }).sort((/** @type {any} */ x, /** @type {any} */ y) => y.w - x.w || y.diff - x.diff || event.entries[y.i].rating - event.entries[x.i].rating);
}

/** Lance la phase finale : groupes tirés, rien de joué. event.alive : pays encore en course. */
export function startFinals(/** @type {any} */ event, /** @type {any[]} */ entries) {
  event.entries = entries;
  event.groups = drawGroups(entries);
  event.day = 0;
  event.matches = [];
  event.alive = entries.map((_, i) => i);
  event.ranking = [];
}

/** Une journée des groupes. Après la cinquième, les deux premiers vont en huitièmes : 1er A contre 2e B, etc. */
export function playMatchday(/** @type {any} */ event, /** @type {() => number} */ rng) {
  event.groups.forEach((/** @type {number[]} */ ids, /** @type {number} */ g) => {
    for (const [x, y] of GROUP_SCHEDULE[event.day]) {
      const a = ids[x], b = ids[y];
      const [sa, sb] = playSeries(event.entries[a].rating, event.entries[b].rating, 5, SPREAD, rng);
      event.matches.push({ round: 0, group: g, day: event.day, a, b, sa, sb });
    }
  });
  if (++event.day < GROUP_DAYS) return;
  const tables = event.groups.map((/** @type {any} */ _, /** @type {number} */ g) => groupTable(event, g));
  // Voisins = adversaires du tableau fixe ; deux pays d'un même groupe ne se retrouvent qu'en finale.
  const side = (/** @type {number} */ first) => [0, 2, 4, 6].flatMap((g) => [tables[g + first][0].i, tables[g + 1 - first][1].i]);
  event.alive = [...side(0), ...side(1)];
  const out = tables.flatMap((/** @type {any[]} */ t) => t.slice(2).map((r, k) => ({ i: r.i, place: k })));
  event.ranking = out.sort((/** @type {any} */ x, /** @type {any} */ y) => x.place - y.place || event.entries[y.i].rating - event.entries[x.i].rating).map((/** @type {any} */ x) => x.i);
}

/** Un tour du tableau final (fixe) ; la finale se joue en BO7. */
export function playKnockout(/** @type {any} */ event, /** @type {() => number} */ rng) {
  const round = Math.max(0, ...event.matches.map((/** @type {any} */ m) => m.round)) + 1;
  const bestOf = event.alive.length === 2 ? 7 : 5;
  /** @type {number[]} */
  const winners = [];
  /** @type {number[]} */
  const losers = [];
  for (let k = 0; k + 1 < event.alive.length; k += 2) {
    const a = event.alive[k], b = event.alive[k + 1];
    const [sa, sb] = playSeries(event.entries[a].rating, event.entries[b].rating, bestOf, SPREAD, rng);
    event.matches.push({ round, a, b, sa, sb });
    winners.push(sa > sb ? a : b);
    losers.push(sa > sb ? b : a);
  }
  losers.sort((x, y) => event.entries[y].rating - event.entries[x].rating);
  event.ranking = winners.length === 1 ? [...winners, ...losers, ...event.ranking] : [...losers, ...event.ranking];
  if (winners.length > 1) event.alive = winners;
  else delete event.alive;
}
