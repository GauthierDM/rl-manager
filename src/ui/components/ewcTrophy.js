// @ts-check
// Coupe de l'Esports World Cup (Gauthier, 29/12/2026) : une colonne de triangles dorés, un globe et une couronne, d'après la vraie.
// Deux dessins : le grand, et un petit aux détails grossis (icônes du Panthéon, fiche d'un club, bilan de saison).
const [LIGHT, GOLD, DARK, SHADE, HOLLOW] = ["#ffe5a6", "#eab44c", "#b07c22", "#70490f", "#553909"];
const shape = (/** @type {string} */ fill, /** @type {string} */ d) => `<path d="${d}" fill="${fill}"/>`;

/** Dix étages : un triangle clair à gauche, un sombre à droite, et l'arête centrale en deux tons. */
const FLOORS = Array.from({ length: 10 }, (_, i) => {
  const y = 340 + i * 32;
  return shape(LIGHT, `M232,${y + 6}L250,${y + 31}H220L222,${y + 20}ZM272,${y}L250,${y + 30}H272ZM272,${y - 8}L246,${y - 8}L272,${y + 16}Z`)
    + shape(GOLD, `M272,${y}L294,${y + 30}H272ZM272,${y - 8}H298L272,${y + 16}Z`)
    + shape(HOLLOW, `M272,${y + 7}L283,${y + 21}H261Z`)
    + shape(DARK, `M313,${y + 6}L323,${y + 20}L325,${y + 31}H295Z`);
}).join("");

const DRAWING = [
  shape("#1f2c47", "M149,762H326V800H143Z"), shape("#141e34", "M326,762H396L402,800H326Z"),
  shape(GOLD, "M204,686H341L390,761H156Z"), shape(LIGHT, "M204,686H242L228,761H156Z"), shape(DARK, "M296,686H341L390,761H312Z"),
  `<path d="M197,697H348M189,710H357M181,722H365M172,735H373M164,748H382" stroke="${SHADE}" stroke-width="2"/>`,
  shape(GOLD, "M206,664H338L345,686H200Z"), shape(LIGHT, "M206,664H251L249,686H200Z"), shape(DARK, "M307,664H338L345,686H309Z"),
  shape(HOLLOW, "M206,331H339L328,500L336,664H209L217,500Z"), FLOORS,
  shape(GOLD, "M199,320L210,334Q226,500 213,664L200,654Q218,480 196,346Z"), shape(LIGHT, "M207,331L219,334Q229,500 219,664H212Q223,500 207,340Z"),
  shape(DARK, "M338,331L326,334Q316,500 326,664H333Q322,500 338,340Z"), shape(SHADE, "M346,320L336,334Q320,500 332,664L345,654Q327,480 349,346Z"),
  shape(GOLD, "M208,303H232L240,312L229,333L216,314L212,324L202,312Z"), shape(DARK, "M313,303H337L343,312L332,324L328,314L316,333L305,312Z"),
  `<circle cx="272" cy="267" r="64" fill="${DARK}"/>`, `<path d="M272,203A64,64 0 0 0 209,276A64,64 0 0 0 262,314A58,58 0 0 0 302,211A64,64 0 0 0 272,203Z" fill="${GOLD}"/>`,
  `<circle cx="245" cy="242" r="26" fill="${LIGHT}" opacity=".75"/>`,
  `<path d="M249,220L279,213L296,226L289,234L300,240L286,246L272,239L260,248L247,241L253,232ZM251,252L276,248L291,258H315L305,272L291,276L288,293L277,309L267,291L266,275L249,268ZM222,227L228,244L219,256L226,272L216,290Q203,258 222,227ZM309,220Q332,232 335,257L311,240Z" fill="${SHADE}" opacity=".8"/>`,
  shape(GOLD, "M243,199L247,174L257,188L265,167L273,186L280,167L288,188L298,174L302,199Z"), shape(LIGHT, "M243,199L247,174L257,188L265,167L273,186V199Z"),
  `<rect x="242" y="198" width="60" height="10" rx="3" fill="${DARK}"/>`,
].join("");

/** Même silhouette et mêmes couleurs, lisibles en tout petit. */
const SMALL_DRAWING = `<path d="M116,180H284C262,290 262,400 284,500H116C138,400 138,290 116,180Z" fill="#b07c24"/>${[220, 300, 380].map((y) => `<path d="M200,${y}L262,${y + 56}V${y + 80}L200,${y + 26}L138,${y + 80}V${y + 56}Z" fill="#ffe7ae"/>`).join("")}<path d="M116,500H284L340,590H60Z" fill="#e9b650"/><path d="M200,500H284L340,590H200Z" fill="#b07c24"/><path d="M50,590H350V636H50Z" fill="#1f2c47"/><circle cx="200" cy="130" r="86" fill="#b07c24"/><circle cx="188" cy="120" r="72" fill="#e9b650"/><path d="M158,88L214,80L238,102L214,118L256,128L228,164L210,200L190,158L150,130Z" fill="#70490f"/><path d="M148,58L156,2L178,28L200,0L222,28L244,2L252,58Z" fill="#ffe7ae"/>`;
/** En dessous de cette hauteur (rem), le petit dessin. */
const SMALL = 4;

/** @param {number} size hauteur, en rem @param {string} [cls] */
export function ewcTrophySvg(size, cls = "") {
  const [box, ratio, drawing] = size < SMALL ? ["0 0 400 640", 400 / 640, SMALL_DRAWING] : ["140 164 266 638", 266 / 638, DRAWING];
  return `<svg${cls ? ` class="${cls}"` : ""} viewBox="${box}" style="width:${+(size * ratio).toFixed(3)}rem;height:${size}rem" aria-hidden="true">${drawing}</svg>`;
}
