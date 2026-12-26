// @ts-check
// Choix entre deux tournois (docs/design.md, section 20) : deux joueurs s'embrouillent, un joueur a mal au poignet, un club drague la star.
// Chaque choix arrive comme un message et attend une réponse avant l'événement suivant. Gauthier (26/12/2026) n'a gardé que ces trois
// sujets : ce sont ceux qui arrivent à de vrais pros sous contrat.
import { pickByWeight } from "../../shared/random.js";
import { DILEMMAS } from "../rules/careerRules.js";
import { fatigueOf, pairsOf } from "../clubs/teamLife.js";
import { lineupIds } from "../clubs/lineup.js";
import { isInjured } from "../players/injuries.js";
import { moraleOf } from "../players/morale.js";
import { isOrg, ovrOf } from "../players/players.js";
import { sendMessage } from "./inbox.js";

/** @typedef {"clash" | "wrist" | "courted"} DilemmaKind */
/** @typedef {{ text: string, params: Record<string, string | number>, morale: { id: string, n: number }[], fatigue?: number, out?: number, fans?: number, cost?: number }} Outcome morale : par joueur ; out : événements manqués */
/** @typedef {{ teams: any[], players: Record<string, any> }} World */

const bound = (/** @type {number} */ v) => Math.max(0, Math.min(100, Math.round(v)));

/** Tire au plus un choix après un événement. @returns {boolean} vrai si un message est parti */
export function drawDilemma(/** @type {any} */ career, /** @type {any} */ team, /** @type {World} */ world, /** @type {string} */ step, /** @type {() => number} */ rng = Math.random) {
  if (rng() >= DILEMMAS.chance) return false;
  const trio = lineupIds(team, world.players).map((id) => world.players[id]).filter((p) => p && p.role !== "coach" && !isInjured(p));
  const star = [...trio].sort((a, b) => ovrOf(b) - ovrOf(a))[0];
  const suitors = world.teams.filter((x) => x.id !== team.id && isOrg(x) && x.region === team.region && x.rating >= team.rating - DILEMMAS.courted.ratingGap);
  const possible = /** @type {DilemmaKind[]} */ ([]);
  if (trio.length > 1) possible.push("clash");
  if (star) possible.push("wrist");
  if (star && isOrg(team) && star.contract?.seasonsLeft > 0 && !star.preContract && suitors.length) possible.push("courted");
  const kind = possible.length ? pickByWeight(rng, possible, (k) => DILEMMAS[k].weight) : null;
  if (!kind) return false;
  const base = { from: /** @type {const} */ ("player"), step, dilemma: kind };
  if (kind === "clash") {
    // Les deux qui s'entendent le moins bien.
    const { a, b } = pairsOf(trio).sort((x, y) => x.value - y.value)[0];
    sendMessage(career, { ...base, playerId: a.id, otherId: b.id, key: "{a} and {b} argued about rotations after {event}. They are not talking to each other any more.", params: { a: a.name, b: b.name, event: step } });
  } else if (kind === "wrist") {
    const p = pickByWeight(rng, trio, (x) => 10 + fatigueOf(x)) ?? star;
    sendMessage(career, { ...base, playerId: p.id, key: "My wrist has been hurting for a few days. I can play, but it is not comfortable.", params: {} });
  } else {
    const club = pickByWeight(rng, suitors, () => 1);
    sendMessage(career, { ...base, playerId: star.id, clubId: club.id, key: "{club} contacted me behind your back. They want me next season.", params: { club: club.name } });
  }
  return true;
}

/** Choix possibles d'un message, avec leur texte. Le coach ne se propose que si le club en a un. */
export function dilemmaChoices(/** @type {any} */ message, /** @type {any} */ team, /** @type {Record<string, any>} */ players) {
  const name = (/** @type {string} */ id) => players[id]?.name ?? "";
  if (message.dilemma === "clash") {
    return [
      { key: "talk", label: "Get them to talk", help: "It works two times out of three. If not, both take it badly.", params: {} },
      { key: "first", label: "Side with {name}", help: "He is grateful, the other one is not.", params: { name: name(message.playerId) } },
      { key: "second", label: "Side with {name}", help: "He is grateful, the other one is not.", params: { name: name(message.otherId) } },
      ...(team.coachId ? [{ key: "coach", label: "Let the coach handle it", help: "The better the coach, the better it goes.", params: {} }] : []),
    ];
  }
  if (message.dilemma === "wrist") {
    return [
      { key: "rest", label: "Rest him", help: "He misses the next event, then comes back fit.", params: {} },
      { key: "play", label: "Let him play", help: "He gets more tired, and it can get worse.", params: {} },
    ];
  }
  return [
    { key: "bonus", label: "Pay him a bonus ({cost})", help: "He stays happy, but it costs money.", params: { cost: bonusFor(players[message.playerId]) } },
    { key: "complain", label: "Call the other club", help: "One chance in two that they back off.", params: {} },
    { key: "ignore", label: "Do nothing", help: "He may start to dream of leaving.", params: {} },
  ];
}

