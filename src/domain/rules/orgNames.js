// @ts-check
// Attachement des joueurs au nom de leur équipe (Gauthier, 29/12/2026) : changer un vrai nom de club les déçoit beaucoup,
// changer un nom pour rire (« 1 », « you not a champ. you a clown. ») ne leur fait rien.

/**
 * Moral perdu par chaque joueur quand l'équipe abandonne un vrai nom de club en devenant une org. Le manager peut reprendre
 * ce nom en payant cost (K$, à la taille du club) : le moral perdu revient, plus trust points de confiance.
 */
export const RENAME = { morale: 20, cost: 200, trust: 10 };

/** Mots d'un vrai nom de club. « Esport » au singulier : nom provisoire d'une équipe dont l'org est partie (WITHDRAWAL.suffix). */
const CLUB_WORD = /\b(e-?sports|gaming|corp|club|fc|org)\b/i;
/** Vrais noms sans ces mots, puis noms pour rire qui en ont un. */
const CLUB_NAMES = new Set(["Ikkaku", "Pirate Token", "RMH EZ", "WASSUP", "Team Vision", "Nihil", "Vorpal Sword", "Dynasty", "Totem", "nerve", "Team Abyssal", "The Beasts From Beyond", "Nagatomo Ninjas", "3CATS", "INARIZAKI", "GracesBlaze", "The Punishers", "Midwest Mafia", "Unity"]);
const JOKE_NAMES = new Set(["Club Sandwich"]);

/** L'équipe porte-t-elle un vrai nom de club ? */
export const isClubName = (/** @type {string} */ name) => CLUB_NAMES.has(name) || (CLUB_WORD.test(name) && !JOKE_NAMES.has(name));

/** Vraies équipes sans mot de club, avec leur propre logo ou une identité connue : elles gardent leur nom elles aussi. */
const REAL_TEAMS = new Set(["La Masia", "Jungle Juicers", "Team Finland", "Team Aztra", "ROUNDS", "Cristobal Colon", "Marine Region"]); // les deux derniers : la même équipe, avant et après décembre 2026
/** Une équipe laissée par une org reprend-elle ce nom ? Sinon, elle en prend un de TROLL_NAMES (clubs/formerIdentity.js). */
export const keepsItsName = (/** @type {string} */ name) => isClubName(name) || REAL_TEAMS.has(name);

/**
 * Noms pour rire des équipes sans vrai nom de club, quand une org les laisse. Deux styles, choisis par Gauthier (30/12/2026) :
 * une chance sur deux chacun, sinon les six noms de noobs ne sortiraient presque jamais.
 */
export const TROLL_NAMES = {
  jokes: [
    "C'est Le Lag", "Ma Manette Est Morte", "Wi-Fi De La Voisine", "Maman On Passe À La Télé", "Bronze De Cœur",
    "what a save", "ff at 5", "no boost no problem", "blame the camera", "wifi warriors", "coach is asleep", "nice shot (it was a clear)", "gg go next", "free win",
    "one more game", "demo only", "my dog plays third", "who invited us", "still loading", "3 left feet", "bronze in disguise", "own goal specialists",
    "we peaked in 2019", "trust me bro", "soup", "last place enjoyers", "uninstalling tonight",
  ],
  noobs: ["gros noobs", "petits noobs", "les bots du salon", "bronze forever", "3 noobs 1 boost", "noob academy"],
};
