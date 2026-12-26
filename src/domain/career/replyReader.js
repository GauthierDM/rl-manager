// @ts-check
// Lit une réponse écrite librement par l'utilisateur, en français ou en anglais, et en conclut une intention (docs/design.md, section 20).
// Aucun service extérieur : des mots, des tournures, la négation, et de qui la phrase parle. Pur : même texte, même lecture.

/** @typedef {"humble" | "confident" | "provoke" | "warm" | "joke" | "sorry" | "blame" | "insult"} Intent */
/** @typedef {{ intents: Intent[], strength: number, words: number }} Reading intents : les plus nettes d'abord (vide : rien de clair) ; strength : 1 calme, 2 appuyé */

/** Débuts de mots, sans accents. */
const STEMS = /** @type {Record<Intent, string[]>} */ ({
  humble: ["humble", "modest", "travail", "bosse", "progress", "apprend", "concentr", "patien", "serieu", "respectons", "work", "improv", "learn", "focus", "step", "effort"],
  confident: ["gagn", "champion", "victoire", "vainqu", "confian", "pret", "meilleur", "titre", "trophee", "invincib", "imbattab", "favori", "ambiti", "objectif", "promet", "promis", "garanti", "win", "best", "ready", "confiden", "title", "trophy", "unbeatab", "promise", "guarante", "believe"],
  provoke: ["ecras", "eclat", "demoli", "detrui", "humili", "trembl", "pleur", "ridicul", "facile", "rageux", "jaloux", "bouffon", "fragile", "crush", "destroy", "smash", "easy", "crying", "scared", "haters", "jealous", "clown", "trash", "weak"],
  warm: ["merci", "bravo", "fier", "soutien", "supporter", "public", "aime", "adore", "love", "famille", "ensemble", "heureu", "content", "felicit", "thank", "proud", "support", "fans", "family", "together", "happy", "congrat", "respect"],
  joke: ["mdr", "lol", "ptdr", "haha", "hihi", "xd", "blague", "rigol", "joke", "kidding", "pizza", "kebab", "buffet", "grand-mere", "mamie", "sieste", "grandma", "nap"],
  sorry: ["desole", "excus", "pardon", "decu", "decevan", "honte", "responsab", "regret", "rate", "sorry", "apolog", "disappoint", "asham", "fault", "failed"],
  blame: ["virer", "vire", "banc", "fautifs", "coupable", "bench", "fire", "lazy", "faineant", "paresseu"],
  insult: ["connard", "connass", "encul", "batard", "merde", "salop", "abruti", "debile", "idiot", "imbecile", "cretin", "fdp", "ntm", "tg", "fuck", "shit", "asshole", "bitch", "moron", "stupid", "loser"],
});
/** Mots courts, reconnus seulement en entier. */
const EXACT = /** @type {Record<string, Intent>} */ ({ calme: "humble", calm: "humble", foi: "confident", rate: "sorry", rates: "sorry", pret: "confident", prets: "confident", tg: "insult", xd: "joke", vire: "blame", fire: "blame", banc: "blame", nap: "joke", aime: "warm", aimons: "warm" });
const WHOLE = new Set(["rate", "pret", "tg", "xd", "vire", "fire", "banc", "nap", "aime"]);
/** Ce que devient une intention niée : « pas les meilleurs » est humble, « pas fier » s'excuse. */
const NEGATED = /** @type {Partial<Record<Intent, Intent>>} */ ({ confident: "humble", provoke: "humble", warm: "sorry", blame: "warm", humble: "confident" });
const NOT = new Set(["pas", "jamais", "aucun", "aucune", "sans", "ni", "not", "never", "no", "don't", "dont", "isn't", "aren't", "won't", "can't", "without"]);
/** Mauvais, nul... : tout dépend de qui on parle. */
const BAD = ["nul", "mauvais", "catastroph", "pourri", "bad", "terrible", "awful", "horrible"];
const US = new Set(["on", "nous", "je", "j", "moi", "we", "i", "us", "notre", "nos", "our"]);
const TEAM = new Set(["joueurs", "joueur", "equipe", "gars", "players", "player", "team", "boys"]);