/** Prime pour retenir la star ($K). */
export const bonusFor = (/** @type {any} */ p) => Math.max(DILEMMAS.courted.minBonus, Math.round((p?.contract?.salary ?? 0) * DILEMMAS.courted.bonusShare));

/**
 * Applique un choix. L'issue reste dans le message, pour être relue.
 * @param {any} career @param {string} id @param {string} choice @param {{ team: any, players: Record<string, any> }} club
 * @param {() => number} [rng]
 * @returns {{ error: string } | null}
 */
export function answerDilemma(career, id, choice, { team, players }, rng = Math.random) {
  const m = (career.inbox ?? []).find((/** @type {any} */ x) => x.id === id);
  if (!m?.dilemma || m.outcome) return { error: "This conversation is over." };
  if (!dilemmaChoices(m, team, players).some((c) => c.key === choice)) return { error: "Unknown choice." };
  const D = DILEMMAS;
  const a = players[m.playerId], b = players[m.otherId];
  const say = (/** @type {string} */ text, /** @type {Partial<Outcome>} */ rest = {}) => /** @type {Outcome} */ ({ text, params: {}, morale: [], ...rest });
  const each = (/** @type {number} */ n, /** @type {any[]} */ ...who) => who.filter(Boolean).map((p) => ({ id: p.id, n }));
  /** @type {Outcome} */
  let out;
  if (m.dilemma === "clash") {
    const side = (/** @type {any} */ won, /** @type {any} */ lost) => say("{won} thanks you. {lost} feels betrayed.", { params: { won: won?.name ?? "", lost: lost?.name ?? "" }, morale: [...each(D.clash.backed, won), ...each(D.clash.blamed, lost)] });
    const coaching = players[team.coachId]?.stats?.coaching ?? 50;
    const good = rng() < (choice === "coach" ? Math.min(0.9, Math.max(0.3, (coaching - 30) / 65)) : D.clash.talkChance);
    out = choice === "first" ? side(a, b) : choice === "second" ? side(b, a)
      : good ? say("They talked it out. The trio comes out of it closer.", { morale: each(D.clash.solved, a, b) }) : say("It got worse. Nobody wants to say sorry.", { morale: each(D.clash.failed, a, b) });
  } else if (m.dilemma === "wrist") {
    out = choice === "rest" ? say("He rests and misses the next event.", { out: 1, morale: each(D.wrist.rested, a) })
      : rng() < D.wrist.worse ? say("The pain got worse: he has to stop.", { out: D.wrist.worseEvents, fatigue: D.wrist.fatigue, morale: each(D.wrist.hurt, a) })
      : say("He grits his teeth. It holds, but he is more tired.", { fatigue: D.wrist.fatigue });
  } else if (choice === "bonus") {
    const cost = bonusFor(a);
    if ((career.budgets?.[team.id] ?? 0) < cost) return { error: "Not enough budget." };
    out = say("He turns them down and thanks you.", { cost, morale: each(D.courted.paid, a) });
  } else if (choice === "complain") {
    out = rng() < D.courted.backOff ? say("The other club backs off. The fans love it.", { fans: D.courted.fans }) : say("The other club denies everything, and he did not like you getting involved.", { morale: each(D.courted.meddled, a) });
  } else {
    out = rng() < D.courted.dream ? say("He cannot stop thinking about it. His head is elsewhere.", { morale: each(D.courted.dreaming, a) }) : say("It went nowhere. He is still focused on your team.");
  }

  for (const { id: who, n } of out.morale) if (players[who]) players[who].morale = bound(moraleOf(players[who]) + n);
  if (a && out.fatigue) a.fatigue = bound(fatigueOf(a) + out.fatigue);
  if (a && out.out) a.injury = { eventsLeft: out.out };
  Object.assign(m, { choice, outcome: out, read: true });
  return null;
}

