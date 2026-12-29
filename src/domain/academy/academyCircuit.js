// @ts-check
// Circuit académique (cahier des charges, section 5 ; refait le 28/12/2026) : Opens, Majors et Worlds académiques joués
// en même temps que les étapes RLCS. Un Open se joue dans chaque zone, le Major réunit les 2 meilleures de chaque zone sur le split,
// le Mondial les 2 meilleures de chaque zone puis les 8 meilleures aux points. Aucun gain d'OVR : seulement +1 de potentiel possible.
// Fonctions pures, rng injectable. Réglages : ACADEMY.circuit ; formats : academyFormats.js ; matchs : academyMatches.js.
import { ACADEMY } from "../rules/economy.js";
import { OPEN_POINTS } from "../competition/season/config.js";
import { noteCoachTitle } from "../clubs/coaches.js";
import { ovrOf } from "../players/players.js";
import { raisePotential } from "../players/progression.js";
import { drawYouthTeams } from "./academyAmateurs.js";
import { TWO_GROUPS_MAX, WORLDS_SIZE, playAcademyMajor, playAcademyOpen, playAcademyWorlds } from "./academyFormats.js";
import { eventPlayer, lineNote } from "./academyMatches.js";
import { academyClubId } from "./academyShared.js";
import { notebookYear, noteMatches, noteResult } from "./academyNotebook.js";

/** @typedef {import("../players/players.js").Player} Player */
/** @typedef {import("../../shared/random.js").Rng} Rng */
/** Choix de l'utilisateur pour un jeune au circuit : titulaire ou banc (absent = automatique). */
/** @typedef {"starter" | "bench"} AcademyRole */
/** @typedef {{ id: string, name: string, region?: string, players: Player[], coach?: Player | null, roles?: Record<string, AcademyRole> }} AcademySquad */
/** @typedef {"open" | "major" | "worlds"} CircuitKind */
/** @typedef {{ id: string, name: string, teamId: string, games: number, goals: number, note: number }} EventMvp */
/** @typedef {[games: number, goals: number, saves: number, mvps: number, note: number]} KidLine résumé d'un jeune sur un événement */
/**
 * @typedef {{
 *   id: string, step?: string, zone?: string | null, kind: CircuitKind, title: string, ranking: string[], names: Record<string, string>, boosted: string[],
 *   prize?: { teamId: string, amount: number } | null, trio: import("./academyRecords.js").Named[], coach: string | null,
 *   matches?: import("./academyFormats.js").CircuitMatch[], groups?: string[][], mvp?: EventMvp | null, lines?: Record<string, KidLine>
 * }} CircuitEvent
 *   step : étape RLCS (un Open donne un événement par zone) ; trio, coach : équipe gagnante, gardée au palmarès (academyRecords.js) ;
 *   lines : seulement les jeunes des académies. Les champs facultatifs manquent aux événements d'avant le 28/12/2026.
 * @typedef {{
 *   season: number, played: string[], points: Record<string, number>, splitPoints: Record<string, Record<string, number>>,
 *   events: CircuitEvent[], amateurs?: Record<string, import("./academyAmateurs.js").YouthTeam[]>,
 *   final?: { event: string, a: string, b: string, names: Record<string, string>, games: import("./academyMatches.js").GameReport[] } | null
 * }} Circuit
 *   amateurs : équipes amateurs de la saison, par zone ; final : manches de la dernière finale jouée par l'académie suivie (à revoir).
 */

/** Circuit vide d'une saison. */
export const newCircuit = (/** @type {number} */ season) => /** @type {Circuit} */ ({ season, played: [], points: {}, splitPoints: {}, events: [] });

/** Nombre de titulaires d'une académie au circuit, et de jeunes qu'il faut pour s'inscrire. */
export const ACADEMY_STARTERS = 3;

/** Zone d'une région. */
export const zoneOf = (/** @type {string | undefined} */ region) => ACADEMY.circuit.zones.find((z) => z.regions.includes(region ?? ""))?.id ?? ACADEMY.circuit.zones[0].id;

/**
 * Alignement d'une académie : d'abord les jeunes choisis titulaires (squad.roles, onglet Académie), puis les
 * jeunes en automatique, puis ceux mis sur le banc s'il manque encore du monde (chaque groupe trié par OVR).
 * Les jeunes appelés en équipe première ne sont plus dans l'académie : un choix qui ne correspond plus à personne est ignoré.
 * entered : elle a ses 3 titulaires, donc elle joue.
 * @param {AcademySquad} squad
 */
