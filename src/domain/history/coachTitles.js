// @ts-check
// Palmarès des coachs (docs/design.md, section 13). Worlds : coach de l'effectif sacré. Majors et Opens : event.coach, noté depuis
// le 28/12/2026 quand les prix sont versés (app/seasonRewards.js). Avant cette date, le total des Majors vient de career.titles ;
// le club de ces Majors et les Opens sont retrouvés quand on sait qui coachait l'équipe cette saison-là.
import { seasonYear } from "./honours.js";
import { REAL_MAJOR_CHAMPIONS } from "./majorChampions.js";
import { REAL_EWC_CHAMPIONS } from "./ewcChampions.js";
import { openNumber, playerTitles } from "./titles.js";
import { REAL_WORLD_CHAMPIONS } from "./worldChampions.js";

/** @typedef {import("./titles.js").TitleKind} TitleKind */
/** @typedef {import("./titles.js").Win} Win */
/**
 * @typedef {object} CoachTitles
 * @property {string | null} id   null : coach réel absent du jeu, connu par son pseudo.
 * @property {string} name        Pseudo d'un coach réel, "" sinon.
 * @property {number} worlds
 * @property {number} majors      Tous ses Majors, y compris ceux dont le club n'est plus connu (absents de wins).
 * @property {number} opens
 * @property {number} ewc    Esports World Cups
 * @property {number} challengers Coupes Challengers
 * @property {Win[]} wins    Du plus ancien au plus récent.
 */

const ORDER = { opens: 0, majors: 1, ewc: 2, challengers: 3, worlds: 4 };

/**
 * Qui coachait chaque club, saison par saison, dans les saisons où les vainqueurs n'étaient pas encore notés avec leur coach.
 * Sûr l'année d'un titre mondial ; entre deux saisons où le club a le même coach, il l'a gardé.
 * @param {any} career
 * @returns {(teamId: string, season: number) => string | undefined}
 */
function pastCoaches(career) {
  /** @type {Map<string, [number, string][]>} */
  const known = new Map();
  const note = (/** @type {string} */ team, /** @type {number} */ season, /** @type {string | null | undefined} */ coach) => {
    if (coach) known.set(team, [...(known.get(team) ?? []), [season, coach]]);
  };
  for (const h of career.history ?? []) {
    note(h.champion, h.season, h.championSquad?.coach);
    for (const e of eventsOf(h)) note(e.event.ranking[0], h.season, e.event.coach);
  }
  for (const [team, coach] of Object.entries(career.coaches ?? {})) note(team, career.season, coach);
  return (teamId, season) => {
    const list = known.get(teamId) ?? [];
    const before = list.findLast(([s]) => s <= season), after = list.find(([s]) => s >= season);
    return before && after && before[1] === after[1] ? before[1] : undefined;
  };
}

/** Opens, Majors, Esports World Cup et Utopia Cup joués d'une saison. @returns {{ kind: "opens" | "majors" | "ewc" | "challengers", event: any, detail?: Partial<Win> }[]} */
const eventsOf = (/** @type {any} */ run) => [...(run?.splits ?? []).flatMap((/** @type {any} */ s) => [
  ...(s.opens ?? []).map((/** @type {any} */ event) => ({ kind: "opens", event, detail: { open: openNumber(event) } })), { kind: "majors", event: s.major, detail: { split: s.split } },
]), { kind: "ewc", event: run?.ewc }, { kind: "challengers", event: run?.challengers }].filter((/** @type {any} */ e) => e.event?.ranking?.length);

/**
 * Coachs les plus titrés : Worlds, puis Majors, puis Opens. Un ancien joueur ne garde ici que ses titres de coach.
 * @param {any} career
 * @param {{ withReal?: boolean, idOf?: (name: string) => string | null }} [opts] idOf : id d'un coach réel présent dans le jeu
 * @returns {CoachTitles[]}
 */
