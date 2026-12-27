// @ts-check
// Nationalités (codes ISO 3166-1 en minuscules, drapeaux dans flags/<code>.svg).
// Joueurs et coachs de teams.json : nationalité réelle relevée sur Liquipedia le 29/11/2026 (champ country).
// Homonymes vérifiés à la main (diaz, juicy, Duggy, Scrub, Tinny, Misty). Joueur sans page Liquipedia
// (Axfood, Ronsy, Zago...) : nationalité la plus fréquente de ses coéquipiers.
// Sous-divisions : gb-eng (Angleterre), gb-sct (Écosse), gb-wls (pays de Galles) ; "eu" = organisation européenne.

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
  "na-lj": "us", "na-majicbear": "us", "na-matt": "us", "na-mech": "us", "na-mizu": "ca", "na-motta": "br",
  "na-oath": "us", "na-pigeon": "us", "na-plexi": "us", "na-pndh": "ca", "na-rehzzy": "gb-eng", "na-resonal": "ca",
  "na-reveal": "ca", "na-royales": "br", "na-scythe": "us", "na-solar": "us", "na-sosa": "ca", "na-speed": "gb-eng",
  "na-tawk": "ca", "na-tide.": "ca", "na-tms": "it", "na-wahvey": "us", "na-xpurt": "us", "na-zach": "us",
  "oce-amphis": "au", "oce-applesonanxiety": "us", "oce-bananahead": "au", "oce-bigrooster": "au", "oce-caleb": "nz", "oce-chub": "au",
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
  "sam-courtz": "br", "sam-crn": "br", "sam-davitrox": "cl", "sam-del1very": "br", "sam-dreankz": "br", "sam-droppz": "br",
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
  "ssa-gunz": "za", "ssa-halouest": "fr", "ssa-jeff": "za", "ssa-jeromemoment": "za", "ssa-lackstar": "za", "ssa-luiisp": "es",
  "ssa-marmoan": "nl", "ssa-marssyy": "re", "ssa-mass": "dz", "ssa-meshinn": "hu", "ssa-mnotho": "za", "ssa-onizumaa": "re",
  "ssa-peanuts": "za", "ssa-pingu": "es", "ssa-ram": "za", "ssa-ravi": "za", "ssa-renshiro": "fi", "ssa-schalkg": "za",
  "ssa-shadow": "za", "ssa-snowyy": "za", "ssa-strutic": "hu", "ssa-sullyxnz": "fr", "ssa-sweaty": "za", "ssa-tehqoz": "es",
  "ssa-teschow": "re", "ssa-trstn": "au", "ssa-tweex": "na", "ssa-twnzr": "de", "ssa-waarheid": "za", "ssa-weecasper": "za",
  "ssa-werty": "za", "ssa-wiiilooo": "re", "ssa-zany": "za",
};

/**
 * Pays du siège des organisations (Liquipedia, champ location), par id d'équipe ou clé de nouvelle org (NEW_ORGS).
 * Org internationale sans pays dominant : "eu" (G2). Équipe sans org : pas d'entrée, le drapeau suit ses joueurs.
 * @type {{ [teamIdOrOrgKey: string]: string }}
 */
export const ORG_NATIONALITY = {
  ikkaku: "fr", // sans org, pays donné par Gauthier (26/12/2026)
  "100-thieves": "us", "5head": "sa", "bgns": "au", "god-speed": "my", "gracesblaze": "jp", "synthesis": "za", "take-flyte": "au", "al-qadsiah": "sa", "all-gamers-global": "cn", "astralis": "dk",
  "atypical": "ar", "bearclaw-gaming": "us", "big": "de", "blg": "cn", "bs-competition": "de",
  "btf-esports": "nl", "canterbury-bankstown-bulldogs": "au", "cloud9": "us", "dignitas": "us", "dreamstation": "us",
  "edg": "cn", "eintracht-frankfurt": "de", "endpoint": "gb", "exodreams": "fr", "faze-clan": "us",
  "finishers-esports": "au", "five-fears": "us", "fnatic": "gb", "frites-esports-club": "be", "furia": "br",
  "fut-esports": "tr", "g2": "eu", "gameward": "fr", "geekay-esports": "ae", "geng-mobil1-racing": "us",
  "gentle-mates": "fr", "guild": "gb", "heartless-esports": "au", "karmine-corp": "fr", "kinotrope-gaming": "jp",
  "ldlc-ol": "fr", "loud": "br", "m80": "us", "manchester-city-esports": "gb-eng", "mibr": "br",
  "mouz": "de", "movistar-koi": "es", "next2nu-esports": "us", "nimmt55": "jp", "ninjas-in-pyjamas": "se",
  "nokar-esports": "fr", "nrg": "us", "ogc-fc": "se", "optic": "us", "pain": "br",
  "passion-fc": "us", "pcs-stride": "fr", "pioneers": "us", "pwr": "au", "rising-esports": "in",
  "scr-esports": "gb", "shopify-rebellion": "ca", "sk-gaming": "de", "solary": "fr", "spacestation-gaming": "us",
  "sprout": "de", "t1": "kr", "t18-esports": "us", "team-bds": "ch", "team-falcons": "sa",
  "team-go": "fr", "team-heretics": "es", "team-hsk": "gb", "team-liquid": "nl", "team-one": "br",
  "team-silenced": "pr", "team-vitality": "fr", "team-x": "sa", "thefirst": "sa", "true-neutral": "ar",
  "twisted-minds": "sa", "unicorns-of-love": "de", "white-rabbit-gaming": "za", "wildcard": "us", "wlt-gaming": "it",
  "wolves-esports": "cn",
};

/**
 * Nationalités plausibles d'un régen ou d'un coach généré, selon la région (poids relatifs,
 * d'après la répartition des joueurs RLCS de la région).
 * @type {{ [region: string]: Array<[code: string, weight: number]> }}
 */
export const REGION_NATIONALITIES = {
  EU: [["fr", 25], ["gb-eng", 12], ["es", 12], ["de", 10], ["nl", 9], ["dk", 5], ["se", 5], ["be", 4], ["pt", 4], ["it", 4], ["pl", 3], ["no", 3], ["fi", 2], ["hu", 2]],
  NA: [["us", 72], ["ca", 20], ["mx", 5], ["pr", 3]],
  MENA: [["sa", 70], ["kw", 8], ["ae", 6], ["ma", 6], ["eg", 5], ["jo", 3], ["dz", 2]],
  SAM: [["br", 60], ["ar", 15], ["cl", 15], ["uy", 4], ["pe", 3], ["co", 3]],
  OCE: [["au", 82], ["nz", 18]],
  APAC: [["jp", 35], ["sg", 12], ["my", 10], ["th", 10], ["ph", 10], ["kr", 8], ["id", 8], ["in", 7]],
  SSA: [["za", 88], ["na", 5], ["zw", 4], ["ke", 3]],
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
  en: { eu: "Europe", "gb-eng": "England", "gb-sct": "Scotland", "gb-wls": "Wales" },
  fr: { eu: "Europe", "gb-eng": "Angleterre", "gb-sct": "Écosse", "gb-wls": "Pays de Galles" },
};
