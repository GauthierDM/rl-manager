// @ts-check
// Nationalités (codes ISO 3166-1 en minuscules, drapeaux dans flags/<code>.svg).
// Joueurs et coachs de teams.json : nationalité réelle relevée sur Liquipedia le 29/11/2026 (champ country).
// Homonymes vérifiés à la main (diaz, juicy, Duggy, Scrub, Tinny, Misty). Joueur sans page Liquipedia
// (Axfood, Ronsy, Zago...) : nationalité la plus fréquente de ses coéquipiers.
// Sous-divisions : gb-eng (Angleterre), gb-sct (Écosse), gb-wls (pays de Galles), gb-nir (Irlande du Nord) ; "eu" = organisation européenne.

/** @type {{ [playerId: string]: string }} */
export const PLAYER_NATIONALITY = {
  "apac-bluey": "us", "apac-bunnydummy": "ye", "apac-burn": "jp", "apac-catalysm": "de", "apac-coach-cery": "jp", "apac-coach-slk": "br",
  "apac-coach-trill.": "us", "apac-dansku": "fi", "apac-dragonrts_": "pk", "apac-easy": "us", "apac-eco": "pk", "apac-furlashh": "jp",
  "apac-glass": "ca", "apac-hadiryas": "sg", "apac-hallow": "ca", "apac-hashir": "pk", "apac-hireo": "ph", "apac-hiroki": "jp",
  "apac-hxll0": "ru", "apac-jb0x": "jp", "apac-kaizen": "sg", "apac-karvin": "in", "apac-kash": "gb-eng", "apac-katarinabluu": "jp",
  "apac-kenny": "us", "apac-kevin": "th", "apac-kroado": "jp", "apac-kylo": "th", "apac-lunatic": "jp", "apac-madhin": "mv",
  "apac-maru.": "jp", "apac-maxeew": "ie", "apac-medousa": "jp", "apac-mikan": "jp", "apac-misty": "my", "apac-mohanned": "sa",
  "apac-nai": "jp", "apac-oatmealgobbler81": "us", "apac-omexy": "gb-eng", "apac-paraapelka": "by", "apac-peachyy": "th", "apac-rigorous": "iq",
  "apac-ripoopi": "id", "apac-risk": "sg", "apac-riyal": "in", "apac-rqfts": "mv", "apac-sphinx": "my", "apac-squigly": "sg",
  "apac-stormm": "us", "apac-tank": "ph", "apac-tinny": "hk", "apac-tossis": "fi", "apac-valid": "sa", "apac-yuuyu1173": "jp",
  "eu-accro": "gb-eng", "eu-ajg": "ar", "eu-archie": "gb-eng", "eu-atomik": "es", "eu-atow": "be", "eu-bibbaba": "hu",
  "eu-coach-braan": "es", "eu-coach-eekso": "gb-eng", "eu-coach-ekon": "fr", "eu-coach-eversax": "be", "eu-coach-extra": "fr", "eu-coach-ferra": "fr",
  "eu-coach-freakii": "de", "eu-coach-kasper": "no", "eu-coach-kassio": "fr", "eu-coach-majic": "ie", "eu-coach-n0ah": "gb-eng", "eu-coach-oscillon": "nl",
  "eu-coach-violentpanda": "nl", "eu-crr": "es", "eu-diaz": "br", "eu-dorito": "es", "eu-ejby": "dk", "eu-exotiik": "fr",
  "eu-flexx": "se", "eu-growlii": "gb-eng", "eu-gylfen": "se", "eu-hyderr": "it", "eu-joyo": "gb-eng", "eu-juicy": "fr",
  "eu-jweyts": "be", "eu-kiroxsinho": "be", "eu-m0nkeym00n": "fr", "eu-mikeboy": "nl", "eu-motion": "gb-eng", "eu-mozzarella": "fr",
  "eu-mtzr": "fr", "eu-nass": "ma", "eu-nico": "dk", "eu-oaly": "nl", "eu-osaft": "de", "eu-oski": "pl",
  "eu-prozy": "pt", "eu-prysm": "gb-eng", "eu-pukis": "ie", "eu-radosin": "fr", "eu-reeho": "gb-eng", "eu-reyyn": "fr",
  "eu-rezears": "de", "eu-rise": "gb-eng", "eu-rustez95": "fr", "eu-seikoo": "fr", "eu-stizzy": "es", "eu-tempoh": "dk",
  "eu-tox": "de", "eu-toxiic": "gb-eng", "eu-vatira": "fr", "eu-viktor": "se", "eu-wozyen": "no", "eu-yujin": "fr",
  "eu-zamberg": "se", "eu-zen": "fr", "mena-abdullah": "sa", "mena-b2sel": "sa", "mena-bang": "sa", "mena-coach-creepy": "sa",
  "mena-coach-d7oom-24": "sa", "mena-coach-kairos": "us", "mena-coach-venom": "sa", "mena-coach-zez0nix": "sa", "mena-doffy": "sa", "mena-dralii": "ma",
  "mena-drknown": "sa", "mena-fahad506": "sa", "mena-fsol": "sa", "mena-ghaazi": "sa", "mena-ghost": "sa", "mena-glowz": "sa",
  "mena-hatem": "sa", "mena-hmod": "sa", "mena-isl6nii": "sa", "mena-israkan": "sa", "mena-jsm": "sa", "mena-kiileerrz": "sa",
  "mena-lynx17": "sa", "mena-m6r": "sa", "mena-m7md": "kw", "mena-nadr": "sa", "mena-nawaf": "sa", "mena-nmj": "sa",
  "mena-nory": "sa", "mena-nush": "sa", "mena-nwpo": "sa", "mena-nym0": "sa", "mena-o0vvl": "ye", "mena-ops": "sa",
  "mena-prodz": "sa", "mena-qzdark": "sa", "mena-raed": "sa", "mena-ronsy": "sa", "mena-rw9": "sa", "mena-rxa": "sa",
  "mena-shadi": "sa", "mena-snixy": "kw", "mena-sqqp": "sa", "mena-suspect": "sa", "mena-swizx": "sa", "mena-t7lm": "sa",
  "mena-trk511": "sa", "mena-trook": "sa", "mena-twiz": "sa", "mena-v3ziz": "sa", "mena-vfbi": "sa", "mena-willie": "sa",
  "mena-z4": "sa", "mena-zeeyad": "sa", "mena-ztro": "sa", "na-2piece": "us", "na-ahduhm": "us", "na-alxx": "ro",
  "na-aqua": "us", "na-aris": "us", "na-atomic": "us", "na-beastmode": "us", "na-cheese": "us", "na-chronic": "us",
  "na-coach-adam_baguette": "fr", "na-coach-apparentlyjack": "gb-eng", "na-coach-axfood": "us", "na-coach-blau": "pt", "na-coach-laf": "ca", "na-coach-nick": "us",
  "na-coach-ostyn": "us", "na-coach-pxress": "ca", "na-coach-rawgreg": "us", "na-coach-satthew": "us", "na-coach-tyzuko": "ca", "na-coach-xpére": "pt",
  "na-creamz": "gb-wls", "na-crispy": "gb-eng", "na-daniel": "us", "na-drufinho": "br", "na-dvo": "us", "na-eris": "us",
  "na-evoh": "us", "na-firstkiller": "us", "na-fiv3up": "us", "na-frosty": "us", "na-gear": "us", "na-hazo": "us",
  "na-impoh": "us", "na-ivan": "es", "na-joreuz": "nl", "na-justin": "us", "na-justuszzz": "nl", "na-life": "us",
  "na-lj": "us", "na-majicbear": "us", "na-matt": "us", "na-mech": "us", "na-monk": "us", "na-mizu": "ca", "na-motta": "br",
  "na-oath": "us", "na-pigeon": "us", "na-plexi": "us", "na-pndh": "ca", "na-rehzzy": "gb-eng", "na-resonal": "ca",
  "na-reveal": "ca", "na-royales": "br", "na-scythe": "us", "na-solar": "us", "na-sosa": "ca", "na-speed": "gb-eng",
  "na-tawk": "ca", "na-tide.": "ca", "na-tms": "it", "na-wahvey": "us", "na-xpurt": "us", "na-zach": "us",
  "oce-amphis": "au", "oce-applesonanxiety": "us", "oce-baz": "tr", "oce-bananahead": "au", "oce-bigrooster": "au", "oce-caleb": "nz", "oce-chub": "au",
  "oce-coach-dx7": "nz", "oce-coach-flukesyy": "au", "oce-coach-jknaps": "ca", "oce-coach-kin99": "gb-eng", "oce-cobbo": "au", "oce-creed": "au",
  "oce-duggy": "au", "oce-elliott": "au", "oce-euxsy": "au", "oce-evohpaniniwine": "au", "oce-exfusionz2": "au", "oce-fades": "tr",
  "oce-fever": "au", "oce-fiberr": "au", "oce-frenchie": "au", "oce-gus": "au", "oce-hawk": "au", "oce-hntr": "au",
  "oce-hypersonic07": "au", "oce-inspire": "au", "oce-kaka": "au", "oce-kekkles": "au", "oce-kuipier": "au", "oce-laxin": "nz",
  "oce-levcn": "nz", "oce-lunr": "au", "oce-lux": "au", "oce-matthew": "au", "oce-misty": "au", "oce-mock": "au",
  "oce-morse": "au", "oce-nachi": "au", "oce-nerve": "au", "oce-nest": "au", "oce-prompt": "au", "oce-rals": "au",
  "oce-remik": "nz", "oce-scrub": "au", "oce-shorez": "au", "oce-shu": "au", "oce-skworchi": "au", "oce-superlachie": "au",
  "oce-torsos": "au", "oce-vis": "nz", "oce-vult": "au", "oce-werthy": "au", "oce-wolftic": "au", "oce-zayd": "au",
  "oce-zombiefreak": "au", "sam-aguz": "ar", "sam-aztr": "br", "sam-bemmz": "br", "sam-caard": "br", "sam-coach-brunovisqui": "br",
  "sam-coach-kaoshi": "br", "sam-coach-mara": "ar", "sam-coach-michi": "br", "sam-coach-oxonomy": "cl", "sam-coach-pekitas": "ar", "sam-coach-stl": "br",
  "sam-courtz": "br", "sam-crn": "br", "sam-davinsano": "br", "sam-davitrox": "cl", "sam-del1very": "br", "sam-dreankz": "br", "sam-droppz": "br",
  "sam-edu": "br", "sam-ferraz": "br", "sam-flare": "cl", "sam-iguinn": "br", "sam-kevinacho": "ar", "sam-klaus": "br",
  "sam-kns": "br", "sam-kv1": "br", "sam-leodkn": "br", "sam-lostt": "br", "sam-lunnz": "py", "sam-maathzudo": "br",
  "sam-misery": "ar", "sam-nachosky": "cl", "sam-nahuz": "br", "sam-nikko": "ar", "sam-pan": "cl", "sam-pj": "br",
  "sam-pl": "br", "sam-reaper": "py", "sam-red": "br", "sam-reisplasma": "br", "sam-reysbull": "cl", "sam-rmn": "ar",
  "sam-sad": "br", "sam-sneak": "br", "sam-snipjz": "br", "sam-suco": "br", "sam-swiftt": "br", "sam-thunder": "cl",
  "sam-twistt": "br", "sam-tyzai": "cl", "sam-umbroken": "ar", "sam-viitin": "br", "sam-wisty": "br", "sam-yanxnz": "br",
  "sam-zago": "br", "sam-zeeph": "br", "ssa-2die4": "za", "ssa-anyeelo": "es", "ssa-apocalytix": "za", "ssa-appelsous": "za",
  "ssa-bigfoot": "za", "ssa-carca": "es", "ssa-chancla": "za", "ssa-coach-cpzebra": "za", "ssa-coach-drew": "za", "ssa-coach-inertia": "za",
  "ssa-coach-leoxyyyy": "fr", "ssa-coach-noxes": "pr", "ssa-coach-slayer": "us", "ssa-dapz": "za", "ssa-declan": "za", "ssa-dreazy": "za",
  "ssa-duklaz": "za", "ssa-egle": "re", "ssa-eliakimza": "za", "ssa-friction": "za", "ssa-galaxy": "za", "ssa-goldninja": "za",
  "ssa-gunz": "za", "ssa-halouest": "fr", "ssa-jeff": "za", "ssa-jeromemoment": "za", "ssa-joeldidas": "gh", "ssa-lackstar": "za", "ssa-luiisp": "es",
  "ssa-marmoan": "nl", "ssa-marssyy": "re", "ssa-mass": "dz", "ssa-meshinn": "hu", "ssa-mnotho": "za", "ssa-onizumaa": "re",
  "ssa-peanuts": "za", "ssa-pingu": "es", "ssa-ram": "za", "ssa-ravi": "za", "ssa-renshiro": "fi", "ssa-schalkg": "za",
  "ssa-shadow": "za", "ssa-snowyy": "za", "ssa-strutic": "hu", "ssa-sullyxnz": "fr", "ssa-sweaty": "za", "ssa-tehqoz": "es",
  "ssa-teschow": "re", "ssa-trstn": "au", "ssa-tweex": "na", "ssa-twnzr": "de", "ssa-waarheid": "za", "ssa-weecasper": "za",
  "ssa-werty": "za", "ssa-wiiilooo": "re", "ssa-zany": "za",
  // Ajoutés le 29/12/2026 (drapeaux des pages de transferts).
  "apac-awkwavy": "id", "apac-blue": "my", "apac-canga": "jp", "apac-coach-pokeman035": "ca", "apac-johno7": "gb-eng", "apac-kexii": "gb-eng",
  "apac-lct": "id", "apac-regser": "fi", "eu-brunozyy": "br", "eu-coach-metsanauris": "fi", "eu-fnsi": "fi", "eu-nx": "fr",
  "eu-sarak": "de", "eu-shadow": "br", "na-boscoboy": "ca", "na-coach-kuxir97": "it", "na-gramma": "it", "na-jazii": "de",
  "na-matter": "us", "na-vadyy": "pt", "oce-evample": "au", "oce-nasty": "au", "sam-brenox": "br", "sam-coach-farz": "ar",
  "sam-coach-lexim": "ar", "sam-dappluto": "br", "sam-darxtz": "br", "sam-jg": "br", "sam-seck": "ar", "sam-tgex": "cl",
  "ssa-n1tro": "za", "ssa-wilxnt": "re",
};

