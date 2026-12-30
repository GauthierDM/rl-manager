// @ts-check
// Noms des équipes amateurs des qualifs ouvertes (Gauthier 04/12/2026), par région.
// REAL : vrais noms d'équipes tier 2/3, universitaires et amateurs de sa liste (« base de données noms e-sport hors pros »),
// sans ceux déjà dans le jeu (teams.json, nouvelles orgs : Sprout, Unicorns of Love, Wildcard) ni les doublons entre régions.
// FILL : noms inventés dans le même style, pris seulement s'il manque des vrais noms pour remplir AMATEURS.perRegion.

/** @type {Record<string, string[]>} */
export const REAL_AMATEUR_NAMES = {
  EU: ["Zerance","Atletec","Nordavind","Singularity","Tricked","Ambush","Into The Breach","Exalty","Joblife","IziDream","Lille Esport","Valiant","Oplon","Esuba","Sampi","Cryptova","Anonymo","Illuminar","Ungentium","Aurora","Forze","Nemiga","Alternate aTTaX","Penta","Aegis","Project Eversio","LowLandLions","EC Brugge","KV Mechelen","mCon","Sector One","Sissi State Punks","Austrian Force","Arctic Gaming","UCAM","Rebels","Case","Ramboot","Zeta"],
  NA: ["Disguised","Moist Moguls","Turtle Troop","YFP Gaming","Winthrop University","Maryville University","Fisher College","Northwood","Illini","Nouns","Party Astronauts","Mythic","Bad News Bears","timbermen","FLUFFY AIMERS","Rocket","Strife","Eros","Limitless","Elevate","eUnited","Susanoo","SoaR","Obey","Kansas City Pioneers","Sadboys","Quincy Crew","Arkosh Gaming","Undying","B8","Hokori","Infinity","felt","5ManMidas"],
  SAM: ["KaBuM!","Vorax","Liberty","Rensga","Falkol","Havan Liberty","Miners","Netshoes Miners","TropiCaos","ODDIK","Meta Gaming","Furious","Malvinas","Nocturns","Coscu Army","Undead","New Pampas","Stone Movistar","Boca Juniors","River Plate","Hawks","WAP Esports","Ebro","Pampas","LRV","Fenix","O PLANO","Paquetá","Sharks","Hummer","SWS","Black Dragons","Jaguares","Soberano","Santos","Cruzeiro","Flamengo"],
  SSA: ["Ventus","Ekasi","Punishers","DNMK","Xperien","Pulse","Veneration","Carbon","eXdee","BFB","Aperture","Epoch","Omerta","Vipers","Hi5","Big 5","Outlaws","FlipSid3","Nibble","Z Fighters","Red Flag","Frostfire","Exiled","Krypto","Velocity"],
  APAC: ["Sengoku Gaming","Crest Gaming","Burning Core","Rascal Jester","V3 Esports","AXIZ","Fukuoka SoftBank HAWKS","Varrel","IGZIST","Jadeite","Murash Gaming","NORTHEPTION","FAV gaming","Good 8 Squad","Saishunkan Sol","Nagoya OJA","Shadow Corporation","Spear Gaming","Griffin","Liiv SANDBOX","Freecs","Nongshim","OK BRION","Bren Esports","Oasis Gaming","NAOS","Alter Ego","RRQ","EVOS","ONIC","Bigetron","Geek Fam","Yakult's Brothers","Team Aster","Xtreme","Azure Ray","iG.Vitality","LGD.Forever Young","CDEC","EHOME","Vici","Newbee","Wings","Keen"],
  OCE: ["Avant Gaming","Legacy","Mammoth","Bombers","Gravitas","Pentanet.GG","Peace","Kanga","Tainted Minds","Sin Gaming","Corvidae","Athletico","SyF","Abyss","Dark Sided","Antic","DGG","LFO","Encore","Babos","Ex-Malice","Fury","Paradox","Bandits","Ground Zero"],
  MENA: ["Geekay","Triple","Fox Gaming","GnG Amazigh","Deceptive","Divine Vendetta","Team Occupy","Shrewd","Sudor","Gamax","Nigma","Galaxy Racer","Piercer","SCYTES","KHK","vSlash","3BL","Noble","Empire","Bravery","Vision","FATE","Chosen Few","Camel Riders","Desert Foxes","Pharaohs","Atlas Lions","Carthage Eagles","Onyx","Mirage"],
};