export function academyLineup(squad) {
  const byOvr = [...squad.players].sort((a, b) => ovrOf(b) - ovrOf(a));
  const roleOf = (/** @type {Player} */ p) => squad.roles?.[p.id];
  const kids = [
    ...byOvr.filter((p) => roleOf(p) === "starter"),
    ...byOvr.filter((p) => !roleOf(p)),
    ...byOvr.filter((p) => roleOf(p) === "bench"),
  ].slice(0, ACADEMY_STARTERS);
  return { kids, entered: kids.length === ACADEMY_STARTERS, rating: kids.reduce((s, p) => s + ovrOf(p), 0) / (kids.length || 1) };
}

/** Équipe engagée, académie ou amateurs. @typedef {{ id: string, name: string, zone: string, rating: number, starters: any[], amateur?: boolean }} Entrant */

/** Équipes d'une zone : ses académies, puis des amateurs jusqu'à zoneSize (12 au moins quand l'Open passe à 4 groupes). @returns {Entrant[]} */
function zoneField(/** @type {Circuit} */ circuit, /** @type {(typeof ACADEMY.circuit.zones)[number]} */ zone, /** @type {AcademySquad[]} */ squads, /** @type {Rng} */ rng) {
  const own = squads.filter((s) => zoneOf(s.region) === zone.id).map((s) => ({ squad: s, lineup: academyLineup(s) })).filter((x) => x.lineup.entered);
  const size = own.length > TWO_GROUPS_MAX ? Math.max(12, own.length) : Math.max(ACADEMY.circuit.zoneSize, own.length);
  const teams = ((circuit.amateurs ??= {})[zone.id] ??= drawYouthTeams(zone, ACADEMY.circuit.zoneSize, rng));
  return [
    ...own.map(({ squad, lineup }) => ({ id: squad.id, name: squad.name, zone: zone.id, rating: lineup.rating, starters: lineup.kids })),
    ...teams.slice(0, size - own.length).map((x) => ({ id: x.id, name: x.name, zone: zone.id, rating: x.players.reduce((s, p) => s + ovrOf(p), 0) / x.players.length, starters: x.players, amateur: true })),
  ];
}

/** Du meilleur au moins bon selon des points, puis selon le niveau. */
const byPoints = (/** @type {Entrant[]} */ field, /** @type {Record<string, number>} */ points) =>
  [...field].sort((a, b) => (points[b.id] ?? 0) - (points[a.id] ?? 0) || b.rating - a.rating);

/** Meilleur joueur d'un événement : la meilleure note parmi les deux finalistes. @returns {EventMvp | null} */
function mvpOf(/** @type {Record<string, import("./academyMatches.js").EventLine>} */ lines, /** @type {string[]} */ finalists) {
  const [best] = Object.values(lines).filter((l) => l.games && finalists.includes(l.teamId)).sort((a, b) => b.score / b.games - a.score / a.games);
  return best ? { id: best.id, name: best.name, teamId: best.teamId, games: best.games, goals: best.goals, note: Math.round((lineNote(best) ?? 0) * 100) / 100 } : null;
}

/**
 * Joue une étape du circuit : un Open par zone, un Major ou le Mondial. Ajoute les événements au circuit (points, carnets, potentiel des jeunes alignés).
 * Une étape ne se joue qu'une fois.
 * @param {Circuit} circuit
 * @param {{ id: string, kind: string, split: number, title: string }} step étape RLCS correspondante
 * @param {AcademySquad[]} squads
 * @param {Rng} [rng]
 * @param {{ mine?: string[] }} [options] mine : académies de l'utilisateur ; on garde les manches de leur dernière finale
 * @returns {CircuitEvent[]} événements joués
 */
