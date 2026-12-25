const HUMOUR_NA = {
  words: ["NoobSlayer", "PotatoAim", "LagMaster", "AFKWarrior", "GoTouchGrass", "UrTrashKid", "CaptainNoodles", "TacoShooter"],
  heads: ["Potato", "Lag", "AFK", "Noob", "Taco", "Captain", "Sleepy", "Couch", "Nacho", "Laggy"],
  tails: ["Aim", "Master", "Warrior", "Noodles", "Shooter", "Slayer", "Enjoyer", "Nugget", "Waffle", "Pilot"],
};

const HUMOUR_OCE = {
  words: ["AussieSnag", "SickUnit", "BoganLegend", "DustyRoo", "KiwiMate"],
  heads: ["Aussie", "Kiwi", "Bogan", "Dusty", "Outback", "Sick", "Dingo"],
  tails: ["Mate", "Snag", "Unit", "Roo", "Ripper", "Dingo", "Legend"],
};

const HUMOUR_FR = {
  words: ["PoseTaManette", "CoupureWifi", "PasDeFreins", "MamieTurbo", "PatateDeForain", "CanardBoiteux"],
  heads: ["Patate", "Canard", "Croissant", "Baguette", "Raclette", "Papy", "Tonton", "Pigeon"],
  tails: ["Turbo", "Supreme", "Magique", "Express", "Rapide", "Fantome", "Sauvage"],
};

const HUMOUR_DE = {
  words: ["OhneBremse", "WlanWeg", "KeinTor", "BrezelBoss"],
  heads: ["Kartoffel", "Brezel", "Wurst", "Keks", "Dackel", "Opa", "Oma", "Gurken"],
  tails: ["Meister", "Rakete", "Held", "Boss", "Koenig", "Profi", "Fahrer"],
};

const HUMOUR_ES = {
  words: ["SinFrenos", "PolloVolador", "AbuelaTurbo", "SeCayoElWifi", "TacoFeliz", "ReyDelLag"],
  heads: ["Taco", "Abuela", "Pollo", "Burrito", "Gallina", "Empanada", "Churro", "Tio"],
  tails: ["Turbo", "Feroz", "Salvaje", "Veloz", "Picante", "Letal", "Fugaz"],
};

const HUMOUR_PT = {
  words: ["SemFreio", "CaiuMeuWifi", "FrangoVoador", "PaoDeQueijo", "VovoDoGol", "ReiDoLag"],
  heads: ["Coxinha", "Capivara", "Pastel", "Frango", "Vovo", "Brigadeiro", "Tiozao"],
  tails: ["Turbo", "Feroz", "Veloz", "Selvagem", "Gigante", "Voraz", "Radical"],
};

const HUMOUR_AFR = {
  words: ["CoupureWifi", "PasDeReseau", "BossDuQuartier", "JollofMaster", "TontonTurbo", "NoLightNoGame"],
  heads: ["Jollof", "Mango", "Attieke", "Alloco", "Baobab", "Tonton", "Plantain", "Zebu"],
  tails: ["Turbo", "Boss", "Express", "Master", "Supreme", "King", "Rocket"],
};

const HUMOUR_ASIA = {
  words: ["LagSenpai", "BobaAddict", "WifiNani", "SamosaBhai", "RamenTurbo", "DurianBoss"],
  heads: ["Ramen", "Mochi", "Onigiri", "Samosa", "Boba", "Kimchi", "Durian", "Panda", "Naan"],
  tails: ["Senpai", "Bhai", "Master", "Boss", "Turbo", "Ninja", "Sama", "Rocket"],
};

