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
