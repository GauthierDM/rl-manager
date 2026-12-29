// @ts-check
// Palmarès du Panthéon (docs/design.md, section 13) : trophées par paliers, joueurs les plus titrés, frise des saisons.
// Tout est relu dans career.history, la saison en cours et les titres réels : rien de nouveau dans la sauvegarde.
import { clubsOf } from "../clubs/seasonClubs.js";
import { seasonYear } from "./honours.js";
import { REAL_MAJOR_CHAMPIONS } from "./majorChampions.js";
import { REAL_EWC_CHAMPIONS } from "./ewcChampions.js";
import { REAL_WORLD_CHAMPIONS } from "./worldChampions.js";

/** Un trophée d'une autre couleur en remplace 10, puis 100 (Gauthier, 27/12/2026). */
export const TROPHY_STEPS = /** @type {const} */ ([100, 10, 1]);

/** Trophées à dessiner pour n titres, les plus gros d'abord : 22 -> 2 de 10 et 2 simples. */
export function trophies(/** @type {number} */ n) {
  let left = n;
  return TROPHY_STEPS.map((step) => {
    const count = Math.floor(left / step);
    left -= count * step;
    return { step, count };
  }).filter((x) => x.count);
}

/** @typedef {"worlds" | "majors" | "opens" | "ewc" | "challengers"} TitleKind */
/**
 * Un titre gagné. team : id, ou nom d'org avant la carrière ; season : 0 ou moins avant la carrière ; split : Major d'une saison
 * de carrière ; open : numéro de l'Open ; city et arena : lieu d'un titre réel.
 * @typedef {{ kind: TitleKind, team: string, season: number, split?: number, open?: number, city?: string, arena?: string }} Win
 */
/** Numéro d'un Open dans la saison : « Open 4 (EU) » -> 4. */
export const openNumber = (/** @type {any} */ event) => Number(/^Open (\d)/.exec(event.name)?.[1]) || undefined;

/**
 * @typedef {object} PlayerTitles
 * @property {string | null} id   null : champion réel absent du jeu, connu par son pseudo.
 * @property {string} name        Pseudo d'un champion réel, "" sinon.
 * @property {number} worlds
 * @property {number} majors
 * @property {number} opens       Opens gagnés en carrière (les joueurs des Régionales réelles ne sont pas connus).
 * @property {number} ewc    Esports World Cups
 * @property {number} challengers Coupes Challengers
 * @property {Record<string, number>} clubs  Clubs de ses titres (id, ou nom d'org pour un titre réel) et leur poids.
 * @property {Win[]} wins        Chaque titre, pour en donner le nom.
 * @property {{ team: string, season: number }} last  Dernier titre : saison de carrière, 0 ou moins avant la carrière.
 */

const WEIGHT = { worlds: 100, majors: 10, ewc: 8, opens: 1, challengers: 0.5 };

/**
 * Joueurs les plus titrés : Worlds (tout l'effectif sacré), puis Majors, puis Esports World Cups, puis Opens, puis Coupes Challengers (le club du joueur à ce moment de la saison).
 * @param {any[]} history
 * @param {any} live  career.currentRun, facultatif : ses Opens et Majors comptent dès qu'ils sont joués.
 * @param {{ withReal?: boolean, idOf?: (name: string) => string | null, clubOf?: (run: any) => string }} [opts]
 *   idOf : id d'un champion réel présent dans le jeu ; clubOf : ne compte que les titres de ce club, saison par saison
 * @returns {PlayerTitles[]}
 */