/** @type {Record<string, string[]>} */
export const FILL_AMATEUR_NAMES = {
  EU: ["Nordlicht","Les Indomptés","Valkyrja","Draugr","Sturmwind","Ultima Thule","Kerberos Lab","Vargr Pack","Rive Gauche","Ostwind","Polder Rats","Gargouille","Mistral","Edelweiss","Basilisk Union","Morgenrot","Narval","Tramontane","Ouroboros","Grimoire"],
  NA: ["Thunderhead","Coyote Static","Kickflip Kollective","Hailstorm Hounds","Backyard Comets","Rust Belt Rockets","Gas Station Sushi","Snowplow Mafia","Late Fee","Bayou Gators","Tornado Alley","Sasquatch Society","Neon Raccoons","Maple Syrup Mafia","Bodega Cats","Ghost Pepper","Snow Day","Cosmic Bowling","Thrift Store Kings","Free Refills"],
  SAM: ["Fogo Cruzado","Onça Pintada","Los Tigrillos","Tormenta Sur","Saci Pererê","Curupira","Boitatá","Mate Amargo","Los Pibes","Capivara Club","Pampa Salvaje","Cuervos del Sur","Trovão","Relâmpago","Cangaço","Samba Rush","Tango Rojo","Brigadeiro Boys","Iguana Loca","Ginga"],
  SSA: ["Ubuntu Riders","Sahel Storm","Kalahari Kings","Nyati","Baobab","Mamba Noir","Highveld Hawks","Karoo Comets","Umoya","Jollof Junction","Lagos Lightning","Nairobi Nights","Savannah Static","Hyena Hour","Rhino Charge","Cheetah Circuit","Amandla","Shosholoza","Sankofa","Kente Code","Harmattan","Zambezi","Okavango","Jacaranda","Rooibos Club","Biltong Boys","Taxi Rank","Kasi Kings","Gqom Wave","Sahara Ghosts"],
  APAC: ["Kitsune Nine","Tengu Wings","Raijin","Dokkaebi","Hanabi","Ronin Hearts","Mochi Mafia","Ramen Brigade","Jade Tiger","Garuda"],
  OCE: ["Drop Bears","Bunyip","Yowie","Box Jellies","Blue Ringers","Saltwater Crocs","Cassowary","Kookaburra","Galah Gang","Wombat Patrol","Quokka Squad","Platypus Posse","Dingo Den","Magpie Swoop","Southerly Buster","Servo Pies","Ute Gang","Snag Kings","Riptide","Taniwha","Kea Chaos","Tuatara","Pavlova Club","Long White Cloud","Bogan Brigade","Mozzie Swarm","Emu War","Barramundi","Redback","Funnel Web"],
  MENA: ["Simoom","Qamar","Najm","Shams","Khamsin","Djinn Circle","Ifrit","Roc Wings","Dune Riders","Babylon Gate","Kasbah","Souk Squad","Zellige","Saffron","Majlis","Saqr","Nile Crocodiles","Scarab","Sphinx Riddle","Fennec Squad","Oryx","Caracal","Fanous","Hilal","Tifinagh"],
};

/** Pays des vraies équipes dont on le connaît (code de assets/flags, noms séparés par |). Les autres : voir teamNationality. */
/** @type {Record<string, string>} */
export const AMATEUR_COUNTRIES = {
  fr: "Exalty|Joblife|IziDream|Lille Esport|Oplon",
  es: "UCAM|Ramboot",
  de: "Alternate aTTaX|Penta",
  be: "EC Brugge|KV Mechelen|Sector One",
  dk: "Singularity|Tricked",
  no: "Nordavind",
  pl: "Anonymo|Illuminar",
  cz: "Esuba|Sampi",
  by: "Nemiga",
  ru: "Forze",
  nl: "LowLandLions",
  at: "Austrian Force",
  gb: "Into The Breach",
  us: "Winthrop University|Maryville University|Fisher College|Northwood|Illini|Kansas City Pioneers",
  br: "KaBuM!|Vorax|Rensga|Havan Liberty|Miners|Netshoes Miners|ODDIK|Paquetá|Santos|Cruzeiro|Flamengo|Black Dragons",
  ar: "Boca Juniors|River Plate|Coscu Army",
  jp: "Sengoku Gaming|Crest Gaming|Burning Core|Rascal Jester|V3 Esports|AXIZ|Fukuoka SoftBank HAWKS|IGZIST|Murash Gaming|NORTHEPTION|FAV gaming|Good 8 Squad|Saishunkan Sol|Nagoya OJA",
  kr: "Liiv SANDBOX|Freecs|Nongshim|OK BRION",
  ph: "Bren Esports",
  id: "RRQ|EVOS|ONIC|Bigetron",
  my: "Geek Fam",
  cn: "CDEC|EHOME|Vici|Newbee|LGD.Forever Young|iG.Vitality|Azure Ray|Xtreme|Team Aster",
};
