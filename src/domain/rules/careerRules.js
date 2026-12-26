// @ts-check
// Difficulté, défis et succès d'une carrière (domain/career/challenges.js, docs/design.md section 19).
export const DIFFICULTY = /** @type {Record<string, { label: string, budget: number, rating: number }>} */ ({
  // budget : facteur sur la trésorerie de départ ; rating : points de note de l'équipe de l'utilisateur en match.
  easy: { label: "Easy", budget: 1.5, rating: 1 },
  normal: { label: "Normal", budget: 1, rating: 0 },
  hard: { label: "Hard", budget: 0.6, rating: -0.8 },
});

/** Défis courts choisis au départ : but à atteindre avant la fin de la saison `seasons`. */
export const SCENARIOS = /** @type {Record<string, { label: string, help: string, seasons: number }>} */ ({
  debt: { label: "Save a club in debt", help: "You start with a debt worth one season of revenue. Get back above zero within 2 seasons.", seasons: 2 },
  worlds3: { label: "World champion in 3 seasons", help: "Win the Worlds before the end of your third season.", seasons: 3 },
  homegrown: { label: "The academy generation", help: "Play a Major with three starters trained at the club, within 8 seasons.", seasons: 8 },
  noTransfer: { label: "Without a cheque", help: "Win a Major within 6 seasons without ever paying a transfer fee.", seasons: 6 },
});

/** Choix entre deux tournois (domain/career/dilemmas.js) : chance par événement, puis effets sur le moral, la fatigue et l'argent. */
export const DILEMMAS = {
  chance: 0.3,
  clash: { weight: 4, talkChance: 0.66, solved: 5, failed: -5, backed: 5, blamed: -10 },
  wrist: { weight: 3, rested: 2, worse: 0.3, worseEvents: 2, fatigue: 15, hurt: -3 },
  courted: { weight: 2, ratingGap: 2, bonusShare: 0.1, minBonus: 5, paid: 10, backOff: 0.5, fans: 2, meddled: -4, dream: 0.4, dreaming: -15 },
};

/** Succès : une fois gagnés, ils restent. */
export const ACHIEVEMENTS = /** @type {Record<string, { label: string, help: string }>} */ ({
  firstOpen: { label: "First trophy", help: "Win an Open." },
  firstMajor: { label: "On the big stage", help: "Win a Major." },
  worldChampion: { label: "On top of the world", help: "Win the Worlds." },
  goldenRoad: { label: "Golden Road", help: "Win both Majors and the Worlds in one season." },
  dynasty: { label: "Dynasty", help: "Win the Worlds three times." },
  noOrg: { label: "From the garage", help: "Win an Open or play a Major with a team that has no org." },
  noSpending: { label: "Not a cent", help: "Win a Major without paying a transfer fee that season." },
  homegrownTrio: { label: "Made at home", help: "Win a trophy with three starters trained at the club." },
  rich: { label: "Full coffers", help: "Finish a season with more than $5M." },
  legend: { label: "Club legend", help: "See one of your players become a legend of the club." },
  survivor: { label: "Back from the brink", help: "Finish a season above zero after a season in debt." },
  tenSeasons: { label: "Loyal servant", help: "Manage for ten seasons." },
  fansLove: { label: "Loved by all", help: "Reach 90 in popularity." },
  comeback: { label: "Never beaten", help: "Win a series after being two games down." },
});