export function playerTitles(history, live, { withReal = true, idOf = () => null, clubOf } = {}) {
  const counts = (/** @type {any} */ run, /** @type {string | undefined} */ club) => !clubOf || clubOf(run) === club;
  /** @type {Map<string, PlayerTitles>} */
  const all = new Map();
  const add = (/** @type {string | null} */ id, /** @type {string} */ name, /** @type {TitleKind} */ kind, /** @type {string} */ team, /** @type {number} */ season, /** @type {Partial<Win>} */ detail = {}) => {
    const key = id ?? `name:${name.toLowerCase()}`;
    const x = all.get(key) ?? { id, name, worlds: 0, majors: 0, opens: 0, ewc: 0, challengers: 0, clubs: {}, wins: [], last: { team, season } };
    all.set(key, x);
    x[kind]++;
    x.wins.push({ kind, team, season, ...detail });
    x.clubs[team] = (x.clubs[team] ?? 0) + WEIGHT[kind];
    if (season >= x.last.season) x.last = { team, season };
  };
  if (withReal) {
    const past = [...REAL_MAJOR_CHAMPIONS.map((c) => ({ c, kind: /** @type {const} */ ("majors") })), ...REAL_WORLD_CHAMPIONS.map((c) => ({ c, kind: /** @type {const} */ ("worlds") })), ...REAL_EWC_CHAMPIONS.map((c) => ({ c, kind: /** @type {const} */ ("ewc") }))];
    for (const { c, kind } of past) for (const name of c.players) add(idOf(name), name, kind, c.org, c.year - seasonYear(0), { city: c.location, ...("arena" in c ? { arena: c.arena } : {}) });
  }
  const addSplits = (/** @type {any} */ run, /** @type {Record<string, any>} */ stats) => {
    // Vainqueurs de chaque split, comptés une fois : ensuite, un seul passage sur les joueurs.
    const won = (run.splits ?? []).map((/** @type {any} */ split) => {
      /** @type {Record<string, (number | undefined)[]>} */
      const opens = {};
      for (const o of split.opens ?? []) if (o.ranking?.[0]) (opens[o.ranking[0]] ??= []).push(openNumber(o));
      return { opens, major: split.major?.ranking?.[0] };
    });
    for (const [id, s] of Object.entries(stats)) {
      const clubs = clubsOf(s);
      if (!s.games || !clubs.length) continue;
      won.forEach((/** @type {{ opens: Record<string, (number | undefined)[]>, major?: string }} */ w, /** @type {number} */ i) => {
        const club = /** @type {string} */ (i ? clubs.at(-1) : clubs[0]);
        if (!counts(run, club)) return;
        if (w.major === club) add(id, "", "majors", club, run.season, { split: i + 1 });
        for (const open of w.opens[club] ?? []) add(id, "", "opens", club, run.season, { open });
      });
      for (const kind of /** @type {const} */ (["ewc", "challengers"])) {
        if (run[kind]?.ranking?.[0] === clubs.at(-1) && counts(run, clubs.at(-1))) add(id, "", kind, /** @type {string} */ (clubs.at(-1)), run.season);
      }
    }
  };
  for (const h of history ?? []) {
    addSplits(h, h.players ?? {});
    if (!h.champion || !counts(h, h.champion)) continue;
    const squad = h.championSquad;
    for (const id of new Set(squad ? [...squad.starters, ...(squad.subbedIn ?? []), ...(squad.bench ?? [])] : h.championRoster ?? [])) add(id, "", "worlds", h.champion, h.season);
  }
  if (live?.run) addSplits(live.run, live.pending?.before?.seasonStats ?? live.seasonStats ?? {});
  return [...all.values()].sort((a, b) => b.worlds - a.worlds || b.majors - a.majors || b.ewc - a.ewc || b.opens - a.opens || b.challengers - a.challengers);
}

/**
 * Une saison de la frise. Avant la carrière : season null et label de la saison réelle.
 * @typedef {object} TimelineSeason
 * @property {string} key
 * @property {number | null} season
 * @property {string} label       Court, sous la colonne : « S4 », « '33 ».
 * @property {string} name        En entier : « Season 4 (2017) », « 2033 ».
 * @property {any} run            Saison de carrière (archivée ou en cours), null avant la carrière.
 * @property {import("./worldChampions.js").WorldChampionship | undefined} [real]
 * @property {string | null} worlds   Champion du monde : id, ou nom de l'org avant la carrière.
 * @property {(string | null)[]} majors
 * @property {number | null} place    Place du club aux Worlds ; 0 : absent ; null : pas encore joués, ou avant la carrière.
 */

/**
 * @param {any[]} history
 * @param {any} run      career.currentRun?.run, facultatif
 * @param {string} teamId
 * @param {boolean} [withReal]
 * @returns {TimelineSeason[]} de la plus ancienne à la plus récente
 */
export function timeline(history, run, teamId, withReal = true) {
  const past = (withReal ? REAL_WORLD_CHAMPIONS : []).map((c) => {
    const closed = /^Season (\d+)$/.exec(c.season);
    return {
      key: `real-${c.season}`, season: null, run: null, real: c, worlds: c.org, place: null,
      label: closed ? `S${closed[1]}` : `’${String(c.year).slice(2)}`,
      name: c.season === String(c.year) ? c.season : `${c.season} (${c.year})`,
      majors: REAL_MAJOR_CHAMPIONS.filter((m) => m.season === c.season).map((m) => m.org),
    };
  });
  const played = [...(history ?? []), ...(run ? [run] : [])].filter((h) => h.splits).map((h) => {
    const year = String(seasonYear(h.season)), ranking = h.worlds?.ranking;
    return {
      key: String(h.season), season: h.season, run: h, label: `’${year.slice(2)}`, name: year,
      worlds: ranking?.[0] ?? h.champion ?? null,
      majors: h.splits.map((/** @type {any} */ s) => s.major?.ranking?.[0] ?? null),
      place: ranking?.length ? ranking.indexOf(teamId) + 1 : null,
    };
  });
  return [...past, ...played];
}
