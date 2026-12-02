// @ts-check
// Vocabulaire de pseudos de joueurs : mots courts et « stylés », animaux, éléments, objets du quotidien
// (pour les noms composés façon MonkeyMoon) et suffixes de stylisation. Inspiré des pseudos réels de la scène
// Rocket League et e-sport (Zen, Vatira, Kaydop, Turbopolsa, Squishy, Monkey Moon, Fairy Peak, Alpha54, Rizzo…).

/** Mots qui font un pseudo à eux seuls (éventuellement stylisés). */
export const SOLO_WORDS = [
  "Nova", "Blaze", "Frost", "Storm", "Ghost", "Shadow", "Viper", "Phantom", "Rogue", "Ember", "Pulse", "Echo",
  "Flux", "Zenith", "Vortex", "Nitro", "Turbo", "Drift", "Aero", "Boost", "Spark", "Bolt", "Rush", "Swift",
  "Glitch", "Pixel", "Byte", "Neon", "Laser", "Comet", "Orbit", "Astro", "Nebula", "Lunar", "Solar", "Eclipse",
  "Raven", "Falcon", "Hawk", "Wolf", "Fox", "Lynx", "Cobra", "Mamba", "Shark", "Tiger", "Panther", "Jaguar",
  "Reaper", "Hunter", "Sniper", "Ninja", "Samurai", "Ronin", "Shogun", "Knight", "Titan", "Golem", "Kraken",
  "Hydra", "Phoenix", "Dragon", "Wyvern", "Griffin", "Chimera", "Zephyr", "Onyx", "Cobalt", "Crimson", "Azure",
  "Scarlet", "Ivory", "Jade", "Ruby", "Topaz", "Quartz", "Chrome", "Steel", "Carbon", "Atlas", "Apex", "Vertex",
  "Kairo", "Kaze", "Yami", "Hikari", "Sora", "Kuro", "Shiro", "Akuma", "Oni", "Ryuu", "Tora", "Kitsune",
  "Mystic", "Cosmic", "Karma", "Zen", "Chaos", "Havoc", "Venom", "Toxic", "Frenzy", "Fury", "Rage", "Wrath",
  "Ace", "Joker", "Jester", "Ozzy", "Rizzo", "Squishy", "Turbo", "Kaydo", "Alpha", "Omega", "Sigma", "Delta",
  "Gamma", "Kappa", "Zeta", "Theta", "Lambda", "Nexus", "Matrix", "Cipher", "Vector", "Prism", "Rift", "Void",
  "Mirage", "Oasis", "Tundra", "Canyon", "Glacier", "Tempest", "Typhoon", "Cyclone", "Thunder", "Volt", "Ohm",
];

/** Première moitié d'un nom composé (MonkeyMoon, FairyPeak, CrispyFox…). */
export const COMPOUND_HEADS = [
  "Monkey", "Fairy", "Crispy", "Lazy", "Fluffy", "Sneaky", "Happy", "Angry", "Silent", "Golden", "Silver", "Dark",
  "Little", "Big", "Mad", "Wild", "Lucky", "Crazy", "Cosmic", "Frozen", "Burning", "Hidden", "Lost", "Holy",
  "Panda", "Penguin", "Bunny", "Kitty", "Doggo", "Turtle", "Mango", "Banana", "Peach", "Cookie", "Waffle", "Mochi",
  "Noodle", "Pickle", "Taco", "Nacho", "Donut", "Tofu", "Sushi", "Ramen", "Choco", "Candy", "Honey", "Sugar",
  "Moon", "Sun", "Star", "Sky", "Cloud", "Rain", "Snow", "Ice", "Fire", "Night", "Dawn", "Dusk", "Red", "Blue",
  "Pink", "Black", "White", "Grey", "Purple", "Mr", "Lil", "King", "Baby", "Captain", "Doctor", "Sir", "Zero",
];

/** Seconde moitié d'un nom composé. */
export const COMPOUND_TAILS = [
  "Moon", "Peak", "Fox", "Wolf", "Bear", "Cat", "Owl", "Bee", "Ant", "Bat", "Frog", "Duck", "Ape", "Lion",
  "Shark", "Crow", "Hawk", "Ninja", "Pirate", "Knight", "Wizard", "King", "Lord", "Boy", "Kid", "Man", "Gamer",
  "Star", "Sun", "Sky", "Storm", "Rain", "Wave", "Fire", "Flame", "Frost", "Blade", "Shot", "Strike", "Drive",
  "Rocket", "Flip", "Boost", "Dash", "Jump", "Spin", "Bounce", "Ball", "Goal", "Save", "Zone", "Land", "Town",
  "Cake", "Pie", "Bun", "Milk", "Tea", "Bean", "Nut", "Chip", "Pop", "Juice", "Soda", "Toast", "Melon",
  "Dream", "Ghost", "Soul", "Heart", "Mind", "Eye", "Hand", "Foot", "Face", "Head", "Beast", "Monk", "Panda",
];

/** Suffixes de stylisation ajoutés à un prénom ou un mot coupé (Maxou, Tomz, Leoxx, Kenzii…). */
export const STYLE_SUFFIXES = ["y", "yy", "o", "ou", "z", "zz", "x", "xx", "i", "ii", "ie", "ito", "inho", "s", "k", "sky", "ow", "u", "ix"];

/** Préfixes courts (xNoah, iSora, MrX…). */
export const STYLE_PREFIXES = ["x", "i", "Mr", "Lil", "Its", "Not", "Yo", "El", "Le", "Da", "Big", "Kid"];