/**
 * Pays du siège des organisations (Liquipedia, champ location), par id d'équipe ou clé de nouvelle org (NEW_ORGS).
 * Org internationale sans pays dominant : "eu" (G2). Équipe sans org : pas d'entrée, le drapeau suit ses joueurs.
 * @type {{ [teamIdOrOrgKey: string]: string }}
 */
export const ORG_NATIONALITY = {
  not: "sa", // Team Vision (Riyad)
  rounds: "fi", "team-abyssal": "au", "midwest-mafia": "us",
  ikkaku: "fr", // sans org, pays donné par Gauthier (26/12/2026)
  "100-thieves": "us", "5head": "sa", "bgns": "au", "god-speed": "my", "gracesblaze": "jp", "synthesis": "za", "take-flyte": "au", "al-qadsiah": "sa", "all-gamers-global": "cn", "astralis": "dk",
  "atypical": "ar", "bearclaw-gaming": "us", "big": "de", "blg": "cn", "bs-competition": "de",
  "btf-esports": "nl", "canterbury-bankstown-bulldogs": "au", "cloud9": "us", "dignitas": "us", "dreamstation": "us",
  "edg": "cn", "eintracht-frankfurt": "de", "endpoint": "gb", "exodreams": "fr", "faze-clan": "us",
  "finishers-esports": "au", "five-fears": "us", "fnatic": "gb", "for-fun-esports": "au", "frites-esports-club": "be", "furia": "br",
  "fut-esports": "tr", "g2": "eu", "gameward": "fr", "geekay-esports": "ae", "geng-mobil1-racing": "us",
  "gentle-mates": "fr", "guild": "gb", "heartless-esports": "au", "karmine-corp": "fr", "kinotrope-gaming": "jp",
  "ldlc-ol": "fr", "loud": "br", "m80": "us", "manchester-city-esports": "gb-eng", "mibr": "br",
  "mouz": "de", "movistar-koi": "es", "next2nu-esports": "us", "nimmt55": "jp", "ninjas-in-pyjamas": "se",
  "nokar-esports": "fr", "nrg": "us", "ogc-fc": "se", "optic": "us", "pain": "br",
  "overlooked": "us", "passion-fc": "us", "pcs-stride": "fr", "pioneers": "us", "pwr": "au", "pxr-team": "fr", "rising-esports": "in",
  "scr-esports": "gb", "shopify-rebellion": "ca", "sk-gaming": "de", "solary": "fr", "spacestation-gaming": "us",
  "sprout": "de", "t1": "kr", "t18-esports": "us", "team-bds": "ch", "team-falcons": "sa",
  "team-go": "fr", "team-heretics": "es", "team-hsk": "gb", "team-liquid": "nl", "team-one": "br",
  "team-silenced": "pr", "team-vitality": "fr", "team-x": "sa", "thefirst": "sa", "true-neutral": "ar",
  "twisted-minds": "sa", "unicorns-of-love": "de", "white-rabbit-gaming": "za", "wildcard": "us", "wlt-gaming": "it",
  "wolves-esports": "cn",
};

