# Journal

## 30/12/2026 — Panthéon, « Vos joueurs » : un coach est classé sur son coaching

- Gauthier : Zen, devenu coach, sortait meilleur joueur avec le général de son prime.
- Un ancien joueur devenu coach reste dans la liste, avec sa note de coaching du jour et la mention « Coach ». Ses saisons, titres et sa progression de joueur ne changent pas.
- Un coach qui n'a jamais été son joueur, et a seulement dépanné (cas de Zen), n'y est plus.
- Code : domain/history/trainedPlayers.js, ui/club/trainedView.js.

## 30/12/2026 — Générations dorées plus espacées

- Gauthier veut 2 à 3 effectifs au-dessus de 90 dans le monde, pas plus, et propose d'espacer les générations dorées.
- Une vague tous les 3 à 5 ans (4 en moyenne) au lieu de 2 à 4. Sur 8 carrières simulées (saisons 8 à 18) : 2,1 effectifs au-dessus de 90 en moyenne au lieu de 2,8, plus de 3 dans 8 % des saisons au lieu de 28 %.
- Code : domain/rules/regionRules.js (GOLDEN.gap).

## 30/12/2026 — Orgs les plus titrées : affichage, tri et détail au survol

- Gauthier : la ligne Utopia du podium était coupée et les médailles du tableau se chevauchaient. Les trophées passent à la ligne, les marches sont plus hautes, les colonnes revues.
- Un clic sur une colonne (Worlds, Majors, EWC, Opens, Utopia) trie toutes les orgs titrées, podium compris. Un second clic rend l'ordre du palmarès.
- Au survol des trophées d'une org : chaque titre, avec son lieu quand le jeu le connaît, et son année.
- Utopia Cups : bien comptées. Les vainqueurs sans autre titre étaient loin dans les pages.
- Classement aux points par défaut (Gauthier) : Worlds 30, EWC 12, Major 10, Utopia Cup 2, Open 1. Bulle « Points » à côté de la légende.
- Code : domain/history/honours.js (wins, TITLE_POINTS), ui/club/historyView.js, styles/pantheon.css.

## 30/12/2026 — Noms trolls pour les équipes sans vrai nom de club

- Demande de Gauthier : quand une org laisse une équipe au nom pour rire (« 1 », « lsf », « you not a champ. you a clown. »), celle-ci ne reprend plus ce nom mais en reçoit un plus drôle, qu'elle garde ensuite.
- Deux styles, son choix : 27 blagues de joueurs (« C'est Le Lag », « who invited us ») et 6 noms de noobs (« gros noobs », « noob academy »). Le style est tiré à une chance sur deux, puis un nom libre. Une partie rouverte sans être enregistrée redonne le même nom.
- Gardent leur nom : la Radosin Corp (devenue Kaydop Corp), les vrais noms de club (Ikkaku, Pirate Token, INSHALLAH GAMING...), et La Masia, Jungle Juicers, Team Finland, Team Aztra, ROUNDS et Cristobal Colon (ex-Marine Region), qui ont un vrai logo ou une identité connue.
- Un nom choisi par l'utilisateur ne change pas. Liste et règle : domain/rules/orgNames.js. Test : tests/clubs/formerIdentity.test.js.

## 30/12/2026 — Une équipe laissée par une org reprend son ancien nom

- Signalé par Gauthier : la Radosin Corp s'appelait « Yanis Esport », avec le logo de la KDC. Une org de retour avait racheté son roster, et l'équipe prenait le nom d'un joueur en gardant son logo.
- La Radosin Corp devient alors la Kaydop Corp, elle seule. Les autres équipes gardent ou reprennent leur ancien nom.
- Pareil quand une org arrivée en cours de carrière repart (retrait d'un an ou vente) : l'équipe retrouve le nom, le logo et le maillot d'avant cette org.
- Une org présente depuis le début et qui part laisse toujours un nom provisoire (« Lefty Esport ») et un logo généré : il n'y a pas d'ancien nom.
- Carrière en cours : corrigée au chargement. Un nom choisi par l'utilisateur ne change pas.
- Code : domain/clubs/formerIdentity.js. Test : tests/clubs/formerIdentity.test.js.

## 29/12/2026 — Un diplômé ne revient pas en académie

- Gauthier : pas de recrutement d'un coach en équipe première avant son diplôme (déjà le cas), ni d'un diplômé en académie. « Les retraités » proposait encore les coachs libres diplômés : retirés.
- Le coach d'académie en poste ne change pas, même diplômé.

## 29/12/2026 — Orgs tardives : cas rares des carrières en cours

- Corrigé : Team Vision, ROUNDS, Team Abyssal ou Midwest Mafia pouvait devenir une org sous un nom provisoire (« Suspect Esport »), quand une org de retour avait racheté son roster. Elle reprend son vrai nom au chargement. Vu dans 2 carrières simulées sur 4. Un nom choisi par l'utilisateur reste.
- Corrigé : une de ces équipes, reprise en amateur puis quittée par le manager, serait devenue une org sans argent ni salaires dès qu'il dirigeait une autre équipe amateur. Elle reste sans org.
- Corrigé pour toutes les équipes : une nouvelle structure qui reprenait l'équipe d'une org vendue s'affichait sans logo ni drapeau jusqu'au rechargement.
- Test : tests/infra/lateOrgs.test.js couvre, pour les quatre équipes, vente, retrait, retour, rachat simple et double, nouveaux noms et ancienne marque, sur deux chargements.

## 29/12/2026 — Registre des retraités

- Gauthier veut n'avoir que d'anciens pros comme coachs. Bouton « Les retraités » dans le bloc « Coach d'académie » : liste à gauche, fiche à droite (maquette B, choisie parmi trois).
- Règles dans docs/design.md. La liste habituelle des aspirants ne change pas.
- Les nouveaux retraités gardent leur mental et leur pression ; ceux des parties en cours sont estimés.
- Test : tests/academy/retirees.test.js.

## 29/12/2026 — Bilan de saison : tous ceux qui ont joué

- Gauthier : un joueur parti après le Major 1 manquait au bilan de fin de saison. Seuls les trois plus alignés étaient gardés.
- Le bilan montre maintenant tous ceux qui ont joué pour le club (remplaçants, partis en cours de saison, coach entré en jeu), avec seulement leurs matchs au club : le trio en grand, les autres en petites cartes. Même chose sur la couverture et la carte de saison. Le MVP reste choisi dans le trio le plus aligné.
- Test : tests/history/seasonRecap.test.js.

## 29/12/2026 — ROUNDS, Team Abyssal et Midwest Mafia sont des orgs

- Demande de Gauthier : vérifier que les équipes du jeu sont bien des orgs ou non. Vérifié hors Liquipedia. Les 10 équipes ajoutées le 29/12 ne changent pas.
- ROUNDS (SSA) : entreprise finlandaise ROUNDSGG Oy, Tampere, sections Counter-Strike 2 et Rocket League ; son site cite onizumaa et marssyy en RLCS SSA (rounds.gg, article du 26/03/2026).
- Team Abyssal (OCE) : org océanienne fondée en février 2026, CS2, Rocket League et Trackmania (teamabyssal.gg/about). Pays : Australie, déduit de la langue du site (en_AU), pas écrit noir sur blanc.
- Midwest Mafia (SSA) : « Midwest Mafia Esports, The Heartland Esports Team », Smash et 5 équipes Rocket League (page Bluesky midwestmafia.bsky.social). Pays : États-Unis.
- Finances : revenu par défaut de leur région (OCE 90 K$, SSA 75 K$), caisse d'un tiers. Leurs joueurs ne partent plus gratuitement.
- Carrière en cours : même reprise que Team Vision, écrite maintenant pour une liste d'équipes (`LATE_ORGS`). Le coach est payé aussi. Elle ne se fait qu'une fois : une de ces orgs en pause plus tard (salaires à zéro) n'est ni reclassée sans org, ni renflouée.
- Test : tests/infra/lateOrgs.test.js (remplace teamVision.test.js) ; tests/infra/savesBeforeEwc.test.js accepte les quatre équipes.

## 29/12/2026 — Team Vision est une org

- Gauthier l'a signalé, vérifié hors Liquipedia : org saoudienne de Riyad (ex-Vision Esports), présente sur plusieurs jeux, qui a signé Trook, Nush et ops avant le Kick-Off. Ses joueurs ne partent plus gratuitement.
- Finances estimées : 320 K$ de revenus, 120 K$ de caisse (ORG_FINANCES).
- Carrière en cours : au chargement, ses joueurs passent au barème des salaires et le club reçoit sa caisse. Si l'utilisateur dirige cette équipe, elle reste sans org.
- Test : tests/infra/teamVision.test.js.

## 29/12/2026 — 21 vrais visages de plus

- ExoTiiK, Seikoo, 13 autres joueurs et 6 coachs dessinés d'après leur photo ou la description de Gauthier. Il reste 270 joueurs et 49 coachs avec un visage inventé, faute de photo : liste dans GenerateurdeVisages/a-dessiner.
- Crâne rasé et bouc relié à la moustache ajoutés au générateur (lib/faceGenerator).

## 29/12/2026 — Coachs : un gros mental de joueur fait un bon coach

- Demandes de Gauthier : le mental du joueur doit décider de son avenir de coach, et la limite forcée de 15 (entrée ci-dessous) n'avait aucun sens. Elle est retirée : aucun coach ne perd de points à cause des autres.
- La quinzaine de coachs à 80 et plus vient maintenant du potentiel : rang de mental pour les anciens joueurs, marge plus petite pour les vrais coachs et les coachs générés (docs/design.md, section 1 « Coach », avec les mesures).
- Ancienne partie : les potentiels enregistrés ne changent pas, donc le nombre de très bons coachs baisse avec l'âge, en 10 à 15 saisons.
- Test : tests/clubs/coachFromMental.test.js (remplace eliteCoaches.test.js).

## 29/12/2026 — Coachs : 15 au plus à 80 et plus

- Demande de Gauthier : trop de bons coachs après 20 saisons (40 à 50 coachs à 80 et plus, coachs libres compris). Les légendes retraitées démarrent plus bas avec un potentiel plus variable, et au plus 15 coachs gardent 80 et plus (docs/design.md, section 1 « Coach », avec les mesures).
- Ancienne partie : les coachs de trop perdent 3 points par intersaison, donc le nombre passe sous 15 en trois saisons environ.
- Test : tests/clubs/eliteCoaches.test.js.

## 29/12/2026 — Ligue des partenaires : licences, cachet et barrages

- Demande de Gauthier : aider les petits clubs avec une ligue qui ne remplace pas les Opens, un cachet, une relégation. Son choix : 20 licences par région, le milieu de tableau payé plus que le haut (contre le tanking), et la maquette « la course et les barrages ».
- Nouvel onglet Compétitions > Ligue, nouvelle étape « Barrages de la ligue » après les Worlds (jouable en direct), ligne « Cachet de la ligue » dans les comptes, mention « Partenaire de la ligue » sur la fiche d'équipe (docs/design.md, section 26).
- Ancienne partie : les licences vont aux meilleurs clubs de la dernière saison de chaque région. Si les Worlds sont déjà commencés, les premiers barrages attendent la saison suivante.
- Corrigé : dans les mini-brackets, la ligne du vainqueur passait sur deux lignes (un style du Panthéon débordait).
- Cachet réglé après une mesure sur 48 carrières : avec le premier barème, le haut de région touchait encore un peu plus que le milieu (37 K$ contre 35).
- Corrigé au passage : au mercato IA, un joueur pris pour compléter un roster pouvait repartir dans la même fenêtre, même fidèle.
- Test : tests/competition/partnerLeague.test.js, avec reprise d'une ancienne sauvegarde avant chaque étape et en plein événement.

## 29/12/2026 — Vraies équipes manquantes

- Demande de Gauthier : créer la vraie équipe, avec son logo, des joueurs de départ dont l'équipe n'était pas dans le jeu.
- 10 équipes de plus : PxR Team, Team Finland et day 1 round 2 (EU), INSHALLAH GAMING et Overlooked (APAC), Top Chedda et arancini (NA), W key et Team Aztra (SAM), bills (OCE). Vrais logos fournis par Gauthier : PxR Team, Overlooked, Team Finland ; les autres n'en ont pas et gardent un logo généré.
- PxR Team, INSHALLAH GAMING et Overlooked ont leur roster réel complet. Les places vides des autres, et celles laissées par les joueurs partis, vont à de vrais joueurs, presque tous d'anciens coéquipiers sans équipe. Détail : docs/design.md, « Équipes de départ ».
- Une carrière déjà commencée ne reçoit pas ces équipes. Le niveau des amateurs suit la 16e équipe de la région, pas la plus faible.
- Tests : tests/history/realClubHistory.test.js, tests/infra/oldSaves.test.js, tests/competition/qualifier.test.js.

## 29/12/2026 — Antennes : 3 jeunes, et le circuit des académies

- Demande de Gauthier : une antenne a moins de places qu'une académie, 3 pile, pour participer aux compétitions.
- L'antenne de l'utilisateur passe de 4 à 3 places. Un jeune prêté libère la sienne, sinon elle ne pourrait plus jouer. Une antenne qui a déjà 4 jeunes les garde.
- Celles des clubs IA trop riches ont maintenant un coach et 3 jeunes de la région, et jouent le circuit avec leurs propres points. Un jeune prêt pour les pros, trop âgé, ou dont l'antenne ferme devient libre.
- Une académie et son antenne dans la même zone : une seule va au Major, pour les clubs IA aussi.
- Tests : tests/academy/richOutposts.test.js et outpost.test.js.

## 29/12/2026 — Briefing d'avant-saison et capitaine obligatoire

- Demande de Gauthier : un grand tutoriel au premier lancement, passable, qui explique tout et reste disponible ; un capitaine obligatoire, montré au projecteur.
- Nouvelle carrière : briefing en 10 chapitres, puis projecteur sur le choix du capitaine. Le bouton « ? » rouvre le briefing à tout moment ; il remplace « Comment se déroule la saison ».
- Les parties en cours ne demandent pas de capitaine et ne sont jamais bloquées (docs/design.md, section 25).
- Test : tests/clubs/teamLife.test.js et tests/browser/smoke.mjs.

## 29/12/2026 — Esports World Cup : relecture

- Relue avant l'envoi : gains versés une seule fois, même en rechargeant pendant le tournoi, clubs sans org et équipes amateurs, enchaînement Major 2, EWC, LCQ.
- Corrigé : le tenant du titre perdait sa place d'office si une nouvelle org ou l'utilisateur reprenait son équipe à l'intersaison.
- Corrigé : un titre gagné par un club renommé ensuite passait à son nouveau nom dans le Panthéon. Le nom du vainqueur est noté pour chaque tournoi, comme pour les Majors.
- La bulle de la prime par titre annonce l'Esports World Cup, qui était déjà payée comme un Major.

## 29/12/2026 — Sauvegardes d'avant l'Esports World Cup

- Vérifié avec 173 vraies sauvegardes écrites par l'ancienne version, dans 10 carrières, à chaque moment de la saison : toutes reprennent au bon endroit, argent, palmarès et match en direct compris. Rien à corriger dans ce sens.
- Corrigé dans l'autre sens : l'ancienne version, encore en ligne, rouvrait une partie passée au nouveau calendrier et finissait la saison sans les Worlds. Le format de sauvegarde passe à 2, et elle la refuse maintenant sans rien écraser.
- Test : tests/infra/savesBeforeEwc.test.js, avec dix de ces sauvegardes.

## 29/12/2026 — Esports World Cup

- Demande de Gauthier : l'Esports World Cup à l'échelle réelle. 16 équipes entre le Major 2 et le LCQ, 1 000 K$ de dotation dont 400 au vainqueur, et une ville qui change à chaque édition (docs/design.md, section 12).
- Écrans choisis sur maquettes : « soir de match » avec l'enjeu du match en argent, victoire en « chèque », coupe au globe. La coupe est dans le Panthéon, la fiche d'un club et le bilan de saison, avec les autres trophées.
- L'économie a été mesurée avec et sans elle avant de coder : aucun écart au-delà du hasard.
- Calendrier en version 4 : une partie en cours reprend à la bonne étape. Le décalage de l'Utopia Cup ne vaut plus que pour les sauvegardes d'avant elle.
- Les vraies éditions (2024 à 2026) ne sont pas comptées dans le palmarès.
- Tests : tests/competition/ewc.test.js et tests/regions/ewcCities.test.js.

## 29/12/2026 — Antenne obligatoire des clubs trop riches

- Demande de Gauthier : un club comme Gentle Mates, trop riche, doit ouvrir une antenne un an ou deux pour que les autres rattrapent.
- Au-dessus de 1,5 M$ en fin de saison, un club IA paie 1 M$, puis 200 K$ pendant 2 saisons ; la moitié va aux petits clubs de la région. Annonce dans les événements de club, ligne « Aide des clubs riches » dans les comptes.
- Mesuré : l'argent des plus riches baisse, celui des petites régions monte, mais les titres ne changent pas (docs/design.md). Test : tests/academy/richOutposts.test.js.
- Corrigé : une nouvelle org reprise à son tour par une autre perdait son effectif au rechargement de la partie. Test : tests/infra/newOrgChain.test.js.

## 29/12/2026 — Majors et Worlds : seulement dans de grandes salles

- Demande de Gauthier : une ville n'accueille un Major ou des Worlds que si elle a une salle couverte de la taille de la LDLC Arena, de l'Accor Arena ou de celle de Fort Worth (12 000 places au moins). 55 villes, la même liste pour les deux tournois, et la salle s'affiche aussi pour les Majors.
- Pays des Worlds selon les vrais : les États-Unis presque une année sur deux, puis la France, le Brésil et l'Angleterre, l'Arabie saoudite, et les autres plus rarement (docs/design.md, section 24).
- Un lieu déjà annoncé ne change pas. La Dickies Arena s'appelle Ariat Arena depuis octobre 2026 : les anciens Worlds gardent son nom de l'époque.
- Tests : tests/regions/majorCities.test.js et worldsCities.test.js.

## 29/12/2026 — Nom de l'org et bulle des grands palmarès

- Demande de Gauthier : les joueurs d'une équipe qui a déjà un vrai nom de club sont déçus si on le change en devenant une org. Radosin Corp : 20 points de moral en moins. « 1 » : aucune perte. On peut reprendre le vrai nom en payant, dans le Bureau : le moral revient, avec 10 points de confiance en plus (docs/design.md, section 16).
- La bulle d'un trophée montre tous les titres au lieu des 8 derniers, sur plusieurs colonnes au-delà de 10.
- Test : tests/clubs/orgNames.test.js.

## 29/12/2026 — Académie, lot 8 : l'antenne

- Demande de Gauthier : une deuxième académie, beaucoup plus chère, forcément dans une région à développer.
- Bouton « Ouvrir une antenne » dans l'onglet Académie, puis choix de l'académie affichée en haut à droite.
- Corrigé : les équipes amateurs n'apparaissent plus dans « Les meilleures académies ». Test : tests/academy/outpost.test.js.

## 29/12/2026 — Académie, lot 7 : gros chèques pour les jeunes

- Demande de Gauthier : un gros club comme Falcons peut acheter un de vos jeunes très cher pour son académie. Accepter, refuser, ou demander plus une fois.
- On peut faire la même offre, une fois par mercato, pour un jeune d'une académie IA. La liste de tous les jeunes des académies redevient une pop-up.
- Test : tests/academy/youthOffers.test.js.

## 28/12/2026 — Académie, lot 6 : l'école des coachs

- Le coach d'académie est un aspirant : diplôme en 3 saisons ou 2, puis départ, avec priorité pour le club qui l'a formé.
- Le salaire de tous les coachs suit leurs titres récents. Tests : tests/academy/coachTraining.test.js ; mesures dans docs/design.md.

## 28/12/2026 — Académie, lot 5 : la suivre sans la chercher

- Écran du lundi après chaque tournoi (équipe première et académie côte à côte), messages rares, page de l'académie dans le bilan de saison, onglet « Formation » sur la fiche des pros.
- Test : tests/academy/academyNews.test.js.

## 28/12/2026 — Académie, lot 4 : nouveau circuit, vrais matchs

- Demandes de Gauthier : un circuit qu'on suit vraiment, par région, sans le coach comme joueur.
- Quatre zones, Opens en ligne, Majors à 8, Mondial à 16. Les séries passent par le moteur de match. Des équipes amateurs de jeunes complètent les zones. Il faut 3 jeunes pour jouer.
- Page « La saison » dans l'onglet Académie : événements, groupes, tableau, classement de la zone, finale à revoir.
- Irrégularité réglée à 7 au lieu de 6, mesures dans docs/design.md. Tests : tests/academy/academyCircuit.test.js.

## 28/12/2026 — Académie, lot 3 : palmarès, classement et carnet

- Demande de Gauthier : voir ce que fait l'académie et classer les meilleures. Maquettes validées : « le mur » et « le carnet ».
- Onglet Académie, vue « Palmarès » : une ligne par année avec ses trophées et le trio, les records, les joueurs formés devenus pros, tous les anciens. « Toutes les académies » les classe depuis le début de la carrière.
- « Parcours » ouvre le carnet du jeune en pleine page : une page par saison (niveau, coéquipiers, meilleur résultat, trophées). Marche aussi pour les anciens.
- Test : tests/academy/academyHonours.test.js.

## 28/12/2026 — Académie, lots 1 et 2 : mémoire, sorties et prêts

- Demandes de Gauthier : suivre vraiment l'académie ; plus de limite sèche à 75 ; prêter un jeune à un club qui paie tout ; corriger la liste des prêts ; aucun jeune qui réclame du temps de jeu.
- Lot 1 : chaque saison de chaque académie est archivée (classement, trio, coach), le carnet d'un jeune le suit toute sa vie, tous les départs sont comptés, les jeunes des académies IA ont leur fiche.
- Lot 2 : une fenêtre « Son avenir » (promouvoir, garder, prêter, vendre, libérer). De 75 à 79, on le garde en payant 40 à 110 K$ par saison ; à 80 il part. Prêt d'une saison comme titulaire, salaire payé par l'autre club. Liste des prêts : jusqu'à 3 clubs demandent.
- Détail et mesures : docs/design.md. Tests : tests/academy/academyMemory.test.js, youthLoan.test.js, academyExits.test.js.
- Suite prévue (GDD) : palmarès et classement des académies, puis le nouveau circuit.

## 29/12/2026 — Worlds : une ville et une salle

- Demande de Gauthier : des Worlds à Lyon, à la Dickies Arena… Les Worlds déjà joués ont leur vrai lieu, les suivants sont choisis parmi 34 vraies salles et annoncés une saison à l'avance.
- Seulement pour le réalisme : aucun résultat ne change (docs/design.md, section 24).
- Frise du Panthéon : la colonne des tournois est plus large, et la 10e ligne ne dépasse plus du cadre.
- Test : tests/regions/worldsCities.test.js.

## 29/12/2026 — Repartir avec une petite équipe, et le passage pro en étapes

- Demande de Gauthier : après 5 titres mondiaux avec le même club, des équipes sans org ou en difficulté écrivent au manager. On passe de l'une à l'autre, puis le grand écart, puis la confirmation.
- Une équipe sans org ne devient une org qu'après le passage pro : amateur, semi-pro avec un sponsor local, puis org. Écran complet dans l'onglet Bureau, qui remplace la fenêtre « Passer pro » de l'Effectif (docs/design.md, section 16).
- Le nouveau chemin vaut aussi pour My Team et pour une équipe dont l'org s'est retirée. Les résultats déjà obtenus comptent.
- Tests : tests/clubs/proPath.test.js et tests/clubs/myTeam.test.js.

## 28/12/2026 — Panthéon : l'onglet « Vos joueurs »

- Demande de Gauthier : voir le top des joueurs qu'il a entraînés, avec la même disposition que les joueurs les plus titrés.
- Cinq affiches aux couleurs du club, avec le logo entier, puis une liste. Tri par niveau, titres, progression ou saisons (docs/design.md, section 13).
- En passant la souris sur un trophée, une bulle donne son nom : « Major Shanghai », « Open 1, 3 », avec le club et l'année. Aussi dans Joueurs et Coachs.
- Le niveau à l'arrivée d'un joueur est maintenant gardé, pour mesurer ce qu'il a gagné avec le manager.
- Test : tests/history/trainedPlayers.test.js.

## 28/12/2026 — La Coupe Challengers devient l'Utopia Cup, avec ses écrans

- Nom choisi par Gauthier : Utopia est un stade de Rocket League. Les parties en cours l'affichent aussi, éditions passées comprises.
- Écrans choisis sur maquettes : trophée aux couleurs des régions, trois blocs dans Qualification, annonce des sponsors, équipes par bilan à côté du match, tableau de la suisse, victoire en plein écran, fin de la Coupe avec l'argent de chaque place (docs/design.md, section 12).
- La grande finale de tous les tournois est une seule carte : avant, les deux finalistes semblaient avoir chacun gagné quelque chose.
- Au-delà du top 8, chaque équipe de l'Utopia Cup a sa place exacte au lieu d'une tranche.
- Test : tests/competition/challengers.test.js.

## 28/12/2026 — Places des régions : la Coupe Challengers compte plus

- Demande de Gauthier : les petites régions qui progressent doivent prendre plus de places aux Worlds, avec un roulement.
- Les points de la Coupe sont multipliés par 3 environ dans le calcul des places, pour toutes les régions. Ni l'argent ni la qualification aux Worlds ne changent (docs/design.md, section 24, avec les mesures).
- Test : tests/competition/challengers.test.js.

## 28/12/2026 — Âges d'or : plus de rivaux pour le club le plus fort

- Demande de Gauthier : calmer Falcons, qui n'a que Twisted Minds comme rival. Les jeunes d'un âge d'or allaient toujours aux trois clubs les plus riches de leur région.
- Ils vont maintenant aux moins forts des cinq plus riches, dans toutes les régions. L'argent et l'effectif de départ de Falcons ne changent pas (docs/design.md, section 24, avec les mesures).
- Test : tests/regions/goldenAges.test.js.

## 28/12/2026 — Académies : dès que le club en a les moyens

- Demande de Gauthier : les clubs IA riches n'avaient pas toujours d'académie. Il fallait de gros revenus, une grosse caisse, puis un tirage à 35 %. Pioneers et PWR n'y arrivaient jamais.
- Une org l'ouvre maintenant dès qu'elle peut la payer et la tenir 3 saisons. Si elle doit la fermer, la rouvrir devient son objectif (docs/design.md, avec les mesures).
- L'utilisateur peut fermer la sienne entre deux saisons pour économiser.
- Test : tests/academy/academyMoney.test.js.

## 28/12/2026 — Coupe Challengers

- Demande de Gauthier : une compétition pour les équipes non qualifiées aux Worlds. 32 équipes, juste avant les Worlds, avec droits télé et parfois un gros sponsor (docs/design.md, section 12).
- Elle mesure enfin les 2es et 3es équipes des petites régions pour le bilan des places.
- Tests : tests/competition/challengers.test.js.

## 28/12/2026 — Venir d'une région plus attractive se paie

- Remarque de Gauthier : Falcons recrutait au même prix que Gentle Mates alors que la MENA n'est pas une grande région. Une star NA ne demandait rien de plus, et les 25 % d'une star EU disparaissaient au premier renouvellement.
- Un joueur loin de sa région demande maintenant un surcoût qui dépend de l'écart d'attractivité, à la signature et au renouvellement, pour tous les clubs. Une très grande star peut refuser même surpayée (docs/design.md, section 24).
- L'argent des clubs ne change pas. Test : tests/regions/attractiveness.test.js.

## 28/12/2026 — Places des régions : chaque place se gagne grâce à une équipe

- Question de Gauthier : pourquoi la MENA a-t-elle autant de places que l'Europe, alors qu'elle n'a que Team Falcons et Twisted Minds ? Le bilan prenait la moyenne par équipe, ce qui favorisait une région avec peu d'équipes très fortes.
- Nouveau calcul : la 3e place dépend de la 3e équipe de la région (docs/design.md, section 24, avec les mesures). L'attractivité, le prix des académies et les âges d'or ne changent pas.
- Carrière en cours : les places sont recalculées une fois à la fin de la saison, même si l'ancien calcul l'avait déjà fait.
- Tests : tests/competition/championPlace.test.js, tests/competition/equalPlaces.test.js.

## 28/12/2026 — Les sponsors paient plus, surtout après un titre

- Demande de Gauthier : l'argent doit suivre les titres et les stars. Le sponsor principal paie 3 fois plus chaque saison et 2 fois plus en primes. Ses offres montent avec les Worlds des 4 dernières saisons (+50 % chacun), les Majors des 2 dernières (+15 %) et chaque star (+10 %), et doublent au maximum (docs/design.md, section 16, avec les mesures).
- Un contrat déjà signé ou déjà proposé garde ses montants : le changement arrive avec les prochaines offres, après les Worlds.
- Refusé par Gauthier : une cagnotte des supporters pour un ancien champion en difficulté.
- Test : tests/clubs/clubOffice.test.js.

## 28/12/2026 — Recrue en double et sponsors figés

- Trouvés en cherchant d'où vient le déficit de Karmine Corp. Une recrue proposée à l'utilisateur pouvait déjà être signée par un autre club : le joueur se retrouvait dans deux effectifs, puis la partie plantait. Elle est maintenant retirée de la liste.
- Les sponsors, les maillots et les prix du bureau étaient calculés sur les revenus de départ du club. Ils suivent maintenant ses revenus du moment (docs/design.md, section 16).
- Tests : tests/market/takenRecruit.test.js, tests/clubs/clubOffice.test.js.

## 28/12/2026 — Places des régions : même règle pour toutes

- Demande de Gauthier en lisant le bilan : l'Europe n'a plus de minimum de 3 places, et la région championne du monde ne prend plus de place à une autre. Seul le bilan des 5 ans change les places, de 1 à 7 par région (docs/design.md, section 24).
- Carrière en cours : rien ne bouge pendant la saison, puis un seul bilan en plus à la fin de celle-ci. L'onglet Qualification le dit.
- Gardé : l'argent et les académies d'une petite région championne, l'académie payée pour une autre équipe.
- Tests : tests/competition/equalPlaces.test.js, tests/competition/championPlace.test.js.

## 28/12/2026 — Une équipe amateur peut aller aux Worlds

- Question de Gauthier : pourquoi une équipe amateur qui gagne ses points ne jouerait pas les Worlds ? Le règlement RLCS 2026 ne l'interdit pas : c'était un choix du jeu, retiré.
- Elle est dans le classement Worlds et s'y qualifie aux points ou en gagnant son LCQ, saison commencée comprise tant que le LCQ n'est pas joué (docs/design.md, section 12).
- Championne du monde, elle est dans la frise avec ses 3 joueurs. Classement de plus de 25 lignes : lignes plus basses, pour tenir sans défiler.
- Test : tests/competition/qualifier.test.js.

## 28/12/2026 — Les coachs baissent avec l'âge

- Demande de Gauthier : un coach perd du général et du potentiel en vieillissant (en simulation, Extra valait encore 89 à 50 ans). La baisse commence à 40 ans et s'accélère ; pas de rattrapage dans une carrière déjà commencée (docs/design.md, section 1 « Coach », avec les mesures).
- Test : tests/clubs/coachDecline.test.js.

## 28/12/2026 — Panthéon des coachs

- Demande de Gauthier : un palmarès des coachs, à côté de celui des joueurs. Nouvel onglet Coachs, une ligne par coach et une colonne par saison, choisi parmi trois maquettes (docs/design.md, section 13).
- Le jeu note maintenant le coach de chaque Open et Major gagné. Dans une carrière déjà commencée, les Worlds et presque tous les Majors sont retrouvés, mais seulement une partie des Opens ; l'onglet le dit.
- Tests : tests/history/coachTitles.test.js, et la vue dans `npm run test:browser`.

## 28/12/2026 — Équipes de départ remises d'accord avec l'historique

- Panne : les équipes de départ dataient du 27/11, l'historique des fiches du 27/12. Trook partait donc de NOT avec « Team Vision depuis décembre 2026 ». Équipes de départ mises à jour avec les transferts de décembre, relus dans la copie locale (aucune demande à Liquipedia).
- NOT devient Team Vision, arancini espada, parmiticos Pingo, NOKAR Esports (OCE) For Fun Esports, Marine Region Cristobal Colon. Quatre joueurs ajoutés : monk, davinsano, Baz, JOELDIDAS, notés 4 points sous leur coéquipier le plus faible.
- Historique : les anciens passages restés ouverts sont fermés (`tools/alignTeamHistory.py`). Cinq joueurs gardent leur dernière équipe du jeu, la vraie n'y est pas : maathzudo, Rigorous, hxll0., Renshiro, twnzr.
- Les rosters valent pour une nouvelle carrière ; l'historique et le nom Team Vision, pour toutes.
- Tests : tests/history/realClubHistory.test.js, tests/infra/oldSaves.test.js.

## 28/12/2026 — Une équipe amateur peut aller au Major

- Panne signalée par Gauthier : « Case », équipe amateur, avait 6 points mais n'était pas dans le classement Major. Les amateurs marquaient aux Opens sans être comptés, ni au classement ni à la qualification.
- Elles sont maintenant classées et qualifiées comme les autres, y compris dans une saison commencée (docs/design.md, section 12).
- Corrigé aussi : l'accueil plantait quand une équipe amateur gagnait un Open de la région du club (ui/club/newsView.js).
- Test : tests/competition/qualifier.test.js.

## 28/12/2026 — Pop-up « dans la zone »

- Demande de Gauthier : voir quand son équipe est dans la zone, avec ce que ça lui apporte (maquette 3). Règle inchangée : 2,5 % de chances par tournoi, jamais pour le top 3 (docs/design.md, section 12).
- Vérifié sur 3 000 Opens : une équipe hors du top 3 l'a bien 2 à 3 % du temps. Pas de panne, de la malchance.
- Tests : tests/competition/zone.test.js, et le parcours `npm run test:browser`.

## 27/12/2026 — Attractivité des régions et retraite dorée

- Demande de Gauthier : une star ne part plus dans une région bien moins forte que la sienne, même très bien payée. Seule exception, la retraite dorée : une dernière saison, une seule star par an dans le monde (docs/design.md, section 24, avec les mesures).
- Tests : tests/regions/attractiveness.test.js, et tests/regions/longCareer.test.js (une carrière de 2043 se charge et tient 20 saisons).

## 27/12/2026 — Villes des Majors

- Demande de Gauthier : chaque Major a sa ville, et un pays hôte sort plus de joueurs pendant 3 ans (docs/design.md, section 24). Un Major à Shanghai fait entrer la Chine dans l'APAC.
- Une carrière déjà commencée reçoit ses villes au chargement.
- Test : tests/regions/majorCities.test.js.

## 27/12/2026 — Âges d'or par pays

- Demande de Gauthier : des régions qui montent et qui descendent. Tous les 3 ans environ, un pays a une génération dorée qui porte 3 clubs de sa région pendant 5 ans. Règles : docs/design.md, section 24 ; réglages : domain/rules/regionRules.js.
- On peut payer un ambassadeur dans un pays (onglet Académie) pour augmenter ses chances.
- Test : tests/regions/goldenAges.test.js.

## 27/12/2026 — Places des régions : le bilan repart de zéro

- Demande de Gauthier : tous les 5 ans, les places aux Majors et aux Worlds se partagent selon les résultats, en moyenne par équipe, sans tenir compte des places d'avant (docs/design.md, section 24). Avant : une place au plus gagnée ou perdue, et le niveau et l'argent comptaient.
- Test : tests/competition/championPlace.test.js.

## 27/12/2026 — Manager remercié : toujours 3 offres

- Panne : quand un ou deux clubs seulement étaient à la portée de sa réputation, un manager remercié recevait moins de 3 offres. Les clubs les plus modestes complètent maintenant la liste, jamais celui qui vient de le remercier.
- Test : tests/clubs/clubOffice.test.js, 24 tirages par cas au lieu d'un seul.

## 27/12/2026 — Tous les pays pour les nouveaux joueurs

- Demande de Gauthier : les régens d'une région peuvent venir de tous ses pays officiels (règlement RLCS 2026), même rares. 195 pays en tout, contre 45 avant ; La Réunion pèse 12 % en SSA. Poids d'après les joueurs ayant gagné de l'argent en tournoi (Esports Earnings). La Chine n'est pas dans la liste de l'APAC. Les joueurs déjà créés gardent leur nationalité.
- 136 drapeaux ajoutés (flag-icons 7.10.0). Une langue pour chaque nouveau pays.
- Adaptation : une région ne parle que les langues des pays qui pèsent au moins 1,5 % de ses joueurs, sinon le malus de langue aurait presque disparu. Seul changement : la SSA parle aussi français (La Réunion) et portugais (Angola).
- Test : tests/players/nationality.test.js.

## 27/12/2026 — Offres de clubs dans le Bureau

- Panne : quand des clubs voulaient le manager, le bouton « offre(s) » écrasait le cadran de la réputation (titre coupé sur trois lignes, barre réduite). Le cadran s'élargit maintenant pour son bouton sur ordinateur, et prend toute la ligne sur téléphone.
- Test : le parcours `npm run test:browser`, sur ordinateur et sur téléphone.

## 27/12/2026 — Panthéon : au-delà de cinq joueurs

- Totaux du club : seuls les cinq premiers étaient visibles. Les suivants sont sur d'autres pages, cinq par page, avec leur rang.
- Légendes du club : les pages passent par des flèches en haut à droite, comme dans les autres onglets, avec le nombre de légendes.

## 27/12/2026 — Carrières réelles complétées

- Panne : les équipes d'avant la carrière étaient cherchées avec le pseudo d'aujourd'hui seulement. M0nkey M00n, écrit « Monkey Moon » jusqu'en 2024, n'avait donc pas sa période Team BDS (février 2020 à octobre 2024). `tools/fetchTeamHistory.py` suit maintenant les anciens pseudos, écarte les homonymes (zen avait les équipes d'un Australien) et donne aux équipes leur nom de l'époque. 102 joueurs corrigés, 17 ajoutés ; 24 restent sans rien, introuvables ou trop incertains. Cas réglés à la main : `tools/teamHistoryFixes.json`.
- Anciennes orgs sur la fiche joueur et dans le Panthéon : vrai logo s'il est dans `assets/logos/old/` (liste dans ui/components/oldLogoManifest.js), sinon leurs lettres.
- Attention : trop de demandes à Liquipedia le même jour ont fait bloquer l'adresse IP. Ne pas relancer ce script sans lire leurs conditions d'utilisation.
- Test : tests/history/realClubHistory.test.js vérifie que chaque champion réel était dans l'équipe de son titre.
- Logos : 45 anciennes orgs, prises dans la collection GitHub lootmarket/esport-team-logos.

## 27/12/2026 — Payer l'académie d'une autre équipe

- Un champion du monde peut payer l'académie de n'importe quelle équipe de sa région, même sans org (Radosin Corp était impossible à choisir). Pour une petite équipe, il paie aussi l'entretien et le coach chaque saison, jamais les salaires des jeunes (docs/design.md, section 24).
- Onglet Académie : le bloc « Aider une autre équipe » reste visible et dit quand c'est possible. Même action depuis la fiche d'une équipe. Les académies payées ont un bouton « Arrêter de payer ».
- Colonne de droite de l'onglet resserrée sur ordinateur : avec un coach et une académie payée, ses boutons sortaient du cadre.
- Test : tests/academy/fundedAcademies.test.js.

## 27/12/2026 — Jeune sur le point de quitter l'académie

- Demande de Gauthier : un jeune trop âgé (19 ans) ou trop fort (75 de général) partait en fin de mercato, vendu ou libéré, sans que rien ne le dise. Une pop-up s'ouvre maintenant pour chacun, et la saison ne reprend pas sans décision : le signer, le vendre, le prêter ou le laisser partir (docs/design.md, « Départ d'un jeune »).
- « À faire » sur l'accueil et la pastille de l'onglet Académie le signalent dès l'ouverture du mercato.
- Tests : tests/academy/agedExit.test.js, et le parcours dans `npm run test:browser`.