export function coachTitles(career, { withReal = true, idOf = () => null } = {}) {
  /** @type {Map<string, CoachTitles>} */
  const all = new Map();
  const of = (/** @type {string | null} */ id, name = "") => {
    const key = id ?? `name:${name.toLowerCase()}`;
    const x = all.get(key) ?? { id, name, worlds: 0, majors: 0, opens: 0, ewc: 0, challengers: 0, wins: [] };
    all.set(key, x);
    return x;
  };
  const add = (/** @type {CoachTitles} */ x, /** @type {TitleKind} */ kind, /** @type {string} */ team, /** @type {number} */ season, /** @type {Partial<Win>} */ detail = {}) => {
    x[kind]++;
    x.wins.push({ kind, team, season, ...detail });
  };
  if (withReal) {
    for (const [kind, list] of /** @type {const} */ ([["majors", REAL_MAJOR_CHAMPIONS], ["worlds", REAL_WORLD_CHAMPIONS], ["ewc", REAL_EWC_CHAMPIONS]])) {
      for (const c of list) if (c.coach) add(of(idOf(c.coach), c.coach), kind, c.org, c.year - seasonYear(0), { city: c.location, ...("arena" in c ? { arena: c.arena } : {}) });
    }
  }
  const history = career.history ?? [], coachThen = pastCoaches(career);
  /** @type {Record<string, number>} Majors de carrière déjà rattachés à un club */
  const placed = {};
  for (const run of [...history, career.currentRun?.run]) {
    for (const { kind, event, detail } of eventsOf(run)) {
      const team = event.ranking[0], coach = event.coach === undefined ? coachThen(team, run.season) : event.coach;
      if (!coach) continue;
      add(of(coach), kind, team, run.season, detail);
      if (kind === "majors") placed[coach] = (placed[coach] ?? 0) + 1;
    }
    if (run?.championSquad?.coach) add(of(run.championSquad.coach), "worlds", run.champion, run.season);
  }
  // Majors d'avant le 28/12/2026 : career.titles compte joueur et coach ensemble. On retire ceux gagnés avant sa reconversion.
  /** @type {Map<string, number>} */
  const turnedCoach = new Map(history.flatMap((/** @type {any} */ h) => (h.offseason?.newCoaches ?? []).map((/** @type {string} */ id) => [id, h.season])));
  const asPlayer = new Map(playerTitles(history.map((/** @type {any} */ h) => ({
    ...h, players: Object.fromEntries(Object.entries(h.players ?? {}).filter(([id]) => (turnedCoach.get(id) ?? -1) >= h.season)),
  })), null, { withReal: false }).map((p) => [p.id, p.majors]));
  const isCoach = new Set([...all.keys(), ...turnedCoach.keys(), ...Object.values(career.coaches ?? {}), ...(career.coachPool ?? []).map((/** @type {any} */ c) => c.id),
    ...Object.keys(career.retired ?? {}).filter((id) => career.retired[id].coachRetired || career.retired[id].role === "coach")]);
  for (const [id, won] of Object.entries(career.titles ?? {})) {
    // Un ancien joueur jamais vu à la tête d'une équipe a gagné ces Majors sur le banc, comme joueur.
    if (turnedCoach.has(id) && !all.has(id) && !Object.values(career.coaches ?? {}).includes(id)) continue;
    const missing = isCoach.has(id) ? won.majors - (asPlayer.get(id) ?? 0) - (placed[id] ?? 0) : 0;
    if (missing > 0) of(id).majors += missing;
  }
  for (const x of all.values()) x.wins.sort((a, b) => a.season - b.season || ORDER[a.kind] - ORDER[b.kind]);
  return [...all.values()].sort((a, b) => b.worlds - a.worlds || b.majors - a.majors || b.ewc - a.ewc || b.opens - a.opens || b.challengers - a.challengers);
}

/**
 * Première saison dont les Opens sont notés avec leur coach, si des saisons plus anciennes ne le sont pas ; sinon null.
 * @param {any} career
 * @returns {number | null}
 */
export function firstRecordedSeason(career) {
  const missing = (career.history ?? []).findLast((/** @type {any} */ h) => eventsOf(h).some((e) => e.event.coach === undefined));
  return missing ? missing.season + 1 : null;
}