/**
 * Nationalités plausibles d'un régen ou d'un coach généré, selon la région (poids relatifs,
 * environ 1000 par région). Pays : règlement RLCS 2026 ; poids : joueurs ayant gagné de l'argent en tournoi (Esports Earnings).
 * @type {{ [region: string]: Array<[code: string, weight: number]> }}
 */
export const REGION_NATIONALITIES = {
  EU: [
    ["fr", 240], ["es", 115], ["gb-eng", 105], ["de", 95], ["nl", 85], ["dk", 45], ["se", 45], ["be", 40], ["it", 40], ["pt", 38], ["no", 30], ["pl", 28],
    ["fi", 20], ["hu", 20], ["ie", 20], ["ch", 20], ["at", 18], ["gb-sct", 12], ["cz", 12], ["gb-wls", 8], ["is", 8], ["hr", 6], ["mt", 6], ["tr", 6],
    ["ro", 5], ["ru", 5], ["ee", 4], ["lt", 4], ["gr", 4], ["gb-nir", 3], ["lu", 3], ["sk", 3], ["rs", 3], ["ua", 3], ["si", 2], ["bg", 2],
    ["lv", 2], ["al", 2], ["me", 1], ["ba", 1], ["mk", 1], ["md", 1], ["cy", 1], ["am", 1], ["ge", 1], ["ad", 1], ["mc", 1], ["sm", 1],
    ["li", 1],
  ],
  NA: [
    ["us", 700], ["ca", 195], ["mx", 50], ["pr", 25], ["cr", 5], ["pa", 4], ["do", 4], ["gt", 3], ["jm", 3], ["sv", 2], ["hn", 2], ["tt", 2],
    ["ni", 1], ["bs", 1], ["bb", 1], ["bz", 1], ["ht", 1], ["ag", 1], ["dm", 1], ["gd", 1], ["kn", 1], ["lc", 1], ["vc", 1], ["vi", 1],
  ],
  MENA: [
    ["sa", 660], ["kw", 70], ["ma", 60], ["ae", 55], ["eg", 45], ["jo", 22], ["dz", 20], ["qa", 20], ["om", 18], ["bh", 12], ["tn", 10], ["iq", 8],
    ["lb", 8], ["ye", 8], ["il", 6], ["ps", 4], ["ly", 3], ["kz", 3], ["af", 2], ["az", 2], ["uz", 2], ["kg", 1], ["tj", 1], ["tm", 1],
  ],
  SAM: [
    ["br", 590], ["ar", 140], ["cl", 140], ["uy", 35], ["co", 35], ["pe", 30], ["py", 10], ["ve", 8], ["ec", 6], ["bo", 4], ["gy", 1], ["sr", 1],
  ],
  OCE: [
    ["au", 810], ["nz", 175], ["fj", 4], ["nc", 3], ["pg", 2], ["ws", 1], ["to", 1], ["vu", 1], ["sb", 1], ["ki", 1], ["fm", 1], ["mh", 1],
    ["nr", 1], ["pw", 1], ["tv", 1],
  ],
  APAC: [
    ["jp", 330], ["sg", 110], ["my", 95], ["th", 90], ["ph", 90], ["id", 85], ["kr", 70], ["in", 70], ["hk", 12], ["tw", 12], ["pk", 10], ["vn", 8],
    ["bn", 5], ["bd", 5], ["mv", 5], ["lk", 3], ["np", 2], ["mn", 2], ["kh", 2], ["mm", 2], ["mo", 2], ["la", 1], ["bt", 1], ["tl", 1],
  ],
  SSA: [
    ["za", 760], ["re", 120], ["ke", 30], ["na", 25], ["ao", 20], ["zw", 15], ["ng", 6], ["gh", 5], ["mz", 5], ["mu", 4], ["sn", 3], ["ci", 3],
    ["mg", 3], ["cm", 2], ["bw", 2], ["bj", 1], ["bf", 1], ["bi", 1], ["cv", 1], ["cf", 1], ["td", 1], ["km", 1], ["cg", 1], ["cd", 1],
    ["gq", 1], ["er", 1], ["sz", 1], ["et", 1], ["ga", 1], ["gm", 1], ["gn", 1], ["gw", 1], ["dj", 1], ["ls", 1], ["lr", 1], ["mw", 1],
    ["ml", 1], ["mr", 1], ["ne", 1], ["rw", 1], ["st", 1], ["sc", 1], ["sl", 1], ["tz", 1], ["tg", 1], ["ug", 1], ["zm", 1],
  ],
};

