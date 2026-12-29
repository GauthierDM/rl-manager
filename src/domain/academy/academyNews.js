// @ts-check
// Messages de l'académie (Gauthier, 28/12/2026) : seulement les grands moments, pour ne pas noyer la boîte de réception.
// Premier titre, finale mondiale, jeune prêt pour les pros. Fonctions pures.
import { ACADEMY } from "../rules/economy.js";
import { ovrOf } from "../players/players.js";

/** @typedef {{ key: string, params: Record<string, string | number>, playerId?: string }} AcademyMessage */

/**
 * @param {{ event: import("./academyCircuit.js").CircuitEvent | undefined, titles: { event: string, season: number }[], season: number, kids: any[], teamId: string }} ctx
 *   event : événement que l'académie vient de jouer ; titles : tous ses titres, celui-ci compris
 * @returns {AcademyMessage[]}
 */
export function academyMessages({ event, titles, season, kids, teamId }) {
  /** @type {AcademyMessage[]} */
  const messages = [];
  const place = event ? event.ranking.indexOf(teamId) + 1 : 0;
  const first = event && place === 1 && titles.length === 1 && titles[0].event === event.id && titles[0].season === season;
  if (event && event.kind === "worlds" && (place === 1 || place === 2)) {
    messages.push({ key: place === 1 ? "The academy is world champion! {kids} beat {team} in the final." : "The academy reached the final of the academy Worlds and lost against {team}.",
      params: { kids: event.trio.map((p) => p.name).join(", "), team: event.names[event.ranking[2 - place]] ?? "" } });
  } else if (event && first) messages.push({ key: "First title for the academy: {event}, won by {kids}.", params: { event: event.title, kids: event.trio.map((p) => p.name).join(", ") } });
  for (const p of kids) {
    if (p.readyTold || ovrOf(p) < ACADEMY.graduateOvr) continue;
    p.readyTold = true; // une fois dans sa vie, même s'il redescend sous le seuil
    messages.push({ key: "{player} is ready for the pros: {n} OVR at {age}.", params: { player: p.name, n: Math.round(ovrOf(p)), age: p.age }, playerId: p.id });
  }
  return messages;
}