export const REGIONS = {
  EU: {
    label: "Europe",
    groups: ["fr", "en", "es", "de", "nl", "nordic", "it", "east", "ar"],
    tags: ["FR", "DE", "PL", "UK", "ES", "IT", "RU", "TR", "DZ", "MA", "TN", "BE", "CH"],
    prefixes: ["El_", "Le_", "Petit_"],
    marks: ["ˣ"],
    heads: ["Dark", "Shadow", "Ghost", "Silent", "Frost", "Storm", "Phantom", "Rogue", "Nova", "Pro"],
    tails: ["Wolf", "Sniper", "Killer", "King", "Legend", "Reaper", "Blade", "Viper", "Knight", "Hunter", "Fox", "Sombra", "Lobo", "Fantasma"],
    shorts: ["Veltrix", "Ryzer", "Zyrox", "Kairo", "Vortex", "Nox"],
    humour: [HUMOUR_FR, HUMOUR_DE, HUMOUR_ES, HUMOUR_NA],
  },
  NA: {
    label: "Amérique du Nord",
    groups: ["en"],
    tags: ["USA", "CAN", "NA", "TTV"],
    prefixes: ["Its", "Not", "Lil"],
    marks: ["ˣ"],
    heads: ["Savage", "Toxic", "Void", "Neon", "Apex", "Zero", "Goated", "Sweat", "Glitch", "Ghost"],
    tails: ["Clutch", "Ace", "Pulse", "Surge", "Havoc", "Wraith", "Snipes", "Ghost", "Glitch"],
    shorts: ["Vex", "Vox", "Hex", "Zed", "Kiro", "Nyx", "Cipher"],
    humour: [HUMOUR_NA],
  },
  LATAM: {
    label: "Amérique du Sud",
    groups: ["es", "pt"],
    tags: ["BR", "ARG", "CL", "MX", "PE", "CO", "777", "FPS", "TV", "YT"],
    prefixes: ["El", "Don"],
    marks: ["ᴮᴿ", "ˣ"],
    heads: ["Rey", "Lobo", "Sombra", "Diablo", "Cazador", "Fantasma", "Nino", "Chavo", "Mito", "Lenda", "Fera", "Rei", "Tio"],
    tails: ["Loco", "Fuego", "Muerte", "Brabo", "Gordo", "Flaco"],
    shorts: ["Rey", "Lobo", "Fera", "Mito", "Brabo", "Fuego", "Ney", "Cr7", "Messi", "R10", "Bruxo"],
    humour: [HUMOUR_ES, HUMOUR_PT],
  },
  AFR: {
    label: "Afrique Subsaharienne",
    groups: ["afrwest", "afreng", "afreast", "afrsouth"],
    tags: ["NG", "ZA", "SN", "CI", "CM", "CD", "GH", "KE", "237", "225", "221", "234"],
    prefixes: ["LeBoss", "Prince", "Chief"],
    marks: ["ˣ"],
    heads: ["King", "Boss", "General", "Commander", "Chief", "Black", "Prince", "Flash", "Speed", "Gold", "Diamond"],
    tails: ["Lion", "Panther", "Legend", "Star", "Warrior", "Sniper", "Killer", "Ghost", "Boy"],
    shorts: ["Lion", "Star", "Flash", "Speed", "Gold", "Chief"],
    humour: [HUMOUR_AFR],
  },
  ASIA: {
    label: "Asie",
    groups: ["jp", "kr", "sea"],
    tags: ["OP", "YT", "FF"],
    prefixes: ["Mr", "Its", "Don"],
    marks: ["ᶠᶠ", "ˣ"],
    heads: ["Devil", "Badshah", "Raja", "Don", "Master", "Noob", "Pro", "Legend", "Neko", "Sakura", "Kuro", "Shiro"],
    tails: ["Gamer", "Bhai", "Master", "Legend", "Devil", "Raja", "Kage", "Neko", "X"],
    shorts: ["Aoi", "Sora", "Ren", "Yami", "Kuro", "Shiro", "Sakura", "Neko", "Kage", "Peanut", "Viper", "Canyon", "ShowMaker", "Faker"],
    humour: [HUMOUR_ASIA],
  },
  OCE: {
    label: "Océanie",
    groups: ["en"],
    tags: ["AUS", "NZ", "OCE"],
    prefixes: ["Its", "Big"],
    marks: ["ˣ"],
    heads: ["Aussie", "Kiwi", "Bogan", "Sick", "Frosty", "Dusty", "Outback", "Reef", "Surf"],
    tails: ["Mate", "Dingo", "Roo", "Legend", "Unit", "Snag", "Ripper", "Reef", "Shark"],
    shorts: ["Dingo", "Roo", "Reef", "Shark", "Surf", "Frosty", "Dusty", "Ripper"],
    humour: [HUMOUR_OCE],
  },
};

const merged = (key) => [...new Set(Object.values(REGIONS).flatMap((r) => r[key]))];

export const ALL_REGIONS = Object.fromEntries(
  ["tags", "prefixes", "marks", "heads", "tails", "shorts", "humour"].map((key) => [key, merged(key)]),
);
