import { setRealClubHistory } from "../../domain/history/realClubHistory.js";
import { state } from "../../app/state.js";
import { STATS, TEAM_COLORS } from "../../domain/rules/constants.js";
import { ovrOf, initialProfile, startingTreasury, regionLevel, shiftOvr, isOrg, setReactivityForAge } from "../../domain/players/players.js";
import { COACH_DEFAULT_OVR, COACH_GROWTH } from "../../domain/rules/playerRules.js";
import { teamRating } from "../../domain/clubs/lineup.js";
import { initialPositions } from "../../domain/players/positions.js";
import { nationalityOf } from "../../domain/players/nationality.js";
import { reservePeople } from "../../domain/players/pseudos.js";

// Hash déterministe d'une chaîne : même joueur, mêmes stats à chaque chargement.
export function hash(str) {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

// Stats d'un joueur : niveau de la région ± jitter, puis surcharges de stats.json.
export function makeStats(id, region, override) {
  const base = regionLevel(region);
  const stats = {};
  for (const s of STATS) {
    const jitter = (hash(id + s) % 11) - 5;
    stats[s] = Math.min(99, Math.max(1, base + jitter));
  }
  return { ...stats, ...override };
}

// Note globale d'un joueur (OVR), pondérée par STAT_WEIGHTS.
export const overall = ovrOf;

// Note d'équipe : moyenne des OVR des titulaires.
export const teamOverall = (team) => teamRating(team, state.players);

// Coach (optionnel dans teams.json : "coach": { "id", "name" }). Il ne joue que s'il manque un titulaire.
// Ses stats viennent de stats.json (pic de carrière ajusté à son âge), sinon 40 à 50 d'OVR.
function makeCoach(t, overrides, careers) {
  if (!t.coach) return null;
  // coaching : note fixée d'après le palmarès réel de coach (Liquipedia, 29/11/2026), à part des stats de joueur.
  const { salary, age, potential, position, coaching, ...statOverride } = overrides[t.coach.id] ?? {};
  const coach = {
    id: t.coach.id,
    name: t.coach.name,
    role: "coach",
    teamId: t.id,
    teamName: t.name,
    region: t.region,
    nationality: nationalityOf({ id: t.coach.id, region: t.region }),
    stats: makeStats(t.coach.id, t.region, statOverride),
  };
  setReactivityForAge(coach, 0); // réactivité au niveau du coach (il ne vieillit pas comme un joueur)
  if (!Object.keys(statOverride).length) {
    const [min, max] = COACH_DEFAULT_OVR;
    shiftOvr(coach, min + (hash(t.coach.id + "coach") % (max - min + 1)) - ovrOf(coach));
  }
  initialProfile(coach, hash, { age, potential });
  coach.careerEarnings = realEarnings(careers, coach.id);
  // Note de coaching = palmarès réel (stats.json), sinon mental du coach ; son potentiel de coach est plus haut s'il est jeune.
  coach.stats.coaching = coaching ?? coach.stats.mental;
  coach.coachPotential = Math.min(COACH_GROWTH.max, coach.stats.coaching + Math.max(1, Math.round((COACH_GROWTH.realPotential.untilAge - coach.age) / COACH_GROWTH.realPotential.yearsPerPoint)));
  if (salary != null) coach.contract.salary = salary;
  if (!isOrg(t)) coach.contract.salary = 0; // équipe sans org : le coach vit des cash prizes
  state.players[coach.id] = coach;
  return coach.id;
}

// Charge teams.json, stats.json et careers.json (et teamHistory.json), remplit state.players et state.teams.
// stats.json peut surcharger les stats, ainsi que age, potential et salary.
// Un joueur au-delà du 3e dans teams.json est remplaçant (le meilleur OVR joue).
export async function loadData() {
  const [rawTeams, overrides, careers] = await Promise.all([
    fetch("data/teams.json").then((r) => r.json()),
    fetch("data/stats.json").then((r) => r.json()),
    fetch("data/careers.json").then((r) => r.json()),
  ]);
  buildBaseData(rawTeams, overrides, careers);
  // Historique réel des équipes (fiche joueur) : pas indispensable pour jouer, chargé sans bloquer.
  fetch("data/teamHistory.json").then((r) => r.json()).then(setRealClubHistory).catch(() => setRealClubHistory({}));
}

// Gains réels avant la carrière (careers.json, en $, source Liquipedia) convertis en milliers comme careerEarnings.
const realEarnings = (careers, id) => Math.round((careers[id]?.earnings ?? 0) / 1000);

// Construit l'état de départ à partir des données brutes (séparé pour les tests Node).
export function buildBaseData(rawTeams, overrides, careers = {}) {
  state.players = {};
  state.formerTeams = []; // carrière recommencée sans recharger la page : plus d'équipe de l'ancienne
  state.teams = rawTeams.map((t) => {
    const playerIds = t.players.map((p) => {
      const { salary, age, potential, position, ...statOverride } = overrides[p.id] ?? {};
      const player = {
        id: p.id,
        name: p.name,
        teamId: t.id,
        teamName: t.name,
        region: t.region,
        nationality: nationalityOf({ id: p.id, region: t.region }),
        stats: makeStats(p.id, t.region, statOverride),
      };
      initialProfile(player, hash, { age, potential });
      player.careerEarnings = realEarnings(careers, p.id);
      if (salary != null) player.contract.salary = salary;
      if (!isOrg(t)) player.contract.salary = 0; // équipe sans org : pas de salaire, seulement les cash prizes
      state.players[p.id] = player;
      return p.id;
    });
    // Postes : ceux de stats.json d'abord, puis 1er / 2e / 3e homme selon le profil de jeu.
    const positions = initialPositions(playerIds.map((id) => state.players[id]), Object.fromEntries(playerIds.map((id) => [id, overrides[id]?.position])));
    for (const id of playerIds) state.players[id].position = positions[id];
    const team = {
      id: t.id,
      name: t.name,
      region: t.region,
      org: isOrg(t),
      ...(t.logo ? { logo: t.logo } : {}), // équipe qui a pris la place d'une autre : pas le logo de son id
      budget: startingTreasury(t),
      color: TEAM_COLORS[t.id] ?? null,
      playerIds,
      coachId: makeCoach(t, overrides, careers),
      rating: 0,
    };
    team.rating = teamOverall(team);
    return team;
  });
  // Pseudos des vrais joueurs et coachs : jamais repris par un régen.
  reservePeople(Object.values(state.players));
}