/**
 * Orgs du palmarès réel (Worlds et Majors, data/worldChampions.js et data/majorChampions.js), par nom en minuscules,
 * pour celles qui ne sont pas des équipes du jeu. Siège d'après Liquipedia (29/11/2026) ; G2 : drapeau européen.
 * @type {{ [orgName: string]: string }}
 */
export const HISTORIC_ORG_NATIONALITY = {
  "ibuypower": "us", "ibuypower cosmic": "us", "gentle mates alpine": "fr", "flipsid3 tactics": "us", "mock-it esports eu": "us", "northern gaming": "ca", "gale force esports": "us",
  "method": "gb-sct", "dignitas": "us", "nrg esports": "us", "cloud9": "us", "renault vitality": "fr", "g2 esports": "eu",
  "g2 stride": "eu", "team bds": "ch", "team queso": "es", "moist esports": "us", "the ultimates": "sa",
  // Orgs des Régionales réelles (data/regionalChampions.js), siège d'après Liquipedia le 29/11/2026.
  "alke": "au", "attack of the invisible ninja": "au", "bravado gaming": "za", "complexity gaming": "us", "cringe society": "au", "detonator": "jp",
  "dire wolves": "au", "elevate": "us", "ellevens esports": "gb-eng", "endpoint": "gb-eng", "era eternity": "ca", "gaimin gladiators": "gb",
  "ground zero gaming": "au", "guild esports": "gb-eng", "james cheese": "kr", "krn": "sa", "krü esports": "ar", "limitless": "us",
  "lowkey esports": "us", "luminosity gaming": "ca", "maestros del esférico": "es", "may contain nuts": "za", "meta power": "us", "mindfreak": "au",
  "nixuh": "za", "noble esports": "us", "novus aevi": "br", "orlando pirates exdee": "za", "oxygen esports": "us", "r8 esports": "sa",
  "renegades": "us", "rogue": "us", "rule one": "sa", "sandrock gaming": "sa", "skrimzworld": "au", "team envy": "us", "team liquid": "nl",
  "team móbula": "es", "team reciprocity": "ca", "team secret": "eu", "the club": "br", "the three sins": "br", "tokyo verdy esports": "jp",
  "top blokes": "eu", "tsm": "us", "version1": "us",
};

