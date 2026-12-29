// @ts-check
// Table unique des vrais joueurs : identifiant RL-TCG → identifiant du jeu web (data/teams.json).
// Relevé le 25/12/2026 : même pseudo, même région, un seul joueur possible des deux côtés.
// Écartés, faute de certitude ou absents du jeu web : renzo, Tahz, Tr3bla, HoppyTye, Hatem (mena-hatem), dabbe, DaSnake, Stade, imatthew55, Alyiuu, ivn, NKS, Bjarni, jstn., AYYJAYY, GarrettG, SquishyMuffinz, Jarno, Turbopolsa, gReazymeister, Kaydop, Fairy Peak!.

/** @type {Record<string, string>} */
export const PLAYER_LINKS = {
  "juicy": "eu-juicy", "mtzr": "eu-mtzr", "atow": "eu-atow", "vatira": "eu-vatira",
  "zen": "eu-zen", "bibbaba": "eu-bibbaba", "m0nkey-m00n": "eu-m0nkeym00n", "reyyn": "eu-reyyn",
  "accro": "eu-accro", "rise": "eu-rise", "tempoh": "eu-tempoh", "crr": "eu-crr",
  "prozy": "eu-prozy", "stizzy": "eu-stizzy", "jweyts": "eu-jweyts", "flexx": "eu-flexx",
  "viktor": "eu-viktor", "zamberg": "eu-zamberg", "ejby": "eu-ejby", "mozzarella": "eu-mozzarella",
  "radosin": "eu-radosin", "ajg": "eu-ajg", "atomik": "eu-atomik", "dorito": "eu-dorito",
  "diaz": "eu-diaz", "nass": "eu-nass", "oski": "eu-oski", "cheese": "na-cheese",
  "lj": "na-lj", "beastmode": "na-beastmode", "chronic": "na-chronic", "tawk": "na-tawk",
  "drufinho": "na-drufinho", "joreuz": "na-joreuz", "motta": "na-motta", "evoh": "na-evoh",
  "majicbear": "na-majicbear", "pndh": "na-pndh", "2piece": "na-2piece", "frosty": "na-frosty",
  "wahvey": "na-wahvey", "atomic": "na-atomic", "daniel": "na-daniel", "firstkiller": "na-firstkiller",
  "reveal": "na-reveal", "solar": "na-solar", "zach": "na-zach", "creamz": "na-creamz",
  "pigeon": "na-pigeon", "resonal": "na-resonal", "aqua": "na-aqua", "xpurt": "na-xpurt",
  "bigrooster": "oce-bigrooster", "chub": "oce-chub", "matthew": "oce-matthew", "fever": "oce-fever",
  "fiberr": "oce-fiberr", "gus": "oce-gus", "lunr": "oce-lunr", "skworchi": "oce-skworchi",
  "zombiefreak": "oce-zombiefreak", "bananahead": "oce-bananahead", "caleb": "oce-caleb", "hntr": "oce-hntr",
  "klaus": "sam-klaus", "leodkn": "sam-leodkn", "pan": "sam-pan", "flare": "sam-flare",
  "nachosky": "sam-nachosky", "thunder": "sam-thunder", "bemmz": "sam-bemmz", "crn": "sam-crn",
  "lostt": "sam-lostt", "kv1": "sam-kv1", "swiftt": "sam-swiftt", "yanxnz": "sam-yanxnz",
  "aztr": "sam-aztr", "reysbull": "sam-reysbull", "sad": "sam-sad", "droppz": "sam-droppz",
  "suco": "sam-suco", "wisty": "sam-wisty", "kevinacho": "sam-kevinacho", "kns": "sam-kns",
  "rmn": "sam-rmn", "abdullah": "mena-abdullah", "drknown": "mena-drknown", "m7md": "mena-m7md",
  "dralii": "mena-dralii", "kiileerrz": "mena-kiileerrz", "rw9": "mena-rw9", "nush": "mena-nush",
  "ops": "mena-ops", "trook": "mena-trook", "ghaazi": "mena-ghaazi", "nwpo": "mena-nwpo",
  "trk511": "mena-trk511", "nai": "apac-nai", "risk": "apac-risk", "valid": "apac-valid",
  "hiroki": "apac-hiroki", "medousa": "apac-medousa", "yuuyu1173": "apac-yuuyu1173", "burn": "apac-burn",
  "mikan": "apac-mikan", "catalysm": "apac-catalysm", "kevin": "apac-kevin", "sphinx": "apac-sphinx",
  "jeff": "ssa-jeff", "ravi": "ssa-ravi", "teschow": "ssa-teschow", "gunz": "ssa-gunz",
  "sweaty": "ssa-sweaty", "tehqoz": "ssa-tehqoz", "appelsous": "ssa-appelsous", "mass": "ssa-mass",
  "wee-casper": "ssa-weecasper", "archie": "eu-archie", "joyo": "eu-joyo", "oaly": "eu-oaly",
  // Vérifiés à la main : Alxx (même pays, passé par ROUNDS), ViolentPanda (devenu coach)
  "alxx": "na-alxx", "violentpanda": "eu-coach-violentpanda",
  // Absents de RL-TCG, dessinés d'après leur portrait officiel sur blast.tv (29/12/2026)
  "exotiik": "eu-exotiik", "seikoo": "eu-seikoo", "jknaps": "oce-coach-jknaps", "extra": "eu-coach-extra", "apparentlyjack": "na-coach-apparentlyjack",
  "torsos": "oce-torsos", "rezears": "eu-rezears", "amphis": "oce-amphis", "eekso": "eu-coach-eekso", "superlachie": "oce-superlachie", "snowyy": "ssa-snowyy",
  "kaka": "oce-kaka", "twiz": "mena-twiz", "sosa": "na-sosa", "2die4": "ssa-2die4", "crispy": "na-crispy", "yujin": "eu-yujin", "nico": "eu-nico", "eversax": "eu-coach-eversax",
};