export function playCircuitStep(circuit, step, squads, rng = Math.random, { mine = [] } = {}) {
  if (circuit.played.includes(step.id)) return [];
  circuit.played.push(step.id);
  const kind = /** @type {CircuitKind} */ (step.kind);
  if (!["open", "major", "worlds"].includes(kind) || !squads.length) return [];
  const { zones, perZone } = ACADEMY.circuit;
  const split = (circuit.splitPoints[step.split] ??= {});
  const fields = zones.map((zone) => zoneField(circuit, zone, squads, rng));
  const bySquad = Object.fromEntries(squads.map((s) => [s.id, s]));
  // Carnet : tous les jeunes ont leur ligne de la saison, même sur le banc.
  for (const s of squads) for (const p of s.players) notebookYear(p, circuit.season, s.id, ovrOf(p));

  const run = (/** @type {Entrant[]} */ field, /** @type {(play: import("./academyFormats.js").PlaySeries) => import("./academyFormats.js").CircuitResultData} */ format, /** @type {string | null} */ zone) => {
    const player = eventPlayer(field, rng);
    const { ranking, matches, groups } = format(player.playSeries);
    if (ranking.slice(0, 2).some((id) => mine.includes(id))) {
      const final = matches[matches.length - 1];
      circuit.final = { event: zone ? `${step.id}-${zone}` : step.id, a: final.a, b: final.b, names: Object.fromEntries(field.filter((x) => x.id === final.a || x.id === final.b).flatMap((x) => x.starters.map((p) => [p.id, p.name]))), games: player.lastSeries() };
    }
    const event = closeEvent(circuit, { id: zone ? `${step.id}-${zone}` : step.id, step: step.id, zone, kind, title: step.title }, field, { ranking, matches, groups }, player.lines, split, bySquad, rng);
    circuit.events.push(event);
    return event;
  };

  if (kind === "open") return fields.map((field, i) => run(field, (play) => playAcademyOpen(byPoints(field, circuit.points).map((x) => x.id), play), zones[i].id));
  const points = kind === "major" ? split : circuit.points;
  const zoneById = Object.fromEntries(fields.flat().map((x) => [x.id, x.zone]));
  // Une académie et son antenne dans la même zone : au Major, la moins bien classée laisse sa place à la suivante.
  const oneEach = (/** @type {Entrant[]} */ list) => list.filter((x) => x === list.find((y) => academyClubId(y.id) === academyClubId(x.id)));
  const ranked = fields.map((field) => byPoints(field, points)).map((list) => (kind === "major" ? oneEach(list) : list));
  const direct = ranked.flatMap((list) => list.slice(0, perZone));
  if (kind === "major") {
    const [firsts, seconds] = [0, 1].map((place) => byPoints(ranked.map((list) => list[place]), points).map((x) => x.id));
    return [run(direct, (play) => playAcademyMajor(firsts, seconds, zoneById, play), null)];
  }
  const others = byPoints(ranked.flatMap((list) => list.slice(perZone)), points).slice(0, WORLDS_SIZE - direct.length);
  const field = byPoints([...direct, ...others], points);
  return [run(field, (play) => playAcademyWorlds(field.map((x) => x.id), zoneById, play), null)];
}

/** Points, carnets, potentiel et fiche de l'événement une fois joué. @returns {CircuitEvent} */
function closeEvent(/** @type {Circuit} */ circuit, /** @type {{ id: string, step: string, zone: string | null, kind: CircuitKind, title: string }} */ head, /** @type {Entrant[]} */ field,
  /** @type {import("./academyFormats.js").CircuitResultData} */ { ranking, matches, groups }, /** @type {Record<string, import("./academyMatches.js").EventLine>} */ lines,
  /** @type {Record<string, number>} */ split, /** @type {Record<string, AcademySquad>} */ squads, /** @type {Rng} */ rng) {
  const { kind } = head;
  const chances = ACADEMY.circuit.potentialChance[kind];
  const byId = Object.fromEntries(field.map((x) => [x.id, x]));
  const mvp = mvpOf(lines, ranking.slice(0, 2));
  /** @type {string[]} */
  const boosted = [];
  /** @type {Record<string, KidLine>} */
  const kidLines = {};
  ranking.forEach((id, place) => {
    if (kind !== "worlds") {
      const pts = (OPEN_POINTS[1][place] ?? 0) * (kind === "major" ? 2 : 1);
      circuit.points[id] = (circuit.points[id] ?? 0) + pts;
      if (kind === "open") split[id] = (split[id] ?? 0) + pts;
    }
    if (byId[id].amateur) return;
    // Léger boost de potentiel pour les jeunes alignés, selon la place. Jamais d'OVR.
    for (const p of /** @type {Player[]} */ (byId[id].starters)) {
      const boost = rng() < (chances[place] ?? 0) && raisePotential(p);
      if (boost) boosted.push(p.id);
      const year = notebookYear(p, circuit.season, id, ovrOf(p));
      noteResult(year, kind, place + 1, ranking.length, boost);
      noteMatches(year, lines[p.id], mvp?.id === p.id ? head : null);
      const l = lines[p.id];
      kidLines[p.id] = [l.games, l.goals, l.saves, l.mvps, Math.round((lineNote(l) ?? 0) * 100) / 100];
    }
  });
  const winner = byId[ranking[0]];
  noteCoachTitle(/** @type {any} */ (squads[winner.id]?.coach), kind, true); // son salaire suivra, et son diplôme vient plus vite
  return {
    ...head, ranking, matches, groups, boosted, mvp, lines: kidLines,
    names: Object.fromEntries(field.map((x) => [x.id, x.name])),
    // Mondial : petite prime pour le club vainqueur (versée par academySeason.js, qui tient les budgets).
    prize: kind === "worlds" && !winner.amateur ? { teamId: winner.id, amount: ACADEMY.circuit.worldsPrize } : null,
    trio: winner.starters.map((p) => ({ id: p.id, name: p.name, age: p.age })), coach: squads[winner.id]?.coach?.name ?? null,
  };
}