/**
 * Joueurs et coachs du palmarès réel qui ne sont pas dans le jeu, par pseudo en minuscules (Liquipedia, 29/11/2026).
 * Les autres pseudos du palmarès sont retrouvés parmi les joueurs du jeu.
 * @type {{ [playerName: string]: string }}
 */
export const HISTORIC_PLAYER_NATIONALITY = {
  "kronovi": "us", "lachinio": "ca", "0ver zer0": "us", "markydooda": "gb-sct", "kuxir97": "it", "greazymeister": "no",
  "remkoe": "nl", "deevo": "gb-eng", "turbopolsa": "se", "kaydop": "fr", "squishymuffinz": "ca", "torment": "us",
  "gimmick": "us", "fairy peak!": "fr", "scrub killa": "gb-sct", "gregan": "gb-eng", "garrettg": "us", "jstn.": "us",
  "sizz": "us", "mew": "fr", "alpha54": "fr", "marc_by_8.": "es", "kael": "es", "chicago": "us", "noah": "gb-eng",
  "noly": "gb-eng", "allushin": "ca", "itachi": "ma", "snaski": "dk",
};

/** Noms affichés que le navigateur ne connaît pas (Intl.DisplayNames ne gère que les pays). */
export const SPECIAL_NATION_NAMES = {
  en: { eu: "Europe", "gb-eng": "England", "gb-sct": "Scotland", "gb-wls": "Wales", "gb-nir": "Northern Ireland" },
  fr: { eu: "Europe", "gb-eng": "Angleterre", "gb-sct": "Écosse", "gb-wls": "Pays de Galles", "gb-nir": "Irlande du Nord" },
};
