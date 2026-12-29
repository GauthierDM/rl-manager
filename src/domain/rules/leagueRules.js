// @ts-check
// Ligue des partenaires (Gauthier, 29/12/2026 ; docs/design.md, section 26) : licences, cachet et barrages. Montants en K$.
// Le milieu de tableau touche plus que le haut, déjà payé par les Majors et les Worlds ; le bas touche moitié moins que le milieu (pas de tanking).

export const LEAGUE = {
  /** Licences par région, comme les vrais partenaires RLCS 2027. Une licence reste dans sa région. */
  licences: /** @type {Record<string, number>} */ ({ EU: 7, NA: 5, MENA: 2, SAM: 2, OCE: 2, APAC: 1, SSA: 1 }),
  /** Partenaires d'une nouvelle carrière. */
  founders: [
    "gentle-mates", "all-gamers-global", "team-vitality", "ninjas-in-pyjamas", "karmine-corp", "manchester-city-esports", "team-heretics",
    "shopify-rebellion", "spacestation-gaming", "fut-esports", "geng-mobil1-racing", "nrg", "team-falcons", "twisted-minds", "faze-clan", "furia",
    "pwr", "wildcard", "wolves-esports", "pioneers",
  ],
  /** Part des points de l'Utopia Cup comptée en points de ligue. */
  cupShare: 1 / 3,
  /** Points de ligue pour être classé, donc payé. */
  minPoints: 5,
  /** Part fixe d'un partenaire, selon les revenus de structure du club : le premier palier atteint. */
  fixed: [{ revenue: 800, amount: 0 }, { revenue: 300, amount: 20 }, { revenue: 0, amount: 70 }],
  /** Part de classement, avec ou sans licence : jusqu'à cette part des clubs classés de la région. */
  ranking: [{ upTo: 0.25, amount: 8 }, { upTo: 0.8, amount: 40 }, { upTo: 1, amount: 20 }],
  /** Petites régions : cachets et paliers de revenus réduits. */
  small: { regions: ["OCE", "APAC", "SSA"], pay: 0.85, revenue: 0.5 },
  /** Partenaires en danger (les derniers), par région ; un seul ailleurs. */
  inDanger: /** @type {Record<string, number>} */ ({ EU: 2, NA: 2 }),
  /** Part fixe gardée la saison qui suit une relégation. */
  parachute: 0.5,
};