/** Tournures entières, lues avant les mots, puis retirées. */
const PHRASES = /** @type {[RegExp, Intent][]} */ ([
  // On parle à un joueur : ce qui rassure, ce qui rejette.
  [/\bcompte (toujours )?sur (toi|vous)\b|\b(count|counting) on you\b|\b(besoin de toi|need you)\b/, "warm"],
  [/\brepose(z)?-?\s?(toi|vous)\b|\bprend(s|ez)? (bien )?(ton|votre) temps\b|\bprend(s|ez)? soin\b|\btake (your time|care|a break|some rest)\b|\bget well\b|\bbon retablissement\b/, "warm"],
  [/\b(on est|je suis|nous sommes) (tous |la |toujours )*(avec|derriere|pour) toi\b|\b(we are|we're|i am|i'm) (all )?(with|behind) you\b|\bcourage\b|\b(t'inquiete|ne t'en fais|vous inquietez)\b|\bdon't worry\b/, "warm"],
  [/\b(tu es|t'es|you are|you're) (tres |super |si |very |so )?(important|indispensable|essentiel|essential)\b/, "warm"],
  [/\bget over it\b|\barrete de (pleurer|te plaindre|raler)\b|\bstop (crying|complaining|whining)\b|\bpas mon probleme\b|\bnot my problem\b|\bdebrouille(-| )toi\b/, "provoke"],
  [/\bdegage\b|\bva voir ailleurs\b|\btu peux partir\b|\byou can leave\b|\b(are|is) to blame\b/, "blame"],
  [/\b(ma|notre) faute\b|\bmy fault\b|\bour fault\b/, "sorry"],
  [/\b(la|c'est la) faute (de|des|a|aux)\b|\bblame (them|my|the)\b/, "blame"],
  [/\bpeur de (nous|moi)\b|\b(afraid|scared) of (us|me)\b/, "provoke"],
  [/\b(peur|craindre) de personne\b|\bpeur de rien\b|\bafraid of (nobody|no one|nothing|anyone)\b/, "confident"],
  [/\b(devraient|doivent|vont|peuvent) (avoir peur|trembler)\b|\bshould be (afraid|scared)\b|\bont peur\b/, "provoke"],
  [/\b(pas|not|aren't|n'a pas|jamais) (peur|afraid|scared)\b/, "confident"],
  [/\bon va (tout |les |tous )*(gagner|battre|prendre)\b|\bwe('re| are) going to win\b|\bwe will win\b/, "confident"],
  [/\b(trop|tres) (chaud|fort)s?\b|\ben feu\b|\bon fire\b|\b(les|vous) prend(s)? tous\b|\bplus forts?\b|\bstronger\b|\bwe got this\b/, "confident"],
  [/\b(mal|pas bien) joue\b|\bplayed (badly|poorly)\b|\bpas a la hauteur\b|\bnot good enough\b/, "sorry"],
  [/\b(s'en|m'en|vous en|t'en) (fout|fous|fiche|bats)\b|\bquestion suivante\b|\bnext question\b|\bdon't care\b/, "provoke"],
  [/\bmatch (apres|par) match\b|\b(game|step) by (game|step)\b|\bpas a pas\b|\b(faire|fera|ferons|ferai) mieux\b|\bdo better\b|\bon verra\b|\bwe('ll| will) see\b/, "humble"],
  [/\bde mieux en mieux\b|\bdonne\b|\bbien joue\b|\bwell played\b|\bgood game\b|\bgg\b/, "warm"],
  [/\bpas fini\b|\bnot done\b|\bbattre n'importe qui\b|\bbeat anyone\b/, "confident"],
  [/\bmontre(z)?-?\s?(nous|moi)\b|\bshow (us|me) how\b|\btant que ca dure\b|\bwhile it lasts\b/, "provoke"],
  [/\bpolitesse\b|\bmanners\b|\bprete notre chance\b|\blent them our luck\b|\bfree food\b/, "joke"],
  [/\bmon chat\b|\bmy (dog|cat)\b|\bon etait venus pour\b/, "joke"],
  [/\bferme(z)? (ta|la|vos|votre) (gueule|bouche)\b|\bshut up\b|\bnique\b/, "insult"],
]);
const EMOJI = /** @type {[RegExp, Intent][]} */ ([[/[😂🤣😆😜🤡]/u, "joke"], [/[❤💙🙏🫶🥰💪]/u, "warm"], [/[🏆🔥👑]/u, "confident"], [/[😢😔😞]/u, "sorry"], [/[🖕]/u, "insult"]]);

/** Texte gardé dans la sauvegarde : une ligne, longueur bornée. */
export const MAX_REPLY = 240;
export const cleanReply = (/** @type {unknown} */ text) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_REPLY);

/** Intentions d'une réponse. @returns {Reading} */
export function readReply(/** @type {string} */ text) {
  const scores = /** @type {Partial<Record<Intent, number>>} */ ({});
  const add = (/** @type {Intent} */ k, n = 1) => (scores[k] = (scores[k] ?? 0) + n);
  for (const [re, k] of EMOJI) if (re.test(text)) add(k);
  let plain = text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[’`]/g, "'");
  for (const [re, k] of PHRASES) {
    if (!re.test(plain)) continue;
    add(k, 2);
    plain = plain.replace(re, " ");
  }
  let count = 0;
  // Une négation ou un sujet ne vaut que dans son bout de phrase.
  for (const clause of plain.split(/[.!?;,:\n]+|\b(?:mais|but)\b/)) {
    const words = clause.match(/[\p{L}][\p{L}'-]*/gu)?.flatMap((w) => (/^(j|l|d|n|c|s|m|t|qu)'/.test(w) ? w.split("'") : [w])) ?? [];
    count += words.length;
    words.forEach((w, i) => {
      const before = words.slice(Math.max(0, i - 4), i);
      const negated = before.some((x) => NOT.has(x));
      if (BAD.some((b) => w.startsWith(b))) {
        if (negated) return;
        return add(words.some((x) => TEAM.has(x)) ? "blame" : words.some((x) => US.has(x)) ? "sorry" : "provoke");
      }
      const kind = EXACT[w] ?? /** @type {Intent | undefined} */ (Object.keys(STEMS).find((k) => STEMS[/** @type {Intent} */ (k)].some((s) => !WHOLE.has(s) && w.startsWith(s))));
      if (!kind) return;
      if (!negated) return add(kind, kind === "insult" ? 3 : 1);
      const flipped = NEGATED[kind];
      if (flipped) add(flipped);
    });
  }
  const loud = /!{2,}/.test(text) || (text.length > 8 && text === text.toUpperCase() && /\p{Lu}/u.test(text));
  const intents = /** @type {Intent[]} */ (Object.keys(scores)).sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
  // Une insulte se voit toujours, même au milieu d'une phrase gentille. Deux intentions au plus.
  if (scores.insult) intents.sort((a, b) => Number(b === "insult") - Number(a === "insult"));
  return { intents: intents.slice(0, 2), strength: loud ? 2 : 1, words: count };
}
