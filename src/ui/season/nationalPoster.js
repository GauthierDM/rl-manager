// Affiche d'avant-match des sélections (maquette A, choisie par Gauthier le 29/12/2026) : les deux pays face à face,
// leurs trois joueurs, le chemin déjà fait et le bouton qui joue la série.
import { esc } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { nationName } from "../components/flag.js";
import { GROUP_SCHEDULE, QUALIFIER_STEPS, qualifierSides, regionOf, decidersOf } from "../../domain/competition/nationsCup.js";

const KO_ROUNDS = ["Round of 16", "Quarter-finals", "Semi-finals", "Final"];
const Q_ROUNDS = { u1: "Upper quarterfinals", u2: "Upper quarterfinals", u3: "Upper quarterfinals", u4: "Upper quarterfinals", u5: "Qualification match", u6: "Qualification match", l1: "Lower round 1", l2: "Lower round 1", l3: "Lower round 2", l4: "Lower round 2", l5: "Lower final" };

/** Une série vue du pays entraîné : manches gagnées, perdues, adversaire. */
const seen = (mine, m, key, round) => (m.a === mine ? { round, us: m.sa, them: m.sb, opp: key(m.b) } : { round, us: m.sb, them: m.sa, opp: key(m.a) });

/** Prochain match d'une coupe (groupes puis tableau), ou null si le pays entraîné est éliminé. */
export function cupFixture(cup) {
  const mine = cup.entries.findIndex((e) => e.coached);
  const key = (i) => cup.entries[i].key;
  if (!cup.alive?.includes(mine)) return null;
  const road = cup.matches.filter((m) => m.a === mine || m.b === mine).map((m) => seen(mine, m, key, m.round ? t(KO_ROUNDS[m.round - 1]) : t("Matchday {n}", { n: m.day + 1 })));
  if (cup.groups && cup.day < GROUP_SCHEDULE.length) {
    const group = cup.groups.find((g) => g.includes(mine)), at = group.indexOf(mine);
    const pair = GROUP_SCHEDULE[cup.day].find((x) => x.includes(at));
    const opp = group[pair[0] === at ? pair[1] : pair[0]];
    return { title: t("Matchday {n}", { n: cup.day + 1 }), opp: key(opp), ids: cup.entries[opp].playerIds, bestOf: 5, road, next: [] };
  }
  const at = cup.alive.indexOf(mine), opp = cup.alive[at ^ 1];
  const round = 4 - Math.log2(cup.alive.length);
  const other = cup.alive.length > 2 ? [cup.alive[(at ^ 2) & ~1], cup.alive[((at ^ 2) & ~1) + 1]].map(key) : [];
  return { title: t(KO_ROUNDS[round]), opp: key(opp), ids: cup.entries[opp].playerIds, bestOf: cup.alive.length === 2 ? 7 : 5, road, next: other, size: cup.alive.length };
}

/** Prochain match des qualifications (ou du Continental), ou null s'il n'y en a pas à ce tour. */
export function qualifierFixture(q, nation) {
  if (q.field) return null;
  const name = regionOf(nation), region = q.regions[name];
  const deciders = decidersOf(name, q.places?.[name]);
  for (const [id, a, b] of QUALIFIER_STEPS[q.step]) {
    const sides = [a, b].map((from) => qualifierSides(region, from));
    if (!sides.includes(nation)) continue;
    const road = region.matches.filter((m) => m.a === nation || m.b === nation).map((m) => seen(nation, m, (x) => x, t(Q_ROUNDS[m.id])));
    return { title: t(Q_ROUNDS[id]), opp: sides[0] === nation ? sides[1] : sides[0], ids: null, bestOf: deciders.includes(id) ? 7 : 5, road, next: [] };
  }
  return null;
}

const cupDrawing = `<svg class="nat-cup" viewBox="0 0 120 150" aria-hidden="true"><path d="M28 12h64v34c0 24-14 40-32 40S28 70 28 46zM52 84h16v32H52zM34 116h52l6 24H28z"/><path class="nat-handles" d="M28 22H10c0 24 8 36 24 38M92 22h18c0 24-8 36-24 38"/></svg>`;

/** d : { fixture, nation, competition, goal, reached, calendar, action, mine: [html visage, nom, note], theirs, colors, flag, button, view } */
export function posterHTML(d) {
  const { fixture, nation } = d;
  const side = (code, players, color) => `<section style="--team:${color}"><h2>${d.flag(code)}<span>${esc(nationName(code))}</span></h2>
    <div>${players.length ? players.map((p) => `<figure>${p.face}<figcaption>${esc(p.name)} <b>${p.ovr}</b><small>${p.post}</small></figcaption></figure>`).join("") : d.flag(code, "nat-emptyflag")}</div></section>`;
  const past = fixture.road.slice(-3).map((m) => `<li><span>${t(m.us > m.them ? "{round}, won" : "{round}, lost", { round: m.round })}</span><b>${m.us} – ${m.them} ${d.flag(m.opp)} ${esc(nationName(m.opp))}</b></li>`).join("");
  const next = fixture.next.length ? `<li><span>${t("Then")}</span><b>${esc(t("{a} or {b}", { a: nationName(fixture.next[0]), b: nationName(fixture.next[1]) }))}</b></li>` : "";
  const line = `${d.competition}. ${t("{a} against {b}, best of {n}.", { a: nationName(nation), b: nationName(fixture.opp), n: fixture.bestOf })} ${t("Federation goal")} : ${t(d.goal)}${d.reached ? `, ${t("already reached")}` : ""}.`;
  return `<div class="nat-poster">${d.calendar}<header>${cupDrawing}<div><h1>${esc(fixture.title)}</h1><p>${esc(line)}</p></div>${cupDrawing}</header>
    <div class="nat-versus">${side(nation, d.mine, d.colors[0])}${side(fixture.opp, d.theirs, d.colors[1])}</div>
    <footer><ol>${past}${next}</ol><button type="button" class="btn btn--quiet" data-nat="close">${t("Later")}</button><button type="button" class="btn btn--quiet" data-nat="view">${t(d.view)}</button><button type="button" class="btn btn--primary" data-nat="${d.action}" autofocus>${t("Play: {round}", { round: fixture.title })}</button></footer></div>`;
}
