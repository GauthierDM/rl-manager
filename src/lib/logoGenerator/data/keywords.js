// @ts-check
// Mots du nom qui orientent le logo : « Iron Wolves » → tête de loup, « Red Comets » → corps rouge.
// Mots en minuscules, sans accents, comparés mot à mot (anglais et français).

/** @type {Readonly<Record<string, readonly string[]>>} emblème → mots */
export const EMBLEM_KEYWORDS = Object.freeze({
  wolf: ["wolf", "wolves", "loup", "loups", "lobo", "lobos", "howl"],
  fox: ["fox", "foxes", "renard", "renards", "kitsune"],
  bull: ["bull", "bulls", "taureau", "taureaux", "toro", "toros", "bison", "buffalo", "buffaloes", "minotaur"],
  owl: ["owl", "owls", "hibou", "hiboux", "chouette", "chouettes"],
  serpent: ["snake", "snakes", "viper", "vipers", "cobra", "cobras", "serpent", "serpents", "python", "dragon", "dragons", "hydra"],
  bolt: ["bolt", "thunder", "lightning", "storm", "storms", "volt", "volts", "shock", "eclair", "flash", "tempest", "orage"],
  star: ["star", "stars", "nova", "stellar", "astro", "astral", "etoile", "etoiles", "comet", "comets", "comete"],
  crown: ["crown", "king", "kings", "royal", "royals", "queen", "queens", "reign", "roi", "rois", "empire", "dynasty", "couronne"],
  flame: ["fire", "flame", "flames", "blaze", "inferno", "burn", "phoenix", "feu", "ember", "embers", "heat", "pyro", "ignite"],
  wings: ["wing", "wings", "eagle", "eagles", "falcon", "falcons", "hawk", "hawks", "angel", "angels", "aigle", "aigles", "griffin", "raven", "ravens"],
  claws: ["claw", "claws", "tiger", "tigers", "lion", "lions", "panther", "panthers", "beast", "beasts", "griffe", "fang", "fangs", "bear", "bears"],
  crosshair: ["aim", "sniper", "snipers", "target", "hunter", "hunters", "scope", "chasseur", "chasseurs", "recon"],
  sword: ["sword", "swords", "blade", "blades", "knight", "knights", "samurai", "ronin", "warrior", "warriors", "legion", "spartan", "spartans", "chevalier", "chevaliers"],
  planet: ["orbit", "planet", "planets", "galaxy", "cosmos", "space", "luna", "moon", "solar", "solaris", "nebula", "lune", "astre"],
});

/** @type {Readonly<Record<string, readonly string[]>>} mascotte détaillée → mots */
export const MASCOT_KEYWORDS = Object.freeze({
  wolf: ["wolf", "wolves", "loup", "loups", "lobo", "lobos", "howl", "husky"],
  tiger: ["tiger", "tigers", "tigre", "tigres"],
  oni: ["oni", "ninja", "ninjas", "shinobi", "demon", "demons", "devil", "devils", "diable", "diables"],
  pirate: ["pirate", "pirates", "skull", "skulls", "corsair", "corsairs", "corsaire", "corsaires", "buccaneer", "bones"],
  dog: ["dog", "dogs", "dawg", "dawgs", "hound", "hounds", "bulldog", "bulldogs", "chien", "chiens", "perro"],
  lion: ["lion", "lions", "leon", "pride"],
  bear: ["bear", "bears", "ours", "grizzly", "kodiak"],
  panther: ["panther", "panthers", "panthere", "jaguar", "puma", "lynx", "cougar", "cat", "cats", "chat", "chats"],
  fox: ["fox", "foxes", "renard", "renards", "kitsune"],
  bull: ["bull", "bulls", "taureau", "taureaux", "toro", "toros", "bison", "buffalo", "minotaur"],
  ram: ["ram", "rams", "goat", "goats", "belier", "beliers"],
  gorilla: ["gorilla", "gorillas", "gorille", "kong", "ape", "apes", "monkey", "monkeys"],
  cobra: ["snake", "snakes", "viper", "vipers", "cobra", "cobras", "serpent", "serpents", "python"],
  owl: ["owl", "owls", "hibou", "hiboux", "chouette", "chouettes"],
  eagle: ["eagle", "eagles", "falcon", "falcons", "hawk", "hawks", "aigle", "aigles", "griffin"],
  dragon: ["dragon", "dragons", "drake", "wyvern", "hydra"],
  knight: ["knight", "knights", "chevalier", "chevaliers", "paladin", "templar"],
  spartan: ["spartan", "spartans", "legion", "gladiator", "gladiators", "warrior", "warriors", "titan", "titans"],
  samurai: ["samurai", "samurais", "ronin", "shogun", "bushido"],
  robot: ["robot", "robots", "cyber", "mecha", "bot", "bots", "android"],
  reaper: ["reaper", "reapers", "death", "ghost", "ghosts", "phantom", "phantoms", "buried", "abyssal"],
  shark: ["shark", "sharks", "requin", "requins", "jaws", "bite", "gulp"],
  horse: ["horse", "horses", "stallion", "stallions", "mustang", "mustangs", "cheval", "chevaux"],
  viking: ["viking", "vikings", "nordic", "norse", "valhalla"],
});

/** @type {Readonly<Record<string, readonly string[]>>} couleur hex → mots */
export const COLOR_KEYWORDS = Object.freeze({
  "#c62828": ["red", "rouge", "crimson", "scarlet", "blood", "rojo", "ruby"],
  "#1e5bd8": ["blue", "bleu", "azure", "azul", "sapphire", "cobalt", "ocean", "tide"],
  "#1f9d55": ["green", "vert", "emerald", "verde", "jade", "venom"],
  "#ffffff": ["white", "blanc", "blanche", "blanco", "snow", "neige"],
  "#23262e": ["black", "noir", "shadow", "shadows", "dark", "night", "onyx", "obsidian", "ombre"],
  "#4f8fc9": ["ice", "polar", "frost", "glace", "arctic", "frozen", "blizzard"],
  "#c9961a": ["gold", "golden", "dore", "aurum"],
  "#6d28d9": ["purple", "violet", "amethyst", "mauve"],
  "#e8590c": ["orange", "sunset", "copper", "rust"],
  "#d6336c": ["pink", "rose", "sakura", "cherry"],
  "#7d8aa0": ["silver", "argent", "steel", "iron", "acier", "fer", "chrome"],
});

/** Index mot → valeur, construit une fois. */
const indexOf = (/** @type {Readonly<Record<string, readonly string[]>>} */ table) =>
  new Map(Object.entries(table).flatMap(([value, words]) => words.map((w) => /** @type {[string, string]} */ ([w, value]))));

export const EMBLEM_BY_WORD = indexOf(EMBLEM_KEYWORDS);
export const MASCOT_BY_WORD = indexOf(MASCOT_KEYWORDS);
export const COLOR_BY_WORD = indexOf(COLOR_KEYWORDS);