## 27/12/2026 — Salaires de prolongation

- Panne d'équilibrage : chaque titre mondial récent ajoutait 20 % à la demande (60 % au plus), soit plus de 500 K par saison pour un joueur à 90. Désormais 5 % par titre, 15 % au plus, et jamais plus de 125 % du prix du marché tous facteurs réunis (docs/design.md, sections 4 et 7).
- Laisser partir un joueur puis le reprendre ne coûte plus moins cher : il demande au moins le prix de sa prolongation.
- Test : tests/market/renewalSalary.test.js.

## 27/12/2026 — Les jeunes promus jouent avant le coach

- Panne : avec deux blessés, un jeune promu de l'académie était rangé en réserve et le coach entrait avant lui. La réserve passe maintenant avant le coach, qui ne joue que s'il ne reste pas trois joueurs valides (docs/design.md, « Rôles »).
- Test : tests/academy/academy.test.js.

## 27/12/2026 — Couleurs du général

- Une couleur par niveau pour le général et le potentiel, sur toutes les pages (docs/design.md, « Couleurs des notes »). Avant, tout ce qui était sous 81 était blanc.
- Potentiel inexact : pointillé, à la couleur de son niveau probable. Avant-match : bande oblique, bord à la couleur du club.
- Le niveau suit le chiffre affiché : 74,6 s'écrit 75 et prend la couleur de 75. Test : tests/players/ratingTiers.test.js.

## 27/12/2026 — Places des régions et petites régions

- Après les Worlds, la région championne prend une place à celle de la dernière équipe (docs/design.md, section 24). Une région à une place ne perd rien, et cette règle ne fait jamais dépasser trois places (plafond choisi par Gauthier) : au-delà, seul le bilan des régions compte.
- Bilan des régions, toujours tous les 5 ans : surtout sur les résultats, avec jusqu'à 7 places par région (6 avant). Panne : une équipe reprise par une autre org perdait ses résultats dans ce bilan.
- Un titre mondial d'une petite région pousse ses autres orgs (argent, recrues, académies), et le club champion peut payer une académie à moitié prix (onglet Académie). Avant, aucune org de SSA ne pouvait en ouvrir.
- Test : tests/competition/championPlace.test.js.

## 27/12/2026 — Panthéon : joueurs, palmarès et frise

- La fenêtre « Historique et palmarès », à faire défiler dans tous les sens, est remplacée par trois onglets à côté du club, choisis par Gauthier parmi huit maquettes (docs/design.md, section 13).
- Panne : un joueur sans club à 22 ans, ou un coach libre de trop, disparaissait sans laisser de fiche. S'il avait été champion du monde, le palmarès affichait son numéro (« gen-4-5 »). Sa fiche est maintenant gardée. Pour les noms déjà perdus d'une carrière en cours, la frise écrit « Joueur oublié ».
- Tests : tests/history/titles.test.js, et les trois vues dans `npm run test:browser`.

## 27/12/2026 — Joueurs suivis, presse, offre surprise

- Joueurs suivis : indemnité, salaire restant, salaire demandé et budget nécessaire pour chacun, avec un bouton « Négocier ». Le salaire demandé est aussi dans Acheter, avant la négociation. Dans les deux, le bouton est éteint et dit combien il manque si le budget ne couvre pas tout ; une offre plus basse ou payée en deux fois peut le rallumer.
- Négociation du salaire d'une recrue : la fenêtre montre l'argent en caisse, le prix du transfert, ce qui reste pour le salaire et ce qui reste après une saison. Un salaire impossible à payer éteint le bouton. « Annuler la négociation » arrête sans rien payer, et une nouvelle offre reste possible. La prévision de fin de saison oubliait le salaire restant à racheter : corrigé.
- Presse : une question sans réponse disparaît quand l'événement suivant est joué. Avant, la question sur le Major 1 restait des semaines et bloquait les suivantes.
- Offre surprise en fin de mercato (docs/design.md, section 18). Tests : tests/market/dealTerms.test.js, tests/career/inbox.test.js.

## 27/12/2026 — Huit corrections de Gauthier

- Les cartes de saison d'avant la dernière avaient disparu : l'archivage retirait les totaux de points, et le panthéon ne montrait que les saisons qui les avaient. Les totaux sont maintenant gardés ; les anciennes cartes sont reconstruites (docs/design.md, section 20).
- Page des équipes : le remplaçant était écrit à la suite du coach, sans son rôle. Les données étaient bonnes.
- Effectif figé : le titulaire remplacé restait parfois sur le banc. Il part maintenant toujours, viré par les deux autres.
- Maillot de la saison sur la carte et le bilan, tournois d'été en grand à l'intersaison, fond rouge arrondi pour une défaite, boutons du navigateur habillés (fin de mercato, libération), drapeaux d'Ikkaku et des équipes EU sans majorité.

## 27/12/2026 — Nouveau logo du jeu

- Choix de Gauthier après plusieurs séries de maquettes : le ballon de Rocket League en 3D avec un faisceau de lumière, en argent (version J, couleur 11). Il a refusé les logos à plat.
- Toutes les icônes d'assets/brand/ sont refaites aux mêmes noms, donc aucun changement dans index.html ni dans le manifeste. Image d'origine : rlm-logo-source.png ; l'ancienne reste en .jpg.
- Le ballon imite celui de Psyonix : une version payante aura besoin d'un autre logo.

## 26/12/2026 — Fin de mercato : qui est parti où

- Les réactions des autres clubs se faisaient sans être annoncées : la liste de tous les transferts s'ouvrait sans dire ce qui venait de changer, et la fenêtre des Worlds se fermait en silence. Un récapitulatif montre maintenant les seuls transferts faits après le clic, puis le match suivant s'enchaîne (docs/design.md, section 18).
- Dernier jour du mercato retiré (choix de Gauthier) : six clics sans risque pour des rabais de 30 %.

## 26/12/2026 — News illustrées et menu de fin de saison

- Accueil : news avec visages et logos sous le trio, à la place des réseaux et du classement (la place reste sur le bouton « 1er en EU »). « Nouvelles » a quitté le mercato.
- Après le bilan animé, menu de fin de saison à la place de l'accueil (docs/design.md, section 17). Les onglets Bilan et Hors circuit y sont rangés ; le bilan animé s'ouvre aussi depuis le panthéon, avec l'historique et le palmarès.
- Les joueurs écrivent à l'intersaison. Tests : tests/career/news.test.js.

## 26/12/2026 — Fiche joueur en deux volets

- Choix de Gauthier parmi 3 maquettes (version 2) : le joueur en grand à gauche, puis « Aujourd'hui » (attributs, contrat, moral, palmarès, courbe) et « Carrière » (saisons, équipes d'avant). Rien n'a été retiré de l'ancienne fiche.
- Sur ordinateur, plus aucun défilement. Une liste trop longue passe en pages avec des flèches (`fitLists`, ui/players/playerSheet.js) : les équipes d'avant d'abord, puis les saisons. Vérifié en 1920 × 945 et 1536 × 740 sur tous les joueurs, puis après 11 saisons.
- Barres des attributs : mêmes couleurs que les pastilles de note.

## 26/12/2026 — Nouveaux brackets et totaux du club

- Un seul bracket pour tous les tournois, pendant l'événement et après (ui/season/bracket.js). Il remplace bracketSapin.js et bracketTree.js. Le panneau à côté du match montre le même arbre en petit, Lower et premiers tours compris. Une couleur par équipe, vérifiée dans tests/clubs/bracketColors.test.js.
- Fenêtre « Totaux du club » du Panthéon en podium (ui/club/clubTotals.js).

## 26/12/2026 — Moins de pages

- Mercato : « Mon effectif » retiré, c'était un doublon de la page Effectif. Sur la carte d'un joueur de la réserve, on choisit le club du prêt (« Prêter à ») ; le prix est écrit sur chaque bouton « Libérer » pendant une fenêtre.
- Transferts académiques : deuxième vue de l'onglet Académie (« Vos jeunes », « Recruter »).
- Leaders : fusionné avec Tous les joueurs, qui gagne les buts et les arrêts. Triés par note, les joueurs à moins de la moitié des manches du plus utilisé passent après les autres.

## 26/12/2026 — Listes déroulantes « La fiche »

- Choix de Gauthier parmi 3 maquettes (style C). Chaque ligne montre un nom, un détail dessous, un chiffre à droite, et le visage pour un joueur. Lignes : `optionHTML`, `playerOption`, `positionOptions`, `regionOptions` (ui/components/dropdown.js) ; style : styles/controls.css.
- Ce sont toujours de vrais `<select>`. Un navigateur sans `appearance: base-select` garde sa liste d'origine, avec le texte complet.
- Dans le même style : cases à cocher et ronds, flèche des blocs à déplier, contour des boutons rouges, croix dans le coin de Mes carrières, de l'Éditeur et de Comparer.
- Rapport sur l'adversaire : plus de « undefined » quand aucun style ne bat le sien (Équilibré).

## 26/12/2026 — Textes français plus naturels

- Relecture de src/shared/i18n/locales/fr.js, choix de Gauthier : Glory hunter (aussi en anglais, à la place de Trophy hunter), kickoff, démos, 1st man, bootcamp, Lower round, clause libératoire, faillite, contrat jeune. Un seul mot partout : mercato, effectif, org, direction, « vous ». La liste est en tête de fr.js.
- Gardés : circuit académique, liste des transferts et des prêts, slots.

## 26/12/2026 — Panthéon : seulement les matchs au club

- Panne : un joueur vendu à la mi-saison gardait toute sa saison dans les records du club, et la moitié dans les légendes. Chaque changement de club pose maintenant un repère (`marks`, domain/clubs/seasonClubs.js) : manches, buts, arrêts et note sont comptés par club. Le bilan de saison suit la même règle. Les totaux du club comptent aussi la saison en cours : avant, un joueur resté au club ne dépassait un joueur vendu qu'à la fin de la saison.
- Sauvegardes : la dernière saison et celle en cours sont estimées d'après les manches des deux équipes ; les plus anciennes, sans détail des matchs, sont réparties à parts égales. Test : tests/clubs/clubParts.test.js.

## 26/12/2026 — Pseudos réservés de nouveau rares

- Cause : tout régen à 95 de potentiel et plus prenait un pseudo réservé (Pat, agent_flemme, Kyotaro54…), soit déjà un par région (EU et NA) en moyenne au début de la carrière. Seules les pépites de ranked (1 %) les portent maintenant.
- Anciennes sauvegardes : au chargement, une seule fois, les joueurs aux pseudos réservés quittent la partie et leurs pseudos peuvent de nouveau sortir (src/domain/players/starNames.js). Un joueur libre disparaît ; un joueur sous contrat ou en académie laisse sa place à un joueur ordinaire du même âge. Test : tests/players/starNames.test.js.

## 26/12/2026 — Pages du mercato

- Panne : tant qu'aucun joueur n'était choisi, chaque affichage ramenait à la page du joueur proposé, donc les flèches ne faisaient rien. Le joueur proposé compte maintenant comme choisi. Vérifié dans `npm run test:browser`.

## 26/12/2026 — Barrages

- À égalité de points pour les dernières places d'un Major ou des Worlds, les équipes jouent un barrage en BO7 (docs/design.md, section 12). Test : tests/competition/tiebreak.test.js.

## 26/12/2026 — Kick-Off

- Nouvelle étape après l'Open 1 : EU contre NA pour un slot de plus (docs/design.md, section 12). Le calendrier passe à 12 étapes ; les saisons commencées sont décalées au chargement (`run.calendar`).

## 26/12/2026 — Tous les tableaux au règlement RLCS 2026

- Opens, Majors, LCQ et Worlds : BO5 puis BO7, têtes de série à la place des tirages au sort, Major 2 avec 12 équipes en playoffs, LCQ au format d'un Open, points officiels par split (docs/design.md, section 12).
- 56 équipes amateurs par région au lieu de 48, pour les Opens à 72. Les anciennes gardent leur nom.
- Un tournoi commencé avant se termine dans son ancien format.

## 26/12/2026 — Playoffs d'Open comme en RLCS

- Double élimination à la place de l'élimination directe, donc des top 5-6 (5 points) et des top 7-8 (3 points), avec leurs gains (docs/design.md, section 12).
- Sauvegarde : champ `hybrid` sur chaque nouvel Open ; sans lui, l'Open garde son « Top 5-8 ».

## 26/12/2026 — Entre deux tournois

- Écran B1 à l'ouverture de la saison et après le mercato de mi-saison : ce qui s'est passé, la course aux Worlds, la suite (ui/season/betweenView.js, styles/between.css).
- Choix entre deux tournois et réponse obligatoire aux joueurs (docs/design.md, section 20). Test : tests/career/dilemmas.test.js.

## 26/12/2026 — Nouvelle carrière réparée, fin de saison en plein écran

- Panne : sur ordinateur, les règles sans défilement s'appliquaient aussi à « Nouvelle carrière » et cachaient le bouton de départ. L'écran a maintenant sa propre mise en page (styles/setup.css) et trois départs visibles : diriger un club, prendre une équipe d'Open, créer son équipe. Le parcours `npm run test:browser` vérifie le bouton à 1870 × 925 pour chaque départ.
- Fin de saison : bilan en plein écran, une image à la fois (ui/season/wrappedView.js, chiffres dans domain/history/seasonRecap.js). Trio joueur par joueur avec un cadre doré pour le MVP de l'équipe, bête noire et victime en BO, caisse, vote du conseil, récompenses.
- Carte de saison dessinée dans le navigateur (ui/season/seasonCard.js), à télécharger, et toutes les cartes dans le panthéon. Elle remplace l'ancienne image du bilan.
- Sauvegarde : `career.seasonRivals` pendant la saison, puis `rivals` et `board` dans chaque saison de l'historique. Absents des anciennes saisons, dont le bilan saute ces images.

## 26/12/2026 — Places partagées et CSS en rem

- Les équipes sorties au même tour ont la même place partout : « Top 3-4 », « Top 5-8 » (domain/competition/placeRange.js, docs/design.md section 12). À l'Open, les quatre quarts de finale rapportent maintenant 4 points et 4,2 K$ chacun, au lieu de 5, 5, 3, 3. Les saisons déjà jouées gardent leurs points.
- Plus de px dans les feuilles de style, sauf les textes des dessins SVG, dont l'unité est celle du dessin.
- Bureau : confiance et supporters en pourcentage.
- Test : tests/competition/placeRange.test.js.

## 26/12/2026 — Téléphone

- Le téléphone reprend les écrans de l'ordinateur, empilés : onglets, fenêtres et rangées de cartes à faire glisser (styles/phone.css, `isTabbed()` et `isPhone()` dans ui/components/fit.js). Le mercato passe d'environ 6 000 à 1 600 px de haut, l'avant-match de 4 100 à moins de la moitié. Tablette, petite fenêtre et texte agrandi gardent les longues pages.

## 26/12/2026 — Répondre à ses joueurs et au conseil

- Les joueurs écrivent à la première personne et on leur répond avec ses mots, comme au conseil (docs/design.md, section 20). Le lecteur comprend les phrases qu'on dit à un joueur : « je compte sur toi », « repose-toi », « prends ton temps ».
- Les messages déjà reçus dans une carrière en cours restent en lecture seule. Test : tests/career/inbox.test.js.

## 26/12/2026 — Mercato plus dur

- Avant, les 20 meilleurs joueurs se vendaient au prix demandé pour 234 à 495 K$. Le prix monte maintenant point par point, et un gros club demande 1,5 fois plus pour sa star, ou un remplaçant (docs/design.md, section 3). Jamais plus de 1 000 K$ : Gauthier ne veut personne d'inachetable.
- Mesuré sur 2 carrières de 12 saisons (tools/measureBalance.js) : 7 champions du monde différents, niveau des titulaires inchangé, argent total stable.
- Test : tests/market/starPrice.test.js.

## 26/12/2026 — Messages et panthéon sans défilement

- Messages, version B : qui parle et sa question au centre, champ libre, puis les autres messages et les réseaux à droite. Portrait du coach réduit et aucun grand aplat blanc, à la demande de Gauthier. Un brouillon est gardé quand on ouvre un autre message (ui/club/inboxView.js).
- Panthéon, version 2 : les légendes en fanions. Tant qu'il reste des places, les joueurs qui ont le plus joué pour le club y sont en gris, « pas encore une légende » (ui/club/recordsView.js).
- Tous les onglets tiennent maintenant dans la fenêtre sur ordinateur.

## 26/12/2026 — Écrans d'ordinateur sans défilement (lot 2)

- Choix de Gauthier : bureau 1, bilan 1, qualification 3 (barres), académie 3 (progression), monde 1 pour les joueurs et 2 pour les équipes, match en direct 3 (plein terrain). Styles : styles/fitPages.css. Chaque vue a une version ordinateur (`isPc()`) et garde l'ancienne ailleurs.
- Match en direct : la vue de côté est un second SVG sous le terrain (ui/season/coachBoard.js), une carte par joueur de chaque côté.
- Transferts académiques : une liste à la fois, en onglets.
- Bilan : le trio est celui de la saison terminée, même si un joueur est parti depuis.
- Corrigé : une équipe absente d'une saison passée faussait le classement de sa région (`sortByPoints`, shared/format.js).
- Restent le panthéon et les messages : nouvelles maquettes envoyées.

## 26/12/2026 — Réponses écrites librement et staff de départ

- Presse et réseaux : on écrit sa réponse, le jeu la lit sans service extérieur et en tire les effets (domain/career/replyReader.js et freeReplies.js, docs/design.md section 20). Les réponses à choix des anciennes sauvegardes restent lisibles pour la presse. Test : tests/career/replyReader.test.js.
- Un club établi a déjà son staff à l'arrivée du manager (`OFFICE.startingStaff`, section 16). Seulement pour une nouvelle carrière ou un changement de club.

## 26/12/2026 — Les visages vieillissent

- Vrais joueurs et inventés : barbe entre 24 et 33 ans pour la plupart, premiers cheveux gris entre 34 et 44 ans, rides, front dégarni pour un tiers à 55 ans. Avant, les vrais joueurs gardaient la même barbe toute leur vie.
- Un retraité continue de vieillir, sur sa fiche et son portrait (domain/history/people.js, ageNow). Rien n'est ajouté aux sauvegardes.
- Réglages dans GenerateurdeVisages/src/traits.js, recopié dans lib/faceGenerator.

## 26/12/2026 — Écrans d'ordinateur sans défilement (lot 1)

- Gauthier joue en 1920 × 1080 et ne veut pas faire défiler une page. Ses choix parmi trois maquettes par page : accueil « Les casiers », effectif « Trois cartes », mercato « Le duel », avant-match « Face à face ». Le joueur peut prendre « Le bandeau » ou « L'arène » à la place (page du match ou Réglages, `matchLayout` dans shared/prefs.js).
- Sur ordinateur, ui/components/fit.js pose `html.pc` et styles/fit.css donne à l'écran 96 rem sur 46,25 rem : le texte suit la taille de la fenêtre. Téléphone, petite fenêtre et texte agrandi gardent les pages qui défilent.
- Le reste passe dans des onglets (ui/components/miniTabs.js) ou des fenêtres (`<dialog class="fold">`). Les sous-onglets entrent dans la barre du haut. Une liste longue peut encore défiler dans son cadre, jamais la page.
- Mesuré à 1920 × 940 et 1536 × 740. Restent à refaire : bureau, messages, panthéon, qualification, monde, match en direct (lot 2, maquettes envoyées).
- Corrigé : un portrait sans fond et le même avec fond partageaient la même image en mémoire (ui/components/face.js).

## 25/12/2026 — Match en direct : le tableau du coach

- Gauthier a choisi la maquette A parmi trois, avec la hauteur en plus. Terrain vu du dessus avec les visages, passes fléchées et numérotées, courses en pointillés ; un joueur en l'air monte au-dessus de son ombre, et une vue de côté compare les hauteurs (ui/season/coachBoard.js, styles/liveBoard.css).
- Passes, déplacements et hauteurs sont déduits du compte rendu de la manche par domain/competition/match/matchPlays.js, avec un tirage à part. Buteurs, passeurs, arrêts, tirs et démos du moteur sont respectés. Résultats, sauvegardes et export 3D ne changent pas.
- Les défenseurs vont au duel, coupent les passes et sautent devant la cage (`challenges`, matchPlays.js), environ 40 fois par manche. Mise en scène seulement : ils ne touchent pas le ballon.
- Les actions chaudes passent au ralenti et le reste défile : une manche dure environ 80 s à la vitesse x1, au lieu d'environ 55 s (`PACE`, ui/season/liveMatchView.js).
- Test : tests/competition/matchPlays.test.js.

## 25/12/2026 — Coaching confié au coach et réponses sur les réseaux

- Tactiques, temps morts et changements, entraînements : chacun géré par l'utilisateur ou par le coach (docs/design.md, section 23). Les choix du coach vivent dans le plan de la série (`coach: true`), rejoués avec la même graine. Test : tests/clubs/headCoach.test.js.
- Réseaux sociaux : trois réponses possibles aux publications du dernier événement (section 20).

## 25/12/2026 — Maillot aux couleurs du club

- Chaque portrait porte le maillot de son club actuel et en change dès le transfert (ui/components/teamKit.js). Avant, 107 clubs sur 112 avaient un maillot gris, faute de couleur.
- Couleurs relevées sur les vrais logos, sinon celles du logo généré. Joueur libre : maillot neutre. Retraité : dernier club. Rien n'est ajouté aux sauvegardes.
- Test : tests/clubs/teamKit.test.js.

## 25/12/2026 — Refonte graphique « Le vestiaire »

- Gauthier a choisi la maquette A parmi trois : les personnages dessinés portent l'interface. Mêmes couleurs, sans 3D. Titres en Bricolage Grotesque, coins arrondis, plus de capitales.
- Barre du haut sur une ligne (club, onglets, caisse, recherche, menu, bouton principal). « Recommencer la carrière » passe dans le menu. Avec une décision en attente, le bouton principal mène au mercato au lieu d'être éteint.
- Accueil : coach et choses à faire, trio devant ses casiers, saison étape par étape, place dans la région (src/ui/club/lockerRoom.js). Effectif : une carte par joueur avec stats, forme, entraînement et réglages. Mercato : cartes des cibles et face-à-face avec le titulaire remplacé.
- Styles : styles/vestiaire.css et tokens.css.

## 25/12/2026 — Fusion avec les commits du 08/12 restés sur GitHub

- Trois commits du 08/12 n'étaient pas dans ce dossier : négociation des joueurs de ranked (objectif promis), prime par titre dans les contrats, objectifs d'Open uniquement. Ils sont réunis avec le travail des 14 et 25/12.
- Les primes de performance de l'onglet Roster sont retirées, comme décidé le 08/12. La prime par titre marche aussi avec la clause de départ et les pré-contrats.

## 25/12/2026 — Logos détaillés

- LogoGenerator dessine cinq styles de plus (mascotte, mascotte et nom, écusson, graffiti, métal) avec 24 mascottes. Un nom de bête ou de guerrier montre toujours sa mascotte. Copie à jour dans src/lib/logoGenerator.
- À 40 px et moins, l'image montre seulement la tête, le symbole ou le sigle (option `responsive`), sans changement dans les écrans.
- Quatre logos choisis par Gauthier : `LOGO_CHOICES` dans src/ui/components/logo.js. Rien n'est écrit dans les sauvegardes.

## 25/12/2026 — Légendes du club désignées par le jeu

- Demande de Gauthier : Rexlo (1 730 manches et un titre mondial) et Rekjami (meilleure note de saison) doivent être des légendes, pas seulement les doubles champions du monde. Nouvelle règle d'ensemble dans domain/history/clubLegends.js (docs/design.md, section 8), valable pour les carrières en cours.
- Panthéon, carte animée de fin de saison, adieux et succès « Légende du club » suivent cette règle. Rien de nouveau dans la sauvegarde ; les maillots déjà retirés restent.
- Test : tests/history/clubLegends.test.js.

## 25/12/2026 — Nouveaux logos générés

- src/lib/logoGenerator est recopié depuis LogoGenerator/src (version du 22/12, en aplats) : le jeu gardait la première version, avec ses écussons brillants. Pour une mise à jour, recopier tout le dossier.
- Les 42 équipes sans vrai logo changent de dessin, aussi dans les carrières en cours : le logo vient de la graine de l'équipe, rien n'est écrit dans la sauvegarde. Vrais logos, logos choisis dans l'éditeur et règle du retrait d'org inchangés.

## 25/12/2026 — Portraits dessinés

- Joueurs, régens et coachs ont un portrait dessiné par lib/faceGenerator (copie de src/ du projet GenerateurdeVisages), affiché par ui/components/face.js : fiche, rosters, académie, contrats, retraites, comparateur, recherche.
- Rien n'est ajouté aux sauvegardes : le visage vient de l'identifiant, du pseudo, du pays et de l'âge.
- Les 118 joueurs photographiés dans RL-TCG sont dessinés d'après leur photo, 95 sont reliés au jeu web ; les autres ont un visage inventé. Réglage unique pour tout inventer : lib/faceGenerator/settings.js.

## 25/12/2026 — Découpage de career.js et academy.js

- career.js (960 lignes) réparti en 7 fichiers dans src/app, academy.js (850 lignes) en 4 dans src/domain/academy. Aucune ligne de code changée, seulement les imports et exports ; les deux anciens fichiers restent des façades.

## 25/12/2026 23:50 — Hors connexion, GitHub et contrôles automatiques

- Jeu installable et jouable hors connexion, tests à chaque envoi sur GitHub, parcours dans un navigateur sans fenêtre (`npm run test:browser`), contrôle des exports inutilisés et de la cohérence des équipes, CSP, format des matchs décrit (docs/design.md, section 22 ; docs/match-format.md).
- Constantes jamais utilisées retirées (REGION_BUDGET, SPONSOR_RATE, PLACE_MEDALS, GROWTH_END_AGE, haveMet).
- Équilibrage relu sur une carrière de 12 saisons : 7 champions différents, argent stable, deux premiers clubs à 58 % des Worlds.
- Pas testé : la vraie connexion Supabase, l'installation sur un téléphone, le premier passage des tests sur GitHub.

## 25/12/2026 23:00 — Ambiance, accueil et tournois hors circuit

- Messages, presse, réseaux inventés, commentaires, cérémonies, bilan en image, accueil « à faire maintenant », guide de première saison, recherche et raccourcis, tournois hors circuit (docs/design.md, sections 20 et 21).
- Sauvegarde : `career.inbox`, `feed`, `press`, `offCircuit`, `titlesSeen`. Absents des anciennes sauvegardes.
- `TEST_WORKERS=2 npm test` lance les tests en prenant moins de place sur le PC.
- Tests : tests/career/inbox.test.js, tests/competition/offCircuit.test.js.

## 25/12/2026 22:10 — Carrières, défis, éditeur, réglages et sons

- Plusieurs carrières, copies automatiques, fichiers de sauvegarde, difficulté, défis, succès, panthéon, éditeur, base inventée, réglages, sons, mot de passe oublié et suppression de compte (docs/design.md, section 19).
- « Recommencer » range la carrière au lieu de l'effacer.
- Sauvegarde : champ `saveFormat` (1). Les anciennes sauvegardes, sans numéro, se lisent comme avant.
- À faire par Gauthier : lancer docs/supabase.sql dans Supabase. Sans lui, les carrières rangées restent dans le navigateur et la suppression de compte affiche une erreur.
- Tests : tests/infra/saveSlots.test.js, tests/career/challenges.test.js.

## 25/12/2026 21:20 — Mercato avancé

- Potentiel en fourchette pour les joueurs peu connus, recruteur, essais, joueurs suivis, comparateur, courbe d'évolution, échanges, paiement en deux fois, primes, pourcentage à la revente, clause de départ, agents, rumeurs, dernier jour, projection du budget (docs/design.md, section 18).
- Changement visible dans une carrière en cours : le potentiel exact des joueurs peu connus n'est plus affiché.
- Sauvegarde : `career.scouting`, `watchlist`, `dues`, `market.deadline`, `market.rumours`, et `track`, `sellOn`, `contract.clause` sur les joueurs.
- Test : tests/market/dealTerms.test.js.

## 25/12/2026 20:30 — Bureau du club, changement de club et navigation

- Conseil de direction avec licenciement possible, supporters, sponsors au choix, installations, staff, stages, comptes en graphique, offres d'autres clubs au manager (docs/design.md, section 16).
- Dix onglets regroupés en cinq menus, fixés en bas sur mobile (section 17).
- Sauvegarde : `career.office`, `career.jobs`, `career.jobOffers`, `career.fired`, `history[].userTeamId`. Une ancienne sauvegarde démarre avec un bureau neuf.
- Test : tests/clubs/clubOffice.test.js.

## 25/12/2026 19:40 — Vie de l'équipe

- Entraînement par joueur, fatigue et burn-out, entente du trio, capitaine, discussions, promesses suivies, forme du moment, langues sur la fiche joueur (docs/design.md, section 15).
- Sauvegarde : `career.teamLife`, et `fatigue`, `training`, `recent` sur les joueurs. Absents des anciennes sauvegardes, qui démarrent à l'état neutre.
- Test : tests/clubs/teamLife.test.js.

## 25/12/2026 19:00 — Choix pendant les matchs

- Style de jeu, consignes, rapport sur l'adversaire, temps mort utile, changement de joueur, élan, tout tenter, statistiques d'après-match (docs/design.md, section 14).
- L'événement est rejoué à graine fixe après chaque choix : ce qui a été vu ne change pas. Une saison commencée avant cette version continue normalement ; les choix arrivent à l'événement suivant.
- tools/exportMatch.js n'est pas touché : le format des matchs 3D ne change pas.
- Pas fait : bouton pour voir le match en 3D, puisque les deux jeux restent séparés.
- Test : tests/competition/tactics.test.js.

## 25/12/2026 — Pseudos au style Pro

- lib/pseudoGenerator est à jour avec le projet GenerateurdePseudo. Les nouveaux joueurs reçoivent un pseudo au style Pro (3 à 8 caractères), avec des prénoms de leur pays et des mots courts de leur région (domain/players/pseudos.js, regens.js).
- MENA utilise les mots courts d'Europe : le générateur n'a pas de région MENA. Les prénoms restent arabes.
- Les joueurs déjà créés gardent leur pseudo, dans les sauvegardes aussi.

## 25/12/2026 18:10 — Pré-contrats

- Règle de docs/design.md, section 3, enfin dans le jeu (domain/market/preContracts.js, ui/market/preContractView.js) : après le Major 2, les joueurs en dernière saison d'une équipe éliminée de la course aux Worlds signent ailleurs sans indemnité et partent après les Worlds. L'utilisateur peut aussi prolonger ses joueurs en avance.
- Les orgs IA éliminées signent aussi, y compris les joueurs de l'utilisateur, à la fin du LCQ puis des Worlds.
- Sauvegarde : champs `preContract` (joueur) et `preContracts` (carrière), absents des anciennes sauvegardes, qui restent lisibles.
- Test : tests/market/preContracts.test.js.

## 25/12/2026 17:30 — Fiabilité, équilibrage et animation de légende

- Sauvegarde : une panne au démarrage affiche « Chargement impossible » au lieu de « Nouvelle carrière » et ne peut plus écraser une carrière. Un envoi raté est retenté, affiché « Non sauvegardé », et une copie reste dans le navigateur (infra/persistence/localCopy.js, infra/supabase/careerSync.js). Deux onglets ou appareils ne s'écrasent plus sans demander. Les vieilles saisons sont compressées (historyPack.js).
- Mercato : libérer, prêter ou vendre un joueur annule ses offres et son renouvellement en attente ; le budget de l'acheteur est revérifié ; le salaire restant est remboursé au plus au prix du marché ; la pop-up de fin de mercato est branchée.
- Offres internationales de base : toute org du monde peut acheter un joueur de l'utilisateur.
- Équilibrage : usure des champions, réserves dépensées, ordre du mercato IA tiré au sort (docs/design.md, section 4). Sur 4 carrières de 25 saisons (tools/measureBalance.js), l'argent total reste entre 21 et 34 M$. Gentle Mates et Team Falcons gagnent encore 59 % des Worlds, contre 76 % avant.
- Décès et maladies longues retirés ; une maladie est une blessure. Salary cap retiré de docs/design.md.
- Animation de légende au 2e et au 3e titre mondial (ui/players/legendModal.js).
- Vérification des types réparée, hasard des tests fixé (tests/seed.js), contrôle automatique des traductions. tools/exportMatch.js entre dans Git, format inchangé.
- Connexion Supabase isolée dans infra/supabase/client.js, pour essayer le jeu en local avec un faux compte.
- Reste à faire : essai avec le vrai compte Supabase de Gauthier.

## 14/12/2026 18:40 — Démos alignées sur les vrais matchs

- Le moteur tirait 1 à 6 démos par manche (3,5 en moyenne), réparties presque uniformément. Il les tire maintenant par équipe selon le niveau, d'après les replays : pros 4,6 par équipe (9,2 par manche), académie 3,8 (7,6), amateurs des qualifs 3,4 (6,8). Loi gamma-Poisson (écart type ~4 par manche en pro), prolongation au prorata (src/domain/competition/match/matchEngine.js, DEMOS_PER_TEAM).
- Répartition par joueur : profil offensif et rapide plutôt que défensif, multiplié par un style personnel stable tiré de l'id du joueur. Sur 6000 manches pro : de 0,2 à 2,95 démos par manche selon le joueur, 1,57 en moyenne.
- Niveau : simulateGame prend level (défaut « pro »), une équipe peut avoir le sien. La saison (gameRecorder) met « amateur » aux équipes fantômes des qualifs ouvertes (joueurs sans fiche), « pro » aux autres.
- Effets de bord : les démos ne sont pas dans les stats de saison ni dans les Leaders ; elles comptent 15 points de score de manche chacune (+~15 points par joueur et par manche en pro). La note reste relative aux 6 joueurs de la manche, son échelle ne bouge pas. Rien de nouveau dans les sauvegardes.
- tools/exportMatch.js (non suivi) ne passe pas encore le niveau : une manche exportée avec --academie a les démos des pros. Il suffit d'ajouter level à son appel de simulateGame.
- Test : tests/competition/demos.test.js (moyennes par niveau sur 6000 manches, variance, répartition).

## 08/12/2026 16:10 — Ranked : objectifs d'Open uniquement

- Fichiers créés / modifiés : src/domain/rules/economy.js (AMATEUR_TALKS), src/domain/clubs/amateurTalks.js, tests/clubs/{amateurTalks.test.js,amateurPromiseSeason.test.js}, backup/2026-12-08-objectifs-open/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (« ce que je t'ai dit a bien plus de sens avec des objectifs liés aux opens »). Major et Worlds retirés de l'échelle des objectifs d'un joueur de ranked : phase de groupes d'un Open, playoffs, demi-finales, finale, victoire (crans à −3, 0, +3, +6 face au niveau de la région). Une promesse Major ou Worlds d'une ancienne sauvegarde reste vérifiée comme avant. « Discuter » n'existait déjà qu'avec les joueurs de ranked.
- Reste à faire : rien.

## 08/12/2026 15:40 — Ranked : banc, objectifs d'Open réalistes, prime par titre dans les contrats

- Fichiers créés / modifiés : src/domain/market/contractBonus.js (nouveau), src/domain/clubs/amateurTalks.js, src/domain/rules/economy.js (AMATEUR_TALKS, CONTRACT_BONUS), src/domain/market/{userBids.js,renewals.js,transfers.js}, src/app/career.js, src/main.js, src/ui/market/{contractModal.js,talksFailedModal.js}, src/ui/club/clubProjectsView.js, styles/renewal.css, src/shared/i18n/locales/fr.js, tests/market/contractBonus.test.js (nouveau), tests/clubs/{amateurTalks.test.js,amateurPromiseSeason.test.js}, backup/2026-12-08-primes-contrat/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (« proposer le bench, objectifs réalistes : une équipe à 70 de général cherche les playoffs d'Open, moins la phase de groupes, puis les demis, la finale, la victoire ; des primes dans les contrats qui font bouger le curseur de signature, et enlever celles de l'onglet Roster »). Objectifs d'un joueur de ranked : phase de groupes d'un Open (16 équipes après les qualifs), playoffs (top 8), demi-finales, finale, victoire, Major, Worlds. Exigence selon la note de l'équipe à son arrivée face au niveau de la région (crans à −3, 0, +3, +6, +9, +12 : en EU, 72, une équipe à 70 vise les playoffs, plus faible la phase de groupes), +1 cran s'il a 5 d'OVR de plus que l'équipe ou chasse les trophées, −1 s'il est fidèle, revient dans son ancienne équipe ou accepte le banc. Banc : case « Remplaçant » dans la pop-up, refusé s'il serait titulaire. Prime par titre ($K) dans toutes les pop-ups de contrat (recrue, prolongation, joueur de ranked ; pas la promotion d'un jeune) : inscrite au contrat, versée automatiquement à chaque titre de l'équipe aux titulaires et au remplaçant qui en ont une (Open ×1, Major ×2, Worlds ×4), prise sur la caisse. Effet sur la signature : pour un salaire, chaque $K de prime compte pour 0,5 $K, jusqu'à 30 % de sa demande ; pour un joueur de ranked, chaque quart de petit salaire de la région par titre (10K en EU) baisse son exigence d'un cran, 2 au plus. Primes de performance (exploits) retirées de l'onglet Roster et plus proposées ; le moral et la fidélité déjà versés dans une ancienne sauvegarde expirent normalement.
- Reste à faire : rien.

## 08/12/2026 14:45 — Négociation des joueurs de ranked en My Team

- Fichiers créés / modifiés : src/domain/clubs/amateurTalks.js (nouveau), src/domain/rules/economy.js (AMATEUR_TALKS), src/domain/market/{userBids.js,transfers.js,deals.js}, src/domain/clubs/myTeam.js (turnPro), src/app/career.js, src/ui/market/{contractModal.js,marketView.js,talksFailedModal.js,clubEventText.js}, src/ui/club/clubEventModal.js, styles/renewal.css, src/shared/i18n/locales/fr.js, tests/clubs/{amateurTalks.test.js,amateurPromiseSeason.test.js} (nouveaux), tests/clubs/myTeam.test.js, backup/2026-12-08-negociation-amateur/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (les joueurs sans org rejoignaient My Team sans aucune négociation). Un joueur de ranked ne rejoint plus l'équipe amateur tout de suite : « Discuter » ouvre la pop-up de contrat en mode « Joueur de ranked », sans salaire. Il exige un objectif de saison (ne pas finir dernier, Top 8 d'un Open, Major, top 4 de la région, Worlds) selon son OVR face au niveau de la région (crans à −8, −4, 0, +5), +1 cran s'il chasse les trophées, −1 s'il est fidèle, s'il revient dans son ancienne équipe ou s'il ne serait pas titulaire. L'utilisateur choisit l'objectif qu'il promet (et le poste). Promesse à sa hauteur ou au-dessus : il signe. En dessous, chance cachée (1 cran : 35 %, 2 crans : 8 %, plus : 0) ; sinon il redit son exigence à 1 cran (bouton « Promettre ce qu'il demande »), il met fin aux discussions de la fenêtre à 2 crans ou plus (pop-up « Pas d'accord » avec les deux objectifs). La promesse vaut pour la saison en cours (la suivante si on le recrute pendant les Worlds). En fin de saison (applySeason) : atteinte, la condition tombe ; ratée, il quitte le roster, redevient libre (plus lié au roster) et une nouvelle « Promesse non tenue » s'affiche à l'intersaison. Au passage pro, le vrai contrat remplace la promesse. Les coachs libres et les recrues proposées quand il manque des joueurs viennent toujours sans négociation. Choix faits sans réponse de Gauthier (à confirmer) : objectif valable une saison, joueur qui part en fin de saison si raté.
- Reste à faire : rien, sauf retour de Gauthier sur les deux choix ci-dessus.

## 04/12/2026 18:05 — Vrais noms pour les équipes amateurs des qualifs

- Les équipes amateurs des qualifs prennent les vrais noms d'équipes tier 2/3 de la liste de Gauthier, par région (src/domain/competition/season/amateurNames.js, REAL_AMATEUR_NAMES).
- Exclus car déjà dans le jeu : Sprout, Unicorns of Love, Wildcard, et Outlaws en OCE (déjà pris en SSA).
- Il manque des vrais noms pour remplir les 48 équipes : 9 en EU, 14 en NA, 11 en SAM, 23 en SSA, 4 en APAC, 23 en OCE et 18 en MENA. Le reste est complété par des noms inventés dans le même style (FILL_AMATEUR_NAMES).
- Test : tests/clubs/amateurClub.test.js vérifie que tous les vrais noms sont utilisés, qu'il n'y a aucun doublon et aucun nom d'équipe ou d'org du jeu.

## 04/12/2026 17:55 — Toutes les équipes jouables

- Les 112 équipes de teams.json (pros et rosters sans org) étaient déjà jouables. Les 48 équipes amateurs des qualifs ouvertes de chaque région (336 en tout) ne l'étaient pas : elles n'existaient que comme nom et note.
- Elles sont maintenant dans le menu « Autres équipes » de leur région, sous « Équipes des qualifs ouvertes » (note estimée avec ~).
- En la prenant, elle devient une vraie équipe sans org (id amc-…, src/domain/clubs/amateurClub.js) : 3 vrais joueurs, mêmes pseudos que dans les qualifs, au niveau de sa catégorie, sans coach ni budget. Ensuite, même parcours qu'un roster sans org : l'utilisateur la professionnalise ou passe en My Team.
- Elle joue les qualifs à la place de son fantôme (toujours 64 équipes) et est gardée dans career.adoptedAmateur pour être recréée au chargement.
- Test : tests/clubs/amateurClub.test.js.

## 04/12/2026 17:45 — Don basé sur la valeur du joueur

- Le montant moyen d'un don à un roster sans org suit la valeur marchande du joueur (transferFee, selon OVR et potentiel), plus son salaire : un joueur de roster sans org n'en a pas. AMATEUR_DONATION.meanValueShare = 1.

## 04/12/2026 21:30 — Don à un roster sans org

- Quand une org IA recrute un joueur d'un roster sans org (non pro), elle peut verser un don au roster : roulette, souvent 0. Chance selon l'OVR du joueur (5 % à 50 %, AMATEUR_DONATION dans rules/economy.js), montant tiré sans plafond fixe (loi exponentielle, moyenne = moitié du salaire), seulement limité par la trésorerie de l'acheteur (src/domain/economy/donation.js).
- S'applique aussi aux départs de l'équipe amateur de l'utilisateur (amateurDepartures) : le don arrive dans son budget.
- Côté utilisateur, il peut déjà offrir l'indemnité de son choix pour un joueur d'un roster sans org : elle va au roster.
- Test : tests/economy/donation.test.js.

## 04/12/2026 20:50 — Coach facultatif, pas de contrat avant le passage pro
- Fichiers créés / modifiés : src/domain/market/{marketShared.js,renewals.js,userBids.js}, src/domain/clubs/myTeam.js (amateurContract), src/app/career.js, src/shared/i18n/locales/fr.js, tests/clubs/myTeam.test.js, tests/simulation.test.js, backup/2026-12-04-amateur-contrats/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (« pas obligatoire d'avoir un coach pour continuer la saison et impossible de faire signer des contrats à des joueurs tant que l'équipe est pas pro, pareil pour les coachs »). L'équipe de l'utilisateur continue la saison avec 3 joueurs : plus de recrue imposée quand il n'a ni coach ni remplaçant. Équipe pas encore pro (My Team en ranked, org retirée) : aucun contrat. Un joueur de ranked ou un coach libre la rejoint tout de suite, sans salaire ni durée (contrat « amateur »), sans négociation ; un coach sous contrat ailleurs ne peut pas venir ; rien à renouveler à l'intersaison. Les 3 joueurs de départ de My Team et les titulaires d'une équipe redevenue amateur n'ont plus de contrat non plus. Au passage pro, chacun signe un vrai contrat (au moins une saison, salaire au barème).
- Reste à faire : rien.

## 04/12/2026 20:30 — 5 rosters passés en org après vérification
- Fichiers créés / modifiés : data/teams.json, src/domain/players/nationalities.js (ORG_NATIONALITY), tests/clubs/generatedLogo.test.js, tests/simulation.test.js, backup/2026-12-04-logos/ (sauvegarde avant modif)
- Décisions prises : recherches web hors Liquipedia (bloqué en 403) sur les 19 rosters dont Gauthier a donné le logo. Vraies orgs passées en org : Take Flyte (OCE, site takeflytegg.com), BGNS (OCE, BGNS Esports, aussi en CS2), God Speed (APAC, Malaisie, plusieurs jeux), GracesBlaze (APAC, Japon, club avec section Rocket League), Synthesis (SSA, org sud-africaine de ThendoPlays). Restent sans org (rosters, ou rien trouvé) : WASSUP, Nihil, Dynasty (homonyme d'une org néerlandaise), Totem (homonyme de Reply Totem, italienne), The Beasts From Beyond, 3CATS, Jungle Juicers (« FA team »), INARIZAKI, The Punishers, Marine Region, La Masia, Midwest Mafia, Unity, Radosin Corp (Kaydop Corp, non officielle). Test du logo généré : une org fictive sert de témoin (toutes les nouvelles orgs ont un logo). Test de simulation : le décès du dirigeant de l'utilisateur (équipe redevenue amateur) peut retirer des joueurs.
- Reste à faire : rien.

## 04/12/2026 20:10 — Logos de 19 rosters sans org
- Fichiers créés / modifiés : src/ui/components/logoManifest.js, assets/logos/ (copies renommées <id>.png, dossier non versionné), backup/2026-12-04-logos/logoManifest.2.js (sauvegarde avant modif)
- Décisions prises : logos téléchargés par Gauthier pour 3cats, bgns, the-beasts-from-beyond, dynasty, god-speed, gracesblaze, inarizaki, jungle-juicers, la-masia, marine-region, midwest-mafia, nihil, radosin-corp (Kaydop Corp, org non officielle soutenue par Kaydop, d'après Gauthier), synthesis, take-flyte, the-punishers, totem, unity, wassup. Les équipes restent sans org dans le jeu : Liquipedia refuse les accès automatiques, impossible de vérifier lesquelles sont de vraies orgs.
- Reste à faire : passer en org celles que Gauthier confirme.

## 04/12/2026 19:30 — Logos de 9 orgs ajoutés
- Fichiers créés / modifiés : src/ui/components/logoManifest.js, assets/logos/ (copies renommées <id>.png, dossier non versionné), backup/2026-12-04-logos/ (sauvegarde avant modif)
- Décisions prises : logos téléchargés par Gauthier, renommés à l'id de l'équipe : passion-fc, ldlc-ol, sprout, eintracht-frankfurt, unicorns-of-love, astralis, 100-thieves, pain, team-one (LDLC OL et Team One sont des JPEG gardés sous le nom .png, le navigateur les affiche ; fond blanc). TheFirst et Heartless Esports : les deux fichiers téléchargés sont l'image « ? » de Liquipedia (pas de logo), non ajoutés.
- Reste à faire : vrais logos de TheFirst et Heartless Esports si on les trouve.

## 04/12/2026 19:15 — Pépites de ranked disputées par les amateurs et les académies, pseudos réservés
- Fichiers créés / modifiés : src/domain/academy/pepiteContest.js (nouveau), src/domain/players/{regens.js,pseudos.js}, src/domain/rules/playerRules.js (PEPITE_CONTEST, STAR_PSEUDOS), src/domain/academy/{academyShared.js,aiAcademies.js}, src/domain/market/{offseason.js,aiMarket.js,marketShared.js,userBids.js}, src/app/career.js, src/ui/market/transferBoard.js, src/shared/i18n/locales/fr.js, tests/academy/pepiteContest.test.js (nouveau), tests/players/pseudos.test.js, backup/2026-12-04-pepites/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (« les amateurs et les académies se battent pour les pépites de ranked, même base de joueurs »). Une pépite de ranked libre (isContestedPepite) n'est plus prise directement par une org IA (rosters à compléter, mercato des petites équipes, recrues proposées et recherche d'une équipe pro de l'utilisateur). Pendant la fenêtre, l'utilisateur peut la signer dans son équipe amateur (My Team en ranked, org retirée) ou dans son académie (elle y entre malgré son OVR, enchère contre l'académie IA rivale ; à 75+ elle doit ensuite être promue, prêtée ou vendue). En fin de fenêtre, chaque pépite encore libre est tirée au sort entre les académies IA de sa région qui ont de la place (poids 3) et les équipes amateurs IA de sa région où elle serait titulaire (poids 1, sans salaire). Les académies IA ne la signent plus d'elles-mêmes à l'intersaison. Pseudos réservés (SamDaSeal, EJ, MistakenJoe, AesAqua pour NA, nationalité US ; Kyotaro54, agent_flemme, Samousam pour EU, nationalité FR ; Pat pour EU, nationalité DE) : jamais tirés par le générateur, donnés une seule fois aux pépites de ranked et aux régens d'au moins 95 de potentiel de leur région, qui prennent leur nationalité.
- Reste à faire : rien.

## 04/12/2026 18:45 — Passage pro à 3 saisons de petits salaires, équipe amateur et réputation du manager
- Fichiers créés / modifiés : src/domain/clubs/reputation.js (nouveau), src/domain/clubs/myTeam.js (lowSalaryPayroll, goAmateur, leaveAmateur, stayChance, amateurDepartures), src/domain/rules/economy.js (MY_TEAM_PRO.salarySeasons, AMATEUR_TEAM, REPUTATION), src/app/career.js, src/infra/persistence/careerStore.js, src/ui/club/clubProjectsView.js, src/ui/market/{transferBoard.js,clubEventText.js}, src/shared/i18n/locales/fr.js, tests/clubs/myTeam.test.js, backup/2026-12-04-amateur-reputation/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier. Passage pro : il faut en caisse 3 saisons du plus bas salaire du barème pour chaque joueur du roster (au moins 3) : 360K en EU/NA, 144K en région mineure, en plus des 3 Top 8 d'Open. Quand l'org de l'utilisateur se retire (décès du dirigeant), son équipe redevient amateur (career.myTeam, cause « ceoDeath ») : les 3 titulaires restent sans salaire ; le remplaçant et la réserve deviennent libres mais liés au roster (tiedTo), recrutables sans salaire. Elle garde tous ses cash prizes, ne recrute que des joueurs de ranked ou ses anciens joueurs, et redevient pro par le même chemin (3 Top 8 d'Open, caisse) ou par le retour de l'org (Major ou Worlds gagné). À chaque fenêtre, un titulaire qu'une org IA de la région veut (au plus 3 points sous le niveau de la région, meilleur de 2 points que son plus faible titulaire) part pour un salaire, sauf s'il est retenu : chance de rester 35 % + 60 % × réputation / 100, moins l'attrait d'un joueur au-dessus du niveau de la région (bornée entre 10 et 95 %). Réputation du manager (0 à 100) : palmarès de son équipe (Worlds 25, Major 10, Open 3, Top 4 de Major ou Worlds 2 ; 60 au plus) et joueurs passés sous ses ordres selon leur meilleur OVR (88+ : 6, 84+ : 3, 80+ : 1 ; 40 au plus), affichée dans le bloc « Passer pro ». Les départs ne touchent pas une équipe My Team en ranked (ses joueurs sont venus pour ce projet). Académies : inchangé, une équipe sans org ne peut pas en fonder (My Team après le passage pro) et l'académie ferme au retrait de l'org.
- Reste à faire : rien.

## 04/12/2026 18:10 — Tests instables (seasonClubs, simulation)
- Fichiers créés / modifiés : src/domain/economy/clubEvents.js (pauseStructure libère la réserve), tests/clubs/seasonClubs.test.js, tests/simulation.test.js (message d'échec détaillé), backup/2026-12-04-tests-instables/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (« vérifie les tests instables »). seasonClubs : le test d'idempotence donnait un club à un agent libre resté sans club, ce qui échouait selon le tirage ; il vérifie maintenant que rien de déjà reconstruit ne change. Simulation (« réserve IA bornée ») : vrai bug du jeu. Une org IA qui gardait un joueur en réserve puis se mettait en pause (banqueroute, retrait d'un an, décès du dirigeant) restait à 5 joueurs sans org, donc sans pouvoir payer sa réserve. En passant sans org, l'équipe IA libère désormais ses joueurs en trop (le plus faible hors titulaires, comme au mercato) ; l'équipe de l'utilisateur garde tout son effectif.
- Reste à faire : rien.

## 04/12/2026 17:40 — My Team : passage pro
- Fichiers créés / modifiés : src/domain/clubs/myTeam.js (openPlayoffsOf, proPayroll, proProgress, turnPro), src/domain/rules/economy.js (MY_TEAM_PRO), src/app/career.js (cash prizes gardés par l'équipe en ranked, turnProAction), src/ui/club/clubProjectsView.js (bloc « Passer pro » dans l'onglet Roster), src/main.js, styles/styles.css, src/shared/i18n/locales/fr.js, tests/clubs/myTeam.test.js, backup/2026-12-04-passage-pro/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (« passer pro après plusieurs qualifs aux playoffs d'Open et un minimum d'argent pour payer des salaires »). Tant qu'elle est en ranked, l'équipe garde tous ses cash prizes (les joueurs jouent sans salaire). Passage pro possible après 3 Top 8 d'Open depuis la création de l'équipe, avec en caisse un quart d'une saison de salaires pro du roster au barème (environ 30K en EU, 12K en région mineure). Bouton « Passer pro » avec les deux compteurs dans l'onglet Roster. En passant pro : org (CEO et GM), salaires au barème, une saison de revenus de sponsors ajoutée à la caisse, mercato ouvert à tous les joueurs.
- Reste à faire : rien.

## 04/12/2026 17:15 — Mode My Team et joueurs de ranked (pépites à 1 %)
- Fichiers créés / modifiés : src/domain/clubs/myTeam.js (nouveau), src/domain/players/regens.js (createRankedPlayer, createRankedPool), src/domain/rules/playerRules.js (RANKED_POOL), src/domain/market/{offseason.js,userBids.js,marketShared.js}, src/infra/persistence/careerStore.js, src/ui/club/managerSetup.js, src/main.js, styles/styles.css, src/shared/i18n/locales/fr.js, tests/clubs/myTeam.test.js (nouveau), backup/2026-12-04-my-team/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier. Joueurs de ranked : joueurs libres jamais passés pro, 9 par région au début de la carrière puis 6 nouveaux par région chaque intersaison (16-20 ans, 4 à 12 points sous le niveau de la région, potentiel +0 à 10). Chacun a 1 % de chance d'être une pépite : 13 à 16 ans, OVR 76 à 82 (le « crack à 80 » demandé avant), potentiel 92 à 99, étiquette « Pépite ». Tout le monde peut les recruter (IA comprises). Écran de nouvelle carrière : choix Carrière classique / My Team. My Team : l'utilisateur choisit un roster, un nom d'équipe et 3 joueurs de ranked de la région ; les anciens joueurs et le coach deviennent libres (les IA les recrutent à la pré-saison) ; l'équipe part sans org, sans argent et sans coach, joueurs sans salaire (ils jouent pour les cash prizes). Tant que l'équipe n'est pas pro, la recherche du mercato, les recrues proposées et les offres sont limitées aux joueurs de ranked (un ancien pro libre est refusé). Sauvegardé dans career.myTeam (statut ranked ou pro).
- Reste à faire : passage pro (demande suivante).

## 04/12/2026 16:45 — Choix d'équipe : top 4 de chaque région, les autres dans un menu déroulant
- Fichiers créés / modifiés : src/ui/club/teamPicker.js, styles/styles.css, src/shared/i18n/locales/fr.js, backup/2026-12-04-choix-equipe/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier. Les flèches (et le clavier, le swipe) ne font défiler que les 4 meilleures équipes de chaque région (TOP_PER_REGION). Sous la carte, un menu déroulant « Autres équipes {région} » liste les autres équipes de la région affichée, avec leur rang et leur note. Les onglets de région restent.
- Reste à faire : rien.

## 04/12/2026 16:30 — Opens au format réel RLCS 2026 : 2 groupes suisses de 16, 2 groupes GSL de 8
- Fichiers créés / modifiés : src/domain/competition/tournament/groups.js (GslGroup avec préfixe d'ids, ordre des places ; Gsl4Group retiré), src/domain/competition/tournament/formats/{open.js,qualifier.js}, src/domain/competition/season/tournaments.js, src/ui/season/{tournamentView.js,bracketModal.js}, src/shared/i18n/locales/fr.js, tests/competition/{tournament.test.js,qualifier.test.js}, backup/2026-12-04-open-format-reel/ (sauvegarde avant modif)
- Décisions prises : Gauthier a demandé de regarder les groupes d'Open. D'après le règlement RLCS 2026 (BLAST, Dignitas) : double élimination jusqu'au top 32, phase suisse en 2 groupes de 16, puis 2 groupes GSL de 8 pour le top 16, puis le top 8. Les qualifs gardent la double élimination à 64 puis passent à 2 groupes suisses de 16 (8 qualifiés chacun). L'Open se joue en 2 groupes GSL de 8 (BO3, finale upper en BO5), les 4 premiers de chaque groupe en Top 8 : un des 2 premiers d'un groupe contre un 3e ou 4e de l'autre. Sortis au Lower tour 2 : 9e-12e ; au Lower tour 1 : 13e-16e. Les 4 groupes de 4 du commit d'avant restent lisibles dans les anciennes saisons.
- Reste à faire : rien.

## 04/12/2026 16:00 — Qualifs ouvertes des Opens : 64 équipes par région
- Fichiers créés / modifiés : src/domain/competition/season/amateurs.js (nouveau), src/domain/competition/tournament/formats/qualifier.js (nouveau), src/domain/competition/tournament/{swiss.js,core.js,engine.js}, src/domain/competition/season/{config.js,tournaments.js,seasonRunner.js}, src/domain/competition/match/{stats.js,gameRecorder.js}, src/app/{state.js,liveSeason.js}, src/ui/season/qualifierView.js (nouveau), src/ui/season/{bracketModal.js,tournamentView.js,liveMatchView.js}, src/ui/components/{flag.js,teamLink.js}, styles/teams.css, src/shared/i18n/locales/fr.js, tests/competition/qualifier.test.js (nouveau), backup/2026-12-04-qualifs-ouvertes/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (« 64 équipes par région mais 32 faibles »). Chaque Open commence par des qualifs ouvertes : les 16 pros et 48 équipes amateurs de la région (16 moyennes, 1 à 7 points sous la plus faible pro ; 32 faibles, 8 à 18 points sous). Double élimination en BO3 par seeds (1 contre 64) jusqu'à 32 (2 victoires avant 2 défaites), puis phase suisse à 32 en BO3 : 3 victoires pour l'Open, 3 défaites pour sortir. Les 16 qualifiés jouent l'Open (groupes GSL, Top 8). Mesuré sur 300 Opens par région : environ 3 pros restent en qualifs à chaque Open (dont 0,3 à 0,7 du top 8 de la région), et autant d'amateurs entrent à l'Open ; aucun n'a gagné. Les amateurs ont des noms et 3 joueurs fixes (tirés de leur id), pas de fiche, pas de stats de saison, pas de mercato ; ils prennent des points d'Open sur la page mais jamais de points ni de place de Major. Les notes des amateurs sont tirées à chaque saison (au premier Open, aussi pour une saison commencée avant). Détail des matchs des qualifs gardé seulement pour la région de l'utilisateur (sauvegarde légère). Bracket en direct et bracket complet : onglets Qualifs, Phase suisse, Groupes, Playoffs ; les groupes de l'Open montrent les 2 premiers qualifiés.
- Reste à faire : mode « Créer ma team » (joueurs de ranked) et crack rare à 80 en ranked, pas encore validés par Gauthier.

## 04/12/2026 15:10 — Opens : 4 groupes GSL au lieu de la phase suisse
- Fichiers créés / modifiés : src/domain/competition/tournament/groups.js (Gsl4Group), src/domain/competition/tournament/formats/open.js, src/domain/competition/season/tournaments.js, src/ui/season/tournamentView.js, src/shared/i18n/locales/fr.js, tests/competition/tournament.test.js, tests/perf.test.js, backup/2026-12-04-open-groupes/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (« fait les groupes maintenant »), comme les Opens RLCS. Les 16 équipes d'un Open sont tirées en 4 groupes de 4 par chapeaux selon la note. Chaque groupe est un GSL en BO3 : ouverture (1v4, 2v3), match des vainqueurs, match éliminatoire, match décisif. Les 2 premiers vont au Top 8 (un premier contre un deuxième d'un autre groupe), playoffs inchangés (BO5, finale BO7). Les 3es de groupe finissent 9e à 12e, les 4es 13e à 16e (départagés à l'écart de manches). Points inchangés. Les anciennes saisons gardent l'affichage de la phase suisse.
- Reste à faire : qualifs ouvertes à 64 équipes par région (demande suivante).

## 04/12/2026 14:45 — Âge limite de l'académie : l'utilisateur signe le jeune ou valide sa sortie, selon son moral
- Fichiers créés / modifiés : src/domain/academy/academyShared.js (trainAcademy, option keepAged), src/domain/academy/academy.js (agedOutKids, setAgedExitMorale, agedRefusalChance, resolveAgedOut, promoteFromAcademy, releaseFromAcademy), src/domain/rules/economy.js (ACADEMY.agedExit), src/app/career.js, src/ui/academy/academyView.js, src/ui/academy/academyGuide.js, styles/styles.css, src/shared/i18n/locales/fr.js, tests/academy/agedExit.test.js (nouveau), backup/2026-12-04-sortie-academie/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (choix 1 : son moral décide s'il accepte de signer). Un jeune de ton académie qui passe l'âge limite (19 ans) ne part plus seul : il reste jusqu'au mercato, avec « Le signer » (pop-up de contrat, prétention selon sa mentalité) et « Valider sa sortie ». Son moral est fixé à ce moment-là selon son temps de jeu sur le circuit académique pendant sa dernière saison (35 + 40 × part des matchs du jeune qui a le plus joué, + 10 s'il est fidèle) et affiché sur sa ligne. Sous 60 de moral, il peut refuser de signer et partir libre : chance cachée 0,9 × (60 − moral) / 60. Sans choix à la fin du mercato, il quitte l'académie comme avant. Onglet Académie signalé pendant le mercato tant qu'un choix est en attente. Les académies IA ne changent pas.
- Reste à faire : rien.

## 04/12/2026 14:20 — Équipes réelles des coachs avant la carrière
- Fichiers créés / modifiés : tools/fetchTeamHistory.py, data/teamHistory.json, src/domain/history/realClubHistory.js, src/ui/players/playerSheet.js, tests/history/realClubHistory.test.js, tests/simulation.test.js
- Décisions prises : demande de Gauthier, même principe que les joueurs. Les coachs de teams.json sont reliés aux pages de transferts de Liquipedia ; on garde leurs équipes de coach (étiquette « Coach » sur la fiche) et leurs équipes de joueur d'avant (Ferra : PSG eSports… puis Team Vitality, Karmine Corp et Gentle Mates comme coach). Les rôles manager, inactif ou analyste ne comptent pas. 47 coachs sur 112 ont un historique ; les historiques des joueurs n'ont pas changé. Le script accepte TRANSFERS_CACHE pour relancer sans refaire les requêtes. Le test des contrats force un tirage raté pour l'offre un peu basse (la chance cachée du commit précédent le rendait aléatoire).
- Reste à faire : les coachs des petites équipes sont souvent absents des pages de transferts.

## 04/12/2026 14:00 — Offre sous la prétention : chance cachée qu'il accepte quand même
- Fichiers créés / modifiés : src/domain/market/lowOffer.js (nouveau), src/domain/market/renewals.js, src/domain/market/userBids.js, src/domain/rules/playerRules.js (CONTRACT_TALKS.lowOffer), src/ui/market/contractModal.js, src/shared/i18n/locales/fr.js, tests/market/lowOffer.test.js (nouveau), tests/simulation.test.js, backup/2026-12-04-chance-petit-salaire/ (sauvegarde avant modif)
- Décisions prises : règle précisée par Gauthier. Une offre sous sa demande (renouvellement ou recrue) peut être acceptée directement, au salaire proposé. La chance baisse avec la bassesse de l'offre et n'est jamais affichée : nulle sous 50 % de sa demande, puis 0,5 × (part au-dessus de 50 %)², soit environ 40 % à 95 % de sa demande, 25 % à 85 %, 8 % à 70 %. S'il n'accepte pas : contre-offre en zone orange, départ en zone rouge, comme avant. Le verdict de la jauge dit seulement « il peut accepter, sinon il fera une contre-proposition ».
- Reste à faire : rien.

## 04/12/2026 13:45 — Équipes réelles des joueurs avant la carrière, sur la fiche joueur
- Fichiers créés / modifiés : data/teamHistory.json (nouveau), tools/fetchTeamHistory.py (nouveau), src/domain/history/realClubHistory.js (nouveau), src/infra/persistence/loader.js, src/ui/players/playerSheet.js, styles/playerSheet.css, src/shared/i18n/locales/fr.js, tests/history/realClubHistory.test.js (nouveau), backup/2026-12-04-parcours-clubs/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier (historique d'avant la carrière, pas le parcours en jeu, qui a été abandonné). Source : les 121 pages « Player Transfers » de Liquipedia (2015 à décembre 2026, CC BY-SA), relevées le 04/12/2026 par tools/fetchTeamHistory.py (une requête toutes les 3 s). Chaque ligne de transfert donne une arrivée ou un départ ; on en tire des périodes par équipe (remplaçant et prêt notés, rôles de coach, manager ou inactif écartés). Joueurs reliés par pseudo (lien de page pour les homonymes), vérifiés avec leur nationalité ; un homonyme d'un autre pays est écarté. 311 joueurs sur 349 ont un historique ; 38 n'en ont pas (absents des pages de transferts, ou homonymes douteux comme Misty, Shadow, Scythe). Clé = id du joueur : un régen homonyme n'hérite de rien. La fiche affiche « Équipes avant la carrière » (période, équipe, remplaçant ou prêté), la plus récente en premier, avec la source. Les noms d'équipe sont ceux de Liquipedia (par exemple « All Gamers » pour All Gamers Global), et le fichier est chargé sans bloquer le démarrage.
- Reste à faire : les coachs n'ont pas leur historique ; les petites équipes sans org sont souvent absentes des pages de transferts, leur historique est incomplet.

## 04/12/2026 13:15 — Plus de pop-up des prétentions de l'académie à chaque mercato
- Fichiers créés / modifiés : src/main.js, styles/eventModal.css, src/ui/academy/academyDemandsModal.js (supprimé)
- Décisions prises : demande de Gauthier (« c'est relou »). La pop-up qui listait les prétentions salariales des jeunes de l'académie à l'ouverture de chaque fenêtre est retirée. Leur prétention reste visible dans l'académie et dans la pop-up de contrat au moment de la promotion.
- Reste à faire : rien.

## 04/12/2026 13:00 — Pop-up de contrat : n'importe quel salaire, et contre-offre dans la zone orange
- Fichiers créés / modifiés : src/ui/market/contractModal.js, src/ui/market/marketView.js, src/app/career.js, src/domain/rules/playerRules.js, styles/renewal.css, src/shared/i18n/locales/fr.js, tests/simulation.test.js, backup/2026-12-04-contre-offre/ (sauvegarde avant modif)
- Décisions prises : bug signalé par Gauthier. Le champ salaire avait un pas de 5 dans un formulaire validé : un montant qui n'était pas un multiple de 5 bloquait l'envoi (pas de 1 et formulaire sans validation du navigateur). Dans la zone orange de la jauge, une offre entre 70 et 85 % était « trop basse » et une contre-offre s'affichait dans la pop-up rouge « Pas d'accord » : les deux ressemblaient à un refus. Désormais, de 70 à 100 % de sa demande, il fait toujours une contre-offre (CONTRACT_TALKS.counterFrom 0.85 → 0.7) : la pop-up de contrat se rouvre avec son prix, les mêmes conditions et un bouton « Accepter sa contre-offre ». Sous 70 % (zone rouge), il part comme avant.
- Reste à faire : rien.

## 04/12/2026 12:30 — Roster sans org : l'utilisateur en devient CEO et GM et professionnalise le club
- Fichiers créés / modifiés : src/domain/clubs/userOrg.js (nouveau), src/ui/club/managerSetup.js (nouveau), src/main.js, src/infra/persistence/careerStore.js, index.html, styles/styles.css, src/shared/i18n/locales/fr.js, tests/clubs/userOrg.test.js (nouveau), backup/2026-12-04-roster-sans-org/ (sauvegarde avant modif)
- Décisions prises : à la création de carrière, un pseudo est demandé (obligatoire pour un roster sans org, facultatif sinon). Pour un roster sans org, choix « Garder le nom » ou « Nouveau nom » (unique, 24 caractères max). Le club devient une org : salaires des joueurs et du coach au barème (au moins une saison de contrat), budget de départ égal à une saison de revenus de structure, logo à initiales si renommé. Enregistré dans career.userOrg et réappliqué au chargement. Le bandeau du club affiche « CEO et GM : pseudo » (ou « GM : pseudo »).
- Reste à faire : rien de bloquant ; les anciennes carrières n'ont pas de pseudo (le bandeau reste vide).

## 04/12/2026 11:45 — Même pop-up de contrat pour les recrues et la promotion des jeunes de l'académie
- Fichiers créés / modifiés : src/ui/market/contractModal.js (remplace renewalModal.js : modes renew, recruit, promote), src/ui/market/marketView.js (offre acceptée par le club : « Accord avec le club » + « Négocier le contrat » ; ancien formulaire en ligne retiré), src/ui/academy/academyView.js (Promouvoir ouvre la pop-up, la promotion se fait sur « Promouvoir » dans la pop-up), styles/renewal.css (étiquette neutre, repère du prix du marché), src/shared/i18n/locales/fr.js (6 textes)
- Décisions prises : demande de Gauthier (« mets-le en place pour tous les joueurs ainsi que l'académie »). Lecture de Claude : tous les contrats proposés par l'utilisateur passent par la pop-up : renouvellement, recrue une fois son club d'accord (indemnité convenue rappelée, prétention de contractDemand recalculée, mêmes seuils), et promotion d'un jeune (carte avec la mentalité qu'il aura, sa prétention face au prix du marché ; pas de négociation, il signe à sa prétention). Pas touché : les contrats d'attente de l'académie (enchères 5/10/20 K) et les candidats proposés par la fenêtre. Tests : 32/32 ; les trois modes vérifiés dans le navigateur (carrière de test).
- Reste à faire : Gauthier teste en jeu (Ctrl+F5).

## 04/12/2026 11:15 — Fins de contrat : « Renouveler contrat » ouvre une pop-up avec la prétention salariale
- Fichiers créés / modifiés : src/ui/market/renewalModal.js (nouveau : carte du joueur, offre contre prétention, jauge, verdict), styles/renewal.css (nouveau, lié dans index.html), src/ui/market/marketView.js (renewalsHTML : « Fin de contrat » + bouton ; action renewOpen ; focusRenewal ouvre la pop-up depuis la fiche joueur), src/shared/i18n/locales/fr.js (12 textes), backup/2026-12-04-renouvellement/
- Décisions prises : demande de Gauthier (la pop-up des prétentions n'apparaissait pas ; il voulait voir la prétention en renouvelant ses joueurs). Cinq styles proposés, il a choisi un mélange du 2 (table de négociation) et du 3 (carte de joueur). Dans le mercato, une fin de contrat n'affiche plus que le joueur, « Fin de contrat » et « Renouveler contrat ». La pop-up : carte du joueur à gauche (OVR, âge, potentiel, poste, mentalité, formé au club) ; à droite salaire actuel et habituel, votre offre face à sa prétention (renewalDemand, recalculée à chaque changement de salaire, durée, poste ou clause), jauge jusqu'à 120 % avec un repère à 100 %, et sa réponse prévue avec les mêmes seuils que la négociation (≥ 100 % il signe, ≥ 85 % contre-proposition, ≥ 70 % trop bas, sinon il part libre ; clause Remplaçant refusée par un titulaire). Boutons − 5K / + 5K / « Aligner sur sa demande », Prolonger, Le laisser partir. Choix de Claude : la prétention exacte est montrée, comme demandé. La pop-up des jeunes de l'académie à l'ouverture du mercato est gardée. Tests : 32/32 ; pop-up vérifiée dans le navigateur avec une carrière de test (affichage, jauge, envoi des conditions).
- Reste à faire : Gauthier teste en jeu (Ctrl+F5).

## 04/12/2026 10:30 — Prétentions à l'ouverture du mercato, région des équipes, onglet Transferts académiques, contre-proposition
- Fichiers créés / modifiés : src/ui/academy/academyDemandsModal.js (nouveau), src/ui/academy/allAcademiesModal.js (nouveau), src/ui/academy/academyView.js (renderAcademyTransfers, lostBidsHTML, recrutement déplacé, boutons « Recruter pour l'académie » / « Voir tout le circuit »), src/ui/academy/academyGuide.js (texte de l'enchère), index.html (onglet academyTransfers, circuit complet en bas de l'onglet Académie), src/ui/components/tabs.js, src/main.js (panneaux, showAcademyDemands, action counterYoung, initOutbidCounter), src/ui/components/teamLink.js (regionTagHTML, option region), src/ui/season/seasonFlow.js, bracketModal.js et viewer.js (.show-regions aux Majors / Worlds), src/ui/market/marketView.js (région dans les offres de vente), src/ui/market/outbidModal.js (offre du rival, contre-proposition, réponse), src/domain/academy/academy.js (le rival signe à son offre, lostBids, counterOffers, counterChance, counterTargets, counterOfferYoung), src/domain/academy/academyShared.js (type LostBid), src/app/career.js (counterYoungAction), src/domain/rules/economy.js (ACADEMY.counterOffer), styles (teams.css, eventModal.css, outbid.css, styles.css), src/shared/i18n/locales/fr.js (25 textes), tests (academy.test.js : contre-proposition ; outbids.test.js : offre révélée), backup/2026-12-04-mercato-academie/
- Décisions prises : demandes de Gauthier. 1) À l'ouverture de chaque fenêtre de transferts, une pop-up « Prétentions salariales » liste les jeunes de l'académie de 13 ans et plus : demande, mentalité, prix du marché (une fois par fenêtre, career.academyDemandsSeen) ; bouton vers l'onglet Académie. 2) Région de la structure en petite étiquette à côté du nom : partout dans un Major ou les Worlds (déroulé de la saison, bracket, récap de saison), dans les offres reçues pour vos joueurs et dans la pop-up de tous les jeunes. 3) L'onglet « Circuit académique » devient « Transferts académiques » : jeunes perdus à l'enchère, puis les trois listes de recrutement l'une sous l'autre en pleine largeur, puis un bouton qui ouvre la pop-up de tous les jeunes des académies (la vôtre + IA), triée par potentiel, OVR ou âge. Le circuit complet est en bas de l'onglet Académie (bloc dépliable, ouvert par « Voir tout le circuit »). 4) Enchère perdue : le jeune signe chez le rival à l'offre du rival, révélée dans la pop-up « Surenchéri ! » et dans l'onglet ; une contre-proposition (1,5×, 2× ou 3× son offre, arrondi à 5 K) par jeune et par fenêtre, chance cachée de 7,5 % / 10 % / 15 %. Réussie : il quitte l'académie rivale et signe chez vous (pop-up « Accord trouvé »). Tests : 32/32 (la simulation reste parfois instable, voir l'entrée précédente). Écrans vérifiés dans le navigateur avec une carrière de test montée en JS (onglet, pop-ups, contre-proposition).
- Reste à faire : Gauthier vérifie en jeu (Ctrl+F5). Les étiquettes de région du direct (nom des équipes en haut du match) passent par le même déroulé, donc visibles aux Majors / Worlds.

## 04/12/2026 09:30 — Prétentions salariales des joueurs formés au club : finances du club et mentalité
- Fichiers créés / modifiés : src/domain/academy/homegrownPay.js (nouveau : wealthFactor, isHomegrownAt, homegrownBaseSalary, homegrownDemand), src/domain/rules/economy.js (HOMEGROWN_PAY), src/domain/players/personality.js (academyLoyalRoll, homegrownTraitOf), src/domain/academy/academy.js et aiAcademies.js (promotion au salaire de homegrownDemand ; fidélité tirée avec academyLoyalRoll, avant le contrat), src/domain/market/renewals.js (prolongation d'un joueur formé au club : base homegrownBaseSalary puis facteurs de prolongation), src/ui/academy/academyView.js (colonne « Prétentions salariales » : salaire, mentalité, prix du marché au survol), src/ui/market/marketView.js (TRAIT_LABEL / TRAIT_HELP exportés), src/shared/i18n/locales/fr.js (6 textes), tests/academy/homegrownPay.test.js (nouveau), tests/academy/academyExits.test.js (promotion = prétentions affichées), backup/2026-12-04-salaires-formes/
- Décisions prises : demande de Gauthier (un joueur de SSA de haut niveau formé au club ne demandait que 130 K par saison contre 500 K ailleurs ; les demandes doivent suivre les finances du club selon la mentalité, et être visibles). Prix du marché = barème EU de son OVR. Base = prix du marché × facteur des revenus de structure du club (0,4 à 75 K, 1 à 220 K, 1,4 à 1 200 K et plus), jamais sous le barème de sa région ou de celle du club. Promotion : cherche l'argent = au moins le prix du marché × 1,3 quelles que soient les finances (ex. 90+ : 421 K même dans un petit club de SSA) ; fidèle = base × 0,75 ; équilibré et chasseur de trophées = base. Prolongation : même base (cherche l'argent : au moins le prix du marché), puis les facteurs habituels (fidèle formé au club × 0,75, cherche l'argent × 1,1…). Choix de Claude : la mentalité d'un jeune est fixée par un tirage stable (même id = même résultat) pour que la mentalité et le salaire affichés avant la promotion soient ceux qu'il aura ; s'applique aussi aux promotions des académies IA ; un jeune pro venu d'un autre club (club formateur ailleurs) garde le barème normal. Tests : 31/32 avec Code.exe en mode Node (pas de node sur le PC) ; simulation.test.js échoue parfois (« réserve IA bornée » : une org qui se retire garde 5 joueurs), reproduit 3 fois sur 20 sur le code commité, donc sans lien.
- Reste à faire : Gauthier vérifie l'onglet Académie en jeu (Ctrl+F5) ; pas de capture faite. Réglages dans HOMEGROWN_PAY. Rien de commité.

## 03/12/2026 22:35 — README en anglais, version française dans README.fr.md
- Fichiers créés / modifiés : README.md (traduit en anglais, lien vers la version française), README.fr.md (ancien README.md, lien vers la version anglaise, ligne Académie complétée), backup/2026-12-03-readme/
- Décisions prises : demande de Gauthier (« le readme en anglais prend le dessus sur GitHub »). GitHub affiche README.md, donc l'anglais ; un lien en haut de chaque fichier mène à l'autre langue. docs/design.md et JOURNAL.md restent en français (signalé dans le README anglais).
- Reste à faire : rien. Gauthier commitera lui-même ; git verra README.md modifié et README.fr.md nouveau.

## 03/12/2026 22:25 — Classements de qualification visibles pendant un Open ou un Major
- Fichiers créés / modifiés : src/ui/season/seasonFlow.js (liveStandingsHTML : sous le prochain match d'un Open ou d'un Major, classement Major du split et classement Worlds de la saison pour sa région, top 8 + son équipe), styles/liveMatch.css (.flow-live-races), src/shared/i18n/locales/fr.js (2 textes), backup/2026-12-03-classement-live/
- Décisions prises : demande de Gauthier. Les deux classements n'apparaissaient qu'à la fin d'un événement ; ils sont maintenant aussi sur l'écran du prochain match pendant l'Open et le Major (pas pendant le LCQ ni les Worlds, où la course est finie). Ils montrent les points avant l'événement en cours (ses points s'ajoutent à la fin), avec la zone de qualification en surbrillance ; toutes les régions restent dans l'onglet Qualification. Tests : npm test → 31/31.
- Reste à faire : Gauthier vérifie en jeu. Rien de commité.

## 03/12/2026 22:15 — Écran de l'académie : récap à gauche, jeunes au centre, 3 tableaux de recrutement dont les jeunes pros
- Fichiers créés / modifiés : src/ui/academy/academyView.js (circuit de la saison en colonne gauche ; « Joueurs à recruter » sous les jeunes, en 3 boîtes côte à côte : prospects du ranked, jeunes talents de la région, jeunes pros ; colonnes resserrées, club / rival sous le pseudo ; coach d'académie déplacé sous le recrutement), styles/styles.css (.academy-grid inversée, .academy-recruit en auto-fit 19rem, empilé sous 60rem au lieu de 70rem), src/domain/rules/economy.js (ACADEMY.youngPros), src/domain/academy/academy.js (youngProTerms, youngProTargets, signYoungPro), src/domain/academy/academyShared.js (youngProTries), src/app/career.js (signYoungProAction), src/main.js (action youngPro), src/shared/i18n/locales/fr.js (12 textes), tests/academy/academyExits.test.js (jeunes pros), scratch/preview-academy-screen.html (aperçu hors connexion), backup/2026-12-03-ecran-academie/
- Décisions prises : demande de Gauthier (« le récap de l'année sur la gauche, au centre les joueurs actuels, en dessous les joueurs à recruter avec les tableaux côte à côte, et un 3e tableau de jeunes pros qu'on peut envoyer dans son académie, plus durs à faire venir »). Lecture de Claude : le récap de l'année = le circuit académique de la saison (classement + résultats), qui passait sous les jeunes sur un écran de portable. Jeunes pros : 13-18 ans, sous 75, remplaçants ou en réserve d'un autre club (jamais un titulaire), les 8 plus gros potentiels. Pour les faire venir : indemnité = barème des transferts × 1,2 à son club, il garde 50 % de son salaire pro (au moins 20 K), et il accepte avec 55 % de chance (− 15 points si potentiel 88+, − 15 si l'académie n'est pas dans sa région, 15 % minimum) ; une seule tentative par joueur et par fenêtre. Son club pourra recruter un remplaçant à la fin du mercato. Tests : npm test → 30/31 (tests/clubs/seasonClubs.test.js échoue au hasard environ 1 fois sur 2, pareil sur le code commité : assertion « idempotent » déjà connue).
- Reste à faire : Gauthier vérifie l'écran en jeu (Ctrl+F5) ; je n'ai pas pu ouvrir de serveur local pour une capture. Réglages des jeunes pros dans ACADEMY.youngPros. Rien de commité.

## 03/12/2026 21:55 — Pas de liste des transferts pendant une négociation, pop-up « Pas d'accord » avec la raison
- Fichiers créés / modifiés : src/domain/players/morale.js (inContractTalks ; toggleTransferList refuse un joueur dont la prolongation est en cours), src/app/career.js (toggleListed passe la fenêtre ; proposeContract et renewContract notent chaque offre qui n'aboutit pas), src/domain/market/deals.js (recordTalksFailure, pendingTalksFailures, clearTalksFailures : career.talksFailures), src/ui/market/talksFailedModal.js (nouveau), src/main.js (showTalksFailures après showDeals), src/ui/club/rosterView.js et src/ui/market/marketView.js (bouton « Liste des transferts » grisé pendant la négociation), styles/deal.css (variante rouge), src/shared/i18n/locales/fr.js (13 textes), tests/market/talks.test.js (nouveau), backup/2026-12-03-negociations/
- Décisions prises : demande de Gauthier. « Négocier un contrat » = prolongation encore sans réponse pendant la fenêtre (ses joueurs en fin de contrat) ; on peut toujours retirer un joueur déjà listé. Toute offre de contrat qui n'aboutit pas (mercato pro ou prolongation) ouvre une pop-up rouge, même carte que « Accord trouvé ! » : votre offre, sa demande, et la raison (contre-proposition, trop bas, clause Remplaçant refusée, fin des discussions sous 70 %, départ après une demande de départ refusée, refus du conseil en dette, marge salariale…). Le message dans le panneau reste aussi. Tests : npm test → 31/31.
- Reste à faire : Gauthier teste en jeu. Rien de commité.

## 03/12/2026 21:40 — Académie : déménagement payant, salaire au prix du marché, sortie obligatoire à 75
- Fichiers créés / modifiés : src/domain/rules/economy.js (ACADEMY.graduateOvr = 75, graduateSaleFactor, move.costShare = 0,5), src/domain/players/players.js (proSalaryFor ; newContract prend la région du club), src/domain/market/renewals.js et userBids.js (demande de salaire via proSalaryFor), src/domain/academy/academyShared.js (isGraduate, fitsAcademy, movedSeason), src/domain/academy/academy.js (academyMoveCost, moveRefusal, moveAcademy ; academyGraduates, graduateBuyers, graduateLoanHosts, sellGraduate, loanGraduate, resolveGraduates ; promotion au prix du marché du club ; plus de recrue à 75+), src/domain/academy/aiAcademies.js (les IA promeuvent ou libèrent leurs jeunes à 75+, ne signent plus de jeune à 75+), src/app/career.js (moveAcademyAction, academyExitAction ; finishUserWindow règle les diplômés restants), src/ui/academy/academyView.js (menu de déménagement, menu vente / prêt + Valider pour un jeune à 75, anciens « Vendu » / « Prêté »), src/main.js (2 actions), src/shared/i18n/locales/fr.js (19 textes), tests/academy/academyExits.test.js (nouveau), backup/2026-12-03-academie-regles/
- Décisions prises : demande de Gauthier. 1) Déménager l'académie vers n'importe quelle autre région (plus forte, ou retour dans celle du club) coûte 50 % du prix de fondation de la région d'arrivée (prix de la saison), pendant une fenêtre, une fois par saison ; les jeunes et le coach suivent, le recrutement et l'entretien passent à la nouvelle région. 2) Un joueur formé en académie (academyJoin) demande le plus haut entre le barème de sa région et celui de la région du club, à la promotion, au renouvellement et quand l'utilisateur le recrute : un jeune de SSA promu en Europe touche le salaire européen (ex. 90+ : 324 K au lieu de 130 K, avant les facteurs de négociation). Les autres joueurs des régions faibles gardent leur barème (choix de Claude : seule l'académie était demandée ; les IA payent déjà au barème le plus haut, l'utilisateur non). 3) À 75 d'OVR (13 ans et plus), un jeune doit quitter l'académie : pendant la fenêtre, Promouvoir, Prêter (il passe pro puis part jusqu'à la fin de la saison, mêmes règles que la réserve) ou Vendre (indemnité = barème des transferts, l'acheteur paie aussi son salaire). S'il est encore là quand l'utilisateur termine son mercato, il est vendu au club le plus intéressé, sinon promu en réserve. Académies IA : promu (réserve comprise), sinon libre. Plus aucun jeune à 75+ proposé au recrutement. Tests : npm test → 30/30.
- Reste à faire : Gauthier teste en jeu (onglet Académie pendant un mercato). Les ventes ne s'affichent pas encore dans « Qui va où ? » (elles apparaissent dans les anciens de l'académie). Rien de commité.

## 03/12/2026 21:20 — Plus de malus quand le club est en dette, plus de bonnes nouvelles, prime des Worlds académiques
- Fichiers créés / modifiés : src/domain/economy/clubEvents.js (GOOD_NEWS, rollClubEvents : en dette seulement les bonnes nouvelles, banqueroute réservée aux IA, nouvel événement investor), src/domain/rules/economy.js (CLUB_EVENTS : salaryDelays retiré, sponsor 7 %, investor 5 % / +300 K$ ; ACADEMY.circuit.worldsPrize = 100), src/domain/academy/academyCircuit.js (prix du vainqueur des Worlds académiques dans l'événement), src/domain/academy/academy.js (playStep : verse la prime au budget du club), src/ui/market/clubEventText.js et src/ui/club/clubEventModal.js (texte et confettis de l'investisseur), src/shared/i18n/locales/fr.js (2 textes), docs/design.md (section 4), tests/economy/debtEvents.test.js (nouveau), backup/2026-12-03-dette-sans-malus/
- Décisions prises : demande de Gauthier (« faut pas pouvoir prendre de malus quand t'es en dette, sinon tu t'en sors jamais » ; « j'ai que des malus, jamais de bonus » ; « un petit bonus financier quand tu gagnes les Worlds de l'académie »). Budget sous 0 (utilisateur ou IA) : seuls sponsor, très gros sponsor et investisseur peuvent tomber ; plus de slot de ligue, transfert sur un autre jeu, bootcamp annulé ni retrait d'un an. Retards de salaires supprimés pour tous (texte gardé pour les anciennes sauvegardes). Banqueroute : seulement les orgs IA sous −150 K$ (dette remise à 0), jamais le club de l'utilisateur (choix de Claude : elle coupait ses revenus pour toujours). Bonnes nouvelles ≈ 12 % contre 13 % de malus pour une org présente sur d'autres jeux (avant : 6 % contre 13 %). Prime de 100 K$ au club dont l'académie gagne les Worlds académiques (utilisateur et IA). Le décès du dirigeant (0,5 %) n'est pas touché. Tests : tests/economy/debtEvents.test.js (nouveau), debt, withdrawnNews et simulation.test.js OK (lancés sur une copie du projet, le terminal du PC n'étant pas joignable).
- Reste à faire : Gauthier teste en jeu ; la prime des Worlds académiques n'a pas encore de ligne dans le récap académie. Rien de commité.

## 03/12/2026 21:20 — Écran d'événement : le roster sort du live bracket et a sa propre box
- Fichiers créés / modifiés : src/ui/season/seasonFlow.js (layoutHTML remplace asideHTML : la colonne .flow-aside qui empilait bracket + roster disparaît, le roster et le bracket deviennent deux boxes séparées), styles/liveMatch.css (grille .flow-layout en 3 zones, .flow-aside supprimé), backup/2026-12-03-roster-box/
- Décisions prises : demande de Gauthier (« le roster dans un autre box que le live bracket, à gauche ou à côté du résultat précédent »). Grand écran (plus de 1 408 px) : roster à gauche, résultat précédent + prochain match au centre, live bracket à droite ; roster et bracket restent collés en haut et défilent seuls. Écran moyen (portable) : le roster passe sous le prochain match, le bracket garde toute la hauteur à droite. Petit écran : match, roster, bracket l'un sous l'autre. Même disposition sur l'écran de fin d'événement. Aperçu : maquette Chromium avec le vrai CSS (pas la vraie partie), dans les fichiers du projet rl-manager-roster-box/.
- Reste à faire : Gauthier vérifie en jeu (Ctrl+F5). Rien de commité.

## 03/12/2026 21:10 — L'Open suivant attend la validation du mercato (pop-up « Terminez d'abord votre mercato »)
- Fichiers créés / modifiés : src/app/career.js (mustFinishMarket : phase 2 encore ouverte, sauf fenêtre des Worlds), src/app/liveSeason.js (transferWindowUnfinished, finishTransferWindow), src/ui/market/finishMarketDialog.js (nouveau : pop-up « Terminer mon mercato » / « Pas encore »), src/ui/season/seasonFlow.js (Lancer l'Open et Simuler passent par la pop-up ; la simulation s'arrête à la fenêtre entre les splits non validée ; message dans la carte de la fenêtre), src/shared/i18n/locales/fr.js (4 textes), tests/market/finishMarket.test.js (nouveau), backup/2026-12-03-finish-market/
- Décisions prises : demande de Gauthier (« ne pas pouvoir passer à l'Open sans avoir validé la fin de son mercato, pour que les équipes puissent réagir »). Valider joue la phase 3 (réactions des IA), ramène sur la page du club et ouvre « Qui va où ? » avant de jouer. Pré-saison, après Worlds et entre les splits bloquent ; la fenêtre pendant les Worlds (équipe non qualifiée) ne bloque pas (pas de bouton de fin, close au match suivant comme avant).
- Reste à faire : Gauthier teste en jeu. Rien de commité (le coordinateur s'en charge).

## 02/12/2026 21:20 — Prix des académies selon la force de la région (régions faibles moins chères, Europe plus chère)
- Fichiers créés / modifiés : src/domain/academy/academyPricing.js (nouveau : regionStrength, academyPriceFactors, foundingCostIn, upkeepIn), src/domain/rules/economy.js (ACADEMY.regionPricing), src/domain/competition/season/regionReview.js (regionResults, regionLevels et toShares sortis et exportés, calcul inchangé), src/domain/academy/academy.js (academyPrices gardés dans career.academyPrices pour la saison, academyFoundingCost, academyUpkeep, cheapestFoundingCost, canFoundAcademy(région), fondation et coût par saison au prix de la région, prix passés aux IA), src/domain/academy/academyShared.js (academyCostOf prend l'entretien en paramètre), src/domain/academy/aiAcademies.js (entretien, fondation et seuils de fondation selon la région), src/ui/academy/academyGuide.js (prix de chaque région dans le sélecteur, régions trop chères grisées, explication des prix à l'étape 2, seuil = fondation la moins chère), src/ui/academy/academyView.js (prix de sa région, seuil le moins cher), src/shared/i18n/locales/fr.js (3 textes), tests/academy/academyPricing.test.js (nouveau), tests/academy/academy.test.js (fondation en Europe, entretien européen), backup/2026-12-02-prix-academies/
- Décisions prises : demande de Gauthier (« académies moins chères dans les 3 régions les plus faibles, plus chères à mesure qu'une région se rapproche du top, entretien plus cher en Europe pour que les autres rattrapent »). Force d'une région = 60 % résultats internationaux des 3 dernières saisons (points de Majors + Worlds, comme le bilan des régions) + 40 % niveau des rosters (4 meilleures équipes) ; 1re saison : niveau seul. Calculée une fois par saison (prix fixes pendant le mercato). Les 3 régions les plus faibles paient fondation et entretien × facteur = 0,4 + 0,6 × (leur force / force de la 1re région au plein tarif) : la remise fond à mesure qu'elles remontent, sans saut quand elles sortent du lot. Entretien × 1,3 en Europe. Le prix suit la région de l'académie (celle où elle recrute), pas celle du club. Orgs IA : mêmes prix, et seuils de fondation (revenus, trésorerie) réduits du même facteur. Au départ : EU 500 K + 130 K/saison ; NA, SAM, MENA 500 K + 100 K ; OCE 309 K + 62 K ; APAC 246 K + 49 K ; SSA 240 K + 48 K. Tout est réglable dans ACADEMY.regionPricing. Tests : tests/academy/academyPricing.test.js (nouveau) et npm test → 26/27, seul players/nationality.test.js échoue (drapeaux absents dans la copie de test, déjà avant).
- Reste à faire : Gauthier teste en jeu (onglet Académie, tuto) et règle minFactor / upkeepPremium s'il veut. docs/design.md pas encore mis à jour. Rien de commité (le coordinateur s'en charge).

## 02/12/2026 21:05 — Architecture réorganisée par domaine (src/domain, app, infra, ui), tests à part
- Fichiers créés / modifiés : tout le code déplacé (161 fichiers, 920 imports réécrits, git mv) : core/, data/*.js, sim/, season/, match/, tournament/, ui/, lib/, app.js, config.js, rlcs.js → src/ ; *.css → styles/ ; flags/, logos/ → assets/ ; 2_travail/ → scratch/ ; sim/test*.js, match/test.js, tournament/test.js → tests/<domaine>/*.test.js. Nouveaux : src/ui/components/teamLink.js, src/ui/market/clubEventText.js, src/domain/market/{marketShared,transferWindow,userBids,renewals,squadRoles}.js (transfers.js devient une façade qui réexporte tout), tests/runAll.js, package.json, jsconfig.json. Modifiés : index.html, README.md (architecture, tests, logos), .gitignore, tools/fetchLogos.ps1, 3 tests (chemins assets/). Scripts et plan : backup/2026-12-02-architecture/tool/ ; plan validé dans le Claude Doc « rl-manager : nouvelle architecture ».
- Décisions prises : architecture hexagonale légère validée par Gauthier (étapes 1 et 2) : ui → app → domain ← infra, shared partout. domain/ = rules, players, clubs, economy (dette), market, academy, competition (season, tournament, match), history. 2 cycles d'imports de l'interface cassés (teamSheet ↔ academyRecapModal, marketView ↔ transferBoard) ; le domaine ne lit plus l'infra (rating.js prend ovrOf de players.js, orgTeamFrom passe dans clubEvents.js) ; coach.js → coachInfluence.js, retirement.js → retirementChance.js ; transfers.js (990 lignes) découpé en 5 modules sans cycle. Bug corrigé pendant la migration : isArrival manquait dans marketView.js (fenêtre des transferts bloquée). Aucun format de sauvegarde changé.
- Tests : npm test (ou node tests\runAll.js) → 26/26. tests/clubs/seasonClubs.test.js échoue au hasard (environ 1 fois sur 3), déjà avant la réorganisation : assertion « idempotent » quand un agent libre reste sans club.
- Reste à faire : vider le cache du navigateur (Ctrl+F5) après la mise à jour. Typage strict : npm install puis npm run typecheck (environ 1 180 erreurs existantes à corriger petit à petit). Plus tard : sortir l'état global (state) des 16 modules du domaine. Rien de commité.

## 02/12/2026 20:50 — Logos générés pour les équipes sans logo (nouveau projet logo-generator)
- Fichiers créés / modifiés : C:\Users\darto\Desktop\Code\logo-generator (nouveau projet à côté de rl-manager : src/, test/testLogoGenerator.js, demo.js, docs/apercu.png, README.md, package.json), lib/logoGenerator/ (copie de logo-generator/src), ui/logo.js (logo généré à la place des initiales), sim/testGeneratedLogo.js (nouveau), sim/testWithdrawnLogo.js (assertions adaptées), README.md (section Logos des équipes), backup/2026-12-02-logos-generes/
- Décisions prises : demande de Gauthier (« des logos custom pour les équipes qui n'en ont pas, et pour les nouvelles structures créées », projet séparé avec son propre dépôt GitHub). Logos SVG riches (bordure métallique, volume, lueur, contour lumineux), 4 styles : écusson avec bandeau, mascotte (loup, renard, taureau, hibou, serpent), monogramme, emblème (éclair, étoile, couronne, flamme, ailes, griffes, viseur, épée, planète). Formes toutes inventées, aucune marque reprise. Même équipe = même logo (graine = fichier de logo prévu ou id), sans rien sauvegarder ; une nouvelle org a le même logo dans toutes les régions. Le nom oriente le logo (« Iron Wolves » → loup, « Red… » → rouge) et la couleur de l'équipe (TEAM_COLORS) devient le corps du logo. Vrai logo présent dans logos/ : il reste affiché ; s'il manque sur le disque (dépôt cloné sans logos/, version en ligne), le logo généré prend le relais. Org retirée pour un an : son vrai logo part toujours avec elle, l'équipe porte un logo généré pour son nom de remplacement, puis retrouve le sien à son retour. Tout passe par logoHTML : barre du haut, tableaux, brackets, fiches, mercato. 62 équipes sur 112 ont un logo généré au départ. Tests : sim/testGeneratedLogo.js (nouveau), testWithdrawnLogo et logo-generator OK ; aperçu Chromium vérifié en 72 et 20 px. sim/test.js non relancé ici (sim/debt.js d'un autre fil, pas encore lu) : ce changement ne touche que l'affichage.
- Reste à faire : Gauthier crée le dépôt GitHub logo-generator et le pousse. Si le générateur change, recopier logo-generator/src dans lib/logoGenerator/. Rien de commité.

## 02/12/2026 20:45 — Panneau des leaders : saison en cours, joueurs en activité
- Fichiers créés / modifiés : sim/leaders.js (nouveau : seasonLeaders, réglages LEADERS), ui/homeView.js (leadersHTML s'appuie sur seasonLeaders), app.js (onglet Leaders sur les stats de la saison en cours seulement), index.html (titre « Leaders (this season) »), core/locales/fr.js (2 textes), sim/testLeaders.js (nouveau), backup/2026-12-02-leaders/
- Décisions prises : demande de Gauthier (Pookie restait meilleure note de la saison passée alors qu'il ne joue plus). Les leaders ne montrent plus la saison passée : entre deux saisons, message « Aucun match joué cette saison pour l'instant » (le bilan de la saison passée reste dans Season summary). Seuls les joueurs encore dans un club apparaissent (retraités, libérés et coachs exclus). Classement de note : il faut avoir joué au moins la moitié des manches du joueur le plus utilisé (LEADERS.noteMinShare), pour qu'un remplaçant à une manche ne passe pas devant. Tests : sim/testLeaders.js, sim/test.js, testRosterTab OK. testSeasonClubs échoue une fois sur deux sur l'assertion « idempotent », avec ou sans ce changement (aléatoire, à part).

## 02/12/2026 20:00 — Mode dette du club : vendre à tout prix, jouer les jeunes
- Fichiers créés / modifiés : sim/debt.js (nouveau : niveaux de dette, facteur de solde, blocages du conseil), data/economy.js (réglages DEBT), sim/transfers.js (offres de l'IA plus nombreuses et soldées, refus interdit en dette, askingPrice soldé si le vendeur est en dette, prolongations réservées aux jeunes ; budgets transmis à askingPrice et searchTargets), sim/aiMarket.js (runDebtSales : ventes forcées des orgs IA dans le rouge), sim/career.js (ventes forcées avant le mercato IA, refuseTransfer renvoie le message du conseil), ui/marketView.js (bandeau rouge, refus remplacé par « En dette : refus impossible », rappel sur les fins de contrat), ui/rosterView.js, ui/transferBoard.js (raison « Fire sale »), styles.css (.debt-banner), core/locales/fr.js (9 textes), docs/design.md (section 4 « Mode dette » et section 7), sim/test.js (l'utilisateur simulé vend quand il est en dette et laisse partir les vétérans qu'il ne peut plus prolonger), sim/testDebt.js (nouveau), backup/2026-12-02-dette/
- Décisions prises : demande de Gauthier (« quand le club va en dette, tu dois vendre à tout prix, les autres équipes sautent sur tes joueurs, t'es obligé de jouer avec les jeunes de ton académie, les joueurs valent au moins moitié prix ; on ne doit plus pouvoir re-signer sans argent »). Dette = budget sous 0, dette profonde sous −300 K$. Indemnité × 0,5 (× 0,35 en dette profonde). Club de l'utilisateur : au moins 50 % (80 %) de chances d'offre par joueur, 4 (6) offres par fenêtre, acheteurs moins exigeants et de toute région si besoin ; refus impossible tant que le budget est négatif ; seuls les 21 ans ou moins peuvent être prolongés, jamais le coach. Les recrues de la fenêtre et les promotions de l'académie restent possibles. Orgs IA dans le rouge : 2 ventes forcées au plus par fenêtre, joueur le plus cher d'abord, à l'org la plus riche (région d'abord) qui peut payer et tenir la saison. Tous les seuils sont dans DEBT (data/economy.js). Tests : sim/testDebt.js (nouveau), sim/test.js, testAcademy, testAcademyLineup, testAcademyRecap, testAdaptation, testAiPromotions, testAmbition, testChampionLinks, testDeals, testHonours, testMercato, testOutbids, testPerf, testPlayerSheet, testPseudos, testRetirements, testRosterTab, testSeasonClubs, testWithdrawnLogo, testWithdrawnNews, match et tournament OK ; testNationality échoue déjà avant (drapeau de Atow). Aperçu Chromium du bandeau vérifié.
- Reste à faire : Gauthier teste en jeu et règle les seuils s'il veut plus ou moins dur. Rien de commité.

## 02/12/2026 18:55 — Générateur de pseudos pour les régens (nouveau projet pseudo-generator)
- Fichiers créés / modifiés : C:\Users\darto\Desktop\Code\pseudo-generator (nouveau projet à côté de rl-manager : src/, test/testPseudoGenerator.js, demo.js, README.md, package.json), lib/pseudoGenerator/ (copie de pseudo-generator/src), sim/pseudos.js (nouveau : un générateur pour toute la partie), sim/regens.js (makeName remplacé ; la nationalité est tirée d'abord et oriente les prénoms), data/loader.js et data/careerStore.js (pseudos des vrais joueurs, de la sauvegarde et des retraités réservés), sim/testPseudos.js (nouveau), docs/design.md (section Régens), README.md (réécrit, il était en UTF-16), backup/2026-12-02-pseudos/
- Décisions prises : demande de Gauthier (« beaucoup plus de pseudos, de 3 à 10 lettres : sigles comme CRR, raccourcis comme MTZR, prénoms coupés et stylisés, personnages d'animé comme Yoriichi ou Kyotaro, noms façon Monkey Moon, l'équipe e-sport préférée quand il avait 11 ans »). Le nom de l'équipe où joue le joueur est écarté (Gauthier). Les régens déjà créés (« Kazero ») gardent leur nom. Les coachs générés gardent « Coach Prénom ». Lettres et chiffres seulement (chiffres seulement dans un tag d'équipe : G2, C9, T1) ; fragments injurieux refusés. Tests : sim/testPseudos.js (nouveau) et pseudo-generator (26 tests) OK ; sim/test.js, testAcademy, testAcademyLineup, testAcademyRecap, testAdaptation, testAiPromotions, testAmbition, testChampionLinks, testDeals, testHonours, testMercato, testNationality, testOutbids, testPerf, testPlayerSheet, testRetirements, testRosterTab, testSeasonClubs, testWithdrawnLogo, match et tournament OK.
- Reste à faire : créer le dépôt GitHub pseudo-generator (le compte GitHub de Gauthier n'est pas encore relié à Claude). Rien de commité.

## 02/12/2026 18:40 — Retrait d'une org : la nouvelle nomme l'ancienne org, le jeu garde le nouveau nom
- Fichiers créés / modifiés : sim/clubEvents.js (rollCeoDeaths : params org et orgless), ui/marketView.js (textes ceoDeath_car / ceoDeath_heart, clubEventParams exporté), ui/clubEventModal.js (lien vers la fiche sur le nom en jeu), core/locales/fr.js (2 textes), sim/testWithdrawnNews.js (nouveau), backup/2026-12-02-nom-retrait/
- Décisions prises : demande de Gauthier (« dans le pop-up d'info, l'ancien nom de la structure ; dans le jeu, le nouveau nom »). Le décès du dirigeant disait « Le dirigeant de Nix Esport… » avec le nom généré : il dit maintenant « Le dirigeant de <org> est mort… les joueurs continuent sans org sous le nom <nom généré> ». La pause et le retrait d'un an nommaient déjà l'org ; dans la fenêtre d'info, c'est le nom en jeu qui ouvre la fiche d'équipe (tant que l'équipe le porte). Anciennes sauvegardes : le nom de l'org est repris dans career.withdrawnOrgs. Le reste du jeu affiche toujours le nouveau nom. Tests : sim/testWithdrawnNews.js (nouveau), testWithdrawnLogo, sim/test.js, testMercato OK.
- Points en attente : rien de commité.

## 02/12/2026 18:25 — Onglet Roster : poste de chaque joueur, listes des transferts et des prêts, offres sur place
- Fichiers créés / modifiés : ui/rosterView.js (nouveau : tableau du Roster sorti de ui/homeView.js, menu de poste, boutons de listes, bloc « Offres pour vos joueurs »), roster.css (nouveau), sim/transfers.js (setLinePosition, liste des prêts : toggleLoanList, demandes de prêt à l'ouverture de la fenêtre, acceptLoanOffer / refuseLoanOffer, scoutListedPlayer), sim/career.js (toggleListed possible à tout moment, toggleLoanListed, changeLinePosition, acceptLoan, refuseLoan), sim/morale.js (un joueur qui change de club quitte la liste des prêts), ui/homeView.js (tableau du Roster retiré, ratingHTML et injuryBadge exportés), app.js (actions du Roster, pastille de l'onglet), index.html (#roster-offers, roster.css), core/locales/fr.js (14 textes ; « Transfer-list » devient « Liste des transferts »), docs/design.md (sections Effectif/prêts et Postes), sim/testRosterTab.js (nouveau), backup/2026-12-02-roster/
- Décisions prises : demande de Gauthier (« choisir le poste des joueurs dans Roster, les mettre sur la liste de prêts, sur la liste des transferts, et accepter les prêts et les transferts d'ici »). Dans l'onglet Roster, chaque joueur a deux menus : rôle (Auto / Titulaire / Remplaçant / Réserve) et poste (1er, 2e, 3e homme, avec son OVR à chaque poste et une étoile sur son poste préféré). Le poste se change à tout moment ; donner à un titulaire le poste d'un autre titulaire les échange. Boutons « Liste des transferts » et « Liste des prêts » à tout moment. Pendant une fenêtre ouverte, un joueur mis sur la liste des transferts est regardé aussitôt par les IA (une fois par fenêtre, pas en pré-saison ni pendant les Worlds, comme les offres habituelles), et un joueur sur la liste des prêts reçoit tout de suite la demande du club qu'il renforcerait le plus ; sinon, tout arrive à l'ouverture de la fenêtre suivante. Les offres de transfert et les demandes de prêt s'acceptent ou se refusent en haut de l'onglet Roster (pastille sur l'onglet). Une demande de prêt acceptée vaut aussi pour un titulaire (choix de l'utilisateur) et ne bloque pas la fenêtre si on l'ignore. Le panneau du mercato garde ses boutons. Tests : sim/testRosterTab.js (nouveau), sim/test.js, testAcademy, testAcademyLineup, testAcademyRecap, testAdaptation, testChampionLinks, testDeals, testHonours, testMercato, testOutbids, testPerf, testPlayerSheet, testRetirements, testSeasonClubs, testWithdrawnLogo, match et tournament OK ; testNationality échoue déjà avant (drapeaux absents dans le cloud). Aperçu Chromium du Roster vérifié.
- Reste à faire : Gauthier vérifie en jeu. Rien de commité.

## 02/12/2026 18:55 — Académies IA : promotions plus fréquentes et bilan rattrapé
- Demande : dans « Academy info », les orgs IA (Gentle Mates, Karmine Corp…) n'avaient promu personne.
- Causes : (1) le bilan n'enregistre les promotions IA que depuis aujourd'hui, et les anciennes n'étaient gardées nulle part ; (2) un jeune de 18 ans était vieilli (19 ans, départ libre) avant d'être regardé pour une promotion ; (3) roster plein : il fallait battre le moins bon pro de 2 points, rare dans une grosse org ; (4) 1 promotion max par intersaison ; Karmine Corp (projet jeune) trop pauvre pour fonder.
- Fichiers modifiés : sim/aiAcademies.js (promoteReady exporté : jusqu'à 2 promus, place en réserve si à 12 pts du moins bon, dernière chance à 18 ans avant l'entraînement ; seuils de fondation réduits pour un projet jeune), data/economy.js (ACADEMY.ai : reserveGap, promotionsPerSeason, youthProject), sim/academyRecords.js (backfillAiPromotions : promotions IA des anciennes sauvegardes retrouvées une fois via academyJoin + club formateur), sim/academyRecap.js (lance ce rattrapage à la 1re lecture), docs/design.md.
- Test : sim/testAiPromotions.js (nouveau) ; testAcademy, testAcademyLineup, testAcademyRecap, testMercato OK. Sur 12 saisons simulées : ~45 promus IA sur 15 académies (avant : ~25).
- Sauvegarde : backup/2026-12-02-promotions-ia/. Rien de commité.

## 02/12/2026 18:45 — Ambitions et objectifs des orgs selon le niveau réel
- Fichiers créés / modifiés : sim/ambition.js (nouveau : niveau réel d'une équipe, revue des mentalités), sim/objectives.js (objectif = le plus haut entre mentalité, rang de note et niveau réel ; revue des mentalités à chaque fenêtre ; ancienne sauvegarde revue une fois), data/economy.js (réglages AMBITION), sim/clubs.js (champ club.earned), sim/test.js (test contender adapté), sim/testAmbition.js (nouveau), docs/design.md (section 6), backup/2026-12-02-ambitions/
- Décisions prises : demande de Gauthier (« vraiment en fonction des joueurs, les orgs, leurs objectifs s'adaptent » : son MIBR double champion du monde à 94/87/89/87 était encore « Underdog · Qualify for a Major »). La mentalité ne venait que de l'argent et des événements financiers ; elle suit maintenant aussi le niveau. À chaque fenêtre de transferts : top 2 de la région à 86 de note d'équipe ou plus, ou avec un titre récent (Major ou Worlds sur les 3 dernières saisons), ou top 4 avec un titre récent → Super team, objectif « Win a Major or reach the Worlds top 4 » ; top 4 de la région ou Worlds joués la saison passée → au moins Contender, objectif au moins top 4 régional. Quand le niveau baisse, l'org retrouve sa mentalité d'origine (argent). Vaut pour toutes les orgs, IA et utilisateur ; les équipes sans org ont aussi l'objectif de leur niveau. Une sauvegarde en cours est revue au chargement : le bandeau du club change tout de suite. Aucun nouveau texte à traduire (libellés existants). Tests : sim/testAmbition.js (nouveau) et sim/test.js OK (12 saisons : 5 super teams, 20 contenders, 7 projets jeunes, 26 petits poucets à la fin).
- Reste à faire : Gauthier vérifie le bandeau de son club en jeu. Seuils réglables dans AMBITION (data/economy.js). Rien de commité.

## 02/12/2026 18:20 — Org retirée pour un an : son logo part avec elle
- Fichiers créés / modifiés : ui/logo.js (pas de logo pour une équipe dont l'org est retirée), data/careerStore.js (au chargement, une org retirée après le décès de son dirigeant reste sans org), sim/testWithdrawnLogo.js (nouveau), backup/2026-12-02-logo-retrait/
- Décisions prises : demande de Gauthier (« quand une structure quitte le jeu pour un an, le logo aussi il s'en va »). Lu comme : pendant l'année sans org, l'équipe joue sous un nom généré (« Lefty Esport ») et ne doit plus afficher le logo de l'org ; elle affiche ses initiales, et le logo revient quand l'org revient. Vaut pour la pause d'un an (événement financier) et le retrait après le décès du dirigeant, partout où un logo est affiché. Bug trouvé en route : après rechargement de la sauvegarde, une org retirée après le décès de son dirigeant redevenait une org (logo, drapeau, salaires) ; corrigé. Tests : sim/testWithdrawnLogo.js (nouveau, échoue sans la correction du chargement), sim/test.js, testAcademy, testAcademyLineup, testAcademyRecap, testAdaptation, testChampionLinks, testDeals, testHonours, testMercato, testOutbids, testPerf, testPlayerSheet, testRetirements, match et tournament OK ; testSeasonClubs (aléatoire) et testNationality (drapeaux absents dans le cloud) échouent déjà avant.
- Reste à faire : Gauthier vérifie en jeu. Si au contraire il voulait que le logo reste pendant l'année sans org, il suffit de retirer `team.withdrawn ||` dans ui/logo.js. Rien de commité.

## 02/12/2026 18:10 — Nouveau logo du jeu (ballon carbone et vert)
- Fichiers créés / modifiés : assets/brand/ (nouveau : rlm-icon-16, 32, 64, 96, 180, 192, 256, 512 en PNG, apple-touch-icon.png, rlm-logo-source.jpg = image d'origine), index.html (icône d'onglet en PNG à la place de favicon.svg, icône devant « RL Manager » dans la barre du haut, grand logo au-dessus du titre de l'écran de connexion), styles.css (.wordmark en ligne avec l'icône, .brand-icon, .title-logo, plus petit sur téléphone), backup/2026-12-02-logo/
- Décisions prises : demande de Gauthier (« enlève ce look IA »), puis il a refusé deux versions redessinées (aplats, puis vectoriel riche) et choisi son image Gemini (ballon en carbone avec bandes vertes, écusson RL, traînées lumineuses) : elle est utilisée telle quelle, découpée sur le carré arrondi (fond transparent autour) et déclinée en plusieurs tailles. L'ancien favicon.svg (ballon plat) reste dans le dossier mais n'est plus utilisé.
- Reste à faire : Gauthier vérifie l'onglet du navigateur et l'écran de connexion (Ctrl+F5 si l'ancienne icône reste en cache). Rien de commité.

## 02/12/2026 18:05 — Bilan de l'académie sur la fiche équipe (case « Info académie »)
- Fichiers créés / modifiés : sim/academyRecords.js (nouveau : titres du circuit et promus par équipe, career.academyRecords), sim/academyRecap.js (nouveau : récap lu par la fenêtre), ui/academyRecapModal.js (nouveau : case et fenêtre), sim/academy.js (titres notés après chaque événement du circuit et en fin de saison, promotions de l'utilisateur et des IA notées), ui/teamSheet.js (case « Info académie » dans l'en-tête), teams.css (styles de la case et de la fenêtre), core/locales/fr.js (25 textes), docs/design.md (section 5), sim/testAcademyRecap.js (nouveau), backup/2026-12-02-bilan-academie/
- Décisions prises : demande de Gauthier (« le nombre de titres remportés dans l'académie… une petite case info où tu peux cliquer et ça fait une nouvelle fenêtre, avec combien de joueurs ont été promus, lesquels, et leur saison actuelle »). Sur la fiche d'un club, une case « Info académie » (« 3 titres · 2 promus ») ouvre une fenêtre : Opens, Majors et Worlds académiques gagnés, titres par année, puis les promus avec l'année, l'âge et l'OVR de leur promotion, leur club actuel (ou agent libre, coach, retraité), âge, OVR et stats de la saison (en cours, sinon la dernière) ; un nom ouvre la fiche joueur, un club sa fiche. Vaut pour votre club et les académies IA ; sans académie, case grisée « Pas d'académie » ; une académie fermée garde son bilan (« Fermée »). Les titres et promotions sont rangés à part (career.academyRecords), donc l'archivage des vieilles saisons ne les efface pas. Vieille sauvegarde : seuls vos promus récents (academy.alumni) et le circuit de la dernière saison sont repris ; les titres plus anciens sont perdus. Tests : sim/testAcademyRecap.js (nouveau), sim/test.js, testAcademy, testAcademyLineup, testAdaptation, testChampionLinks, testDeals, testHonours, testMercato, testOutbids, testPerf, testPlayerSheet, testRetirements, match et tournament OK ; testSeasonClubs (aléatoire) et testNationality (drapeaux absents dans le cloud) échouent déjà avant.
- Reste à faire : Gauthier vérifie en jeu (clic sur un club, puis « Info académie »). Rien de commité.

## 01/12/2026 20:35 — Pop-up « Accord trouvé ! » quand une négociation de contrat réussit
- Fichiers créés / modifiés : sim/deals.js (nouveau : accords signés, file career.deals), ui/dealModal.js (nouveau : pop-up animée), deal.css (nouveau), sim/career.js (contrat signé au mercato pro et prolongation notés), sim/academy.js (jeune signé à l'académie noté, avec l'académie rivale battue), app.js (pop-up après « Surenchéri ! »), index.html (deal.css), core/locales/fr.js (14 textes), docs/design.md (section 1, à côté de « Surenchéri ! »), sim/testDeals.js (nouveau), backup/2026-12-01-accord-trouve/
- Décisions prises : demande de Gauthier (« quand il y a une négociation de contrat qui est réussie, fais une pop-up accord trouvé »). Même mécanique que « Surenchéri ! », en version positive : tampon vert « Accord trouvé ! » qui se pose (sans secousse), filet doré qui se trace, carte qui respire une fois, puis la fiche du contrat ligne par ligne (club vendeur → votre club, indemnité, salaire par saison en or, durée, poste, clause Remplaçant) et une phrase (« zen quitte Vitality et rejoint Karmine Corp. »). Mouvement réduit respecté. Trois cas : contrat signé au mercato pro (joueur ou coach, agent libre compris), prolongation en fin de contrat (joueur ou coach), jeune signé à l'académie (« Votre offre a battu l'enchère sous pli de l'académie X » s'il y avait un rival). Pas de pop-up pour les recrues proposées par la fenêtre ni les promotions de l'académie : il n'y a pas de négociation. Le message habituel sous le mercato reste affiché. Tests : sim/testDeals.js (nouveau), sim/test.js, testAcademy, testAcademyLineup, testAdaptation, testChampionLinks, testHonours, testMercato, testOutbids, testPlayerSheet, testSeasonClubs, match et tournament OK ; testRetirements OK 4 fois sur 5 (aléatoire, échoue aussi sur l'état d'avant) ; testNationality échoue déjà avant (drapeaux absents dans le cloud). Aperçu Chromium de la carte sans trou.
- Reste à faire : Gauthier vérifie en jeu (signer un joueur, prolonger un contrat ou recruter un jeune). Rien de commité.

## 01/12/2026 20:15 — Académie : choisir les titulaires et le banc du circuit académique
- Fichiers créés / modifiés : sim/academyCircuit.js (academyLineup tient compte des choix, ACADEMY_STARTERS, type AcademyRole), sim/academyShared.js (type Academy : roles), sim/academy.js (setAcademyRole, resetAcademyRoles, academyRoles, userAcademyLineup ; choix transmis au circuit), sim/career.js (actions setAcademyRoleAction, resetAcademyRolesAction), app.js (actions academyRole et resetAcademyRoles), ui/academyView.js (colonne « Rôle au circuit » avec menu Auto / Titulaire / Sur le banc, ligne « Alignement au circuit académique » et bouton « Revenir en Auto »), core/locales/fr.js (9 textes), docs/design.md (section 5, circuit académique), sim/testAcademyLineup.js (nouveau), backup/2026-12-01-titulaires-academie/
- Décisions prises : demande de Gauthier (« qu'on puisse choisir qui est titulaire dans l'académie et qui est bench »). Même principe que le Roster : chaque jeune est en Auto par défaut (les 3 meilleurs jouent). On peut en mettre jusqu'à 3 en Titulaire et n'importe lesquels Sur le banc ; les places libres sont complétées par les jeunes en Auto, puis par ceux sur le banc s'il n'y a pas assez de jeunes (jamais de place vide à cause du banc), puis par le coach d'académie. Choix modifiable à tout moment, gardé dans la sauvegarde (career.academy.roles). Un jeune promu, libéré ou parti à 19 ans perd son choix ; un jeune appelé en équipe première sur blessure garde le sien et redevient titulaire à son retour (sa place est complétée en attendant). Quand plus aucun choix ne reste, l'académie revient en Auto. Les académies IA restent en Auto. Le choix compte pour le niveau d'alignement, les points et les chances de +1 de potentiel (seuls les alignés en ont). Tests : sim/testAcademyLineup.js (nouveau), sim/test.js, testAcademy, testAdaptation, testChampionLinks, testHonours, testMercato, testOutbids, testPerf, testPlayerSheet, testRetirements, match et tournament OK ; testNationality (drapeaux absents dans le cloud) et testSeasonClubs (aléatoire) échouent aussi sur l'état d'avant.
- Reste à faire : Gauthier vérifie dans l'onglet Académie. Rien de commité.

## 01/12/2026 19:30 — Palmarès « World champions » : drapeaux et fiches joueurs cliquables, même pour les retraités et les coachs
- Fichiers créés / modifiés : data/people.js (nouveau : findPerson, findPersonByName, partagés par la fiche joueur et le palmarès), data/honours.js (championHistory renvoie { id, name } par joueur et coach au lieu du pseudo seul), ui/flag.js (personRefHTML ; nameWithFlagHTML et playerNameByIdHTML retrouvent aussi les retraités, coachs libres et jeunes), ui/overviewView.js (noms du palmarès cliquables), ui/playerSheet.js (findPerson déplacé dans data/people.js, toujours réexporté), sim/mortality.js (un coach qui décède garde sa nationalité), sim/testChampionLinks.js (nouveau), backup/2026-12-01-palmares-liens/
- Décisions prises : demande de Gauthier (« dans les World Champions, quand les joueurs sont à la retraite ou devenus coach, il n'y a plus leur drapeau, et aucun profil n'est cliquable »). Cause : le palmarès n'affichait que des pseudos, sans lien vers la fiche, et le drapeau n'était cherché que parmi les joueurs en activité. Maintenant chaque nom (titulaires, entrés en jeu, banc, coach) a son drapeau et ouvre la fiche joueur dès que la personne existe dans le jeu : en activité, coach en poste ou libre, jeune, ou retraité (fiche réduite). Titres de carrière : retrouvés par id, donc même après un changement de pseudo. Titres réels : retrouvés par pseudo ; le drapeau vérifié du palmarès (Liquipedia) reste prioritaire. Les légendes absentes du jeu (Kronovi, Kaydop, Turbopolsa…) gardent leur drapeau mais ne sont pas cliquables, faute de fiche. Aucun nouveau texte à traduire. Le test « drapeau de Atow (be) » n'échoue que lorsque le dossier flags/ n'est pas copié (tests lancés depuis le cloud) : flags/be.svg existe sur le PC, testNationality OK avec les drapeaux. Tests : sim/testChampionLinks.js (nouveau), testNationality, testPlayerSheet, testHonours, testPerf, testRetirements, testAdaptation, testMercato, testOutbids, testAcademy, sim/test.js, match et tournament OK ; testSeasonClubs échoue parfois (« idempotent », aléatoire, aussi sur l'état d'avant).
- Reste à faire : Gauthier vérifie dans l'onglet d'accueil (clic sur un champion du monde). Rien de commité.

## 01/12/2026 19:15 — Adaptation à une nouvelle région (langue), titulaires stables chez les IA
- Fichiers créés / modifiés : data/languages.js (nouveau : ADAPTATION, langues par nationalité et par région), sim/adaptation.js (nouveau : malus, progression, anciennes sauvegardes), sim/rating.js (malus dans la note de match), sim/lineup.js (malus dans la note d'équipe ; lineupScore, rememberStarters, recordSigningFee), data/playerRules.js (LINEUP_STABILITY), season/liveSeason.js (adaptation après chaque événement, titulaires retenus), sim/career.js (rattrapage à l'intersaison, titulaires retenus en début de saison simulée), sim/aiMarket.js et sim/transfers.js (indemnité notée à l'achat), data/careerStore.js (ancienne sauvegarde : tout le monde adapté), ui/playerSheet.js (ligne « Adaptation »), core/locales/fr.js (5 textes), docs/design.md (section 1), sim/testAdaptation.js (nouveau), backup/2026-12-01-adaptation-lineup/
- Décisions prises : demande de Gauthier (« si un Saoudien vient en Europe, il a du mal à s'adapter au niveau langue… ça vient avec le temps » ; « les grosses équipes arrêtent de bench les joueurs parce qu'ils ont un d'overall de moins »). 1) Au départ, chacun est adapté à la région où il joue. Un joueur qui joue dans une autre région perd 3 points de note de match sans langue commune (Saoudien en Europe), 1 point s'il parle une langue de la région (Brésilien en Europe : portugais ; l'anglais compte comme langue commune en EU, NA, OCE, SSA et APAC). Le malus baisse de 8 % après chaque Open, Major, LCQ et Worlds et de 20 % à l'intersaison : adapté en une saison, puis plus jamais de malus dans cette région. Pas de malus pour les coachs ; le malus ne change pas le choix des titulaires. Fiche joueur : « Adaptation (EU) : Barrière de la langue, adapté à 40 %, −1,8 de note en match ». 2) En rôle Auto, un titulaire en place a +1,5 pour garder sa place et une recrue a + indemnité/100 (au plus +2) : un remplaçant doit dépasser nettement le titulaire, une recrue à 330 K$ n'est pas mise au banc pour 2 points. Vaut aussi pour l'équipe de l'utilisateur en Auto. Tests : sim/testAdaptation.js (nouveau), sim/test.js, testMercato, testAcademy, testHonours, testOutbids, testPlayerSheet, testPerf, match et tournament OK ; testRetirements et testSeasonClubs échouent parfois (aléatoire, aussi sur l'état d'avant) ; sim/testNationality.js échoue déjà avant (« drapeau de Atow (be) »).
- Reste à faire : Gauthier vérifie en jeu (fiche d'un joueur recruté dans une autre région, lineup d'une grosse équipe IA). Réglages modifiables : ADAPTATION (data/languages.js), LINEUP_STABILITY (data/playerRules.js). Rien de commité.

## 01/12/2026 19:05 — Club de chaque saison dans l'historique de la fiche joueur
- Fichiers créés / modifiés : sim/seasonClubs.js (nouveau : noteClub, clubsOf, backfillSeasonClubs), sim/stats.js et match/gameRecorder.js (club noté à chaque manche), data/careerStore.js (reconstitution au chargement d'une ancienne sauvegarde), ui/playerSheet.js (colonne « Club » de l'historique), playerSheet.css (.ps-club, .ps-guess), core/locales/fr.js (1 texte), sim/testSeasonClubs.js (nouveau), backup/2026-12-01-club-saisons/
- Décisions prises : demande de Gauthier (« dans le récap des joueurs, mets le club où ils étaient dans les saisons passées »). La fiche joueur a une colonne « Club » entre Saison et Matchs : logo + nom cliquable (fiche équipe). Le club est enregistré dans les stats de saison du joueur (players[id].teamIds), à chaque manche jouée ; s'il change en cours de saison (transfert, prêt), les clubs s'enchaînent avec une flèche. L'archivage des vieilles saisons garde ces stats telles quelles, donc le club reste. Anciennes sauvegardes : au chargement, club sûr pour les trophées individuels et les champions du monde ; sinon estimé (club de la saison suivante, ou club actuel / dernier club du retraité), marqué « ≈ » avec une infobulle. Un agent libre sans club connu affiche « - ». Une équipe reprise par une nouvelle structure garde son ancien nom dans l'historique (state.formerTeams). Tests : sim/testSeasonClubs.js (nouveau), sim/test.js, testAcademy, testHonours, testMercato, testOutbids, testPerf, testPlayerSheet, testRetirements, match et tournament OK ; sim/testNationality.js échoue déjà avant (« drapeau de Atow (be) »).
- Reste à faire : Gauthier vérifie en jeu (fiche d'un joueur avec plusieurs saisons). Rien de commité.

## 01/12/2026 19:05 — Circuit académique sur la droite de l'onglet Académie, pop-up « Surenchéri ! »
- Fichiers créés / modifiés : ui/academyView.js (circuit dans une colonne à droite, aussi sans académie), styles.css (.academy-grid, .academy-side), sim/outbids.js (nouveau : surenchères perdues, file career.outbids), ui/outbidModal.js (nouveau : pop-up animée), outbid.css (nouveau), sim/academy.js (enchère sous pli perdue notée), sim/career.js (phase 3 : joueurs en discussion signés par une IA notés), app.js (pop-up après les retraites), index.html (outbid.css), core/locales/fr.js (7 textes), sim/testOutbids.js (nouveau), docs/design.md (sections 1 et 7), backup/2026-12-01-circuit-surenchere/
- Décisions prises : demande de Gauthier (« le circuit académique, mets-le sur la droite, parce que tout en bas c'est nul » ; « quand tu te fais outbid par une équipe, fais une pop-up »). 1) Dans l'onglet Académie, le circuit n'est plus en bas : il est dans une colonne à droite des jeunes, qui reste visible en faisant défiler (classement top 8 + votre ligne, résultats des événements avec votre place, bouton « Voir tout le circuit »). Elle s'affiche aussi sans académie (sans points ni « Votre place »). Sous 70rem de large (téléphone, petite fenêtre), la colonne passe sous le contenu. L'onglet Circuit académique reste tel quel. 2) Pop-up « Surenchéri ! » dans le style des autres (tampon OUTBID qui s'écrase et fait trembler la carte, barre de votre offre puis celle du rival qui la dépasse, logo du rival ; ton rouge, mouvement réduit respecté). Deux cas : enchère sous pli perdue à l'académie (offre du rival secrète : barre hachurée « Offre secrète ») et, au mercato pro, un joueur avec qui vous négociiez encore (club d'accord, contre-offre ou trio à convaincre, sans contrat signé) signé par une IA pendant la phase 3, avec l'indemnité qu'elle a payée. Une carte par surenchère, la file attend la fermeture des autres pop-ups. Tests : sim/testOutbids.js (nouveau), sim/test.js, testAcademy, testHonours, testPlayerSheet, testRetirements, testPerf, match et tournament OK ; testMercato OK sauf 1 passage sur 6 (« aucun trio du top 4 figé 7 saisons », aléatoire, déjà vu avant ce changement) ; sim/testNationality.js échoue déjà avant (« drapeau de Atow (be) »). Aperçu Chromium (anglais, français, mobile) sans erreur JS.
- Reste à faire : Gauthier vérifie en jeu (onglet Académie, et une enchère perdue ou la fin d'un mercato). Au mercato pro, l'IA ne peut surenchérir qu'en phase 3 (après « Terminer mon mercato ») : pendant la phase 2, aucune IA n'achète.

## 01/12/2026 18:50 — Retraites : pop-up d'adieu animée et récap de l'intersaison (joueurs et coachs)
- Fichiers créés / modifiés : sim/retirements.js (nouveau : récap des retraites, ce que devient chaque retraité), ui/retirementModal.js (nouveau : pop-up d'adieu du club), ui/retirementBoard.js (nouveau : récap « Retraites »), retirement.css (nouveau), sim/testRetirements.js (nouveau), sim/offseason.js (fiche de retraité avec saisons pro, nationalité, coaching ; coachs libres retraités dans le rapport), sim/coaches.js (ageCoachPool renvoie les coachs libres qui arrêtent), ui/marketView.js (bouton « Retraites » à la place de la simple ligne), app.js (pop-up après les événements de club), index.html (retirement.css), transferBoard.css (pseudo des cartes en petit : corrigé, aussi dans « Qui va où ? »), core/locales/fr.js (31 textes), docs/design.md (section 1, Retraite), backup/2026-12-01-retraites/
- Décisions prises : demande de Gauthier (« une pop-up de retraite quand c'est un joueur de ton équipe, et comme le récap des transferts mais pour les retraités, avec ce qu'ils deviennent ; les coachs aussi peuvent être retraités »). La retraite des coachs (dès 50 ans) et la reconversion joueur → coach existaient déjà (sections 1 et 7) : règles inchangées. Pop-up d'adieu à la fenêtre d'après-Worlds, après les événements de club, une carte par joueur ou coach du club qui arrête : maillot au pseudo qui monte sous un projecteur doré, âge, OVR final, saisons en pro, dernier club et « La suite » (retraite complète, coach libre que vous pouvez engager, coach engagé par un club). Récap façon « Qui va où ? » : votre club en tête, filtre région / toutes régions, joueurs puis coachs, ce que devient chacun d'après l'état actuel du jeu ; ouvert par le bouton « Retraites » de l'onglet Transfer window et par « Toutes les retraites » sur la pop-up. Pas d'ouverture automatique du récap (déjà deux pop-ups à l'intersaison). Tests : sim/testRetirements.js (nouveau, 10 saisons + coachs vieillis), sim/test.js, testAcademy, testMercato, testHonours, testPlayerSheet, testPerf, match et tournament OK ; sim/testNationality.js échoue déjà avant ce changement (« drapeau de Atow (be) »). Aperçu Chromium (anglais, français, mobile) sans erreur JS.
- Reste à faire : les 50 coachs réels ont 16 à 30 ans au départ, donc aucun ne part avant 20 à 30 saisons de carrière ; si Gauthier veut voir des coachs arrêter plus tôt (reconversion hors esport), ajouter une petite chance avant 50 ans dans COACH_GROWTH. Les retraités d'une sauvegarde existante n'ont pas de saisons pro ni de nationalité enregistrées (affichage sans ces champs). Gauthier vérifie la pop-up en jeu à la prochaine intersaison.

## 01/12/2026 18:40 — Onglet Circuit académique (visible même sans académie)
- Fichiers créés / modifiés : ui/circuitView.js (nouveau : onglet Circuit académique), sim/academy.js (circuitOverview : académies engagées avec région, niveau et points, événements joués et à venir, saison précédente ; la région est ajoutée aux équipes du circuit), sim/academyCircuit.js (type AcademySquad : région), ui/tabs.js (onglet « circuit »), index.html (bouton et panneau « Academy circuit » après Academy), app.js (onglet dessiné à l'ouverture, comme les autres), ui/academyView.js (bouton « Voir tout le circuit »), core/locales/fr.js (11 textes), sim/testAcademy.js (bloc 10), docs/design.md, backup/2026-12-01-onglet-circuit/
- Décisions prises : demande de Gauthier (« est-ce qu'il y a moyen de voir ce circuit même quand t'as pas d'académie ? sinon un onglet »). Le circuit existait déjà mais n'était visible que dans l'onglet Académie. Il est unique, toutes régions confondues (pas un circuit par région), et ne se joue qu'à partir de 2 académies avec des jeunes. Le nouvel onglet montre : les règles, le nombre d'académies et de régions, le classement (org, région, jeunes, coach, niveau, points), les résultats de la saison (vainqueur, 2e, 3e, nombre d'académies, votre place), les événements encore à jouer et la saison précédente (top 8 gardé dans l'historique). Sans assez d'académies, il explique pourquoi rien ne se joue. Tests : sim/testAcademy.js, sim/test.js, testMercato, testPerf, testPlayerSheet, testHonours, match et tournament OK.
- Reste à faire : en première saison d'une carrière, aucune org IA n'a encore d'académie (elles en fondent à l'intersaison) : le circuit commence en général à la 2e saison, sauf si Gauthier veut des académies IA dès le départ. Gauthier vérifie l'onglet en jeu.

## 01/12/2026 18:35 — Jeu lent : plantage des malades, sauvegarde allégée et envoyée en arrière-plan, onglets dessinés à l'ouverture
- Fichiers créés / modifiés : sim/injuries.js (advanceInjuries : un joueur malade sans blessure faisait planter la fin d'étape), data/historyArchive.js (nouveau : archivage des anciennes saisons), sim/career.js (applySeason archive les saisons d'avant la dernière), data/careerStore.js (restoreWorld allège les anciennes sauvegardes au chargement), core/saveQueue.js (nouveau : file de sauvegarde en arrière-plan), core/auth.js (saveCareer ne bloque plus l'écran, flushSaves, isSaving), app.js (seul l'onglet affiché est redessiné, les autres à leur ouverture ; sauvegarde vidée avant la déconnexion ; confirmation du navigateur si on ferme pendant un envoi), ui/seasonFlow.js et ui/viewer.js (plus d'attente de la sauvegarde), sim/testPerf.js (nouveau), backup/2026-12-01-perf/
- Décisions prises : demande de Gauthier (« le jeu est très lent, trouve pourquoi et optimise »). Causes mesurées (banc Node + Chromium, sauvegarde de 8 saisons) : 1) chaque clic (résultat d'un match, étape, action de mercato) attendait l'envoi de toute la carrière à Supabase avant de redessiner, environ 1,7 s par clic avec 2,9 Mo à 8 saisons ; 2) la sauvegarde grossissait de 300 Ko par saison, car chaque saison gardait tous ses matchs (phases suisses, brackets, LCQ) alors que seule la dernière saison est relue en détail ; 3) render() redessinait les 9 onglets (dont All players, 470 lignes) à chaque action ; 4) plantage : un joueur malade (maladie longue) sans blessure faisait planter advanceInjuries, la saison restait bloquée sur « Jouer l'étape ». Corrections : saisons archivées (classements des Opens, Majors et Worlds, points de Major, stats des joueurs, intersaison gardés ; palmarès, Overview, fiche joueur et bilan des régions identiques, vérifié par test), sauvegarde 2,2 fois plus légère (1,3 Mo à 8 saisons, environ 100 Ko par saison au lieu de 300) ; sauvegarde envoyée en arrière-plan, un envoi à la fois, les demandes faites pendant un envoi regroupées ; affichage après un clic de saison : 1,7 s → 0,02 à 0,15 s. Tests : sim/test.js, testAcademy, testHonours, testMercato, testNationality, testPlayerSheet, testPerf, match et tournament OK ; parcours Chromium (onglets, mercato, saison) sans erreur, HTML des onglets identique avant/après.
- Reste à faire : l'onglet All players met encore ~150 ms à s'afficher la première fois (mise en page d'un tableau de 470 lignes) ; pagination possible si Gauthier le veut. Les logos PNG (jusqu'à 330 Ko pour une icône de 24 px) pourraient être réduits pour le premier chargement. La sauvegarde reste envoyée en entier à chaque action (en arrière-plan) : à surveiller au-delà de 20 saisons.

## 30/11/2026 19:00 — Onglet Académie (prospects, OVR, potentiel et parcours)
- Fichiers créés / modifiés : ui/academyView.js (nouveau : onglet Académie), index.html (bouton et panneau « Academy » après Roster), ui/tabs.js (onglet « academy »), ui/clubProjectsView.js (ne garde que les primes sous le Roster), ui/academyGuide.js (« onglet Académie » au lieu de « onglet Roster »), app.js (renderAcademy, pastille, runClubAction partagé), styles.css (lignes de parcours), sim/academyShared.js (markJoined, addAlumnus), sim/academyCircuit.js (résultats notés dans p.academyLog), sim/aiAcademies.js et sim/academy.js (arrivée notée à la signature, anciens notés à la promotion, la libération et le départ à 19 ans), sim/testAcademy.js, core/locales/fr.js (27 textes), docs/design.md, backup/2026-11-30-onglet-academie/
- Décisions prises : demande de Gauthier (« un onglet académie où on peut voir les prospects, leur OVR, pot ainsi que leurs parcours »). L'onglet montre : les jeunes avec OVR, potentiel, arrivée (année et âge), progression depuis l'arrivée, bilan du circuit (événements, victoires, meilleure place) et un « Parcours de… » dépliable saison par saison ; le coach d'académie ; les prospects de moins de 13 ans visibles toute l'année (offres seulement pendant une fenêtre) avec « En ranked depuis » et l'académie IA rivale ; les jeunes talents pendant une fenêtre ; le circuit de la saison avec le classement des académies ; les anciens (30 au plus) avec leur club et OVR actuels. Pastille sur l'onglet quand un titulaire blessé peut être remplacé par un jeune. Les primes de performance restent sous Roster. Effectif illimité du fil réserve/prêts gardé (promotion sans limite de roster). Tests sur la version fusionnée : sim/testAcademy.js, sim/test.js, sim/testMercato.js, sim/testPlayerSheet.js, match et tournament OK ; aperçu Chromium (anglais, français, mobile) sans erreur JS.
- Reste à faire : les jeunes déjà en académie dans une sauvegarde existante n'ont pas de date d'arrivée (« – ») ; leur parcours au circuit se remplit à partir de maintenant. Gauthier vérifie l'onglet en jeu.

## 30/11/2026 11:05 — Réserve, clause Remplaçant et prêts (cahier des charges, section 3)
- Fichiers créés / modifiés : sim/loans.js (nouveau : prêts, part des salaires 60/40, prêts IA, retour en fin de saison), sim/lineup.js (squadOf : 3 titulaires + 1 remplaçant + réserve, rôles choisis ; rewardedIds), sim/transfers.js (clause Remplaçant dans l'offre et la prolongation, wouldStart, setSquadRole, loanHosts, loanOut, effectif illimité, réserve IA de 1 au lieu de libérer, joueur prêté pas à vendre), sim/career.js (cash prizes et titres seulement pour 3 + 1 + coach, salaires avec prêts, fin des prêts avant l'intersaison, prêts IA à chaque fenêtre, changeSquadRole, loanPlayer), sim/aiMarket.js (masse salariale avec prêts, prêtés pas achetables, reconstruction qui renvoie le prêté chez lui), sim/offseason.js (réserve sans résultat Worlds ni boost), sim/academy.js et ui/clubProjectsView.js (promotion possible avec un roster plein), data/playerRules.js (SQUAD_ROLES, CONTRACT_TALKS.benchFactor), data/economy.js (LOANS, PRIZE_SHARES 5), ui/homeView.js (onglet Roster : choix du rôle, joueurs prêtés ailleurs), ui/marketView.js (case « Clause Remplaçant », colonne Rôle, bouton Prêter), ui/teamSheet.js, ui/rostersView.js, ui/seasonFlow.js (bloc Réserve, mention « Prêté par X »), ui/transferBoard.js (raison « Prêt »), app.js, styles.css, teams.css, liveMatch.css, core/locales/fr.js (31 textes), sim/test.js, docs/design.md (section 1 « Effectif, réserve et prêts », partage des cash prizes), backup/2026-11-30-reserve-prets/
- Décisions prises (recommandations validées par le coordinateur, réglables dans data/economy.js et data/playerRules.js) : 1) clause Remplaçant = −25 % de salaire, il ne joue que si un titulaire est blessé ; un joueur qui serait titulaire (OVR au-dessus du 3e titulaire) la refuse. 2) Rôles automatiques par OVR, et pour l'équipe de l'utilisateur un choix Auto / Titulaire / Remplaçant / Réserve dans l'onglet Roster. 3) Réserve : salaire entier, pas de match, pas de titres ni cash prizes, progression avec l'âge sans le résultat Worlds ; les IA gardent au plus 1 joueur en réserve au lieu de libérer. 4) Prêt jusqu'à la fin de la saison, sans rappel ; le prêté peut être titulaire chez l'hôte. 5) L'utilisateur prête sa réserve à une IA qui le veut ; les orgs IA prêtent leur réserve à une équipe plus pauvre de leur région (50 % par fenêtre). 1 prêté à la fois par club, salaire 60 % prêteur / 40 % hôte, ni titres ni cash prizes pour le prêté. Cash prizes partagés à parts égales entre les membres récompensés (5 au plus). Code écrit dans la nuit (PC hors ligne), fusionné ce matin avec les fils mercato en 3 phases, académie, section 7 et fiche joueur : prêts IA ajoutés en phase 1, bouton « Mettre sur la liste » gardé à côté de « Prêter », promotion d'académie sans limite de roster. Tests sur la version fusionnée : sim/test.js OK (3 passages, nouveau bloc effectif/clause/prêts), testMercato OK (2), testAcademy OK, testHonours OK, match et tournament OK.
- Reste à faire : Gauthier vérifie dans sa carrière (onglet Roster et fenêtre de transferts) et ajuste les réglages ; les IA ne prêtent pas à l'utilisateur (à ajouter s'il le veut) ; sim/testNationality.js (« drapeau de Atow (be) ») et sim/testPlayerSheet.js (« historique des saisons affiché ») échouent déjà sans ce changement.

## 30/11/2026 11:00 — Mercato en 3 phases, liste des transferts, envies de départ, rotation des gros rosters
- Fichiers créés / modifiés : sim/morale.js (nouveau), sim/testMercato.js (nouveau), data/economy.js (MERCATO_PHASES, TRANSFER_LIST, MORALE, ROSTER_ROTATION, NEW_ORG_TARGET, DYNAMIC_GOALS, WITHDRAWAL), sim/aiMarket.js (runAiReactions, staleRosters, top 3 des nouvelles orgs, joueurs listés), sim/career.js (openWindow en phases, finishUserWindow, toggleListed, answerExit, retour des orgs après les trophées), sim/transfers.js (prix et offres des listés, filtre listés, pertes pour la phase 3, refus de prolonger), sim/recruiting.js (raison « stale »), sim/objectives.js (refreshGoals), sim/clubEvents.js (retrait d'un an, nom généré, rachat d'un roster), sim/clubs.js (renameTeam), sim/rating.js (malus des départs refusés), sim/nationality.js (drapeau neutre), data/careerStore.js (noms gardés au chargement), season/liveSeason.js, ui/marketView.js, ui/transferBoard.js, ui/clubEventModal.js, app.js, core/locales/fr.js, docs/design.md (section 6), backup/2026-11-30-mercato-3-phases/
- Décisions prises : section 4 du cahier des charges, avec les recommandations validées par le coordinateur (Gauthier peut les ajuster) : rotation = roster figé 2 saisons dans le top 4 → change 9 fois sur 10 ; demande refusée = −0,5 de note d'équipe et pas de prolongation ; joueur listé −20 % et 2× plus d'offres ; nom orgless = meilleur joueur + « Esport », retour avec son trio s'il est top 8 sinon le meilleur roster sans org ; retrait au hasard 1 %/saison ; « Alcadia » = Al Qadsiah (déjà 1 000/1 800 K$, Endpoint 250/150). Champs joueur p.morale, p.wantsOut, p.exitDecision, p.transferListed (lus par la fiche joueur). Tests : sim/test.js OK (×6), sim/testMercato.js OK (×6), match et tournoi OK. ; l'intersaison des académies passe après les événements des clubs (une org qui se retire ferme son académie tout de suite)
- Reste à faire : vérifier l'écran du mercato en jeu ; régler les valeurs avec Gauthier (moral, 1 %, −2/−5 de la rotation) ; les « objectifs revus » sont nombreux (≈ 45 par fenêtre), à calmer si l'affichage gêne.

## 30/11/2026 11:00 — Régens de 11-12 ans dès le début de la carrière
- Fichiers créés / modifiés : sim/regens.js (startingProspects), app.js (nouvelle carrière), sim/testAcademy.js, docs/design.md (section « Académies et scouting »), backup/2026-11-30-regens-depart/
- Décisions prises : Gauthier a dit oui. À la création d'une carrière, un régen par équipe dans sa région (une équipe sur deux à 11 ans, l'autre à 12 ans avec une saison de ranked). Simulation de 20 saisons : OVR moyen des titulaires 69 à la saison 8 et 73 à la saison 12, comme avant le passage des régens à 11 ans (avant cet ajout : 66 et 69,5). Deux régens par équipe donnaient trop (73 et 77), écarté. Tests sim/test.js et sim/testAcademy.js OK.
- Reste à faire : rien ; les carrières déjà commencées ne reçoivent pas ces régens (seulement les nouvelles).

## 30/11/2026 10:55 — Académie et scouting (section 5 du cahier des charges)
- Fichiers créés / modifiés : sim/academyShared.js, sim/aiAcademies.js, sim/academyCircuit.js, sim/testAcademy.js (nouveaux), sim/academy.js, sim/career.js, season/liveSeason.js, data/economy.js (ACADEMY), data/playerRules.js (REGEN_NORMAL), sim/regens.js, data/careerStore.js, ui/clubProjectsView.js, ui/academyGuide.js, app.js, core/locales/fr.js, docs/design.md (section « Académies et scouting »), backup/2026-11-30-academie-scouting/
- Décisions prises : académie à 500 000 + 100 000 par saison, plus de seuil de 5 M ; coach d'académie (2e coach, pris aux coachs libres) ; académies des orgs IA riches (revenus 600 K, trésorerie 1,2 M, 35 % par intersaison, 1 prospect signé par saison, promotion des jeunes prêts) ; régens dès 11 ans (15-16 d'OVR, niveau d'avant à 13 ans) ; liste des prospects de moins de 13 ans avec enchère sous pli face à l'académie IA la plus riche de la région (offres 5/10/20 K) ; 18 ans maximum en académie, promotion pro à 13 ans minimum ; circuit académique (6 Opens, 2 Majors, Worlds) joué après chaque étape RLCS, potentiel seulement ; promotion d'urgence sur blessure d'un titulaire, quel que soit l'âge, retour à la guérison et toujours avant un mercato ou l'intersaison ; tuto mis à jour. Tests : sim/test.js, sim/testAcademy.js, match et tournoi OK ; aperçu Chromium (anglais, français, mobile) sans erreur JS.
- Reste à faire : OVR moyen des titulaires plus bas de 2-3 points vers les saisons 8-12 (régens 2 ans plus tard en pro), revenu au niveau d'avant après 16 saisons ; Gauthier dit s'il veut des régens de 11-12 ans dès le début de carrière. Vérifier dans une vraie carrière connectée.

## 30/11/2026 10:50 — Palmarès : Worlds et Régionales comptés (cahier des charges, section 2)
- Fichiers créés / modifiés : data/regionalChampions.js (nouveau), data/honours.js (championOrgs, worldsOf, majorsOf, regionalsOf), ui/overviewView.js (tableau des orgs les plus titrées), ui/teamSheet.js (Régionales gagnées), core/locales/fr.js, data/nationalities.js (46 orgs historiques), sim/testHonours.js (nouveau), docs/design.md (section 13), backup/2026-11-30-palmares-regionales/
- Décisions prises : Gauthier a validé les options recommandées. Tableau Worlds | Majors | Régionales | Total (Total = somme des trois, infobulle réels + carrière), classement Worlds puis Majors puis Régionales. Régionales = anciennes Régionales (Seasons 2 à X, événements régionaux 2021-23) + Opens (2024-2026) : 307 titres réels de toutes les régions relevés sur Liquipedia ; Opens de carrière comptés dès qu'ils sont joués. Season 1 (simples qualifications), RLRS, The Grid, 1v1 et 2v2 non comptés. Top 5 réel : Team BDS, Team Vitality, NRG, Team Falcons, Dignitas.
- Reste à faire : Gauthier vérifie l'affichage en jeu.

## 30/11/2026 10:45 — Fiches joueurs cliquables (cahier des charges, section 6)
- Fichiers créés / modifiés : ui/playerSheet.js (nouveau), playerSheet.css (nouveau), data/playerPhotos.js (nouveau), tools/fetchPhotos.ps1 (nouveau), sim/testPlayerSheet.js (nouveau), 2_travail/preview-player-sheet.html (aperçu hors connexion), ui/flag.js (playerNameHTML cliquable, playerNameByIdHTML), ui/marketView.js (traitHTML exporté, canTarget, focusMarketOn, focusRenewal), ui/homeView.js (AWARD_LABELS exporté, trophées de saison cliquables), ui/liveMatchView.js (tableau des stats du match), ui/seasonFlow.js (nom du coach), app.js (initPlayerLinks), index.html (playerSheet.css), core/locales/fr.js (40 textes), docs/design.md (section 9), backup/2026-11-29-fiches-joueurs/
- Décisions prises : tous les pseudos (effectif, All players, All rosters, fiche équipe, mercato, transferts IA, leaders, trophées, académie, saison en direct) ouvrent une fiche : photo ou avatar, drapeau, attributs, contrat, moral, historique de carrière. Bouton Négocier/Recruter qui ouvre l'onglet Transfer window ciblé sur le joueur, seulement s'il est recrutable dans cette fenêtre ; joueur du club : prolongation si elle est en attente. Moral lu dans p.morale / p.wantsOut / p.transferListed, champs que le fil mercato va poser (50 neutre tant qu'ils n'existent pas). Photos : seules les licences libres ; Commons et Wikidata n'ont qu'une photo libre d'un joueur du jeu (Vatira, domaine public) ; Liquipedia écarté (licences variables). Les autres ont une silhouette avec le logo de l'équipe. Tests : sim/testPlayerSheet.js OK (3 passages), sim/test.js OK, sim/testNationality.js OK ; captures de la fiche vérifiées (bureau et mobile).
- Reste à faire : lancer `powershell -ExecutionPolicy Bypass -File tools\fetchPhotos.ps1` pour télécharger la photo de Vatira ; plus de photos possibles via les photos RLCS en domaine public de Michał Konkol (Flickr « ishootesport »), à identifier joueur par joueur.

## 29/11/2026 22:30 — Compétitions, tirages et classements (cahier des charges, section 1)
- Fichiers créés / modifiés : data/honours.js (départ 2027), season/config.js (barème officiel des Opens, LCQ_COUNT, UPSETS), season/qualification.js (lcqRegions), season/series.js (drawEventForm, forme d'événement), season/seasonRunner.js (forme par événement, run.hot, LCQ des 4 meilleures régions), tournament/core.js (shuffle, drawBracketKeys, playoffKeys, drawGroups avec rng), tournament/swiss.js (appariements aléatoires par bilan), tournament/formats/playoffs.js (DRAWS), tournament/formats/open.js, lcq.js, major.js, worlds.js (tirages, doublons de lignes retirés), tournament/test.js (tests des tirages et des LCQ), ui/bracketSapin.js (arbre Top 8 pour le LCQ), ui/qualificationView.js (bilan des régions en haut, classements Major et Worlds séparés), ui/regionReviewView.js (années au lieu de « saison N »), ui/seasonFlow.js (deux classements, « En état de grâce »), ui/homeView.js et ui/overviewView.js (commentaires), styles.css, liveMatch.css, core/locales/fr.js, docs/design.md (section 12), 2_travail/simulation-exploits.mjs, backup/2026-11-29-competitions/
- Décisions prises : règles officielles RLCS 2026 vérifiées (Dignitas, rocketleague.com) : les quotas du jeu étaient déjà justes pour les Majors et les 16 qualifiés aux points des Worlds ; seuls changent les LCQ, attribués aux 4 meilleures régions de la saison (au lieu d'EU/NA/MENA/SAM figés), et le barème des Opens (15/10/7/7/5/5/3/3/2/1). Bug du live bracket LCQ : l'arbre double élimination était affiché pour un Top 8, donc « À déterminer » partout. Tirages : suisse 100 % aléatoire à bilan égal, playoffs par chapeaux sans chemin figé, groupes tirés au sort par chapeau avec la règle « pas deux équipes d'une même région » gardée. Exploits : 2,5 % par équipe hors top 3 et par événement, +7 à +12 de note (mesures dans docs/design.md section 12). Tests : tournament, match et sim/test.js OK.
- Reste à faire : Gauthier vérifie l'onglet Qualification et un LCQ en direct ; une sauvegarde en cours affiche désormais ses saisons un an plus tard (saison 1 = 2027).

## 29/11/2026 17:25 — Drapeaux du palmarès (orgs les plus titrées, champions du monde)
- Fichiers créés / modifiés : data/nationalities.js (HISTORIC_ORG_NATIONALITY, HISTORIC_PLAYER_NATIONALITY, Team BDS en Suisse), sim/nationality.js (orgNationalityByName, nationalityByName), ui/flag.js (orgFlagByName, nameWithFlagHTML), ui/teamSheet.js (teamLinkHTML : drapeau aussi pour une org disparue du jeu), ui/overviewView.js (joueurs et coachs des effectifs sacrés), flags/ch.svg, sim/testNationality.js, 2_travail/check-flags-html.mjs, docs/design.md, backup/2026-11-29-drapeaux-palmares/
- Décisions prises : à la demande de Gauthier, drapeaux sur les tableaux de l'accueil. 18 orgs et noms d'équipe du palmarès hors jeu (iBUYPOWER, FlipSid3, Northern Gaming, Gale Force, Method, Dignitas, Cloud9, Moist, The Ultimates…) et 29 joueurs ou coachs historiques (Kaydop, Turbopolsa, Kronovi, Scrub Killa…) relevés sur Liquipedia. Team BDS passe en Suisse (siège Liquipedia) au lieu de la France. G2 et G2 Stride : drapeau européen. Tests : sim/testNationality.js (chaque org et joueur du palmarès a un drapeau) OK, sim/test.js OK.
- Reste à faire : rien.

## 29/11/2026 17:35 — Drapeaux des joueurs, coachs et orgs
- Fichiers créés / modifiés : data/nationalities.js (nouveau), sim/nationality.js (nouveau), ui/flag.js (nouveau), flags/ (62 drapeaux SVG flag-icons + LICENSE.txt), sim/testNationality.js (nouveau), 2_travail/check-flags-html.mjs, sim/regens.js, sim/coaches.js (createCoach), data/loader.js, data/careerStore.js (restoreWorld), data/players.js (typedef), ui/teamSheet.js (teamLinkHTML, fiche), ui/rostersView.js, ui/teamPicker.js, ui/homeView.js (effectif, leaders, All players), ui/marketView.js, ui/seasonFlow.js, ui/transferBoard.js, ui/clubProjectsView.js, styles.css (.flag), docs/design.md (section 1), backup/2026-11-29-drapeaux/
- Décisions prises : drapeau en image SVG devant chaque pseudo et chaque nom d'équipe (les emojis drapeaux ne s'affichent pas sous Windows) ; nom du pays en infobulle, dans la langue du jeu. Nationalités réelles Liquipedia pour les 399 joueurs et coachs de teams.json (Atow Belgique, Vatira, zen et Ferra France…), homonymes vérifiés (diaz brésilien, juicy français, Misty australien côté OCE). 26 sans page Liquipedia : nationalité de leurs coéquipiers. Orgs : pays du siège (Gentle Mates France, Falcons Arabie saoudite, Gen.G Mobil1 Racing États-Unis…), G2 drapeau européen, 28 nouvelles orgs couvertes. Équipe sans org : drapeau partagé par au moins deux joueurs, sinon rien. Régens et coachs générés : nationalité plausible de la région, fixée à la création. Anciennes sauvegardes : nationalité ajoutée au chargement. Tests : sim/testNationality.js OK, sim/test.js OK, match et tournoi OK.
- Reste à faire : Gauthier vérifie l'affichage en jeu ; Shadow (The Punishers), red (Totem) et Drew (Unity) ont des homonymes sur Liquipedia sans page claire, nationalité estimée.

## 29/11/2026 17:20 — Tests des coachs : deux échecs rares corrigés
- Fichiers créés / modifiés : sim/test.js
- Décisions prises : 1) « coachs au même nom » : les doublons venaient de vrais homonymes (Misty OCE et Misty APAC) ou de régens au même nom devenus coachs après leur retraite, donc de personnes différentes. Le contrôle d'unicité des noms ne porte plus que sur les coachs générés (« Coach X ») ; les ids restent tous uniques. 2) « des équipes sans coach recrutent » (environ 6 % des passages) : les 16 orgs sans coach ont un petit budget, donc 35 % de chances chacune de chercher, et parfois aucune ne cherchait. Le test force la recherche. Aucun changement du jeu. 64 passages de sim/test.js : 64 OK.
- Reste à faire : rien.

## 29/11/2026 17:15 — Pépites à 10 %, coaching des retraités, notes des coachs réels
- Fichiers créés / modifiés : data/playerRules.js (REGEN_NORMAL, RETIRED_TO_COACH), sim/coaches.js (coachFromRetired), data/stats.json (champ coaching des 50 coachs), data/loader.js (coaching lu dans stats.json sans toucher l'OVR de joueur), sim/test.js, docs/design.md (sections 1 et Coach), backup/2026-11-29-pepites-coaching/
- Décisions prises : régens à 90+ de potentiel ramenés à 10 % dont 2 % à 95+ (70-84 : 65 %, 85-89 : 25 %, 90-94 : 8 %, 95-98 : 2 %). Coaching de départ d'un retraité = moyenne mental et pression − 10, de 40 à 72 (au lieu de l'OVR). Notes des coachs réels d'après Liquipedia (10 derniers résultats de coach, titres dans l'infobox), repères Ferra 88 et Extra 82 : d7oom-24 88, Satthew 87, Kassio 84, Eversax et Xpére 80, n0ah 77, ViolentPanda et STL 76… jusqu'à 45-50 sans résultat. Simulation 12 saisons : top 10 à 86-90 d'OVR, retraite moyenne ≈ 24,6 ans. Tests sim OK.
- Reste à faire : Gauthier valide les repères (il voulait peut-être garder les notes actuelles d'Extra et Ferra, 75 et 71) ; Nick, Axfood, Venom, Kairos, Mara, SlaYeR, Inertia, Drew non trouvés ou sans page coach claire, notés 50.

## 29/11/2026 16:50 — Test « transfert international signalé » fiabilisé
- Fichiers créés / modifiés : sim/test.js (une assertion)
- Décisions prises : le test échouait environ 1 fois sur 6 : quand une petite équipe signe un agent libre (fromTeamId null), il comparait la région de l'acheteur à undefined et attendait « international ». La logique (sim/aiMarket.js) était juste et la pop-up des transferts n'y était pour rien. Le test attend maintenant « international » seulement s'il y a un club vendeur d'une autre région.
- Reste à faire : un autre échec rare vu pendant les essais, « saison 11 : coachs au même nom », vient des coachs générés (fil coachs).

## 29/11/2026 16:40 — Coachs générés : prénoms au hasard
- Fichiers créés / modifiés : sim/coaches.js (COACH_NAMES), docs/design.md
- Décisions prises : à la demande de Gauthier, les coachs générés (seulement quand aucun ancien joueur libre ne convient) s'appellent « Coach » + un prénom au hasard (72 prénoms : Christophe, Julien, Lukas, Diego, Kenji…), toujours sans doublon. Les nouveaux coachs restent d'abord les anciens joueurs reconvertis.
- Reste à faire : rien.

## 29/11/2026 16:40 — Nouvelles orgs dans toutes les régions, logos branchés
- Fichiers créés / modifiés : sim/clubEvents.js (rollNewOrgs : région tirée parmi toutes, région d'origine ×2), data/economy.js (NEW_ORGS.homeWeight 2), ui/logoManifest.js (34 logos ajoutés, 70 au total), logos/ (34 copies renommées en <id>.png ; les fichiers déposés par Gauthier sont gardés tels quels), docs/design.md, 2_travail/check-neworg-regions.mjs, backup/2026-11-29-regions-orgs/ui/logoManifest.js
- Décisions prises : une org peut ouvrir dans n'importe quelle région où il reste une équipe sans org ; sa région d'origine pèse 2 contre 1 (ex. SK Gaming : EU ≈ 25 %, chaque autre région ≈ 12 %). Logos associés : équipes du jeu (AGG, Manchester City avec le logo du club, Gen.G Mobil1 Racing, Team X, PCS Stride = Project Conquerors, Finishers, BearClaw, KINOTROPE, Five Fears, BTF, SCR, White Rabbit, Team HSK = Team HOSKY, Rising Esports) et nouvelles orgs (Fnatic, Al Qadsiah, BLG, EDG, LOUD, T1, Cloud9, Dignitas, Endpoint, G2, GameWard, Guild, MOUZ, Movistar KOI, OpTic, SK Gaming, Solary, Team BDS, Team GO, Team Liquid).
- Reste à faire : logos manquants : Passion FC, TheFirst, Heartless Esports, LDLC OL, Sprout, Eintracht Frankfurt, Unicorns of Love, Astralis, 100 Thieves, paiN Gaming, Team One ; le logo Fnatic (version claire) a un texte noir peu lisible sur fond sombre. node sim/test.js échoue sur « 80 % des régens entre 70 et 84 », lié à sim/regens.js modifié par un autre fil.

## 29/11/2026 16:40 — Réactivité, retraites vers 25 ans et plus de grosses pépites
- Fichiers créés / modifiés : data/constants.js (STAT_WEIGHTS avec reactivity 25 %, autres poids × 0,75), data/playerRules.js (REACTIVITY, RETIREMENT, GROWTH, REGEN_NORMAL, REGEN_CRACK), data/players.js (reactivityOffset, reactivityAging, setReactivityForAge, ensureReactivity ; statsForOvr et initialProfile donnent la réactivité selon l'âge), data/loader.js (coach), data/careerStore.js (anciennes sauvegardes : réactivité ajoutée sans changer les OVR), sim/progression.js (vieillissement de la réactivité à l'intersaison, plafond par tranche gapStep), sim/retirement.js (bons résultats protègent jusqu'à 24 ans seulement), sim/regens.js et sim/academy.js (réactivité selon l'âge), ui/homeView.js (colonne « React. »), core/locales/fr.js, sim/test.js (tests réactivité et retraite, mesures de fin de simulation), docs/design.md (section 1), backup/2026-11-29-reactivite/
- Décisions prises : nouvelle stat réactivité, 25 % de l'OVR, = niveau du joueur + écart lié à l'âge (+10 jusqu'à 17 ans, 0 à 24 ans, −18 à 27 ans). Baisse par saison : −0,75 d'OVR à 23 ans, −1,25 à 24, −1,5 à 25, −1,75 à 26-27. OVR de départ des vrais joueurs inchangé (les autres stats compensent). Retraite : 8 % à 23 ans, 18 % à 24, 35 % à 25, 55 % à 26, 80 % à 27+ ; les bons résultats ne divisent plus par 2 après 24 ans ; plafond 90 %. Pépites : régens 90+ de potentiel 5 % → 20 %, cracks EU/NA 45 % → 80 % par saison ; croissance plus rapide entre 60 et 74 d'OVR et à 18-22 ans pour qu'elles deviennent des stars vers 21-23 ans. Simulation 12 saisons : âge moyen de retraite 25,9 → 24,6 ; joueurs de 27 ans et plus en fin de simulation 42 → 2 à 5 ; top 10 mondial 80-96 à 27-30 ans → 87-93 à 21-24 ans ; OVR moyen des titulaires ≈ 73. Tests réactivité, retraite, match et tournament OK ; sim/test.js s'arrête plus loin sur une assertion des événements de club (travail en cours d'un autre fil, échoue aussi sans ce changement).
- Reste à faire : valider avec Gauthier l'ampleur de la baisse et l'âge de retraite ; un jeune pro progresse maintenant d'environ +3 par saison neutre (avant ≈ +1,7), à confirmer.

## 29/11/2026 16:40 — Événements de club pour ton équipe : confettis et néons rouges
- Fichiers créés / modifiés : ui/clubEventModal.js (confettis plein écran pour une bonne nouvelle de ton club, néons rouges pour une mauvaise), eventModal.css (calques .event-fx, .event-confetti, .event-neon), sim/clubEvents.js (tirage en liste pickEvent, même résultat qu'avant), sim/test.js (test : le club de l'utilisateur a les mêmes chances, roster intact), docs/design.md (section 4), 2_travail/preview-event-fx.mjs et preview-event-fx-1.html / -2.html (aperçu des deux effets), backup/2026-11-29-evenements-club-joueur/ (sauvegarde avant modif)
- Décisions prises : les événements touchaient déjà ton club (mêmes chances que les orgs IA, argent et moral seulement). Essai à 50 % par intersaison pour ton club, annulé à la demande de Gauthier : même pourcentage que les autres clubs (« j'ai juste pas eu de chance »). Effets visuels seulement pour les cartes de ton club : 90 confettis aux couleurs du thème ; mauvaise nouvelle = cadre de néons rouges qui grésille puis pulse, fond rouge sombre, carte et titre en néon. prefers-reduced-motion : pas de confettis, néons fixes. Pas de nouveau texte à traduire. Fins de ligne CRLF remises sur economy.js, clubEvents.js et design.md. Tests sim : le test du club passe ; « un fidèle reste » (personnalité, autre fil) échoue souvent au hasard, avec ou sans cette modif.
- Reste à faire : vérifier dans une vraie carrière (connexion requise) ; une équipe sans org n'a pas d'événement.

## 29/11/2026 16:50 — Coachs en double
- Fichiers créés / modifiés : sim/coaches.js (takenCoachKeys, teamOfCoach, dedupeCoaches ; createCoach, coachCandidates, installCoach, hireMissingCoaches), sim/transfers.js (hireCoach refuse un candidat engagé ailleurs ; coachCandidates reçoit le monde), data/careerStore.js (réparation des anciennes sauvegardes au chargement), sim/test.js (unicité des coachs vérifiée à chaque saison + tests ciblés), core/locales/fr.js (1 texte), docs/design.md (section 1 « Coach »), backup/2026-11-29-coachs-doublons/ (sauvegarde avant modif)
- Décisions prises : deux causes. 1) Les coachs générés tiraient leur nom dans une liste de 12 : sur 12 saisons simulées, 4 à 5 paires de clubs avaient le même « Coach Mirk » ou « Coach Delta » en même temps (c'est le doublon visible). 2) L'id d'un coach généré (coach-saison-équipe-N) repartait à 1 à chaque recrutement : une org qui change deux fois de coach dans la même saison (mercato IA puis début de saison) pouvait recréer l'id d'un coach parti chez les coachs libres, et une autre org pouvait ensuite engager « le même » coach (deux équipes, un seul coach). Corrigé : id et nom jamais déjà pris (48 noms, puis suffixe 2, 3…), installCoach refuse un coach en poste ailleurs, l'utilisateur ne peut pas engager un candidat signé entre-temps ailleurs. Au chargement, dedupeCoaches répare la sauvegarde : coach partagé gardé par l'utilisateur (sinon la première équipe), retiré des coachs libres, coachs générés homonymes renommés. Tests sim (5 passages), match et tournament : OK ; le nouveau test échoue bien avec l'ancien code (« Coach Mirk, Coach Viren » dès la saison 2).
- Reste à faire : vérifier dans la carrière de Gauthier que les doublons ont disparu après rechargement.

## 29/11/2026 16:35 — Tuto pour créer son équipe académique (même région ou autre région)
- Fichiers créés / modifiés : ui/academyGuide.js (nouveau : tuto en 5 étapes), academyGuide.css (nouveau), sim/academy.js (région de l'académie : academy.region, academyRegion(), foundAcademy(region)), sim/career.js (createAcademy(region)), ui/clubProjectsView.js (bouton « Comment créer une académie » / « Guide », région affichée, « Jeunes talents de la région X »), app.js (initAcademyGuide ; action « found » retirée de CLUB_ACTIONS, la fondation passe par le tuto), index.html (lien academyGuide.css), core/locales/fr.js (34 textes), 2_travail/test-academie-region.mjs (test), 2_travail/preview-academy-guide.html (aperçu hors connexion), backup/2026-11-29-tuto-academie/
- Décisions prises : le tuto s'ouvre depuis l'onglet Roster (section Académie) sur la première étape pas encore faite : 1 Remplir la trésorerie (barre de progression vers ACADEMY.unlockTreasury, seuil lu dans data/economy.js, non tranché ici), 2 Choisir où elle recrute (même région ou autre région), 3 Fonder (sélecteur de région avec le niveau des jeunes de chaque région, bouton de fondation), 4 Recruter des jeunes, 5 Entraîner et promouvoir. Nouvelle règle : l'académie recrute dans une région choisie à la fondation, non modifiable ensuite (les sauvegardes d'avant gardent la région de l'équipe). Aucun coût en plus pour une autre région ; les jeunes gardent leur région d'origine, donc un jeune d'OCE, APAC ou SSA promu signe au barème réduit de sa région (−60 %), et une région forte donne des jeunes du ranked de meilleur niveau. Pas d'ouverture automatique du tuto (pour ne pas se superposer aux autres pop-ups). Vérifié : node sim/test.js OK, 2_travail/test-academie-region.mjs OK, tuto vu dans Chromium sur l'aperçu en anglais et en français, bureau et mobile, fondation en OCE testée depuis le tuto, aucune erreur JS.
- Reste à faire : vérifier dans une vraie carrière connectée ; seuil de l'académie toujours à valider (fil « Ajouter primes et équipe académique ») ; docs/design.md n'a pas encore de section Académie (à ajouter avec ce fil-là).

## 29/11/2026 16:45 — Pop-up « Qui va où ? » des transferts
- Fichiers créés / modifiés : ui/transferBoard.js (nouveau : pop-up des transferts), transferBoard.css (nouveau), ui/marketView.js (tableau « Autres transferts » remplacé par un résumé + bouton « Qui va où ? » ; MOVE_REASON déplacé dans ui/transferBoard.js), ui/tabs.js (onTabSelect : prévient à chaque changement d'onglet), app.js (ouverture auto après le rendu et à l'arrivée sur l'onglet Transfer window), index.html (lien transferBoard.css), core/locales/fr.js (14 textes), backup/2026-11-29-transfer-popup/
- Décisions prises : en arrivant sur l'onglet Transfer window pendant une fenêtre ouverte, une pop-up montre les mouvements des équipes IA en cartes « club de départ → club d'arrivée » (logos, nom du joueur, âge, poste, OVR, indemnité ou « Libre », raison du mouvement), changements de coach compris. Filtres : sa région (par défaut, ou toutes les régions si rien dans sa région), toutes les régions, internationaux. Transfert international en bleu avec « International · SAM → NA », mouvement qui touche son club en vert. Après les Worlds, les nouvelles structures sont en tête de la pop-up. Ouverture auto une seule fois par fenêtre (career.transferBoardSeen = "saison:fenêtre"), après la file des événements de club si elle est ouverte ; le bouton « Qui va où ? » du mercato la rouvre. Logique des transferts internationaux inchangée (sim/aiMarket.js non touché). Vérifié dans Chromium sur un aperçu (vraie carrière en pré-saison + mercato d'après-Worlds simulé), en anglais et en français, bureau et mobile : pas d'erreur JS.
- Reste à faire : vérifier dans une vraie carrière connectée (mi-saison et après les Worlds) ; une nouvelle carrière n'a en général aucun transfert IA en pré-saison, la pop-up n'apparaît alors pas.

## 29/11/2026 12:15 — Objectifs de saison, petites équipes et personnalité des joueurs
- Fichiers créés / modifiés : sim/personality.js (nouveau : traits, club formateur, effets), sim/objectives.js (nouveau : objectifs de toutes les équipes, bilan de fin de saison ; teamGoal déplacé ici), sim/aiMarket.js (petites équipes, agents libres, protection, traits), sim/recruiting.js (déclencheur missedGoal, teamGoal retiré), sim/transfers.js (traits dans contractDemand, renewalDemand, pitchChance ; club formateur à la signature d'un jeune), sim/career.js (bilan des objectifs dans history[].objectives, goalMet et career.aiSales passés au mercato IA), season/liveSeason.js (objectifs fixés au premier match), sim/offseason.js et sim/academy.js (club formateur), data/playerRules.js (PERSONALITY), data/economy.js (AI_MARKET.small et protect, SEASON_GOALS, STYLE_GOALS, GOAL_LADDER remplace UNDERDOG_GOALS), app.js et ui/teamPicker.js (objectif affiché aussi pour les équipes sans org), ui/marketView.js (trait affiché à côté de chaque joueur, raison « Objectif de saison raté », « Agent libre »), core/locales/fr.js, sim/test.js, docs/design.md (sections 1 et 6), 2_travail/simulation-petites-equipes.mjs (mesure sur 10 saisons), backup/2026-11-29-petites-equipes-personnalite/
- Décisions prises : 4 traits (équilibré 40 %, fidèle, argent, trophées 20 % chacun), stables d'après l'id du joueur, donc rien à migrer dans les sauvegardes. Club formateur : premier contrat pro à 17 ans ou moins, fidèle 35 % (70 % depuis l'académie). Objectifs pour toutes les équipes : super team un titre, contender top 4 de la région, les autres selon leur rang de note (Worlds, Major, top 8 d'un Open, pas dernier). Raté : un changement au mercato d'après-Worlds ; atteint : titulaires d'une petite équipe qui restent 7 fois sur 10. Petites équipes sur un quota à part (1 à la mi-saison, 3 après les Worlds par région), un trio sans org ne prend qu'à un autre trio ou un agent libre. Protection : pas de vente deux fenêtres de suite pour une petite équipe, et un joueur de trio doit être convaincu, par une org comme par un trio. Mesure : ventes de deux fenêtres de suite environ 18 → 4, joueurs pris aux trios par des orgs environ 105 → 95. Tests sim, match et tournament : OK (5 passages de sim/test.js).
- Reste à faire : valider les réglages avec Gauthier (répartition des traits, force de la protection) ; afficher le bilan des objectifs dans le résumé de saison ; vérifier l'affichage du trait à l'écran (vérifié seulement avec node --check).

## 29/11/2026 12:10 — Pop-up rouge « argent manquant » au recrutement
- Fichiers créés / modifiés : ui/moneyAlert.js (nouveau), ui/marketView.js (moneyShortfall avant d'envoyer l'action), sim/transfers.js (offerContract : marge salariale), styles.css (.money-alert en fin de fichier), core/locales/fr.js (7 textes), 2_travail/preview-money-alert.html (aperçu), backup/2026-11-29-popup-argent/ (sauvegarde avant modif)
- Décisions prises : au clic sur « Faire une offre », « Payer » (contre-offre), « Proposer le contrat » ou « Engager » (coach), si l'argent manque, une pop-up rouge s'ouvre et rien n'est envoyé. Deux cas : « Argent manquant : il manque X » (indemnité + salaire restant > budget) et « Masse salariale insuffisante : il manque X » (coach : budget < une saison de salaire ; contrat : après le buyout, le budget ne couvre plus une saison du salaire proposé). Nouvelle règle dans sim/transfers.js pour que le moteur dise la même chose : un contrat n'est signé que si budget − buyout ≥ salaire annuel proposé (les organisations seulement, pas les équipes sans org). Prolongations de ses propres joueurs non bloquées. Tests sim OK sur une copie (le dossier réel ne se charge pas : sim/recruiting.js importe UNDERDOG_GOALS que data/economy.js n'exporte pas encore, travail d'un autre fil). Pop-up vérifiée dans le navigateur sur l'aperçu.
- Reste à faire : vérifier dans une vraie carrière (connexion requise) ; Gauthier peut vouloir retirer la règle de marge salariale si elle bloque trop.

## 29/11/2026 11:55 — Nouvelles orgs européennes, AJ retiré, liste des logos
- Fichiers créés / modifiés : data/economy.js (NEW_ORGS : 28 orgs), sim/clubEvents.js et data/careerStore.js (logo d'une nouvelle org = logos/<key>.png, quelle que soit la région), docs/logos-a-telecharger.md (nouveau : 17 équipes du jeu sans logo + 28 nouvelles orgs, fichier attendu et page Liquipedia), docs/design.md
- Décisions prises : AJ retiré (inconnu de Gauthier). BIG reste en EU comme avant (jamais nouvelle org). Ajoutées : France Team BDS, LDLC OL, Team GO et GameWard (projets jeunes pour ces deux-là), Allemagne SK Gaming, Sprout, Eintracht Frankfurt, Unicorns of Love (MOUZ déjà là), reste de l'Europe Astralis, Movistar KOI, Guild Esports, Endpoint. Toutes absentes de teams.json. L'EU n'a que 4 équipes sans org : au plus 4 arrivées en EU sur une carrière. Liens Liquipedia construits à partir des noms, non ouverts un par un (Liquipedia limite le débit) ; BLG, T1 et EDG pointent vers le wiki League of Legends.
- Reste à faire : Gauthier dépose les logos dans logos/, puis ajouter leurs noms dans ui/logoManifest.js.

## 29/11/2026 11:45 — Nouvelles structures : vraies orgs riches absentes du jeu, sans doublon
- Fichiers créés / modifiés : data/economy.js (NEW_ORGS refait : 16 orgs), sim/clubEvents.js (sameOrg : une org déjà présente sous ce nom, toutes régions, n'arrive jamais), sim/test.js (test « aucune nouvelle org déjà dans teams.json », grosse org de MENA), docs/design.md
- Décisions prises : Gen.G (déjà en NA, Gen.G Mobil1 Racing) et BIG (déjà en EU) retirés. Liste tirée des classements Forbes des orgs esport les plus valorisées et des grosses orgs asiatiques : Solary et MOUZ (projets jeunes, EU) ; AJ, Team Liquid, Cloud9, G2 Esports, 100 Thieves, OpTic Gaming, Fnatic, Dignitas (EU/NA), LOUD, paiN Gaming, Team One (SAM ; Team One est une org brésilienne, déplacée d'APAC vers SAM) ; grosses orgs BLG, T1, EDward Gaming (APAC) et Al Qadsiah (MENA). Toutes vérifiées absentes de teams.json. Montants (revenus, cash) estimés, pas des chiffres réels.
- Reste à faire : logos de ces orgs (logos/<key>-<région>.png + logoManifest.js) ; valider la liste avec Gauthier.

## 29/11/2026 11:50 — Classement des équipes par note dans « All rosters »
- Fichiers créés / modifiés : ui/rostersView.js (affichage « Team ranking »), teams.css (.seg, .rosters-ranking), core/locales/fr.js, backup/2026-11-29-teams-ranking/ (sauvegarde avant modif)
- Décisions prises : dans l'onglet « All rosters », un choix d'affichage « Rosters by region » / « Team ranking » (mémorisé, clé rlManager.rostersMode). Le classement liste toutes les équipes (ou la région filtrée) triées par note d'équipe (moyenne des OVR des titulaires) : rang, équipe cliquable, région, note, titulaires, meilleur joueur avec son OVR, coaching ; ton club surligné. Vérifié dans le navigateur (112 équipes).
- Reste à faire : rien pour ce point.

## 29/11/2026 11:40 — Groupes des Majors et des Worlds : round robin strict et tirage par région
- Fichiers créés / modifiés : tournament/groups.js (ronde 3 de Group4), tournament/core.js (drawGroups), tournament/formats/major.js et worlds.js (tirage avec regionOf, drawClashes dans toData), season/tournaments.js et season/seasonRunner.js (passent la région des équipes), sim/test.js (tests round robin et tirage, contrôle des 36 tournois des 12 saisons simulées), backup/2026-11-29-groupes-round-robin/ (sauvegarde avant modif)
- Décisions prises : cause des matchs en double = la ronde 3 opposait le 2-0 au 0-2 et les deux 1-1, ce qui rejouait souvent un match de la ronde 1 (environ une fois sur deux par groupe). Rondes 1 et 2 inchangées (1v2 et 3v4, puis gagnants contre gagnants et perdants contre perdants), la ronde 3 oppose maintenant chaque équipe au seul adversaire qu'elle n'a pas encore joué. Tirage : on garde les 4 chapeaux du serpentin (seeds 1-4, 5-8, 9-12, 13-16, une équipe de chaque par groupe) et on permute dans chaque chapeau pour qu'aucun groupe n'ait deux équipes de la même région ; si une région a plus de 4 équipes (EU à 6 slots de Major après le bilan des régions), le nombre de paires de même région est réduit au minimum (6 EU : 2 groupes avec 2 EU) et les doublons sont listés dans stage.drawClashes. À coût égal, le placement le plus proche du serpentin est gardé (tirage déterministe, pas de hasard). Sur 12 saisons simulées : 55 doublons, tous inévitables. Tests sim, tournament et match passent.
- Reste à faire : vérifier à l'écran ; afficher les doublons inévitables dans l'interface si Gauthier le veut ; rendre le tirage aléatoire (parmi les tirages valides) si souhaité.

## 29/11/2026 12:05 — Majors 2026 ajoutés au palmarès réel
- Fichiers créés / modifiés : data/majorChampions.js (Boston Major : Gentle Mates, archie / nass / Oski, coach Snaski ; Paris Major : Karmine Corp, Vatira / Atow / juicy, coach Extra), core/locales/fr.js (« avant 2026 » retiré du survol)
- Décisions prises : à la demande du coordinateur, les Majors 2026 comptent, comme les Worlds 2026 déjà présents. Karmine Corp passe à 3 Majors, Gentle Mates à 2, Vatira à 4.
- Reste à faire : rien.

## 29/11/2026 11:45 — Fenêtre « flash info » pour les événements de club
- Fichiers créés / modifiés : ui/clubEventModal.js (nouveau), eventModal.css (nouveau), index.html (lien eventModal.css), app.js (import + appel showClubEvents() dans render()), ui/marketView.js (CLUB_EVENT_TEXT exporté), core/locales/fr.js (19 textes), 2_travail/preview-event-modal.mjs et .html (aperçu des cartes sur une carrière fictive), backup/2026-11-29-club-event-modal/ (sauvegarde avant modif)
- Décisions prises : à l'ouverture de la fenêtre d'après-Worlds, une modale façon jeu vidéo montre les événements un par un (« Suivant », « Tout passer », Échap ferme) : d'abord ceux de ton club, puis les arrivées de nouvelles structures, puis les gros événements de ta région (banqueroute, très gros sponsor, pause, retour), 6 au plus ; le reste reste dans « Nouvelles des clubs » du mercato. Couleur selon le ton (vert bonne nouvelle, rouge mauvaise, bleu neutre, or nouvelle structure), icône par type, titre accrocheur (« Banqueroute ! », « Contrat XXL ! », « Un géant débarque ! »…), entrée animée, rayons qui tournent, étincelles pour les bonnes nouvelles, secousse pour les mauvaises ; prefers-reduced-motion coupe tout. Noms d'équipe cliquables (teamLinkHTML). Vue une seule fois par intersaison (career.clubEventsSeen, enregistré avec la carrière à la prochaine sauvegarde).
- Reste à faire : vérifier dans le vrai jeu après une saison (serveur local refusé dans ce fil, vérifié sur un aperçu statique avec le vrai rendu des cartes) ; si la carrière n'est pas resauvegardée avant un rechargement, la modale peut réapparaître une fois.

## 29/11/2026 11:45 — Majors RLCS réels (avant 2026) des joueurs et des orgs
- Fichiers créés / modifiés : data/majorChampions.js (nouveau, 10 Majors relevés sur Liquipedia), data/honours.js (realMajorTitles, champ realMajors dans championOrgs, « dernier titre » chronologique), ui/overviewView.js (colonne Majors = réels + carrière, détail au survol), ui/teamSheet.js (« Majors gagnés » dans les chiffres + colonne Majors par joueur), ui/homeView.js (majorTitlesOf : effectif, All players et tri), core/locales/fr.js (2 textes), backup/2026-11-29-majors-reels/ (sauvegarde avant modif)
- Décisions prises : seuls les Majors internationaux 3v3 de 2021-22 à 2025 comptent. Exclus : Majors régionaux de RLCS X (EU/NA séparés), Majors 1v1 de 2025, Majors 2026 (Boston : Gentle Mates, Paris : Karmine Corp). Titulaires + coach principal crédités, remplaçants non joués exclus. G2 Esports et G2 Stride regroupés sous G2 Esports, Gentle Mates Alpine sous Gentle Mates. Pseudos alignés sur teams.json (Atow, rise, trk511). Données statiques seulement, sauvegarde et Supabase inchangées. Vérifié dans le navigateur en appelant les modules (fiche Karmine Corp : 2 Majors ; Vatira 3) ; l'écran de connexion empêchait d'ouvrir une vraie carrière.
- Reste à faire : ajouter les Majors 2026 si Gauthier veut les compter (2 lignes dans data/majorChampions.js).

## 29/11/2026 11:30 — Malus hors poste plus fort et selon les stats du joueur
- Fichiers créés / modifiés : data/playerRules.js (POSITIONS.outOfPosition { min 1, perStatPoint 1,5, max 8 } remplace outOfPositionMalus), sim/positions.js (positionMalus), ui/marketView.js (colonnes et textes d'aide), core/locales/fr.js (3 textes), sim/test.js (3 assertions), docs/design.md, backup/2026-11-29-malus-poste/ (sauvegarde avant modif ; sim/test.js non sauvegardé, seuls 2 imports et 5 lignes ajoutés)
- Décisions prises : à la demande de Gauthier, le malus dépend des stats et non plus d'un point fixe. Chaque poste a ses stats (attaque en 1er, attaque+défense en 2e, défense+arrêts en 3e) ; malus = 1 + 1,5 × ce qui manque au joueur pour le nouveau poste par rapport au sien, plafonné à 8. Exemples : Vatira 93/93/94 (perd 1 partout), zen 94/90/86, Rw9 85/89/91. Sur tous les joueurs : malus médian 2,5, 90 % sous 7. S'applique au match (rateTeam) comme à l'affichage du mercato. Mental non utilisé (Gauthier a précisé « plutôt les stats »).
- Reste à faire : valider les réglages avec Gauthier ; le surcoût de salaire pour jouer hors poste (+25 %) reste fixe.

## 29/11/2026 11:15 — Transferts : filtre et tri par poste, OVR aux 3 postes
- Fichiers créés / modifiés : ui/marketView.js (filtre poste, tri, colonnes 1er/2e/3e, listes appliquées au changement), sim/transfers.js (searchTargets accepte position, filtré avant la limite de 30 résultats), core/locales/fr.js (11 textes), styles.css (classe .pos-open en fin de fichier), backup/2026-11-29-market-positions/ (sauvegarde avant modif)
- Décisions prises : la recherche de joueurs a une liste « Poste préféré » (tous / 1er / 2e / 3e homme) et une liste « Trier par » (meilleur OVR, meilleur OVR en 1er / 2e / 3e homme, plus jeunes, moins chers). Trois colonnes 1er / 2e / 3e affichent l'OVR qu'aurait le joueur à chaque poste (poste préféré en gras, −1 ailleurs, comme dans le moteur) ; les postes que tes titulaires laissent libres sont surlignés en vert avec une phrase d'aide. Rien ne change pour la recherche de coachs. Vérifié dans le navigateur avec une fenêtre de transferts simulée (la vraie carrière demande la connexion).
- Reste à faire : avec un malus hors poste de 1 seul point, les 3 colonnes se ressemblent beaucoup ; si on veut que le poste compte plus, régler POSITIONS.outOfPositionMalus dans data/playerRules.js (l'affichage suit tout seul).

## 29/11/2026 11:35 — Nouvelles structures : nouvelle équipe, l'ancienne garde son palmarès
- Fichiers créés / modifiés : sim/clubEvents.js (takeOver crée une nouvelle équipe), data/careerStore.js (orgTeamFrom, NewOrgEntry, restoreWorld recrée la nouvelle équipe), core/state.js (state.formerTeams, teamById cherche aussi les anciennes équipes), ui/logo.js (team.logo), data/economy.js (logo de BIG), sim/career.js, sim/test.js, docs/design.md, 2_travail/check-restore.mjs (vérification sauvegarde / chargement), backup/2026-11-29-regions-orgs/ (state.js et logo.js ajoutés)
- Décisions prises : à la demande de Gauthier, la nouvelle org ne renomme plus l'équipe reprise : elle crée sa propre équipe (id <key>-<région>, ex. solary-eu, son nom, son logo ; BIG utilise logos/big.png, les autres leurs initiales en attendant un logo) qui reprend seulement les joueurs et le coach. L'ancienne équipe garde son id, son nom et ses titres, sort du jeu et reste trouvable pour l'historique. career.newOrgs est indexé par l'id de l'équipe reprise.
- Reste à faire : logos de Solary, AJ, BLG, Gen.G et Team One (fichiers logos/<id>.png + logoManifest.js) ; vérifier à l'écran.

## 29/11/2026 11:00 — Le coach qui joue garde un effet de coaching
- Fichiers créés / modifiés : data/playerRules.js (COACHING.playingFactor 0,5), sim/coach.js (coachModifier), sim/test.js, docs/design.md, ui/seasonFlow.js (ligne du coach dans le panneau d'effectif), core/locales/fr.js, backup/2026-11-29-coach-joue/ (sauvegarde avant modif)
- Décisions prises : avant, un coach qui dépanne comme joueur ne coachait plus (équipe traitée comme sans coach, soit −1,6). Maintenant il garde la moitié de son effet normal, pression comprise. Coach 75 : +1,2 sur le banc, +0,6 sur le terrain (+0,87 aux Worlds) ; coach 45 : −0,6 au lieu de −1,6. Un coach qui joue vaut donc toujours mieux qu'aucun coach. Le panneau affiche « Coach (joue) · coaching N, effet réduit de moitié » et l'impact recalculé. node sim/test.js passe.
- Reste à faire : valeur 0,5 à valider par Gauthier (un seul réglage dans playerRules.js).

## 29/11/2026 10:55 — Onglets du club dans le bandeau du haut, sur tous les écrans
- Fichiers créés / modifiés : ui/tabs.js (barre visible dès que #game est affiché, classe is-away hors de l'écran du club, option onLeave), app.js (initTabs avec onLeave : vide le hash puis render()), ui/seasonFlow.js (boutons « Back to club » retirés, plus de f-back), index.html (bouton « Club » de la barre de saison retiré, commentaire), styles.css (.main-nav.is-away), backup/2026-11-29-onglets-bandeau/ (sauvegarde avant modif)
- Décisions prises : les onglets (Overview, Qualification, Roster, Leaders, Season summary, Transfer window, All players, All rosters) étaient déjà dans le bandeau à côté de RL Manager, mais cachés pendant la saison et dans la visionneuse ; ils restent maintenant visibles partout dans le jeu. Hors du club, aucun onglet n'est surligné ; un clic quitte la saison (ou la visionneuse) et ouvre l'onglet. La saison reprend avec « Continue season » sur l'écran du club ; un match en direct quitté en cours se relance au même match. Bouton « Menu » de la visionneuse gardé. Texte « Back to club » laissé dans fr.js (inutilisé).
- Reste à faire : vérifier à l'écran (serveur local refusé dans ce fil, seule la syntaxe a été vérifiée avec node --check).

## 29/11/2026 11:20 — Transferts internationaux, nouvelles structures, bilan des régions (cahier des charges, points 12, 15, 16)
- Fichiers créés / modifiés : sim/aiMarket.js (achats à l'étranger, salaryIn, drapeau international), data/economy.js (AI_MARKET.foreignExtraGap 5, NEW_ORGS), sim/clubEvents.js (rollNewOrgs, takeOver), season/regionReview.js (nouveau : computeRegionReview, isReviewSeason), season/slots.js (base de répartition, reallocateSlots), season/config.js (REGION_REVIEW), season/seasonRunner.js et season/simulateSeason.js (regionSlots, run.worldsQuota), season/liveSeason.js, sim/career.js (arrivées à l'intersaison, bilan après les saisons 5, 10…, career.regionSlots, career.newOrgs), data/careerStore.js (nom et statut d'org des nouvelles structures au chargement), ui/regionReviewView.js (nouveau : section « Bilan des régions » de l'onglet Qualification), ui/qualificationView.js, ui/marketView.js (tag « Transfert international », annonces des nouvelles structures en tête), styles.css (.region-review, .review-up/down, .new-org), core/locales/fr.js, sim/test.js, docs/design.md (section 6), 2_travail/simulation-regions.mjs (script de simulation sur 10 saisons), backup/2026-11-29-regions-orgs/ (sauvegarde avant modif)
- Décisions prises : point 12 = orgs IA seulement (l'utilisateur ne reçoit toujours des offres que de sa région) ; une recrue étrangère doit être plus forte de 5 points de plus et compte 5 points de moins au choix (sinon 80 % des transferts devenaient internationaux ; avec 5, environ un tiers) ; elle garde au moins son salaire. Point 15 : une arrivée au plus par intersaison (35 %), chaque org une fois, en reprenant une équipe sans org (son id et son logo restent, le nom change, historique passé affiché sous le nouveau nom) ; BIG existe déjà en EU, donc BIG arrive ailleurs (NA, MENA ou SAM) ; Gen.G arrive en APAC à côté de Gen.G Mobil1 Racing (NA) ; Team One mis en APAC comme demandé. Point 16 : puissance = 50 % résultats internationaux, 35 % niveau du top 4, 15 % investissements ; slots entre 1 et 6, ±1 par bilan ; place bonus Worlds et LCQ inchangés. Tests node sim/test.js, match/test.js, tournament/test.js : OK.
- Reste à faire : vérifier à l'écran (onglet Qualification après la saison 5, mercato d'après-Worlds) ; « Reset career » inutile, les anciennes sauvegardes démarrent avec les slots de config.js ; couleurs et logos des nouvelles structures absents (initiales) ; renouvellement de contrat d'un joueur parti à l'étranger recalculé au barème de sa région d'origine.

## 29/11/2026 11:15 — Équipe académique et primes de performance (cahier des charges, points 13 et 14)
- Fichiers créés / modifiés : sim/academy.js (nouveau), sim/bonuses.js (nouveau), ui/clubProjectsView.js (nouveau : sections sous le roster), data/economy.js (ACADEMY, PERFORMANCE_BONUSES, BONUS_LIMITS), sim/career.js (actions, détection des exploits après chaque étape et en fin de saison, coût et entraînement de l'académie à l'intersaison, expiration des primes), sim/clubs.js (moraleMalus tient compte du moral des primes), sim/transfers.js (renewalDemand : remise de fidélité), app.js (rendu et actions, pastille sur l'onglet Roster si une prime attend), core/locales/fr.js, backup/2026-11-29-academie-primes/ (sauvegarde avant modif)
- Décisions prises : académie débloquée à 5 M$ de trésorerie (proposition, à valider par Gauthier ; dans les simulations, Falcons et Gentle Mates l'atteignent en 1 à 3 saisons, une org moyenne vers la saison 5 ou plus), fondation 500 K$, puis 100 K$ par saison + 15 K$ par jeune, 4 jeunes au plus. Les jeunes ne jouent pas les RLCS : progression des prospects + 1 OVR par intersaison avec le coach de l'équipe première ; à 22 ans, un jeune non promu part. Recrutement et promotion seulement pendant une fenêtre de transferts (prospects de la région, complétés par des jeunes du ranked de 15 à 18 ans) ; promotion = contrat pro au barème de l'OVR, si le roster a une place. Primes proposées après l'exploit (à verser ou refuser, expirent après une saison), par membre de l'effectif : Perfect Major 20 K$, Grand Chelem du split (3 Opens + Major) 30 K$, Perfect Split (idem sans série perdue) 60 K$, Perfect Worlds 60 K$, Golden Road (2 Majors + Worlds) 120 K$. Versée : moral (+0,4 à +1 de note d'équipe, 1,5 au plus, sur la saison, ou la suivante pour un exploit aux Worlds) et fidélité (−5 à −15 % sur la prolongation, 25 % au plus, pendant 2 saisons). L'Open parfait seul ne donne pas de prime (le favori d'une région mineure en ferait 5 par saison). Vérifié : node sim/test.js passe ; 8 saisons simulées avec Falcons, Gentle Mates et Karmine (exploits détectés, primes, académie, promotion) ; affichage vérifié dans le navigateur en anglais et en français sur une carrière fictive en mémoire (rien de sauvegardé), aucune erreur console.
- Reste à faire : seuil de l'académie à valider ; l'académie ne joue pas de tournoi ; pas de descente d'un remplaçant vers l'académie ; docs/design.md pas encore mis à jour.

## 29/11/2026 10:50 — Notes recentrées autour de 6
- Fichiers créés / modifiés : sim/stats.js (NOTE_BASE 6,7, NOTE_SPREAD 2,2, NOTE_SOFT 7,5/4,5/0,35), data/playerRules.js (RESULTS.noteBaseline 5,15 → 6, personalWeight remis à 1,5, RETIREMENT.goodNote 7 → 7,5, repères), data/economy.js (noteGap remis à 0,6), sim/test.js (notes des tests de progression décalées sur la nouvelle échelle), backup/2026-11-29-notes-match-v2/ (sauvegarde avant modif)
- Décisions prises : demande de Gauthier, médiane ≈ 6 et notes en 5,x pour les équipes non qualifiées ou les joueurs secondaires. Mesuré sur 5 saisons, baisses comprises : médiane 5,99 ; équipes des Worlds 6,75 (p10 6,37) ; Major seulement 6,25 ; non qualifiées 5,91 (p10 5,53) ; 3e joueur de chaque équipe 5,76 ; max 7,5. Manches : 4 % à 8,5+, 0,9 % à 9+. Écart des notes de saison revenu à celui d'avant (p10-p90 ≈ 1,15), d'où le retour de personalWeight à 1,5 et noteGap à 0,6. MISSED_EVENT_NOTE inchangé. Tests sim, match et tournament passent.
- Reste à faire : rien.

## 29/11/2026 10:50 — Saisons affichées par année seulement, sans limite
- Fichiers créés / modifiés : app.js (bandeau : « 2026 »), ui/seasonFlow.js (titre et progression), ui/qualificationView.js, ui/homeView.js (« Champion 2026 »), ui/clubProjectsView.js, core/locales/fr.js (4 textes), backup/2026-11-29-annees-infinies/ (sauvegarde avant modif)
- Décisions prises : plus de « Saison N » à l'écran, seulement l'année (saison 1 = 2026, +1 par saison, data/honours.js seasonYear). Aucune limite de saisons trouvée dans le code : la carrière continue indéfiniment. Le numéro de saison reste en interne (sauvegarde, calculs).
- Reste à faire : sim/test.js échoue sur resultsDelta(6.9, 1) (3 au lieu de 4), sans lien avec ce changement (progression modifiée dans un autre fil).

## 29/11/2026 11:05 — Onglet « All rosters » et équipes cliquables partout (points 4 et 8)
- Fichiers créés / modifiés : ui/teamSheet.js (nouveau : teamLinkHTML, fiche équipe en modale, initTeamLinks), ui/rostersView.js (nouveau : onglet All rosters), teams.css (nouveau, lié dans index.html), index.html (onglet et panneau « All rosters »), ui/tabs.js (onglet rosters), app.js (rendu de l'onglet, filtre de région, initTeamLinks), noms d'équipe cliquables dans ui/homeView.js, ui/overviewView.js, ui/qualificationView.js, ui/qualifyTables.js, ui/tournamentView.js, ui/matchCard.js, ui/bracketTree.js, ui/bracketSapin.js, ui/bracketModal.js, ui/seasonFlow.js, ui/viewer.js, ui/marketView.js, ui/liveMatchView.js (en-tête du direct), core/locales/fr.js, backup/2026-11-29-rosters-team-links/ (sauvegarde avant modif)
- Décisions prises : nouvel onglet « All rosters » (« Tous les rosters ») après All players : toutes les équipes par région (filtre de région mémorisé, clé rlManager.rostersRegion), triées par note d'équipe ; chaque carte montre titulaires (dans l'ordre 1st, 2nd, 3rd man, avec OVR), remplaçants, coach (note de coaching), blessés ; ton club surligné. Un seul écouteur sur le document : tout élément produit par teamLinkHTML(équipe, id ou nom) ouvre la même fiche équipe (note d'équipe, coaching, Worlds gagnés réels + carrière, points de la saison, budget, effectif complet avec rôle, âge, OVR, potentiel, contrat, note). Clic, Entrée ou Espace. Une org réelle absente du jeu (palmarès) reste du texte simple. CSS dans un fichier à part pour ne pas toucher styles.css. Vérifié dans le navigateur (onglet, fiche, accueil, pages de la visionneuse avec brackets) : aucune erreur console.
- Reste à faire : tout nouveau nom d'équipe affiché doit passer par teamLinkHTML ; textes du fil d'actions du direct (« X win game 1 ») laissés en texte ; node sim/test.js échoue sur « transfert dans la région » (NA au lieu de EU), lié au fil des transferts internationaux (point 12), pas à ce changement.

## 29/11/2026 11:10 — Champions du monde détaillés, orgs titrées, scroll, années (points 7, 9, 10, 11)
- Fichiers créés / modifiés : sim/career.js (squadAtWorlds : career.history[i].championSquad = nom, titulaires, entrés en jeu, banc, coach ; major.winnerName), data/honours.js (CAREER_FIRST_YEAR, seasonYear, championHistory détaillé, championOrgs avec Majors de carrière et saison en cours en 4e paramètre facultatif), ui/overviewView.js (effectif sacré sur plusieurs lignes, colonne Majors, toutes les orgs et tous les tournois dans des zones qui défilent, saisons affichées par année), app.js (bandeau « Saison 1 · 2026 »), core/locales/fr.js (7 textes), backup/2026-11-29-honours-overview/ (sauvegarde avant modif)
- Décisions prises : saison 1 = 2026, puis +1 par saison. Titulaires aux Worlds = les 3 membres qui y ont joué le plus de manches, entrés en jeu = autres membres ayant joué au moins une manche (coach compris), banc = joueurs qui n'ont pas joué. Classement des orgs : titres mondiaux (réels + carrière), puis Majors de carrière ; les Majors comptent dès qu'ils sont joués, en cours de saison. Nom de l'équipe gardé au moment du titre (un club renommé ou en faillite ne perd pas ses titres). Anciennes saisons sauvegardées : seulement les joueurs, sans coach ni banc.
- Reste à faire : le titre réel 2026 (Team Falcons) et la saison de carrière 2026 apparaissent tous deux dans l'historique (la seconde avec l'étiquette Carrière) ; vérifier à l'écran (serveur local refusé dans ce fil).

## 29/11/2026 10:55 — Refonte des notes de match (point 5 du cahier des charges)
- Fichiers créés / modifiés : sim/stats.js (gameNote, nouvelles constantes NOTE_SPREAD, MVP_BONUS, RESULT_BONUS, NOTE_LEVEL, NOTE_IMPACT, NOTE_SOFT), match/gameRecorder.js (recordReport utilise gameNote, reçoit le rating des équipes et la forme des joueurs), data/playerRules.js (RESULTS.personalWeight 1,5 → 1,8, repères mis à jour), data/economy.js (RECRUIT_TRIGGERS.weakLink.noteGap 0,6 → 0,5), docs/design.md (point ouvert 6 réglé), backup/2026-11-29-notes-match/ (sauvegarde avant modif)
- Décisions prises : note de manche = 5,75 + 2,6 × (perf relative − 1) ± 0,45 (victoire/défaite) + 0,4 si MVP + niveau de l'adversaire (+0,035 par point de rating d'équipe au-dessus de 74, ±0,45 au plus) + impact (0,1 par point de forme au-dessus de la moyenne des 6, ±1) ; au-dessus de 7,5 et en dessous de 4, chaque point compte pour 0,4. Avant : 23 % des manches à 9 ou plus (souvent 10, d'où les 9 de moyenne en début de saison) ; maintenant 3,5 % à 8,5+ et 1,2 % à 9+. Notes de saison : médiane inchangée (≈ 5,65 avant baisses, donc noteBaseline 5,15 et MISSED_EVENT_NOTE restent valables), p10-p90 5,2-6,15, max ≈ 6,9 ; EU et NA ≈ 0,3 au-dessus d'APAC et SSA. personalWeight et noteGap ajustés à l'écart un peu plus serré. Tests sim, match et tournament passent.
- Reste à faire : rien sur ce point ; les carrières en cours gardent les notes déjà enregistrées de la saison en cours.

## 29/11/2026 10:55 — Roster sous le Live Bracket pendant la saison (point 3)
- Fichiers créés / modifiés : ui/seasonFlow.js (asideHTML, rosterPanelHTML : colonne de droite = bracket puis roster), liveMatch.css (.flow-aside, .flow-roster, .fr-*), backup/2026-11-29-roster-live/ (sauvegarde avant modif)
- Décisions prises : panneau « Votre effectif » sous le bracket, avant chaque match et en fin d'événement (pas pendant la fenêtre de transferts, qui n'a pas de bracket). Titulaires = ceux qui joueront le prochain match (lineupIds : un blessé sort, le coach dépanne), puis remplaçants ; pour chacun poste tenu, OVR, manches jouées et note moyenne de la saison en cours ; badge « Blessé · N ». Ligne du coach (note de coaching ou « Coach (joue) ») avec l'impact du coach pour cet événement, et malus de moral du club s'il y en a un. Note d'équipe recalculée en direct (tient compte des blessures). C'est toute la colonne de droite qui reste collée et défile. Vérifié dans le navigateur sur une carrière fictive en mémoire (rien de sauvegardé).
- Reste à faire : rien. Traductions françaises ajoutées ensuite dans core/locales/fr.js (« Titulaires », « Poste », « Malus de moral {value} »), sauvegarde dans backup/2026-11-29-roster-live/fr.js.

## 29/11/2026 10:50 — Bouton « Libérer » dans l'onglet Roster
- Fichiers créés / modifiés : ui/releaseDialog.js (nouveau, modale de confirmation), ui/homeView.js (colonne avec bouton Libérer dans rosterHTML), app.js (clic sur le bouton -> modale -> releaseFromRoster / releaseTeamCoach), core/locales/fr.js (textes de la modale), styles.css (style .release-dialog), backup/2026-11-29-release-roster/ (sauvegarde avant modif)
- Décisions prises : réutilise la logique existante de sim/transfers.js (releaseCost, releasePlayer, releaseCoach), aucune règle de jeu changée. Le bouton n'est actif que pendant une fenêtre de transferts (sinon grisé, avec une infobulle), comme dans le mercato. La modale détaille le salaire restant de la saison, l'indemnité (50 % des saisons suivantes), le coût total et le budget après libération ; bouton Libérer désactivé si le budget ne suffit pas. Le joueur rejoint les agents libres, le coach les coachs libres. node sim/test.js passe.
- Reste à faire : vérification dans le navigateur (le serveur local n'a pas pu être lancé depuis ce fil).

## 29/11/2026 10:45 — Coachs retirés de « All players », favicon
- Fichiers créés / modifiés : ui/homeView.js (All players sans les coachs ; OVR du coach remplacé par « – » dans Roster), favicon.svg (nouveau), index.html (lien du favicon), backup/2026-11-29-coachs-favicon/ (sauvegarde avant modif)
- Décisions prises : tout membre au rôle « coach » (ancien joueur devenu coach, coach-joueur comme Cery) disparaît de All players et son OVR de joueur n'est plus affiché ; le Roster garde sa ligne avec sa note de coaching et son potentiel de coach. Les Leaders restent fondés sur les matchs joués (un coach qui a dépanné y figure, sans OVR). Favicon : ballon couleur d'accent lancé sur le fond sombre du jeu (SVG). Cahier des charges du 29/11 (16 points) réparti en plusieurs fils.
- Reste à faire : les 14 autres points du cahier des charges sont dans d'autres fils ; statut de légende et Majors réels toujours en attente.

## 28/11/2026 18:25 — Gains réels des joueurs avant la carrière (careers.json)
- Fichiers créés / modifiés : data/careers.json (nouveau : 193 joueurs et coachs, gains en $ et nombre de 1res places), data/loader.js (lit careers.json, careerEarnings de départ pour les joueurs et les coachs), ui/homeView.js (colonne triable « Earnings » dans All players, en $K/$M), core/locales/fr.js (« Gains »), sim/test.js, docs/design.md (section 1, careerEarnings), backup/2026-11-28-careers/ (sauvegarde avant modif)
- Décisions prises : source = classement des 500 meilleurs gains de Liquipedia (Portal:Statistics/Player_earnings), relevé le 28/11/2026 ; clé = id du joueur (pas le pseudo, pour qu'un régen homonyme n'hérite de rien). Gains convertis en milliers comme careerEarnings, auxquels s'ajoutent les cash prizes gagnés en jeu. Homonymes écartés faute de certitude : Misty (APAC), Shadow (SSA), B l u e y (APAC, différent de bluey. d'OCE). Joueurs hors top 500 (moins de ≈ 13 700 $) : 0. Le champ wins est stocké pour les légendes plus tard, pas encore utilisé.
- Reste à faire : « Reset career » pour voir les gains (une carrière en cours garde ses joueurs sauvegardés) ; utiliser wins et les gains pour le statut de légende (animation de légende, section 8) ; Majors réels si Gauthier le veut.

## 28/11/2026 18:05 — Blessures, remplaçants et coachs réels (Liquipedia)
- Fichiers créés / modifiés : sim/injuries.js (nouveau : isInjured, injuryEventsLeft, injuryMalus, advanceInjuries, healAll), sim/lineup.js (un blessé sort du trio : joueur valide, puis coach, puis blessé diminué en dernier recours ; malus dans teamRating), sim/rating.js (malus du blessé dans gameRating), season/liveSeason.js (blessures après chaque étape, view.injuries, guérison avant l'intersaison), ui/homeView.js (badge « Injured · N » dans Roster), styles.css (.injury), core/locales/fr.js, data/playerRules.js (INJURY), data/teams.json (12 remplaçants et 40 coachs réels), data/stats.json (stats des 12 remplaçants), sim/test.js, docs/design.md (section 1 « Blessures », point ouvert 3), backup/2026-11-28-injuries/ (sauvegarde avant modif)
- Décisions prises : après chaque Open, Major et LCQ, 2 % de risque de blessure par joueur (coachs exclus) ; absence de 1 événement (60 %), 2 (30 %) ou 3 (10 %) ; la fenêtre entre les splits repose sans créer de blessure ; tout le monde guéri à l'intersaison. Un blessé ne joue que si personne d'autre ne peut tenir sa place, avec −6 d'OVR de match. Rosters vérifiés sur les portails Liquipedia des 7 régions à la demande de Gauthier : remplaçants ajoutés pour OGC FC (Gylfen, listé chez GODSENT), FUT (gear), NRG (Mizu), Team Silenced (tide.), Heartless (RALS), nerve (evohpaniniwine), Team Abyssal (Nest), Nimmt55 (Maru.), Sigmawolfgang (DragonRTS_), 5Head (Hatem), We don't know (qzDARK), White Rabbit (Apocalytix), avec des stats 4 points sous le plus faible titulaire ; GracesBlaze : Cery est coach et remplaçant, mis en coach (il joue déjà s'il manque un titulaire). 40 coachs réels manquants ajoutés (EU : Braan, Oscillon, majic ; NA, SAM, OCE, APAC, MENA, SSA), OVR de coach par défaut. Tests : node sim/test.js, match/test.js, tournament/test.js passent (≈ 1,9 % de blessures par joueur et par événement).
- Reste à faire : « Reset career » pour voir les nouveaux remplaçants et coachs ; afficher les blessures du match dans le déroulé de saison (view.injuries est prêt, ui/seasonFlow.js appartient au fil match par match) ; écarts de roster vus sur Liquipedia non corrigés (3CATS sans peachyy., Dreamstation avec zett, Arrogantchi devenu 25 Shot Club avec G0ld3en, Buried, nozzy, Schmelph, The Beasts From Beyond) ; Geekay liste 8 joueurs (DvX remplaçant), non tranché.

## 28/11/2026 17:55 — Bracket en arbre couché (« sapin de côté »)
- Fichiers créés / modifiés : ui/bracketSapin.js (nouveau : sapinHTML, structure de chaque arbre), ui/bracketModal.js (onglets Playoffs et Play-in, panneau de droite), liveMatch.css (.sp-*), backup/2026-11-28-bracket-sapin/ (sauvegarde avant modif)
- Décisions prises : chaque match est centré entre les deux matchs dont il reçoit les vainqueurs, reliés par des traits ; le chemin de ton équipe est en couleur. Marche pour tous les formats : Open (quarts, demies, finale), Major et LCQ (upper et lower bracket), Worlds (5 tours) et play-in. Les matchs pas encore joués restent en place (TBD), les affiches connues apparaissent sans score. Trait à gauche de chaque case : clair pour l'upper bracket, foncé pour le lower. Dans le panneau de droite, seuls les 3 derniers tours sont montrés ; les premiers sont dans « Full bracket ». Fusionné avec la traduction (t / tr) faite entre-temps. Correction au passage : le LCQ utilisait l'arbre de l'Open et n'affichait pas ses matchs.
- Reste à faire : traductions françaises des nouveaux textes (« Upper bracket », « Lower bracket », « TBD », « Earlier rounds: Full bracket. ») dans core/locales/fr.js.

## 28/11/2026 17:39 — Joueurs des trios sans org : les convaincre, salaire plus élevé
- Fichiers créés / modifiés : sim/transfers.js (pitchChance, pitchProject, statut « pitch »/« stays », demande de salaire majorée), sim/career.js (pitchToPlayer), app.js (action pitch), ui/marketView.js (bouton « Le convaincre de quitter son trio » avec la chance), data/playerRules.js (CONTRACT_TALKS.leaveTrioFactor 1,3 et trioLeaderFactor 1,2, TRIO_PITCH), data/teams.json (Ikkaku sans org), core/locales/fr.js, sim/test.js, docs/design.md (section 3), backup/2026-11-28-trio/ (sauvegarde avant modif)
- Décisions prises : un joueur d'un trio sans org reste sans indemnité, mais il faut d'abord le convaincre de quitter ses coéquipiers (une tentative par fenêtre ; 50 % + 6 points par point de note d'équipe d'écart, −15 points pour le meilleur joueur du trio, entre 10 et 90 %). Raté : il reste avec son trio jusqu'à la fenêtre suivante. Convaincu : il demande 30 % de salaire en plus, 56 % pour le meilleur joueur du trio (celui qui porte le projet). Ikkaku passe en équipe sans org à la demande de Gauthier.
- Reste à faire : les orgs IA recrutent encore les joueurs de trio gratuitement et au salaire normal.

## 28/11/2026 17:32 — Trophées individuels de fin de saison, baisse des Worlds manqués à 0,25
- Fichiers créés / modifiés : sim/awards.js (nouveau : computeAwards, worldsStats), sim/career.js (instantané des stats avant les Worlds, trophées remis dans applySeason, career.awards, awardsOf, awardCount), ui/homeView.js (tableau des trophées dans le bilan de saison, colonne « Awards » dans All players), data/playerRules.js (MISSED_EVENT_NOTE.worlds 0,25, AWARDS.minGames 20, noteBaseline 5,15), core/locales/fr.js, sim/test.js, docs/design.md (section 1 et points ouverts), backup/2026-11-28-awards/ (sauvegarde avant modif)
- Décisions prises : trophées remis après les Worlds, seulement aux joueurs des équipes qualifiées pour les Worlds (20 manches minimum sur la saison) : MVP de la saison (meilleure note), meilleur attaquant (buts par manche), meilleur meneur de jeu (passes par manche), meilleur défenseur (arrêts par manche), la note départageant les égalités ; MVP des Worlds = meilleure note sur les seuls matchs des Worlds dans l'équipe championne ; révélation de l'année = meilleure note en première saison pro. Défenseur et gardien regroupés en un seul trophée (arrêts). Worlds manqués : baisse de note remise à 0,25 (Majors : 0,1) ; note de référence de la progression recentrée à 5,15, la médiane simulée.
- Reste à faire : la note étant relative aux 6 joueurs de la manche, les stars d'APAC et SSA gagnent souvent le MVP de saison ; à pondérer par le niveau des adversaires si Gauthier le souhaite.

## 28/11/2026 17:40 — Montants en millions à partir de 1 000 K$
- Fichiers créés / modifiés : core/format.js (formatMoney, nouveau), ui/teamPicker.js (formatBudget déplacé dans core/format.js), ui/homeView.js (budget et masse salariale du bandeau), ui/marketView.js (coût de libération, bouton « Pay »), core/locales/fr.js, backup/2026-11-28-money/ (sauvegarde avant modif)
- Décisions prises : une seule fonction formatMoney(milliers) : 900 -> $900K, 1 000 -> $1M, 1 540 -> $1.5M (1 décimale). Utilisée par le bandeau du club, l'écran de choix d'équipe et les montants du mercato écrits en texte. Les colonnes de tableaux titrées « ($K) » gardent des nombres bruts en milliers.
- Reste à faire : les messages d'erreur produits par sim/ (« The club wants 1200K ») restent en K.

## 28/11/2026 17:35 — Couleurs de palier pour l'OVR et le potentiel
- Fichiers créés / modifiés : ui/homeView.js (ratingHTML : même pastille pour l'OVR et le potentiel, paliers RATING_TIERS), styles.css (.ovr--gold, .ovr--blue), backup/2026-11-28-tier-colors/ (sauvegarde avant modif)
- Décisions prises : 90 et plus en vert volt (couleur d'accent du jeu), 85 à 89 en or, 81 à 84 en bleu, 75 à 80 en pastille neutre, moins de 75 atténué. Le potentiel a maintenant la même pastille que l'OVR, dans All players et dans Roster (potentiel de coach pour un coach).
- Reste à faire : rien.

## 28/11/2026 17:20 — Interface en onglets, bracket sans défilement horizontal, palmarès des champions du monde
- Fichiers créés / modifiés : ui/tabs.js (nouveau : barre d'onglets), ui/overviewView.js (nouveau : accueil), ui/qualificationView.js (nouveau : onglet Qualification), data/worldChampions.js (nouveau : champions du monde RLCS réels 2016-2026), data/honours.js (nouveau : palmarès réel + carrière), index.html (navbar dans la barre du haut, un panneau par onglet), app.js (rendu de l'accueil, de la qualification et de l'onglet mercato), ui/homeView.js (Worlds = titres réels + carrière ; tableau All players avec région, âge et potentiel), sim/career.js (2 lignes : career.history garde championRoster, l'effectif sacré), styles.css (onglets, accueil, bandeau du club plus compact, tableaux pleine page), liveMatch.css (fenêtre Bracket), core/locales/fr.js (textes FR), backup/2026-11-28-tabs/ (sauvegarde avant modif)
- Décisions prises : la longue page est remplacée par 7 onglets à côté de « RL Manager » : Overview, Qualification, Roster, Leaders, Season summary, Transfer window, All players (onglet mémorisé dans le navigateur, clé rlManager.tab ; pastille verte sur Transfer window quand la fenêtre est ouverte ; sous 92rem de large, les onglets passent sur une 2e ligne). Overview : derniers tournois (Opens de ta région, Majors, Worlds) avec vainqueur, finaliste et ta place ; orgs les plus titrées (titres RLCS réels + titres de la carrière) ; historique des champions du monde (saisons de carrière en tête, puis 2026 → 2016). Qualification : classement en direct du split en cours, puis tableaux finaux de la saison précédente. Fenêtre Bracket : 1 480 px de large max et colonnes flexibles, plus de barre de défilement horizontale (vérifié sur Open, Major et Worlds à 1 280, 1 440 et 1 600 px). Palmarès réel relevé sur Liquipedia (rosters titulaires, coach) et stocké en fichier statique en lecture seule ; les titres gagnés en jeu restent dans la sauvegarde de la carrière (career.titles, career.history, table saves de Supabase), la base de référence n'est jamais modifiée. La colonne Worlds additionne les deux (ex. zen : 1 réel + titres de carrière). Aucune logique de simulation changée ; node sim/test.js passe.
- Reste à faire : ajouter les Majors réels si Gauthier le veut ; un pseudo identique entre un joueur réel et un régen donnerait les titres réels au régen (peu probable).

## 28/11/2026 17:11 — Mercato IA sur déclencheurs, événements financiers, notes de saison
- Fichiers créés / modifiés : sim/clubs.js (nouveau : career.clubs, mentalité, revenus, moral, pause), sim/clubEvents.js (nouveau : rollClubEvents, resumePausedClubs), sim/recruiting.js (weakLinks, recruitNeed), sim/aiMarket.js (achats sur déclencheur, changement de coach, reconstruction), sim/career.js (initClubs, recentResults, clubRevenue, événements à l'intersaison), sim/coaches.js (hireMissingCoaches force), sim/rating.js (malus de moral), data/careerStore.js (org en pause), data/economy.js (RECRUIT_TRIGGERS, YOUTH_PROJECT_ROSTER, OTHER_GAMES, PRIVATE_LEAGUES, CLUB_EVENTS), data/playerRules.js (MISSED_EVENT_NOTE 0,1, noteBaseline 5,3), app.js (notes de la saison en cours dans les tableaux), ui/marketView.js (raisons des transferts IA, nouvelles des clubs), core/locales/fr.js (textes FR), sim/test.js, docs/design.md (sections 1, 4, 6), backup/2026-11-28-events/ (sauvegarde avant modif)
- Décisions prises : une org IA n'achète plus à chaque fenêtre : seulement si un titulaire décroche (OVR sous le trio et/ou mauvaise note), si une super team est éliminée avant le bracket final (hors top 8) d'un Major ou des Worlds (1 ou 2 joueurs), si un contender rate un Major (un joueur, ou le coach 4 fois sur 10), ou après un sponsor. Projet jeune au départ pour tout trio « 1 vétéran de 23 ans ou plus + 2 jeunes de 21 ans ou moins » (AGG, BIG, FUT, PCS, T18, Heartless, SCR, en plus de Karmine). Événements financiers à chaque intersaison : nouveau sponsor, très gros sponsor (0,2 %), slot de ligue fermée (LEC/LTA/VCT), gros transfert sur un autre jeu, bootcamp annulé, retards de salaires, banqueroute (3 jeunes + 1 vétéran au salaire réduit), pause d'un an. L'équipe de l'utilisateur ne subit que les effets d'argent et de moral. Notes : la baisse pour Major/Worlds manqué passe de 0,25 à 0,1 et la note de référence de la progression de 5,5 à 5,3, parce que la baisse faisait régresser presque tous les joueurs ; les tableaux montrent les notes de la saison en cours.
- Reste à faire : faire remonter la mentalité d'une org qui s'enrichit ; liste OTHER_GAMES à vérifier ; idées d'événements proposées à Gauthier à valider.

## 28/11/2026 17:15 — Site en anglais ou en français (sélecteur de langue)
- Fichiers créés / modifiés : core/i18n.js (nouveau : t, tr, translatePage, mountLanguageSelect, setLang), core/locales/fr.js (nouveau : dictionnaire français), core/format.js (ordinal et topText selon la langue), index.html (attributs data-i18n, sélecteur #lang dans la barre du haut), styles.css (.topbar-tools, .lang-select), app.js, ui/homeView.js, ui/marketView.js, ui/seasonFlow.js, ui/liveMatchView.js, ui/bracketModal.js, ui/bracketTree.js, ui/matchCard.js, ui/tournamentView.js, ui/qualifyTables.js, ui/viewer.js, ui/teamPicker.js, backup/2026-11-28-i18n/ (sauvegarde avant modif)
- Décisions prises : anglais par défaut, français au choix dans le menu en haut à droite (mémorisé dans le navigateur, clé localStorage rlManager.lang ; changer de langue recharge la page). Les clés du dictionnaire sont les textes anglais eux-mêmes : un texte sans traduction reste en anglais au lieu de casser l'affichage. Les messages produits en anglais par sim/ (mercato) et les noms de tours de tournament/ sont traduits à l'affichage par tr(), sans toucher à la logique (bracketModal.stageOf continue de lire les libellés anglais). Termes esport gardés : Open, Major, Worlds, Split, LCQ, play-in, playoffs, bracket, Upper/Lower, Bo3/BO5, OVR, MVP, buyout, coach, Super team. Postes : 1er homme · Attaquant, 2e homme · Meneur de jeu, 3e homme · Défenseur. Interface au vouvoiement. Vérifié dans un navigateur en anglais et en français (choix d'équipe, accueil, mercato, direct, bracket, fin d'événement, mercato de mi-saison, bilan de saison) : aucune erreur.
- Reste à faire : tout nouveau texte d'interface doit passer par t("texte anglais") et avoir sa ligne dans core/locales/fr.js ; les noms de tours « Upper QF / Lower SF » restent en anglais (usage esport) ; relire les formulations françaises en jouant.

## 28/11/2026 17:05 — Panneau bracket plus grand, aussi en fin d'événement (Worlds)
- Fichiers créés / modifiés : liveMatch.css (panneau de 24 à 34rem au lieu de 21rem, classement suisse sur 2 colonnes, matchs sur 2 colonnes, texte et logos plus grands), ui/bracketModal.js (matchs groupés en grille), ui/seasonFlow.js (panneau aussi à la fin de chaque événement), backup/2026-11-28-bracket-panel2/ (sauvegarde avant modif)
- Décisions prises : le panneau ne s'affichait qu'avant un match de ton équipe ; sans qualification aux Worlds, il n'y en avait donc pas. Il apparaît maintenant aussi sur l'écran de fin d'événement (dernière étape jouée, ici les playoffs), même quand ton équipe n'y joue pas. Vérifié aux Worlds avec et sans match de ton équipe.
- Reste à faire : rien sur ce point.

## 28/11/2026 16:55 — Mentalités de recrutement des orgs
- Fichiers créés / modifiés : sim/recruiting.js (nouveau : styleKeyOf, styleOf, teamGoal, recruitValue, fitsProject), data/economy.js (RECRUITING_STYLES, ORG_STYLE, CONTENDER_REVENUE, UNDERDOG_GOALS ; buyChance, upgradeGap et maxBuysPerTeam sortis d'AI_MARKET), sim/aiMarket.js (cibles et fréquence selon la mentalité), sim/offseason.js (fillRoster : un projet jeune choisit ses prospects sur le potentiel), ui/teamPicker.js et ui/homeView.js + app.js (mentalité et objectif affichés), sim/test.js, docs/design.md (section 6), backup/2026-11-28-styles/ (sauvegarde avant modif)
- Décisions prises : 4 mentalités. Super team (Team Falcons, Gentle Mates, Gen.G, Shopify Rebellion) : vise les titres, achète dès +2 OVR, 2 achats par fenêtre. Contender (revenus ≥ 650 K$ : Vitality, Man City, NiP, AGG, Geekay…) : top 4 de la région. Projet jeune (Karmine Corp) : jeunes à fort potentiel autour d'un vétéran. Petit poucet (autres orgs) : achats rares et pas chers ; objectif selon le rang dans la région (qualification en Major, milieu de tableau, ne pas finir dernier).
- Reste à faire : faire évoluer la mentalité avec les finances et les résultats (ex. une org enrichie devient contender) ; utiliser l'objectif pour juger la saison (pression, sponsors) ; Gen.G à confirmer par Gauthier.

## 28/11/2026 16:50 — Mercato entre équipes IA
- Fichiers créés / modifiés : sim/aiMarket.js (nouveau, runAiMarket), data/economy.js (AI_MARKET), sim/career.js (mercato IA à l'ouverture des fenêtres mi-saison et après-Worlds), sim/transfers.js (releaseSurplus exporté, market.aiTransfers), ui/marketView.js (liste « Other transfers this window »), sim/test.js, docs/design.md (section 6), backup/2026-11-28-aimarket/ (sauvegarde avant modif)
- Décisions prises : les orgs IA, de la plus riche à la plus pauvre, achètent à une équipe plus pauvre de leur région un joueur qui dépasse leur plus faible titulaire d'au moins 3 OVR, au prix demandé (indemnité + salaire restant), si elles tiennent la saison suivante. Un joueur sans org part gratuitement. Un joueur refuse une équipe nettement plus faible, sauf si elle a de plus gros revenus. Au plus 4 transferts par région après les Worlds et 1 à la mi-saison ; 2 achats par org, 1 vente par équipe. L'équipe de l'utilisateur n'est pas concernée.
- Reste à faire : baisse du niveau mondial après 8-10 saisons (les stars partent plus vite que les régens ne montent) ; cap salarial régional ; transferts entre régions ; événements financiers des clubs.

## 28/11/2026 16:45 — Budgets propres à chaque organisation
- Fichiers créés / modifiés : data/economy.js (ORG_FINANCES, DEFAULT_ORG_REVENUE, EVENT_PRIZES, RESULTS_SPONSORING), data/players.js (structureRevenue, startingTreasury), data/loader.js, data/constants.js (PRIZES supprimé), sim/career.js (eventPrize, cash prizes de chaque événement, prime des sponsors), sim/offseason.js (les orgs riches recrutent en premier), sim/test.js, docs/design.md (section 4, points ouverts), backup/2026-11-28-budgets/ (sauvegarde avant modif)
- Décisions prises : chaque org a ses revenus et sa trésorerie de départ. Gentle Mates et Falcons 1 500 K$/saison et 2 000 K$ de trésorerie ; Karmine Corp 450 K$ et 50 K$ (difficultés financières) ; OGC FC 280 K$ et 100 K$. L'argent vient des résultats : cash prizes de chaque Open, Major et Worlds (l'org garde 20 %, barèmes RLCS 2026), prime des sponsors en fin de saison selon les Worlds et les Majors, revente de joueurs.
- Reste à faire : événements financiers des clubs (gros sponsor, paiement de slot type LEC, retards de salaires, bootcamp annulé, joueurs moins efficaces) ; marché IA entre orgs (les orgs riches accumulent sans acheter de stars).

## 28/11/2026 16:50 — Note de saison : baisse si Major ou Worlds manqués
- Fichiers créés / modifiés : sim/career.js (penalizeMissed), data/playerRules.js (MISSED_EVENT_NOTE), sim/test.js, docs/design.md, backup/2026-11-28-notes/ (sauvegarde avant modif)
- Décisions prises : quand une équipe n'est pas qualifiée pour un Major (Major 1, Major 2) ou pour les Worlds, la note de saison de chacun de ses joueurs baisse aussitôt de 0,25 (une seule fois par événement). Les matchs suivants peuvent la faire remonter. La note pèse sur la progression, le potentiel et la retraite.
- Reste à faire : ajuster MISSED_EVENT_NOTE (data/playerRules.js) si la baisse est trop forte ou trop faible.

## 28/11/2026 16:40 — Palmarès : Worlds et Majors gagnés
- Fichiers créés / modifiés : sim/career.js (career.titles, titlesOf), ui/homeView.js (colonnes Worlds / Majors), sim/test.js, backup/2026-11-28-titles/ (sauvegarde avant modif)
- Décisions prises : « Worlds » ne compte plus les participations mais les titres de champion du monde (vainqueur de la finale). Nouvelle colonne « Majors » = Majors gagnés. Le titre est crédité à tout l'effectif du vainqueur (titulaires, remplaçant, coach) ; un Major compte dès la fin de l'événement, le titre mondial à la fin de la saison. Les deux colonnes sont triables dans « All players » et affichées dans le roster.
- Reste à faire : les anciennes participations ne sont pas converties (« Reset career » pour repartir à zéro) ; palmarès réel des joueurs avant 2026 à importer plus tard (careers.json).

## 28/11/2026 16:25 — Tableau « All players » triable
- Fichiers créés / modifiés : ui/homeView.js (allPlayersHTML, initAllPlayersSort), app.js (branchement du tri), backup/2026-11-28-sort/ (sauvegarde avant modif)
- Décisions prises : clic sur un en-tête pour trier. Player et Team : ordre alphabétique d'abord ; OVR, Worlds et Note : du plus grand au plus petit d'abord ; un nouveau clic inverse l'ordre (flèche ▲ ▼ sur la colonne active). Par défaut : note de saison. À égalité, l'OVR départage. Seul le tableau est redessiné.
- Reste à faire : rien.

## 28/11/2026 16:20 — Bracket en cours à droite de l'écran
- Fichiers créés / modifiés : ui/bracketModal.js (bracketPanelHTML, panneau compact), ui/seasonFlow.js (aperçu du prochain match sur deux colonnes), season/liveSeason.js (upcomingLines : affiches du tour à venir), liveMatch.css (.flow-layout, .flow-bracket), backup/2026-11-28-bracket-panel/ (sauvegarde avant modif)
- Décisions prises : avant chaque match d'un événement (Open, Major, LCQ, Worlds), un panneau « Live bracket » à droite montre l'étape en cours : classement suisse avec les bilans, tableau de ton groupe, ou playoffs tour par tour ; puis « Up next », les affiches du tour à venir sans score. Ton équipe est surlignée. Aucun résultat futur dévoilé. Sous 960 px, le panneau passe sous le match. Les ajouts des autres fils (progression continue, fenêtre des Worlds) sont conservés.
- Reste à faire : rien sur ce point.

## 28/11/2026 16:05 — Renouvellement des contrats, mercato pendant les Worlds, coach facultatif
- Fichiers créés / modifiés : sim/transfers.js, sim/coaches.js, sim/career.js, sim/offseason.js, sim/test.js, data/economy.js, data/playerRules.js, season/liveSeason.js (1 ligne : fenêtre des Worlds), ui/seasonFlow.js (1 message à l'étape des Worlds), ui/marketView.js, app.js (actions renew / letGo), docs/design.md, backup/2026-11-28-renewals/ (sauvegarde avant modif)
- Décisions prises : les contrats de ton équipe ne sont plus prolongés automatiquement ; après les Worlds, chaque fin de contrat se négocie (durée, salaire, poste) ou le joueur part gratuitement ; sous-estimé (moins de 70 % de sa demande), il part en agent libre. Équipe non qualifiée : mercato ouvert pendant les Worlds, sans offre de l'IA ; les équipes qui jouent les Worlds ne vendent pas ; un joueur en dernière année de contrat d'une équipe non qualifiée part gratuitement ; libérer en fin de contrat ne coûte que ≈ 2 mois de salaire. Coach facultatif : une org sans coach décide d'en chercher un selon son budget (90 / 60 / 35 %), ne prend qu'un coach à la hauteur de son standing et meilleur qu'aucun coach ; sinon elle reste sans. Une org dont tu débauches le coach ne le remplace pas tout de suite.
- Reste à faire : bracket à droite de l'écran pendant les Opens et Majors (transmis au fil match par match).

## 28/11/2026 15:00 — Contrats négociés, postes, coachs avec potentiel, libérations, progression continue
- Fichiers créés / modifiés : sim/positions.js (nouveau), sim/transfers.js, sim/coaches.js, sim/career.js, sim/offseason.js, sim/progression.js, sim/lineup.js, sim/rating.js, sim/test.js, season/liveSeason.js (1 ligne : progression après chaque Open et Major), data/playerRules.js, data/economy.js, data/players.js, data/loader.js, data/careerStore.js, data/stats.json (postes de zen, Daniel, dralii, Atow, Vatira), ui/marketView.js, ui/homeView.js, app.js (actions du mercato), docs/design.md, backup/2026-11-28-contracts/ (sauvegarde avant modif)
- Décisions prises : une fois le club d'accord (ou pour un agent libre), tu proposes au joueur une durée (1 à 3 saisons), un salaire et un poste ; il signe, donne son prix (à partir de 85 % de sa demande), dit « trop bas » (70-85 %) ou arrête les discussions (sous 70 %). Il demande plus hors de son poste, pour une équipe plus faible, pour 1 saison passé 24 ans, pour 3 saisons s'il est jeune à fort potentiel. Postes : 1er homme (attaquant), 2e homme (milieu), 3e homme (dernier défenseur) ; −1,5 de note d'équipe par poste non couvert, −1 d'OVR hors de son poste ; modifiable dans « Your squad ». Coachs : note de coaching qui monte avec l'âge jusqu'à un potentiel de coach ; on peut débaucher le coach d'une autre org ; les retraités deviennent coachs (80 % pour une légende à 85+ d'OVR) et les orgs IA les recrutent. Libération : salaire restant de la saison + 50 % des saisons suivantes ; gratuite (salaire seulement) à la mi-saison si le contrat finit à la fin de la saison. Progression continue : 6 % de la progression annuelle après chaque Open et Major, le reste à l'intersaison.
- Reste à faire : renouvellement des contrats de tes joueurs négocié (aujourd'hui automatique) ; règle « équipe non qualifiée aux Worlds » pour la libération (pas de fenêtre avant les Worlds) ; « Reset career » pour avoir les postes et les coachs à potentiel.

## 28/11/2026 14:55 — Match en direct : passes, démolitions, fenêtre Bracket
- Fichiers créés / modifiés : ui/bracketModal.js (nouveau), ui/liveMatchView.js, ui/seasonFlow.js, season/liveSeason.js, liveMatch.css, backup/2026-11-28-match-v2/ (sauvegarde avant modif)
- Décisions prises : une manche dure 45 s en x1 (REAL_SEC_PER_GAME en haut de ui/liveMatchView.js). Entre deux actions de la timeline, une voiture porte le ballon puis fait une passe à un coéquipier (75 %) ou se le fait prendre par l'adversaire le plus proche ; autour des buts, arrêts et tirs le ballon reprend exactement la trajectoire du moteur, donc le résultat ne change pas. Chaque démolition affiche une explosion (flash, onde, éclats). Nouvelle fenêtre « Bracket » (bouton avant le match, pendant le direct, qui met en pause, et « Full bracket » en fin d'événement) avec un onglet par phase : suisse (colonnes par round, matchs groupés par bilan, classement 3 victoires / 3 défaites), groupes, play-in, playoffs. Elle ne montre que les matchs déjà joués. La page de fin d'événement affiche un classement compact au lieu des longues listes.
- Reste à faire : traduction française de l'interface (prévue plus tard).

## 28/11/2026 13:40 — Offres de l'utilisateur, coachs recrutés, équipes sans organisation
- Fichiers créés / modifiés : sim/coaches.js (nouveau), sim/transfers.js, sim/career.js, sim/offseason.js (fillRoster), sim/test.js, data/teams.json ("org": false sur 58 équipes), data/players.js, data/loader.js, data/economy.js, data/careerStore.js (coachs sauvegardés), ui/marketView.js, app.js (startCareer + actions du mercato), docs/design.md, backup/2026-11-28-mercato2/ (sauvegarde avant modif)
- Décisions prises : pendant une fenêtre (pré-saison, entre les splits, après les Worlds), tu peux chercher un joueur et faire une offre ; le club accepte au prix demandé, contre-propose entre 75 et 100 %, refuse en dessous. Agents libres et joueurs d'équipes sans org : gratuits. Roster plein : libérer un joueur d'abord. Les équipes IA sans coach en recrutent un en début de saison si elles ont le budget ; toi, tu choisis parmi 3 coachs (facultatif). Équipes sans org : budget 0, salaires 0, cash prizes aux joueurs et au coach. Le salaire du coach compte maintenant dans la masse salariale.
- Reste à faire : vérifier la liste des 58 équipes marquées sans org (classement fait sur le nom) ; transferts entre équipes IA et pré-contrats (suite de l'étape 4) ; carrière en cours : « Reset career » pour avoir les équipes sans org et la pré-saison.

## 28/11/2026 13:20 — Match en direct plus lent
- Fichiers créés / modifiés : ui/liveMatchView.js, backup/2026-11-28-match-speed/ (sauvegarde avant modif)
- Décisions prises : à la vitesse x1, une manche de 5 min dure maintenant 1 min 15 (au lieu de 20 s), avec une vitesse x8 en plus (x1, x2, x4, x8). Les points se déplacent plus doucement, les rotations sont plus lentes, les pauses après un but et entre les manches sont plus longues.
- Reste à faire : ajuster GAME_SEC_PER_SEC en haut de ui/liveMatchView.js si c'est encore trop rapide ou trop lent.

## 28/11/2026 10:55 — Jeunes de 15-16 ans, progression pilotée par les résultats
- Fichiers créés / modifiés : data/stats.json (9 jeunes + zach), data/playerRules.js, sim/progression.js, sim/test.js, docs/design.md
- Décisions prises : tous les 15-16 ans connus perdent environ 6 points d'OVR par rapport à la base d'origine (pukis 76 → 70, scythe 74 → 68, Mech 72 → 66, v3ziz 71 → 65, ghost 70 → 64, Lux 70 → 64, euxsy 65 → 59, Ravi 69 → 63, Teschow 68 → 62) ; zach revient à 86 ; potentiels inchangés. Résultats : bonus de −2 à +4 par stat technique selon la note de saison et la place aux Worlds, donc jusqu'à environ +6 d'OVR pour un jeune champion du monde très bien noté, ≈ 0 pour un jeune qui perd avec une mauvaise note. Les cracks (gros écart au potentiel) gardent un peu plus de marge naturelle.
- Reste à faire : sur 12 saisons simulées, le niveau des 30 meilleurs joueurs descend de ≈ 90 à ≈ 82 vers la saison 12 (les talents restent dans des équipes faibles faute de transferts entre IA, et peu de régens dépassent 85 de potentiel) : à traiter avec le mercato IA (étape 4).

## 28/11/2026 10:50 — Progression stat par stat, jeunes moins forts, retraites plus tardives
- Fichiers créés / modifiés : sim/progression.js, sim/offseason.js, data/playerRules.js, data/stats.json (14 joueurs), sim/test.js, docs/design.md, backup/2026-11-28-progression/ (sauvegarde avant modif)
- Décisions prises : retraite 80 % à 28 ans (au lieu de 26), 24‑25 ans 7 % (au lieu de 12), 26‑27 ans 15 %. Progression stat par stat : les stats techniques montent avec le gain naturel (+1 max au niveau pro) et les résultats (±1) ; mental et pression montent avec l'âge et le coach, sans jamais baisser. Joueurs de 15-16 ans : mental et pression abaissés (≈ 50-58), prozy 83 → 75, reyyn 80 → 75, bibbaba 81 → 76, risk 70 → 62, les autres perdent 2 à 4 points ; zach +2 (86 → 88).
- Reste à faire : une carrière déjà commencée garde ses anciens joueurs (sauvegarde Supabase) : il faut « Reset career » pour voir les nouvelles stats ; potentiel de bibbaba (94) et prozy (95) à revoir si trop haut.

## 28/11/2026 10:40 — Nouvel écran de choix d'équipe (carré central + flèches)
- Fichiers créés / modifiés : ui/teamPicker.js (nouveau), ui/logoManifest.js (nouveau), logos/sources.json + logos/*.png (nouveaux), tools/fetchLogos.ps1 (nouveau), ui/logo.js, styles.css (règle .logo + bloc « Choix de l'équipe » en fin de fichier), index.html (section #setup uniquement), app.js (branche « pas de carrière » de render(), bouton Start career, import), backup/2026-11-28-teampicker/ (sauvegarde avant modif)
- Décisions prises : la liste déroulante est remplacée par un grand carré au centre (logo, nom, rang dans la région, note d'équipe, budget, 3 joueurs, coach) avec des flèches précédente / suivante, les touches ← →, le swipe (tactile et souris) et des onglets de région en haut. Équipes triées par région puis par note ; la liste boucle. Le bouton devient « Start with <équipe> ». Logos : miniatures 256 px des logos Liquipedia (version pour fond sombre), stockées dans logos/<id>.png ; 36 équipes sur 112 en ont un (EU, NA, SAM, MENA et quelques OCE/APAC/SSA). Les autres gardent les initiales sur leur couleur, et si une image manque ou ne charge pas, on retombe aussi sur les initiales. Les logos apparaissent aussi dans le bandeau du club, les brackets et les classements.
- Reste à faire : logos des équipes mineures restantes (Liquipedia a limité les requêtes) : ajouter l'URL dans logos/sources.json et l'id dans ui/logoManifest.js, puis relancer tools/fetchLogos.ps1 ; les logos « texte » (NRG, Shopify Rebellion, MIBR) sont larges et paraissent plus petits dans le carré.

## 28/11/2026 10:35 — Saison jouée match par match, matchs en direct
- Fichiers créés / modifiés : match/matchEngine.js, match/gameRecorder.js, match/test.js, season/seasonRunner.js, season/liveSeason.js, ui/liveMatchView.js, ui/seasonFlow.js, liveMatch.css (nouveaux) ; season/series.js, season/simulateSeason.js, rlcs.js, app.js (bouton « Play season » + écran de saison), index.html (section #season-flow, lien liveMatch.css, texte du guide) ; backup/2026-11-28-match/ (sauvegarde avant modif)
- Décisions prises : la saison est découpée en 11 étapes (Open 1-3, Major 1, fenêtre de transferts, Open 4-6, Major 2, LCQ, Worlds) et sauvegardée après chaque match. Les matchs de ton équipe se regardent en direct (terrain vu du dessus, 6 joueurs et le ballon, score, chrono, fil des buts avec buteur et passeur, arrêts, démos, prolongation, BO, temps morts du coach après 2 manches perdues ; pause, vitesse x1/x2/x4, passer la manche, passer la série) ; les autres matchs sont simulés instantanément. Le vainqueur de chaque manche reste décidé par rateTeam (OVR + pression + forme + coach) ; le moteur raconte une manche cohérente avec ce résultat. Les stats de saison (buts, arrêts, notes) viennent maintenant du moteur, avec la même échelle de notes. La fenêtre entre les splits appelle openMidSeasonWindow() et bloque la suite tant que mustHandleMarket() est vrai. simulateSeason donne le même résultat qu'avant (boucle sur les étapes). Tests : node tournament/test.js, node sim/test.js, node match/test.js.
- Reste à faire : les temps morts sont décoratifs (aucun effet sur le match) ; pas encore de choix tactiques pendant le match ; la sauvegarde d'une saison en cours pèse ~400 Ko.

## 28/11/2026 10:45 — Mercato de l'utilisateur, progression réaliste, impact du coach
- Fichiers créés / modifiés : sim/transfers.js (nouveau), sim/coach.js (nouveau), ui/marketView.js (nouveau), sim/progression.js, sim/offseason.js, sim/career.js, sim/rating.js, sim/test.js, data/playerRules.js, data/economy.js, data/players.js, ui/homeView.js (libellé du coach), app.js (panneau des transferts + bouton Simulate bloqué tant qu'il y a des décisions), docs/design.md (sections 1 et 7), backup/2026-11-28-mercato/ (sauvegarde avant modif)
- Décisions prises : il n'existait aucun transfert dans le code ; les joueurs « partis » de ton équipe étaient des retraites, remplacées automatiquement. Désormais ton équipe n'est plus jamais complétée automatiquement : tu choisis tes recrues (3 propositions) et les offres de l'IA pour tes joueurs s'affichent dans un panneau « transfer window » (accepter / refuser). Progression : 35 % de l'écart au potentiel par an avant 18 ans, plafonné selon l'OVR (+4 max entre 75 et 84, +3 au-delà de 85), donc +1 à +4 pour reyyn et bibbaba au lieu de +8. Potentiel de départ moins généreux (16 ans : OVR +6 à +9 ; reyyn passe de 93 à 89). Coach : modificateur de note d'équipe (coaching − 60) × 0,08, plus fort sous pression, réutilisable par le moteur de match via rateTeam.
- Reste à faire : brancher la fenêtre entre les splits dans le déroulé match par match (openMidSeasonWindow) ; le potentiel 94 de bibbaba vient de stats.json (à baisser si tu le trouves trop haut) ; tu peux ajouter un champ "coaching" aux coachs dans stats.json pour régler leur niveau ; les retraites restent nombreuses (≈ 50 par saison, M0nkey M00n passe à 80 % de risque à 26 ans), règle à revoir si tu veux.

## 28/11/2026 10:00 — Refonte visuelle façon jeu de gestion (Hallmark + impeccable)
- Fichiers créés / modifiés : index.html, styles.css, tokens.css (nouveau), base.css (nouveau), app.js (fonction render uniquement), ui/homeView.js, ui/matchCard.js, ui/tournamentView.js, ui/qualifyTables.js, ui/viewer.js, backup/2026-11-28-design/ (sauvegarde de l'ancienne interface)
- Décisions prises : thème Sport de Hallmark passé en sombre (fond bleu-noir, Saira Condensed en majuscules pour les titres, Albert Sans pour le texte, JetBrains Mono pour les chiffres, un seul accent vert "boost" pour l'action principale et ton équipe). Fin du cyan néon, des halos et des libellés mono espacés. Bandeau du club (logo, nom, saison, budget, masse salariale), bilan de saison en chiffres + feuille de résultats, OVR coloré par palier (90+ en vert), phase suisse des Opens en colonnes compactes, frise cliquable des étapes de la saison dans la visionneuse. Emoji des médailles retirés de l'affichage (PLACE_MEDALS reste dans constants.js, plus utilisé par l'UI). Simulation, data/ et Supabase non modifiés. Fins de ligne CRLF conservées.
- Reste à faire : tester en vrai avec ton compte Supabase ; si tu veux revenir en arrière, recopier les fichiers de backup/2026-11-28-design/ et supprimer tokens.css et base.css.

## 28/11/2026 09:10 — Corriger les âges des joueurs
- Fichiers créés / modifiés : data/stats.json (champ age de 21 entrées), backup/2026-11-28-ages/stats.json (sauvegarde avant modif), JOURNAL.md
- Décisions prises : cause = joueurs/coachs sans date de naissance dans stats.json, l'âge était tiré au hasard (16-25) par initialProfile ; ajout des âges des 10 coachs EU, de reyyn (16, source Sheep Esports) et de 9 joueurs mineurs ; ViitiN et kroado passent de 19 à 18 (nés le 30/11/2007). Âges calculés au 28/11/2026.
- Reste à faire : 56 joueurs de régions mineures sans date de naissance connue gardent un âge tiré au hasard ; idée : remplacer ce tirage par un âge par défaut plus réaliste (18-22).
