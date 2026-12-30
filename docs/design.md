# RL Manager : règles de conception

Ce document décrit les règles du jeu avant le code. Il sert de référence pour les modules `data/`, `sim/`, `season/` et `ui/`. Toute règle modifiée ici doit être reportée dans le code.

Tous les montants sont en milliers de dollars ($K), calés sur la scène RLCS 2026 réelle (source : Liquipedia).

## 1. Joueurs

### Attributs
- **age** : âge réel, +1 par saison.
- **proYears** : années de pro (depuis l'entrée dans le jeu), +1 par saison.
- **potential** : plafond d'OVR. Ne baisse jamais.
- **ovr** : niveau actuel, calculé à partir des stats (`STAT_WEIGHTS`) : mechanics 15 %, attack 15 %, mental 15 %, gameSpeed 11,25 %, defense 11,25 %, goalkeeping 7,5 %, **réactivité 25 %** (anciens poids × 0,75 depuis le 29/11/2026). La pression ne compte pas dans l'OVR.
- **reactivity** (réactivité, 29/11/2026, demande de Gauthier) : réflexes et vitesse de réaction. Très haute chez les jeunes, elle baisse dès 23 ans puis de plus en plus vite. Elle vaut le niveau du joueur (OVR de ses autres stats) plus un écart lié à l'âge : +10 jusqu'à 17 ans, +8 à 20 ans, +6 à 22 ans, +3 à 23 ans, 0 à 24 ans, −5 à 25 ans, −11 à 26 ans, −18 à 27 ans, −25 à 28 ans, −45 à 32 ans. Chaque intersaison, elle perd la différence entre deux âges : −3 à 23 ans (≈ −0,75 d'OVR), −5 à 24 ans (≈ −1,25), −6 à 25 ans (≈ −1,5), −7 à 26-27 ans (≈ −1,75). Elle suit le gain naturel des jeunes, pas les résultats ni l'aléa, et ne vieillit pas pendant la saison. À la création d'un joueur (teams.json, régens, académie) et à l'ouverture d'une ancienne sauvegarde, l'OVR ne change pas : les autres stats compensent. Un coach garde une réactivité égale à son niveau. Colonne « React. » dans l'écran du club.
- **contract** : équipe, salaire annuel, saisons restantes.
- **careerEarnings** (milliers de $) : total des cash prizes touchés en carrière. Au départ, gains réels d'avant 2026 lus dans `data/careers.json` (top 500 des gains Liquipedia au 28/11/2026, en $, avec `wins` = nombre de 1res places) ; 0 pour les joueurs hors de ce classement. Colonne « Earnings » dans All players.

### Âge et progression
- **Âge minimum en pro : 13 ans** (limite Psyonix).
- **11 à 12 ans** : ranked uniquement, pas de compétition. Progression passive très faible.
- La progression se fait **stat par stat**, pas sur l'OVR.
- **Stats techniques** (mechanics, gameSpeed, attack, defense, goalkeeping) : chaque saison, chaque stat reçoit un gain naturel + un bonus de résultats + un petit aléa (−1, 0 ou +1, une chance sur 4 chacun).
  - Gain naturel : 35 % de l'écart au potentiel avant 18 ans, 30 % de 18 à 20 ans, 15 % à 21‑22 ans, 0 ensuite ; plafonné selon l'OVR actuel : +1 à 75 et plus (+1 de plus par tranche de 6 points d'écart au potentiel, pour les pépites), +4 de 60 à 74 (+1 par tranche de 4 points d'écart), +12 de 40 à 59, +14 sous 40. Réglage du 29/11/2026 (avant : 15 % et 8 %, +1 par 10 points à 75+, +2 à 60-74, +9, +12) pour que les pépites atteignent leur potentiel vers 21-23 ans, avant le déclin de la réactivité.
  - Bonus de résultats (à tout âge) : 1,5 × (note de saison − 5,5) + bonus d'équipe aux Worlds (champion +2, finaliste +1,5, top 4 +1, top 8 +0,5, qualifié 0, non qualifié −0,5), tronqué entre −2 et +4 par stat. Les notes de saison simulées vont d'environ 4,2 à 6,9.
  - Repères pour un jeune crack de 16 ans (≈ 76 d'OVR, potentiel 94) : saison moyenne ≈ +3 d'OVR ; champion du monde très bien noté ≈ +6 à +7 (boost Worlds compris) ; équipe non qualifiée et mauvaise note ≈ +1.
  - Simulation de 12 saisons (sim/test.js) : un régen à 90+ de potentiel a ≈ 75 d'OVR à 18 ans, ≈ 80 à 20 ans, 85 à 93 à 22-23 ans ; les meilleurs joueurs du monde ont alors 22-23 ans et 90-93 d'OVR.
  - Un régen de 13 ans (OVR 20) devient jouable vers 16‑17 ans.
- **Mental et pression** : ils viennent avec l'âge et le coach. Chaque saison, ils comblent 30 % de l'écart avec la valeur typique de l'âge (13 ans : 40, 16 ans : 55, 20 ans : 68, 24 ans : 78, 28 ans : 85) et ne baissent jamais. Un bon coach donne en plus une chance de +1 par stat (coaching 70 : 50 %, 88 et plus : 80 %).
- Les 15‑16 ans ont donc un mental et une pression bas dans stats.json.
- Le potentiel n'est jamais dépassé par l'OVR.
- **Progression continue** : après chaque Open et chaque Major, tous les joueurs sous contrat reçoivent 6 % de leur progression annuelle (gain naturel, mental et pression, note personnelle depuis le début de saison, à partir de 3 manches). Sur 8 événements, ≈ la moitié de la progression se fait pendant la saison ; l'intersaison applique le reste, plus le résultat de l'équipe aux Worlds et l'aléa. Le total d'une saison reste le même.
- Potentiel de départ d'un joueur réel sans valeur dans stats.json : OVR + 2 à 5, +1 par année sous 20 ans (16 ans : +6 à +9).

### Évolution des résultats
- **Major ou Worlds manqués** : quand une équipe n'est pas qualifiée pour un Major (ou pour les Worlds), la note de saison de chacun de ses joueurs baisse aussitôt de 0,1 par Major et de 0,25 pour les Worlds (−0,45 au plus sur la saison). La note médiane de référence pour la progression est 5,15 : la plupart des équipes ratent Majors et Worlds, la baisse ne doit pas faire régresser tout le monde. Les matchs suivants peuvent la faire remonter. Cette note pèse ensuite sur la progression, le potentiel et la retraite.
- Un bon résultat personnel (notes élevées, MVP) ou d'équipe (progression en Worlds) fait monter l'OVR d'un petit pas.
- Un mauvais résultat le fait descendre progressivement.
- Un joueur très bon dans une équipe qui échoue progresse moins qu'un joueur moyen dans une équipe qui gagne.

### Potentiel
- Il ne baisse pas.
- **+1 de potentiel** pour les **5 meilleures notes moyennes de la saison** (minimum 20 manches jouées). Un vétéran peut en bénéficier.

### Régens (nouveaux joueurs)
| Détection | OVR d'entrée | Potentiel | Fréquence |
|---|---|---|---|
| 11 ans en ranked (cas normal, depuis le 29/11/2026 ; avant : 13 ans) | 15 à 16 (19 à 20 à 13 ans après 2 saisons de ranked) | 70‑84 : 65 % · 85‑89 : 25 % · 90‑94 : 8 % · 95‑98 : 2 % · 99 : 1 sur 1 000 000, soit 10 % de grosses pépites dont 2 % à 95 et plus (Gauthier, 29/11/2026 ; avant : 80 / 15 / 5 / 0,1 %) | Autant que nécessaire pour remplacer les retraités |
| 11‑12 ans (crack) | 30 à 35 | 78 à 99, poids proportionnel à (100 − potentiel) : 78 ≈ 9 %, 99 ≈ 0,4 %, moyenne ≈ 85 | Par région et par saison : EU/NA 80 %, MENA/SAM 55 %, OCE/APAC/SSA 40 % (avant : 45 / 30 / 20 %) |

- Un crack reste en ranked jusqu'à 13 ans, puis entre sur la scène pro.
- Chaque saison, un régen de 11 ans est créé par retraité (il joue en ranked jusqu'à 13 ans), dans la région du partant. Les régens attendent dans un vivier de prospects et progressent.
- Un prospect peut remplacer un retraité quand il a au moins 13 ans et un OVR à 18 points ou moins du niveau de sa région (en pratique vers 16‑17 ans). Un prospect non signé à 22 ans quitte le jeu.
- **Provisoire, en attendant le mercato** : si aucun prospect n'est prêt, l'équipe recrute un remplaçant généré (17‑19 ans, OVR proche du niveau régional).
- **Pseudos** (02/12/2026, sim/pseudos.js) : générés par lib/pseudoGenerator (copie du projet GenerateurdePseudo), style Pro depuis le 25/12/2026, 3 à 8 caractères : prénom transformé (LVCAS, Pedroo, Rikux), nom inventé (Kairo), mot court de la région (Brabo, Dingo), mot « gamer », personnage d'animé (Zenitsu). Les prénoms suivent la nationalité du joueur, y compris en Afrique. Les joueurs déjà créés gardent leur pseudo. Jamais le pseudo d'un joueur ou coach existant, d'un retraité ou d'un champion réel (Worlds, Majors), casse et ponctuation ignorées.

### Académies et scouting (section 5 du cahier des charges, 29/11/2026)
Code : sim/academy.js (académie de l'utilisateur, branchement sur la carrière), sim/aiAcademies.js (orgs IA), sim/academyCircuit.js (circuit), sim/academyShared.js (règles communes, promotion d'urgence). Réglages : `ACADEMY` dans data/economy.js. Tuto : ui/academyGuide.js. Test : sim/testAcademy.js.
- **Coût** : 500 000 à la fondation, puis 100 000 par saison, plus les contrats des jeunes et le salaire du coach d'académie. Plus de seuil de trésorerie (l'ancien seuil de 5 M est supprimé) : il suffit de pouvoir payer la fondation. Une équipe sans org ne peut pas fonder.
- **Orgs IA** : depuis le 28/12/2026, une org ouvre son académie dès qu'elle en a les moyens, sans tirage au sort et avec la même règle partout : payer la fondation, garder 150 K$ de réserve (au prix de sa région) et tenir 3 saisons avec ses revenus, dont 75 % de ses gains sportifs de la saison passée (`foundAiAcademies`, réglages `ACADEMY.ai`). Les plus riches l'ont dès le début de la carrière. Elle la ferme seulement si la saison suivante la mettrait dans le rouge (`career.academyClosures`). La rouvrir devient alors son objectif : 30 % de ses chances d'achat habituelles et 30 % de sa caisse par transfert, puis réouverture au plus tôt 2 saisons après, avec une réserve double. Une news annonce la fermeture et la réouverture.
  - Mesures (9 carrières de 20 saisons), académies par région à la saison 10, avant puis après : EU 6,1 et 6,6, NA 4,1 et 4,8, MENA 4,4 et 3,7, SAM 2,9 et 2,0, OCE 1,3 et 1,4, APAC 0 et 0,8, SSA 0,1 et 0,7. Pioneers en a une dans 33 % des carrières à la saison 5 (0 % avant). 5,2 jeunes promus par saison (4,7 avant).
  - **Fermeture par l'utilisateur** (`closeAcademy`, academy/academyExits.js) : bouton de l'onglet Académie, entre deux saisons seulement. La fenêtre montre l'économie par saison, le prix d'une réouverture (plein tarif) et le sort de chaque jeune : libre, promu (13 ans et plus) ou vendu (75 d'OVR et plus). Le coach redevient libre ; anciens (`career.academyPast`) et palmarès sont gardés.
  - Elle signe au plus 1 prospect par intersaison (le plus gros potentiel de sa région), garde 4 jeunes au plus, et promeut jusqu'à 2 jeunes prêts par intersaison (13 ans minimum, OVR à 18 points ou moins du niveau régional) : s'il manque un joueur, s'il dépasse le moins bon de 2 points (ce joueur est libéré), ou en réserve (1 place) s'il est à 12 points ou moins du moins bon ou s'il a 18 ans (dernière chance : avant le 02/12/2026, il quittait l'académie libre avant d'être regardé). L'académie ferme aussi si l'org disparaît.
- **Coach d'académie** : chaque académie a son propre coach (2 coachs par structure), pris parmi les coachs libres. Il entraîne les jeunes (sinon, le coach de l'équipe première) et joue au circuit académique quand il manque un jeune. Il vieillit et part à la retraite comme un coach libre.
- **Liste des prospects** : à chaque fenêtre de transferts, l'onglet Roster montre les jeunes de moins de 13 ans en ranked de la région de l'académie (8 plus gros potentiels), puis les jeunes de 13 ans et plus (prospects et joueurs du ranked repérés). L'utilisateur propose un contrat d'attente de 5, 10 ou 20 K par saison.
- **Concurrence IA** : l'académie IA la plus riche de la région (avec de la place) s'intéresse aussi au prospect. Enchère sous pli : plafond caché du rival selon le potentiel (5 K sous 85, 10 K de 85 à 89, 20 K à 90+), un cran de plus si sa trésorerie atteint 3 M (jusqu'à 30 K, imbattable), un cran de moins une fois sur deux. L'utilisateur signe s'il offre plus que le plafond ; sinon le jeune signe tout de suite chez le rival.
- **Âge** : 18 ans maximum (avant : 21) ; à 19 ans, un jeune doit être signé ou quitter l'académie. Promotion dans le roster : 13 ans minimum, pendant une fenêtre de transferts.
- **Avenir d'un jeune** (Gauthier, 28/12/2026 ; ui/academy/youngExitModal.js, academy/academyExits.js) : une seule fenêtre, ouverte par le bouton « Son avenir » de l'onglet Académie et, pour chaque jeune à décider, quand l'utilisateur termine son mercato (sans décision, la saison attend). Choix : le promouvoir (13 ans et plus), le garder, le prêter, le vendre (75 d'OVR et plus), le libérer (deux clics, possible à tout moment).
  - **De 75 à 79 d'OVR**, il peut rester jusqu'à 18 ans si le club paie `ACADEMY.keepSalaries` : 40, 55, 70, 90 puis 110 K$ par saison. La question revient quand il progresse encore. À 80 (`leaveOvr`) ou à 19 ans, il doit partir. Remplace la sortie obligatoire à 75, jugée frustrante. Les seuils se lisent sur l'OVR arrondi, celui de l'écran. Les académies IA suivent la même règle, si elles gardent leur réserve de sécurité après l'avoir payé. Mesuré sur 4 carrières de 10 saisons avant et après : même nombre d'académies IA (19 en moyenne) et même trésorerie médiane.
  - **Prêt** (academy/academyLoans.js) : une saison dans un club où il est titulaire à coup sûr, régions mineures d'abord, puis là où il apporte le plus. Le club d'accueil paie tout son salaire. Il garde sa place à l'académie (`academyRoom`), y revient avant l'intersaison, et ses matchs entrent dans son carnet. Sa progression de la saison est déduite de l'intersaison, comme pour un pro.
  - Un jeune ne refuse plus jamais de signer à cause de son temps de jeu (demande de Gauthier).
- **Mémoire de l'académie** (Gauthier, 28/12/2026) : le carnet d'un jeune (`p.academyLog`, academy/academyNotebook.js) garde une ligne par saison (âge, OVR, potentiel, places, prêt) toute sa vie, même s'il change d'académie ; `p.academyFirst` est sa première arrivée. `career.academyRecords[club]` garde aussi `seasons` (classement, places, trio et coach de chaque saison) et `exits` (tous les départs non promus, sans limite) ; un titre garde le trio, le coach et le finaliste. Le détail des événements n'existe que pour la saison en cours. Anciennes sauvegardes converties au chargement (`upgradeAcademyMemory`) ; les saisons déjà effacées ne reviennent pas. Un jeune ou un coach d'académie IA a maintenant sa fiche. Tests : academyMemory.test.js, youthLoan.test.js, academyExits.test.js.
- **Registre des retraités** (Gauthier, 29/12/2026 ; academy/retirees.js, ui/academy/retireesView.js, `ACADEMY.retirees`) : tout ancien pro de 40 ans ou moins sans poste ni diplôme peut devenir coach d'académie, aspirant libre ou simplement retraité. Un diplômé ne coache plus qu'en équipe première, et un aspirant n'y entre pas. Son niveau se calcule comme à la retraite (mental et pression ; estimés d'après l'OVR pour les retraités d'avant le registre). Prime : 40 K$ dès 85 d'OVR, 15 K$ de 78 à 84, aucune pour un ancien du club ni en dessous. Dès 85, l'ancienne star ne vient que dans un club top 4 de sa région ou à une académie titrée, sans tirage. Il fait 3 saisons d'aspirant.
- **Coachs aspirants** (Gauthier, 28/12/2026 ; academy/coachTraining.js, `ACADEMY.trainee`) : un pro à la retraite qui veut coacher devient aspirant (`coach.trainee`). Aucune équipe première ne peut l'engager. Une académie n'engage que des aspirants ; ils y progressent, passent leur diplôme en 3 saisons (2 avec un Major ou le Mondial académique), puis s'en vont.
  - Le diplômé d'un club rejoint les coachs libres, mais reste réservé à ce club jusqu'à la fin de son mercato (`reservedFor`). Sans académie, un aspirant passe son diplôme seul en 2 saisons et progresse deux fois moins. Il y a toujours 2 aspirants libres par région : le jeu en crée de modestes. Les coachs déjà en poste avant la règle gardent leur place.
  - Le palmarès garde les 12 derniers coachs : saisons, titres avec l'académie, titres RLCS gagnés depuis.
- **Antenne** (Gauthier, 28/12/2026 ; academy/outpost.js, `ACADEMY.outpost`) : une seule deuxième académie, dans une des 3 régions les plus faibles de la saison, hors de la sienne. 1 M$ à l'ouverture puis 200 K$ par saison, sans réduction ; académie principale ouverte depuis 3 saisons. Elle reste ouverte si la région progresse.
  - 3 jeunes pile, tous de sa région : de quoi jouer le circuit, sans remplaçant (Gauthier, 29/12/2026). Un jeune prêté libère sa place. Une antenne déjà ouverte avec 4 jeunes les garde. Ils signent au club ou sont prêtés à un club de leur région. Pas de vente, de déménagement ni d'appel sur blessure.
  - Elle joue dans sa zone sous l'id `<club>+outpost`, avec ses points et son palmarès. Si les deux académies sont dans la même zone, une seule va au Major. Elle ferme si le manager change de club.
  - Code : `career.outpost`. Les règles de l'académie travaillent sur celle du contexte (`inAcademy`, `eachAcademy`, academyCore.js), la principale par défaut.
- **Gros chèques pour un jeune d'académie** (Gauthier, 28/12/2026 ; academy/youthOffers.js, `ACADEMY.youthOffers`) : à chaque mercato, 40 % de chances qu'un club riche (1 M$ en caisse, une académie avec de la place) offre 1,5 à 3 fois son prix pour un de vos jeunes de 13 ans et plus, sous 75 OVR, avec au moins 85 de potentiel. Il rejoint leur académie. On accepte, on refuse, ou on demande plus une fois (+25 %, une chance sur deux). La fin du mercato attend la réponse.
  - Prix d'un crack : l'indemnité normale, ou 40 K$ + 15 K$ par point de potentiel au-dessus de 85 si c'est plus (choix de Claude : à 48 d'OVR, l'indemnité normale ne vaut que 15 K$).
  - Dans l'autre sens : une offre par mercato pour un jeune d'une académie IA, à 1,5, 2 ou 3 fois son prix (30, 50 ou 75 % de chances, 20 points de moins chez un club riche, 20 de plus chez un club sans argent). Liste « Voir tous les jeunes des académies ».
- **Salaire des coachs selon leurs titres** (Gauthier, 28/12/2026 ; `coachPay`, `COACH_HIRING.titles`) : base de 35, 60 ou 90 K$ selon la note, plus une part par titre des 3 dernières saisons (équipe première : Open 10 %, Major 25 %, Worlds 50 % ; académie : 5, 10 et 20 %). Plafonds : 250 K$, et 60 K$ pour un aspirant. Il ne change qu'à la signature ou au renouvellement. Mesuré sur 14 saisons : salaire moyen de 66 à 81 K$, sans club de plus dans le rouge. Les titres d'avant la règle ne comptent pas.
- **Suivre l'académie** (Gauthier, 28/12/2026) :
  - **Le lundi** (ui/season/mondayView.js) : à la fin d'un événement joué aussi par l'académie, l'équipe première à gauche, les trois jeunes à droite (résultat, meilleur jeune, potentiel gagné, finale à revoir). « Voir le tournoi » mène au classement et au bracket. Sans académie inscrite, l'écran d'avant reste.
  - **Messages** (academy/academyNews.js) : seulement premier titre du club, finale du Mondial et jeune à 75 d'OVR (une fois par jeune, `p.readyTold`).
  - **Bilan de fin de saison** : une page de plus dans le bilan animé, avec les titres, le niveau de chaque jeune avant et après l'entraînement, et ceux dont l'avenir est à décider.
  - **Fiche d'un pro** : onglet « Formation » avec son carnet de jeune, clubs IA compris. **Accueil** : dernière place de l'académie à côté du rang du club. **Changement de club** : le palmarès reste au club, et le total gagné ailleurs s'affiche dans les records.
- **Palmarès des académies** (Gauthier, 28/12/2026 ; academy/academyHonours.js, ui/academy/academyHonoursView.js) : vue « Palmarès » de l'onglet Académie, visible même après une fermeture. Le mur montre une ligne par saison, ses trophées et l'équipe du plus beau titre (4 saisons par page). Classement de toutes les académies depuis le début de la carrière (`ACADEMY.ranking`) : 10 points par Mondial, 4 par Major, 1 par Open, 2 par joueur formé (promu ou vendu) devenu titulaire en RLCS, c'est-à-dire avec au moins 30 matchs dans une saison. Les titres d'avant le 28/12/2026 comptent, sans leur équipe.
- **Carnet en pleine page** (ui/academy/notebookView.js, `notebookPages`) : une page par saison, les 4 dernières d'abord. Coéquipiers et trophées sont relus dans le bilan de l'académie, rien n'est copié dans la fiche du jeune.
- **Circuit académique** (refait le 28/12/2026 avec Gauthier ; academy/academyCircuit.js, academyFormats.js, academyMatches.js) : 6 Opens, 2 Majors et le Mondial, joués après l'étape RLCS correspondante (ou à la fin de la saison si elle est simulée). Réglages : `ACADEMY.circuit`.
  - **Quatre zones** : Europe ; Amériques (NA, SAM) ; MENA et Afrique (MENA, SSA) ; Asie-Pacifique (APAC, OCE). Un Open se joue dans chaque zone : 2 groupes (4 au-delà de 10 équipes, avec des quarts), puis demies et finale. Major : les 2 premières de chaque zone sur le split, en tableau. Mondial à 16 : 2 par zone, puis les 8 meilleures aux points ; 4 rondes suisses (le code de la Coupe Challengers), puis un tableau de 8. BO5, et BO7 dans les tableaux du Major et du Mondial.
  - **Vrais matchs** : chaque série passe par le moteur de match (buts, arrêts, notes). L'adversaire est jugé par rapport au plateau de l'événement, pas à celui des pros. À chaque événement, une équipe joue à son niveau ± `formSd` (écart type 7). Le GDD annonçait 6 ; en carrière, le joueur gagnait encore 6,3 titres sur 9. Avec 7 : 4,4 (3 carrières de 9 saisons). À 8, 4,0.
  - **Trois jeunes pour s'inscrire** : le coach ne joue plus. Une académie IA recrute donc jusqu'à 3 jeunes d'un coup, puis 1 par saison.
  - **Alignement** : en Auto, les 3 meilleurs ; sinon les titulaires choisis dans l'onglet (`academy.roles`, 3 au plus), complétés par les jeunes en Auto puis ceux du banc. Le choix d'un jeune parti est oublié, celui d'un jeune appelé sur blessure l'attend.
  - **Équipes amateurs de jeunes** (academyAmateurs.js) : elles complètent chaque zone à 8, dès la première saison. Tirées une fois par saison, de niveau 30 à 50. Elles gagnent environ 6 événements sur 27, surtout là où il y a peu d'académies.
  - Aucun gain d'OVR. Un jeune aligné peut gagner 1 de potentiel selon sa place (`potentialChance`) ; la chance à l'Open a baissé, car il y a 4 vainqueurs au lieu d'un. Prime du Mondial : 100 K$.
  - Sauvegarde : les séries ne sont gardées que pour la saison en cours (environ 90 Ko), avec les manches de la dernière finale du joueur. Le bilan garde ensuite places, séries gagnées et perdues, plus longue suite de victoires, meilleure note et score des finales. Une saison coûte environ 30 ms de calcul.
  - **Page « La saison »** (ui/academy/academySeasonView.js), visible sans académie : les 9 événements en haut, groupes et tableau de celui qu'on regarde, choix de la zone, classement, et « Revoir la finale » manche par manche. Elle remplace l'ancien onglet du circuit et la colonne de droite. « Vos jeunes » montre la progression, les derniers scores et la note de chacun.
- **Promotion d'urgence (blessure)** : si un titulaire (3 meilleurs OVR) est blessé, un jeune de l'académie, quel que soit son âge, peut le remplacer (bouton « Remplacer le blessé », hors fenêtre de transferts). Un seul jeune par blessé. Il rentre dès que le blessé est guéri, et toujours avant une fenêtre de transferts et l'intersaison : il ne peut ni rester dans le roster, ni être vendu. Les équipes IA appellent leur meilleur jeune seulement quand il leur reste moins de 3 joueurs valides. Pendant son absence, le coach d'académie prend sa place au circuit.
- **Régens de départ** (Gauthier, 30/11/2026) : à la création d'une carrière, un régen par équipe dans sa région, une équipe sur deux à 11 ans, l'autre à 12 ans (sim/regens.js, startingProspects). Sans eux, les premiers jeunes prêts arrivaient 2 saisons trop tard et l'OVR moyen des titulaires baissait de 2 à 3 points vers les saisons 8 à 12 ; avec eux, la courbe sur 20 saisons est celle d'avant.
- **Onglet Académie** (Gauthier, 30/11/2026) : onglet à part dans la barre du club (ui/academyView.js), après Roster. Il montre les jeunes avec OVR, potentiel et parcours : arrivée (année, âge, OVR et potentiel d'alors, `p.academyJoin`), progression depuis l'arrivée, bilan du circuit académique (événements, victoires, meilleure place) et détail saison par saison (`p.academyLog`). Puis le coach d'académie, les prospects de moins de 13 ans (visibles toute l'année, offres seulement pendant une fenêtre), les jeunes talents (pendant une fenêtre), le circuit de la saison avec le classement des académies, et les anciens (`academy.alumni`, 60 au plus : promus, libérés, partis à 19 ans) avec leur club actuel. Pastille sur l'onglet quand un titulaire blessé peut être remplacé par un jeune. Les primes de performance restent sous le Roster.
- **Bilan de l'académie sur la fiche équipe** (Gauthier, 02/12/2026) : case « Info académie » à côté du nom du club (grisée « Pas d'académie » sans académie), qui ouvre une fenêtre (ui/academyRecapModal.js) : Opens, Majors et Worlds académiques gagnés, liste des titres par année, joueurs promus (année, âge et OVR à la promotion, club actuel ou agent libre / coach / retraité, âge, OVR, stats de la saison) avec fiche joueur au clic. Pour l'utilisateur et les IA ; une académie fermée garde son bilan. Données : `career.academyRecords` par équipe (sim/academyRecords.js), hors de l'historique donc jamais archivé ; vieille sauvegarde : promus repris de `academy.alumni` et circuit de la dernière saison seulement. Lecture : sim/academyRecap.js. Test : sim/testAcademyRecap.js.

### Régénération (boost Worlds)
- **Champion du monde : +1 OVR** pour chaque joueur, sans dépasser le potentiel.
- **Finaliste : +1 de potentiel** pour chaque joueur.
- L'OVR bouge toujours par pas entiers.
- Note technique : la somme des `STAT_WEIGHTS` vaut 1,0. Ajouter Δ à chacune des 6 stats pondérées monte l'OVR d'exactement Δ.

### Retraite
- Carrières courtes (29/11/2026, demande de Gauthier : zen, Vatira et Nobu jouaient encore à 27-28 ans) : la plupart des joueurs arrêtent vers 24-26 ans, même les stars. Âge moyen de retraite simulé ≈ 24,5 ans (avant ≈ 26), ≈ 45 retraites par saison, quelques joueurs seulement à 27 ans et plus.

| Âge (saison jouée) | Probabilité de base |
|---|---|
| < 20 ans | 1 % |
| 20‑21 ans | 2 % |
| 22 ans | 4 % |
| 23 ans | 8 % |
| 24 ans | 18 % |
| 25 ans | 35 % |
| 26 ans | 55 % |
| 27 ans et plus | 80 % |

- **Modificateurs** : +10 points si l'OVR a baissé de 2 ou plus sur la saison (fréquent à partir de 25 ans avec la réactivité) ; +10 points si l'OVR est à plus de 5 points sous le niveau de sa région ; probabilité divisée par 2 si l'équipe finit dans le top 4 aux Worlds ou si la note moyenne est ≥ 7,5, **seulement jusqu'à 24 ans** (après, les résultats ne retiennent plus personne).
- **Bornes** : plancher 1 %, plafond 90 %.
- Un joueur qui prend sa retraite quitte son équipe à la fin de la saison.
- **Vérifié le 29/11/2026 (cahier des charges, section 7)** : sur 60 saisons simulées (2_travail/simulation-long-terme.mjs), 0 à 6 joueurs actifs de 28 ans et plus par saison sur ≈ 395, soit 0,6 % des titulaires. Un Atomic ou un Vatira encore actif à 28-30 ans reste une exception rarissime ; règles inchangées.
- **Pop-up d'adieu et récap des retraites (01/12/2026, demande de Gauthier)** :
  - Quand un joueur ou le coach du club de l'utilisateur prend sa retraite, une pop-up d'adieu animée s'ouvre à la fenêtre d'après-Worlds, après les événements de club (ui/retirementModal.js, retirement.css) : maillot au pseudo et à l'OVR final qui monte sous un projecteur doré, poussière qui flotte, âge, OVR final, saisons en pro, dernier club et « La suite » (retraite complète, devient coach libre, engagé comme coach par un club). Une carte par retraité, une seule fois par intersaison (`career.retirementsSeen`).
  - Récap « Retraites » de l'intersaison sur le modèle de « Qui va où ? » (ui/retirementBoard.js) : votre club en tête, filtre région / toutes régions, joueurs (OVR décroissant) puis coachs, ce que devient chacun. Ouvert par le bouton « Retraites » de l'onglet Transfer window (fenêtre d'après-Worlds) et par « Toutes les retraites » sur la pop-up d'adieu.
  - Ce que devient un retraité est lu dans l'état actuel du monde (sim/retirements.js) : un reconverti engagé plus tard par un club apparaît comme « Désormais coach de X ».
  - Coachs : retraite possible à partir de 50 ans, en poste ou libres (section 7, inchangé). Les coachs libres qui arrêtent sont désormais dans le rapport d'intersaison (`offseason.retiredFreeCoaches`). Les 50 coachs réels ont 16 à 30 ans au départ (22 en médiane) : leurs retraites n'arrivent qu'après 20 à 30 saisons de carrière.
  - Fiche de retraité (`career.retired`) : `proYears`, `nationality` et, pour un coach, `coaching` ajoutés (anciennes fiches : champs absents, affichage sans eux).

### Roster
- **3 titulaires et 1 remplaçant.** Les 3 meilleurs OVR jouent (sauf rôle choisi, et avec une marge pour le titulaire en place, voir « Effectif, réserve et prêts »). Le remplaçant sert en cas de blessure ou de méforme.
- Le **coach** peut être le remplaçant (un remplaçant n'est pas forcément coach). Une équipe avec coach peut donc n'avoir que 3 joueurs.
- Le coach ne joue qu'en dernier recours, s'il ne reste pas 3 joueurs valides, réserve et jeunes promus compris (Gauthier, 27/12/2026). Son OVR reflète sa carrière de joueur : pic de carrière en RLCS, ajusté à son âge actuel (ex-pro de haut niveau ≈ 62‑70, coach sans carrière pro ≈ 40‑50, valeur par défaut). Les ex-pros ont leurs stats dans stats.json.
- Un jeune peut entrer en pro dès 13 ans : le choix se fait sur l'OVR.
- Un roster incomplet après les retraites est complété (4 joueurs, ou 3 + le coach). **Sauf l'équipe de l'utilisateur** : il choisit lui-même parmi 3 recrues proposées (meilleurs prospects prêts de sa région, sinon joueurs semi-pros générés).

### Effectif, réserve et prêts (sim/lineup.js, sim/loans.js, cahier des charges du 29/11/2026, section 3)
- **Effectif illimité** pour l'utilisateur : 3 titulaires + 1 remplaçant + le coach, les autres joueurs sous contrat sont en **réserve** (salaire payé en entier, pas de match, progression avec l'âge mais sans le résultat de l'équipe aux Worlds ni le boost Worlds). Recruter, promouvoir un jeune de l'académie ou signer un agent libre n'est plus bloqué par un roster plein.
- **Récompenses** : seuls les 3 titulaires, le remplaçant et le coach (`rewardedIds`) reçoivent les titres (Majors, Worlds) et les cash prizes. Ni la réserve ni un joueur prêté.
- **Rôles** (`p.contract.role`, onglet Roster) : Auto (les meilleurs OVR), Titulaire, Remplaçant, Réserve. Un rôle choisi passe avant l'OVR ; 3 titulaires et 1 remplaçant choisis au plus (le plus faible repasse en Auto). Si un titulaire manque (blessure) : le remplaçant, puis la réserve (jeunes promus compris), puis le coach, puis un blessé diminué.
- **Clause Remplaçant** (offre de contrat et prolongation, case à cocher) : le joueur arrive avec le rôle Remplaçant, ne joue que si un titulaire est blessé et demande 25 % de moins (`CONTRACT_TALKS.benchFactor`). Un joueur qui serait titulaire chez toi (OVR au-dessus de ton 3e titulaire) refuse la clause : il faut proposer sans elle.
- **Prêts** (`LOANS`, data/economy.js) : un joueur de la réserve peut être prêté pendant une fenêtre, jusqu'à la fin de la saison (retour dans la réserve de son club avant l'intersaison, sans rappel anticipé). Le club prêteur paie **60 %** du salaire, l'hôte **40 %**. Un club n'accueille qu'**un prêté à la fois** ; il accepte si le joueur est meilleur que son plus faible titulaire (ou si son roster est incomplet) et s'il peut payer sa part. Une équipe sans org n'accueille pas de prêt (elle ne paie pas de salaire). Le prêté ne touche **ni titres ni cash prizes** chez l'hôte et ne peut pas être acheté pendant le prêt.
- **Stabilité des titulaires** (`LINEUP_STABILITY`, data/playerRules.js, 01/12/2026) : en rôle Auto, on ne trie plus sur l'OVR seul mais sur un score = OVR **+1,5** pour un titulaire en place (titulaire au dernier événement de ce club, `p.starterOf`) **+ indemnité payée par ce club / 100** (au plus +2, `p.signedFor`, posé à l'achat). Un titulaire ne perd donc plus sa place pour 1 point d'OVR, et une recrue chère (330 K$ → +2) n'est pas mise au banc à la légère. Les titulaires sont retenus avant chaque événement (`rememberStarters`). Vaut pour les IA et pour l'utilisateur en Auto ; un rôle choisi passe toujours avant.
- **IA** : une org garde au plus 1 joueur en réserve (`LOANS.aiReserveMax`) au lieu de libérer son surplus, et le prête une fenêtre sur deux en moyenne (`aiChance` 50 %) à l'équipe plus pauvre de sa région qu'il renforce le plus (pas pendant les Worlds pour les équipes qualifiées). Les IA ne prêtent pas à l'utilisateur.
- **Listes dans l'onglet Roster** (02/12/2026, ui/rosterView.js) : à tout moment, l'utilisateur met un joueur sur la **liste des transferts** (indemnité −20 %, plus d'offres) ou sur la **liste des prêts** (`p.loanListed`). À l'ouverture d'une fenêtre, jusqu'à 3 clubs (`LOANS.listRequests`, un par région d'abord, ceux à qui il apporte le plus ; mêmes règles que ci-dessus) envoient une **demande de prêt**, et un refus laisse la place au club suivant (28/12/2026 : avant, un seul club demandait, toujours le plus faible de sa région) ; si la fenêtre est déjà ouverte, la demande arrive tout de suite, et un joueur mis sur la liste des transferts est regardé aussitôt par les IA (une fois par fenêtre, `scoutListedPlayer` ; pas en pré-saison ni pendant les Worlds). Offres de transfert et demandes de prêt s'acceptent ou se refusent dans l'onglet Roster. Une demande de prêt acceptée vaut même pour un titulaire (il quitte l'effectif jusqu'à la fin de la saison) ; une demande refusée ne bloque pas la fenêtre.

### Blessures (sim/injuries.js)
- Après chaque Open, Major et LCQ, chaque joueur (pas les coachs) a 2 % de risque de se blesser.
- Absence de 1 événement (60 %), 2 (30 %) ou 3 (10 %). La fenêtre entre les splits compte comme un événement de repos (aucune nouvelle blessure). Tout le monde est guéri à l'intersaison.
- Un blessé sort du trio : le remplaçant prend sa place, puis la réserve (jeunes promus compris), puis le coach. S'il n'y a personne, le blessé joue avec −6 d'OVR de match.
- Réglages : `INJURY` dans `data/playerRules.js`. La blessure est stockée sur le joueur (`injury.eventsLeft`) et sauvegardée avec la carrière. Badge « Blessé · N » dans l'onglet Roster.

### Maladies
- Une maladie est une blessure affichée « Malade » (15 % des blessures, `INJURY.illnessShare`) : même durée, même absence, aucune perte d'OVR (Gauthier, 23/12/2026). Les maladies longues et les décès ont été retirés du jeu ; une ancienne sauvegarde est convertie au chargement.

### Remplaçants réels
- **Équipes de départ** (28/12/2026) : `data/teams.json` suit les transferts réels jusqu'au 23/12/2026. Un joueur parti dans une équipe du jeu y commence. Une équipe dissoute dont au moins deux joueurs ont monté une nouvelle équipe prend son nom ; son `id` ne change pas (sauvegardes), et `logo` évite le logo de l'ancienne org. Un joueur sans équipe connue garde la dernière ou prend une place libre. `tools/alignTeamHistory.py` met l'historique d'accord et signale ceux dont la vraie équipe n'est pas dans le jeu. Une carrière commencée avant garde ses rosters.
- **Équipes ajoutées** (29/12/2026) : la vraie équipe d'un joueur de départ qui n'était pas dans le jeu y est créée, en plus des 16 de sa région (EU 19, NA, SAM et APAC 18, OCE 17). Un Open prend toujours 64 ou 72 équipes : les dernières amateurs laissent leur place. Roster réel : PxR Team, INSHALLAH GAMING, Overlooked. Dernière équipe connue, complétée par d'anciens coéquipiers sans équipe : Team Finland, day 1 round 2, Top Chedda (Alxx, scythe, Axfood), arancini (tms), W key (aguz), Team Aztra (caard), bills (elliott, Hawk). Joueur sans données : 4 points sous le coéquipier connu le plus faible. Les amateurs jouent sous la 16e équipe de la région (`amateurFloor`). Une carrière commencée avant n'a pas ces équipes (`dropTeamsAddedSince`).
- Remplaçants réels (Liquipedia, 28/11/2026) : 12 équipes ont un 4e joueur dans `data/teams.json`, avec des stats 4 points sous le plus faible titulaire. GracesBlaze a un coach qui est aussi remplaçant (Cery) : le moteur le fait déjà jouer s'il manque un titulaire. 40 coachs réels manquants ont aussi été ajoutés (OVR de coach par défaut, sans stats dans stats.json).

### Personnalité (sim/personality.js, réglages `PERSONALITY` dans data/playerRules.js)

- Chaque joueur a un trait, tiré une fois d'après son id (40 % équilibré, 20 % fidèle au club, 20 % cherche l'argent, 20 % cherche les trophées), affiché au mercato avec son effet au survol.
- **Club formateur** : un jeune qui signe son premier contrat pro à 17 ans ou moins (prospect, agent libre) a ce club pour club formateur et y devient fidèle 35 fois sur 100 ; un jeune monté de ton académie, 70 fois sur 100.
- **Négociation avec l'utilisateur** : cherche l'argent +20 % au recrutement, +10 % à la prolongation ; fidèle +25 % pour quitter son club (+50 % son club formateur), −15 % pour prolonger (−25 % dans son club formateur) ; cherche les trophées +30 % (au lieu de +15 %) vers une équipe nettement plus faible, −10 % vers une équipe plus forte de 3 points, +15 % pour prolonger dans une équipe qui a raté son objectif. Trio sans org : fidèle −20 points de chance de le convaincre, chasseur de trophées +4 points par point d'écart de note.
- **Mercato IA** : un fidèle refuse tout départ 8 fois sur 10 (19 sur 20 dans son club formateur), tiré une fois par fenêtre ; cherche l'argent : seulement vers une org plus riche, et il demande 20 % de salaire en plus ; cherche les trophées : seulement vers une équipe au moins aussi forte, et s'il est dans une équipe qui a raté son objectif, il veut partir (son club le cède 20 % moins cher, il accepte une équipe à 1 point près).

### Postes
- Trois postes en 3v3 (rotation) : **1er homme** (attaquant : presse et finit les actions, ex. zen, Daniel, dralii), **2e homme** (milieu : soutient et relance, ex. Atow), **3e homme** (dernier défenseur, ex. Vatira). Tout le monde tourne : le poste est la tendance de jeu du joueur.
- Poste préféré : fixé dans stats.json pour les joueurs connus (`"position"`), sinon déduit des stats (attaque − moyenne défense/arrêts) : dans un roster réel, les 3 titulaires se répartissent les 3 postes, du plus offensif au plus défensif. Joueur généré : déduit de ses stats.
- Poste tenu : celui du contrat (choisi à la signature, modifiable **à tout moment dans l'onglet Roster**, 02/12/2026), sinon le poste préféré. Donner à un titulaire le poste d'un autre titulaire les échange (`setLinePosition`) : les 3 postes restent couverts.
- En match : −1,5 de note d'équipe par poste non couvert par les titulaires, et pour un joueur placé hors de son poste préféré, un malus d'OVR selon ses stats (`sim/positions.js`, `positionMalus`) : 1 point, plus 1,5 par point de stat qui lui manque pour le nouveau poste par rapport au sien, plafonné à 8. Stats de chaque poste : attaque (1er homme), moyenne attaque et défense (2e), moyenne défense et arrêts (3e). Un joueur complet comme Vatira perd 1 partout ; zen perd 4 en 2e homme et 8 en 3e.

### Coach
- Le coach agit sur la force collective : un modificateur s'ajoute à la note moyenne des titulaires à chaque manche (`sim/coach.js`, réutilisé par le moteur de match via `rateTeam`).
- Note de coaching : champ `coaching` de stats.json s'il existe, sinon la stat `mental` du coach. Sans coach : 40.
- Modificateur = (coaching − 60) × 0,08, augmenté de 15 % par niveau de pression (Worlds : +45 %), borné entre −2,5 et +3.
- Repère : un coach à 75 contre un coach à 45 vaut ≈ +2,4 de note d'équipe, soit ≈ 57 % de chances de gagner une manche à joueurs égaux. Un meilleur coach peut donc compenser des joueurs un peu moins forts.
- Un coach qui joue (titulaire manquant) garde une présence mentale : la moitié de son effet de coach (pression comprise). Ex. coach 75 : +1,2 sur le banc, +0,6 sur le terrain ; c'est toujours mieux qu'aucun coach (−1,6).
- **Recrutement** : en début de saison (et au lancement d'une carrière), une équipe IA sans coach en recrute un si c'est une vraie organisation et que son budget couvre son salaire. Coaching visé selon le budget : 1 500 K$ et plus → 62‑78, 800 K$ et plus → 52‑68, sinon 42‑58. Salaire : 90 K$ (coaching 70+), 60 K$ (60‑69), 35 K$ en dessous. L'utilisateur sans coach choisit parmi 3 candidats dans la fenêtre de transferts (facultatif).
- Le salaire du coach compte dans la masse salariale.
- **Potentiel de coach** : chaque coach a une note de coaching et un potentiel de coach. Sa note monte de +2 par saison jusqu'à 31 ans, +1 jusqu'à 37 ans, +1 de plus si son équipe finit dans le top 4 des Worlds, sans dépasser son potentiel ; son mental monte d'autant. Coach réel : potentiel = coaching + (38 − âge) / 4 (Gauthier, 29/12/2026 ; avant : / 2). **Note de coaching des coachs réels** (29/11/2026, demande de Gauthier) : champ `coaching` de stats.json, fixé d'après leur palmarès de coach sur Liquipedia, avec Ferra et Extra comme repères. Ferra 88 (Worlds 2022-23, Majors, EWC 2025) et d7oom-24 88 (Worlds et EWC 2026, Raleigh Major) ; Satthew 87 (Worlds 2025, London Major) ; Kassio 84 (Worlds et EWC 2024) ; Extra 82 (Paris Major 2026, top 4 des Worlds) ; Eversax et Xpére 80 ; n0ah 77 ; ViolentPanda et STL 76 ; adam_baguette 74 ; brunovisqui 72 ; eekso, pekitas, Michi 70 ; vainqueurs d'Opens régionaux 65-68 ; 54-60 pour des résultats modestes ; 45-50 sans résultat notable ou sans page Liquipedia (Nick, Axfood, Venom, Kairos, Mara, SlaYeR, Inertia, Drew). Sans champ `coaching`, la note reste le mental. Coach généré : coaching + 0 à 5. Retraite des coachs (section 7, 29/11/2026 ; avant : 30 % dès 40 ans) : possible à partir de **50 ans**, 10 % par saison à 50-54 ans, 20 % à 55-59, 35 % à 60-64, 60 % ensuite ; en poste ou libre, le coach rejoint alors les retraités.
- **Déclin des coachs** (Gauthier, 28/12/2026) : dès 40 ans, coaching et potentiel baissent à chaque intersaison : −1 de 40 à 44 ans, −2 de 45 à 49 ans, −3 de 50 à 54 ans, −4 ensuite, jamais sous 40 (autant que sans coach). Un top 4 aux Worlds rend 1 point de coaching. Un potentiel jamais atteint fond de 2 points de plus par saison, jusqu'à rejoindre la note. Repère : un coach à 89 à 35 ans vaut 89 à 40 ans, 84 à 45, 74 à 50, 59 à 55. Le coach d'académie baisse aussi. Dans une carrière déjà commencée, la baisse part de la note actuelle, sans rattrapage. Réglages : `COACH_GROWTH.decline`. Mesuré sur deux carrières de 40 saisons : les 5 meilleurs coachs en poste restent entre 85 et 95, au moins 40 coachs en poste valent 70 et plus dès la 8e saison, et leur moyenne en fin de carrière passe d'environ 80 à 70-77.
- **Les très bons coachs restent rares** (Gauthier, 29/12/2026) : une quinzaine de coachs à 80 et plus, en poste et libres réunis, sans limite forcée : aucun coach ne baisse à cause des autres, seul l'âge fait baisser. Peu de coachs ont le potentiel pour y arriver. Avant ces réglages : 40 à 50 en saison 20. Mesuré sur quatre carrières de 35 saisons : 16 en moyenne en saison 20 (14 à 20), 14 en saison 27 (13 à 17), 11 à 12 en saison 35 (8 à 16). Deux anciennes carrières à plus de 40 repassent à une quinzaine en 10 à 15 saisons, par l'âge seul : les potentiels déjà enregistrés ne changent pas. Un coach à 10 points ou plus de son potentiel gagne 1 point de plus par saison avant son déclin (`COACH_GROWTH.farFromPotential`).
- **Anciens joueurs** : à sa retraite, un joueur devient coach (libre) avec 80 % de chances s'il a 85 d'OVR ou plus (les légendes : Ferra, Turbopolsa, Fairy Peak, Extra ont suivi ce chemin), 30 % à 78‑84, 5 % en dessous. Coaching de départ = moyenne du mental et de la pression du joueur − 10, de 40 à 72 (Gauthier, 29/11/2026 ; avant : 50 + (OVR − 70) × 0,8), **Un gros mental de joueur fait un bon coach** (Gauthier, 29/12/2026), star ou pas : le potentiel dépend du rang de mental parmi les joueurs de 23 ans et plus du moment, à 5 points près. Mental médian : 58 ; meilleur que 80 % d'entre eux : 63 ; que 90 % : 71 ; que 95 % : 76 ; le plus fort : 87 (`RETIRED_TO_COACH.potentialByMentalRank`). Un rang et non un seuil fixe, car presque toutes les stars de 2027 ont un gros mental : un seuil donnait 30 coachs à 80 et plus en saison 20, puis presque aucun en saison 35. Être dans les 5 % de plus gros mentaux ajoute aussi 10 points de chances de devenir coach. Les 40 meilleurs coachs libres restent disponibles.
- **Le coach n'est pas obligatoire.** En début de saison, une org IA sans coach décide d'en chercher un (90 % de chances à 1 500 K$ de budget et plus, 60 % à 800 K$ et plus, 35 % en dessous). Elle ne prend qu'un coach à la hauteur de son standing (coaching minimum 62, 52 ou 42 selon le budget), qui rende l'équipe plus forte qu'aucun coach (plus de 40), et qu'elle peut payer. Le marché (coachs libres de sa région + coachs générés, pas toujours au niveau) peut ne rien offrir : elle reste alors sans coach. Une org dont l'utilisateur débauche le coach ne le remplace pas tout de suite : elle décide au début de la saison suivante.
- Les orgs IA recrutent parmi ces coachs libres et des coachs générés ; à l'intersaison, une org remplace son coach (une chance sur deux) par un coach libre de sa région meilleur d'au moins 5 points, si elle peut le payer.
- **Un coach n'a qu'une équipe** (29/11/2026) : un coach généré reçoit un id et un nom jamais pris (72 prénoms au hasard, « Coach Christophe », puis « Coach Christophe 2 »…), `installCoach` refuse un coach déjà en poste ailleurs, et l'utilisateur ne peut pas engager un candidat signé entre-temps par une autre équipe. Au chargement, une ancienne sauvegarde est réparée (`dedupeCoaches`) : un coach partagé reste chez l'utilisateur, sinon chez la première équipe ; les coachs générés au même nom sont renommés.

### Nationalités et drapeaux (data/nationalities.js, sim/nationality.js, ui/flag.js)
- Chaque joueur et coach a une nationalité (`nationality`, code ISO en minuscules ; gb-eng, gb-sct, gb-wls pour le Royaume-Uni). Un drapeau (flags/<code>.svg, jeu flag-icons, licence MIT) s'affiche devant son pseudo partout : choix d'équipe, All players, All rosters, fiche équipe, effectif, mercato, transferts IA, leaders, académie.
- Joueurs et coachs de teams.json : nationalité réelle relevée sur Liquipedia le 29/11/2026. Sans page Liquipedia : nationalité la plus fréquente de ses coéquipiers.
- Régens, remplaçants et coachs générés : nationalité plausible de leur région (`REGION_NATIONALITIES`, ex. SAM : Brésil 59 %, Argentine 14 %, Chili 14 %…), tirée de façon déterministe par id sans toucher au tirage aléatoire de la simulation. Fixée à la création, elle ne change plus (transfert dans une autre région compris). Tous les pays officiels de la région y sont (règlement RLCS 2026), même rares ; la Chine n'est pas dans la liste de l'APAC.
- Orgs : drapeau du pays du siège (`ORG_NATIONALITY`, Liquipedia), à côté du nom d'équipe partout. Org internationale sans pays dominant : drapeau européen (G2). Équipe sans org : drapeau de la nationalité partagée par au moins deux de ses joueurs, sinon aucun. Sans majorité, une équipe EU porte le drapeau européen (RMH EZ). Ikkaku est français, quel que soit son effectif (Gauthier, 26/12/2026).
- Palmarès réel de l'accueil (orgs les plus titrées, champions du monde) : orgs disparues du jeu (`HISTORIC_ORG_NATIONALITY`, ex. iBUYPOWER, Dignitas, Team BDS en Suisse, G2 européenne) et joueurs historiques (`HISTORIC_PLAYER_NATIONALITY`, ex. Kaydop, Turbopolsa) par nom ; les autres pseudos sont retrouvés parmi les joueurs du jeu.

### Adaptation à une nouvelle région (data/languages.js, sim/adaptation.js, 01/12/2026)
- Au lancement de la carrière, chaque joueur est **adapté** à la région où il joue (anglais de base, il y vit déjà). Une ancienne sauvegarde est traitée pareil au chargement.
- Un joueur qui joue pour une équipe d'une **autre région** que les siennes (`p.adaptedRegions`, sa région d'origine par défaut) a un **malus de note de match** : **3 points** sans langue commune (ex. Saoudien en Europe), **1 point** s'il parle une langue de la région (ex. Brésilien en Europe, Espagnol en Amérique du Sud). Langues : `NATIONALITY_LANGUAGES` (par nationalité) ; une région parle les langues de ses nationalités qui pèsent au moins 1,5 % de ses joueurs (`REGION_LANGUAGE_MIN_SHARE`), plus l'anglais comme langue commune en EU, NA, OCE, SSA et APAC.
- Le malus s'efface **linéairement** : +8 % après chaque Open, Major, LCQ et Worlds, +20 % à l'intersaison (`ADAPTATION`) : adapté en une saison. Une saison simulée d'un coup rattrape les événements à l'intersaison. Une fois adapté, la région est retenue : aucun malus s'il y revient. Un prêté s'adapte à la région de son club d'accueil. Les coachs n'ont pas de malus.
- Le malus compte dans la note de match (`gameRating`) et la note d'équipe (`teamRating`), pas dans le choix des titulaires. Fiche joueur : ligne « Adaptation (région) » (Adapté, ou barrière de la langue / langue locale, pourcentage et malus restant).

### Trophées individuels (sim/awards.js)
- Remis à la fin des Worlds, comme les « player accolades » RLCS. **Condition : jouer dans une équipe qualifiée pour les Worlds** et avoir disputé au moins 20 manches dans la saison.
- **MVP de la saison** : meilleure note moyenne de la saison.
- **Meilleur attaquant** : plus de buts par manche. **Meilleur meneur de jeu** : plus de passes décisives par manche. **Meilleur défenseur** (gardien) : plus d'arrêts par manche. La note départage les égalités.
- **MVP des Worlds** : meilleure note sur les seuls matchs des Worlds, parmi les joueurs de l'équipe championne.
- **Révélation de l'année** : meilleure note parmi les joueurs dans leur première saison pro.
- Gardés par saison dans l'historique (`awards`) et comptés par joueur dans `career.awards` (colonne « Trophées » du tableau de tous les joueurs).

- Certaines équipes sont 3 joueurs associés qui cherchent une org (ex. Radosin Corp, Looking for Organization). Elles sont marquées `"org": false` dans teams.json.
- Pas de budget de club, pas de revenus de structure, pas de salaires (joueurs et coach) : ils vivent des cash prizes, partagés entre les 3 titulaires et le coach.
- Leurs joueurs peuvent être recrutés sans indemnité (pas de contrat à racheter). Elles ne recrutent pas de coach payé.

## 2. Contrats

- **Durée** : 1 à 3 saisons.
- **Salaire** : fixe sur toute la durée du contrat.
- Le salaire annuel doit tenir dans le budget de l'équipe. Il n'y a pas de salary cap (Gauthier, 23/12/2026).

### Barème des salaires (EU/NA, $K par an)
| OVR | Salaire |
|---|---|
| Élite 90+ | 324 (27 K par mois) |
| Très bon 85‑89 | 200 |
| Bon 80‑84 | 120 |
| Correct 75‑79 | 70 |
| < 75 | 40 |

- Régions mineures : salaires × 0,4.
- Repère : un trio élite coûte 972 K$ par an.

## 3. Buyout et transferts

### Règle du buyout
> **Buyout = salaire restant du contrat + indemnité de transfert.**
> Payé par l'équipe qui recrute, versé à l'équipe quittée.

Exemple : Zen quitte Team Vitality pour Karmine Corp. Karmine Corp paie le salaire restant de Zen et l'indemnité. Team Vitality reçoit l'argent.

### Indemnité de transfert
- Calibrage réel : Gentle Mates a payé ~1 M$ d'indemnités pour un trio élite, soit ≈ 330 K$ par joueur.
- Calculée sur une **valeur** : l'OVR, ou (OVR + potentiel) / 2 pour un joueur de 18 ans ou moins. De 19 à 21 ans, un quart du potentiel restant s'ajoute à l'OVR.
- **Plafond : 1 000 $K.**

| Valeur | Indemnité ($K) |
|---|---|
| 72 et moins | 15 |
| 77 | 40 |
| 82 | 90 |
| 87 | 180 |
| 91 | 330 |
| 94 | 560 |
| 97 | 850 |
| 99 | 1 000 |

Entre deux lignes, le prix monte point par point (`TRANSFER_FEE_CURVE`).

### Prix demandé à l'utilisateur (Gauthier, 26/12/2026 : plus dur, mais personne d'inachetable)
- Titulaire +30 %, meilleur joueur de son équipe +20 %. Contrat dans sa dernière saison : −20 %.
- **Un gros club tient à sa star** (`USER_BIDS.hold`, revenus de 400 K$ ou plus) : son meilleur joueur, ou un titulaire à 88 ou plus, sous contrat pour deux saisons ou plus. Il demande 1,5 fois le prix, ou le prix normal contre un remplaçant à 6 points d'OVR au plus.
- Pas de prix fort si le club est endetté, si le joueur est sur la liste des transferts ou veut partir. Jamais plus de 1 000 K$.

### Fin de contrat (pré-contrat)
- Un joueur dans la **dernière saison** de son contrat peut négocier librement **dès que son équipe ne peut plus se qualifier aux Worlds**.
- Il ne négocie qu'avec les équipes non engagées aux Worlds.
- **Indemnité nulle.** La signature prend effet à la fenêtre d'après-Worlds.
- Ouverture en jeu : à la fin du Major 2, pour les équipes ni qualifiées aux points ni au LCQ ; puis à la fin du LCQ pour ses perdants. Coachs : prolongation anticipée seulement.
- **Prolongation anticipée** : dès la fin du Major 2, l'utilisateur peut prolonger ses propres joueurs en dernière saison, même s'il est encore en course.
- **Orgs IA** : à la fin du LCQ puis des Worlds, chaque org éliminée a 30 % de chances de chercher un joueur (`PRE_CONTRACTS`), au plus 2 signatures par région et un départ par équipe. Les joueurs de l'utilisateur sont visés comme les autres. Un fidèle refuse comme au mercato.
- Le joueur porte l'accord (`p.preContract`). Il ne peut plus être acheté. S'il prend sa retraite, ou si l'org signataire disparaît, l'accord tombe.
- Code : domain/market/preContracts.js, ui/market/preContractView.js (onglet Mercato).

### Risque de la structure
- Une équipe peut acheter une star à forte indemnité, puis compléter son roster avec des joueurs à coût nul (régens ou jeunes non utilisés).
- C'est une stratégie possible mais faible : le jeu ne la protège pas.

### Vérifications à l'achat
- L'équipe acheteuse doit disposer du budget pour payer le buyout.

## 4. Économie des équipes

### Revenus
Chaque organisation a ses propres finances (`ORG_FINANCES` dans data/economy.js) : des **revenus de structure** par saison (sponsors, partenaires, réseaux sociaux) et une **trésorerie** de départ. Une grosse org peut attirer les meilleurs joueurs ; une petite org couvre à peine ses salaires.

| Organisation | Revenus / saison ($K) | Trésorerie de départ ($K) |
|---|---|---|
| Gentle Mates, Team Falcons | 1 500 | 2 000 |
| Team Vitality | 1 200 | 1 500 |
| NRG, Shopify Rebellion | 900 | 900 / 700 |
| Manchester City, Twisted Minds | 800 | 700 |
| NiP, FUT, Gen.G, AGG, Geekay, SSG | 650 à 700 | 400 à 500 |
| FURIA, Team Heretics, M80, BIG | 450 à 550 | 200 à 300 |
| Karmine Corp (difficultés financières) | 450 | 50 |
| FaZe Clan (difficultés financières) | 420 | 150 |
| Ikkaku, OGC FC, petites orgs EU | 220 à 380 | 80 à 150 |

- Autres organisations : revenus par région (EU 220, NA 180, MENA 180, SAM 160, OCE 90, APAC 80, SSA 75), trésorerie = 1/3 des revenus.
- Une équipe sans organisation n'a ni revenus ni budget.
- **Équipes devenues des orgs dans les données** (29/12/2026 ; `LATE_ORGS`, infra/persistence/careerStore.js) : Team Vision, ROUNDS, Team Abyssal et Midwest Mafia. Une carrière commencée avant leur donne une fois la caisse de départ, et paie joueurs et coach au barème. Celle que l'utilisateur dirigeait sans org le reste : il la fait passer pro lui-même. Celle qu'il a reprise en amateur puis quittée aussi. Une équipe qui jouait sous un nom provisoire (roster racheté par une org de retour) reprend son vrai nom.
- **L'argent se gagne avec les résultats** :
  - cash prizes de chaque Open, Major et des Worlds, versés à la fin de l'événement (barèmes ci-dessous) ;
  - prime des sponsors en fin de saison (`RESULTS_SPONSORING`) : Worlds gagnés +300, 2e +200, top 4 +150, top 8 +100, qualifié +50 ; Major gagné +100, Major joué +25 ;
  - revente des jeunes joueurs formés au club (indemnités de transfert).
- À l'intersaison, les orgs les plus riches choisissent leurs recrues (prospects) en premier.

### Événements financiers des clubs
Tirés à chaque intersaison (sim/clubEvents.js, `CLUB_EVENTS` dans data/economy.js), au plus un par org, affichés à la fenêtre d'après-Worlds (« Club news »). Les effets sur le roster ne touchent jamais l'équipe de l'utilisateur : il ne subit que les effets d'argent et de moral.

**Club de l'utilisateur** (s'il a une org) : mêmes chances que les orgs IA. Dans la fenêtre « flash info » (ui/clubEventModal.js), ses événements ont un effet plein écran : pluie de confettis pour une bonne nouvelle, cadre de néons rouges qui grésille pour une mauvaise (coupés ou figés avec prefers-reduced-motion).

| Événement | Chance / saison | Effet |
|---|---|---|
| Nouveau sponsor | 7 % (6 % avant le 02/12/2026) | revenus +25 % ; un petit poucet qui passe 650 K$ devient contender ; un renfort à la fenêtre suivante |
| Très gros sponsor | 0,2 % (petit poucet ou projet jeune) | revenus ×4, +2 000 K$ ; l'org garde son meilleur joueur, prend un coach et deux joueurs bien plus forts ; devient contender |
| Gros investisseur | 5 % (ajouté le 02/12/2026) | +300 K$ de trésorerie, revenus inchangés |
| Slot de ligue fermée (LEC, LTA, VCT) | 4 % (orgs présentes sur LoL ou Valorant) | budget RL −60 %, revenus −20 % pendant 2 saisons, mentalité d'un cran en dessous pendant 2 saisons |
| Gros transfert sur un autre jeu | 5 % (orgs présentes sur un autre jeu) | budget RL −30 % |
| Bootcamp annulé | 4 % | +50 K$, −1 de note d'équipe la saison suivante |
| ~~Retards de salaires~~ | supprimé le 02/12/2026 (plus de malus en dette) | — |
| Banqueroute | 30 % si budget < −150 K$ (orgs IA seulement) | budget à 0, revenus de petit poucet, mentalité projet jeune ; l'org garde son meilleur vétéran (salaire −50 %) et signe trois jeunes à fort potentiel, sans coach |
| Pause d'un an | 1 banqueroute sur 4 (IA) | l'org se retire une saison : l'équipe joue sans org (pas de salaires, cash prizes aux joueurs), puis l'org revient en petit poucet |
| Org vendue | 0,5 % pour toute org, celle de l'utilisateur comprise (tiré à part, `rollOrgSales`) | les nouveaux propriétaires retirent l'org de l'esport. L'équipe joue sans org (pas de salaires, cash prizes aux joueurs), budget à 0 (une dette reste), effets en cours annulés ; pour l'utilisateur, l'académie ferme (ses jeunes redeviennent prospects) et il continue en manager d'équipe sans org, sans événements annexes. **Rédemption** : si l'équipe gagne un Major ou les Worlds, l'org revient en petit poucet (budget d'une saison de revenus, salaires de nouveau payés) et nomme l'utilisateur CEO. Une équipe IA sans org peut aussi être reprise entre-temps par une nouvelle structure. Liste : `career.withdrawnOrgs` |

- **Pas de malus en dette** (Gauthier, 02/12/2026) : un club dont le budget est sous 0, utilisateur ou IA, ne tire plus que les bonnes nouvelles (sponsor, très gros sponsor). Ni slot de ligue, ni transfert sur un autre jeu, ni bootcamp annulé, ni retards de salaires, ni retrait d'un an : sinon il ne remonte jamais. Seule une org IA sous −150 K$ peut encore faire banqueroute (ou une pause), ce qui remet sa dette à zéro ; le club de l'utilisateur, jamais. Sans banqueroute, le tirage sert aux sponsors (`GOOD_NEWS` dans sim/clubEvents.js).
- Autres jeux des orgs (`OTHER_GAMES`) : LoL, Valorant, Counter-Strike, Rainbow Six, Overwatch, à vérifier.

### Mode dette (sim/debt.js, `DEBT` dans data/economy.js, Gauthier, 02/12/2026)
Un club dont le budget passe sous 0 est **en dette** ; sous −300 K$, en **dette profonde**. Il doit vendre à tout prix pour revenir dans le vert, et c'est un vrai challenge.

- **Joueurs soldés** : l'indemnité d'un joueur vendu par un club en dette est multipliée par 0,5 (0,35 en dette profonde), pour l'utilisateur comme pour les orgs IA (`askingPrice`). Pas de surenchère de l'IA.
- **Les IA se jettent dessus** (club de l'utilisateur) : chaque joueur a au moins 50 % de chances de recevoir une offre (80 % en dette profonde), jusqu'à 4 offres par fenêtre (6 en dette profonde). L'acheteur n'a plus besoin d'un vrai renfort (un joueur jusqu'à 3 points sous son plus faible titulaire l'intéresse) et peut venir d'une autre région si personne ne se présente dans la sienne.
- **Refus interdit** : le conseil oblige à vendre ; les offres ne peuvent pas être refusées tant que le budget est sous 0 (`DEBT.canRefuse`). Dès qu'une vente remet le budget au-dessus de 0, le refus redevient possible.
- **Plus de re-signature sans argent** : en dette, seuls les joueurs de 21 ans ou moins peuvent être prolongés ; les autres (et le coach) doivent partir libres. Recruter un joueur ou un coach demandait déjà le budget (buyout + une saison de salaire).
- **Jouer les jeunes** : les recrues proposées par la fenêtre et les promotions de l'académie restent possibles pour compléter le roster.
- **Orgs IA en dette** : avant leur mercato (phase 1), elles vendent leur joueur le plus cher, au prix soldé, à l'org la plus riche (de la région d'abord) qui peut payer et tenir la saison, pour qui c'est au moins un renfort égal ; 2 ventes par fenêtre au plus, tant qu'elles restent dans le rouge (`runDebtSales`, raison « Fire sale » dans « Qui va où ? »). Elles ne peuvent déjà plus acheter (budget insuffisant). Sous −150 K$, la banqueroute (événements ci-dessus) reste possible pour elles ; aucun autre malus d'événement en dette.
- Interface : bandeau rouge en tête de la fenêtre de transferts, bouton Refuser remplacé par « En dette : refus impossible » (fenêtre et onglet Roster), rappel au-dessus des fins de contrat.

### Équilibre à long terme (domain/clubs/dynasty.js, `DYNASTY` et `RESERVES`, 23/12/2026)
Avant ces règles, deux clubs gagnaient 56 Worlds sur 74 et l'argent des clubs triplait en 25 saisons.
- **Usure des champions** : à chaque titre mondial, les titulaires d'un club IA sont augmentés de 20 %. Le club de l'utilisateur paie à la prolongation : +5 % demandés par titre des 5 dernières saisons (15 % au plus ; 20 % et 60 % avant le 27/12/2026).
- **Nouveau défi** : 30 % de chances par titre récent (75 % au plus) qu'un titulaire champion demande à partir, même vers un club plus faible. Jamais un fidèle dans son club formateur.
- **Réserves** : en fin de saison, une org dépense 60 % de sa trésorerie au-dessus de 1 500 K$, utilisateur compris (ligne dans le bilan de saison).
- **Antenne obligatoire** (Gauthier, 29/12/2026 ; academy/richOutposts.js, `RICH_OUTPOST`) : une org IA encore au-dessus de 1 500 K$ après cette dépense ouvre une antenne dans une des 3 régions les plus faibles. Elle paie 1 000 K$, puis 200 K$ par saison pendant 2 saisons. La moitié va aux orgs de la région qui ont moins de 1 000 K$, celle de l'utilisateur comprise. Elle a un coach et 3 jeunes de la région, pris après les académies locales, et joue le circuit sous l'id `<club>+<région>` ; l'entretien paie tout. Un jeune à 75 d'OVR, trop âgé, ou dont l'antenne ferme devient libre. L'utilisateur n'est jamais obligé d'en ouvrir une. Mesuré avec l'Esports World Cup (24 carrières de 14 saisons par version) : les 5 orgs les plus riches passent de 1 239 à 925 K$ en moyenne, les orgs OCE, APAC et SSA de 218 à 302 K$ ; les titres et les top 8 des Worlds ne changent pas au-delà du hasard. Avec les jeunes : environ 2 antennes ouvertes à la fois, et plus de 4 jeunes sur 10 passés par elles jouent ensuite chez les pros en OCE, APAC ou SSA.
- **Ordre du mercato IA** : tiré au sort, pondéré par le budget, au lieu du plus riche au plus pauvre.
- Mesure : `node tools/measureBalance.js [saisons] [graines]`.

### Partage des cash prizes
- **L'organisation garde 20 %.** Ce montant va au budget de l'équipe.
- **Les 80 % restants sont divisés en parts égales entre les membres récompensés** : 3 titulaires, 1 remplaçant et le coach (5 parts au plus, depuis le 29/11/2026). La part de chaque joueur s'ajoute à `careerEarnings`.
- La réserve et un joueur prêté ne touchent pas de cash prize.

### Barèmes (en $K, par équipe)
| Place | Worlds (1 200) | Major (354) | Open EU/NA (133) | Open APAC/SSA (32) |
|---|---|---|---|---|
| 1 | 300 | 102 | 21 | 6,6 |
| 2 | 153 | 51 | 12 | 3,6 |
| 3‑4 | 99 | 36 | 8,1 | 2,4 |
| 5‑6 | 84 | 22,5 | 4,8 | 1,65 |
| 7‑8 | 66 | 15 | 3,6 | 1,2 |
| 9‑12 | 37,5 | 9 | 2,4 | 1,05 |
| 13‑16 | 17,25 | 4,5 | 1,8 | 0,6 |
| 17‑18 | 9 | | | |
| 19‑20 | 6 | | | |

- Opens des autres régions : barème EU × coefficient régional (dotations Liquipedia, Open 1 du Boston Major) :

| Région | EU, NA | MENA, SAM, OCE | APAC, SSA |
|---|---|---|---|
| Dotation | 133,2 K$ | 77,1 K$ | 32,1 K$ |
| Coefficient | 1 | 0,58 | 0,24 |

## 5. Salary cap (retiré)

Règle abandonnée par Gauthier le 23/12/2026 : aucun plafond de salaires, seul le budget de chaque équipe limite ses dépenses. Le numéro de section est gardé pour ne pas décaler les renvois.

## 6. Recrutement IA

- **Mercato entre équipes IA** (sim/aiMarket.js, réglages `AI_MARKET` dans data/economy.js), à la mi-saison et après les Worlds, avant que l'utilisateur ne voie la fenêtre :
  - les orgs passent dans un ordre tiré au sort, pondéré par leur budget, et n'achètent que sur déclencheur (`RECRUIT_TRIGGERS`) :
    - un titulaire décroche : (OVR moyen du trio − son OVR) / 5 + (5,15 − sa note de saison) / 0,6 ≥ 1 ;
    - super team éliminée avant le bracket final (hors top 8) d'un Major ou des Worlds, ou absente : 1 ou 2 joueurs ;
    - contender qui rate un Major : un joueur, ou le coach (4 fois sur 10) ;
    - nouveau sponsor : 1 joueur ; très gros sponsor : reconstruction ;
  - une fois déclenchée, l'org agit selon sa mentalité (95 % super team, 85 % contender, 80 % projet jeune, 60 % petit poucet) ;
  - cible : un joueur sous contrat, qui dépasse son plus faible titulaire d'au moins 3 points d'OVR, dans une équipe plus pauvre, de sa région ou de l'étranger ;
  - transferts internationaux (cahier des charges, point 12) : aucun visa ni permis de travail ; une recrue étrangère doit dépasser le seuil de 5 points de plus (`foreignExtraGap`) et compte 5 points de moins dans le choix, donc l'org ne va à l'étranger que pour un joueur nettement meilleur que ce qu'elle trouve chez elle ; le joueur garde au moins son salaire et touche au moins le barème de sa nouvelle région (`salaryIn`). Simulation de 10 saisons : environ un tiers des transferts IA d'après-Worlds sont internationaux ;
  - prix : celui demandé à l'utilisateur (indemnité selon la valeur, +30 % pour un titulaire, +20 % pour le meilleur joueur, plus le salaire restant) ; un joueur d'une équipe sans org part gratuitement ;
  - l'acheteur doit pouvoir payer, puis tenir la saison suivante (revenus − salaires, recrue comprise) ;
  - un joueur refuse une équipe plus faible de 2 points ou plus que la sienne, sauf si elle a de plus gros revenus que son org ;
  - 1 vente par équipe, 4 transferts par région après les Worlds et 1 à la mi-saison ;
  - l'acheteur libère son joueur en trop ; le vendeur complète son roster avec le meilleur prospect prêt (ou ce joueur libéré).
- **Mentalités de recrutement** (sim/recruiting.js, `RECRUITING_STYLES` et `ORG_STYLE` dans data/economy.js), affichées sur la carte de l'équipe et dans le bandeau du club :

| Mentalité | Orgs | Objectif | Recrutement |
|---|---|---|---|
| Super team | Team Falcons, Gentle Mates, Gen.G, Shopify Rebellion | Gagner les Majors et les Worlds | renfort dès +2 OVR, 2 achats par fenêtre |
| Contender | orgs à 650 K$ de revenus ou plus (Vitality, Man City, NiP, Geekay…) | Top 4 de la région | renfort dès +3 OVR |
| Projet jeune | Karmine Corp, et au départ toute org dont le trio compte un vétéran (23 ans ou plus) et deux jeunes (21 ans ou moins) : AGG, BIG, FUT, PCS Stride, T18, Heartless, SCR | Construire l'avenir autour d'un vétéran | jeunes de 21 ans ou moins à potentiel ≥ OVR + 5, jugés sur (OVR + potentiel) / 2 ; un vétéran (23 ans ou plus) seulement s'il n'y en a pas parmi les titulaires ; prospects choisis sur le potentiel |
| Petit poucet | les autres orgs | selon le rang de note dans la région (voir objectifs de saison) | au plus 50 % du budget par transfert, meilleur rapport gain / prix |

- **Objectifs de saison** (sim/objectives.js, `SEASON_GOALS`, `STYLE_GOALS`, `GOAL_LADDER` dans data/economy.js), pour toutes les équipes, orgs ou non. Fixés au premier match de la saison (`career.goals`), mesurés à la fin (`history[].objectives`) : super team, gagner un Major ou finir dans le top 4 des Worlds ; contender, finir dans le top 4 de la région (points de la saison) ; les autres selon leur rang de note dans la région : 1-2 se qualifier pour les Worlds (pas pour un projet jeune), 3-6 jouer un Major, 7-11 atteindre le top 8 d'un Open, 12 et plus ne pas finir dernier. Affichés sur la carte de l'équipe et dans le bandeau du club.
  - objectif raté : au mercato d'après-Worlds, l'équipe change un joueur si aucun autre déclencheur ne joue (raison « Objectif de saison raté ») ; une équipe sans org ne bouge que pour cette raison ;
  - objectif atteint (petite équipe : sans org, petit poucet, projet jeune) : chaque titulaire refuse de partir 7 fois sur 10 pendant la fenêtre (le projet avance).
- **Petites équipes** (sans org, petit poucet) : quota à part, 1 transfert par région à la mi-saison et 3 après les Worlds. Une équipe sans org ne prend qu'à un autre trio sans org (un trio plus fort, ou à 2 points près si le sien a raté son objectif) ou un agent libre de sa région (OVR ≥ niveau de la région − 6) ; un petit poucet regarde aussi les agents libres.
- **Protection contre le pillage** : une petite équipe (sans org, petit poucet, projet jeune) qui a vendu à la fenêtre précédente ne vend pas à celle-ci (`career.aiSales`) ; un joueur d'un trio sans org doit être convaincu de partir, par une org comme par un autre trio (même chance que pour l'utilisateur, section 7). Simulation de 10 saisons (2_travail/simulation-petites-equipes.mjs) : ventes de deux fenêtres de suite par la même équipe d'environ 18 à 4 ; joueurs pris aux équipes sans org par des orgs d'environ 105 à 95 (la protection étale les départs plus qu'elle ne les supprime).

- **Mercato en 3 phases** (cahier des charges du 29/11/2026, section 4 ; `MERCATO_PHASES`) : 1. les équipes IA recrutent entre elles (`runAiMarket`) ; 2. l'utilisateur fait son mercato ; 3. au clic sur « Finish my transfer window » (ou au match suivant s'il ne clique pas), les équipes IA qui ont perdu un joueur pendant la fenêtre (vendu à l'utilisateur ou en phase 1) cherchent un vrai remplaçant (`runAiReactions`, au moins +1 sur leur plus faible titulaire ; 2 réactions par région en pré-saison et à la mi-saison, 3 après les Worlds). La fenêtre se ferme alors et « Qui va où ? » montre les réactions (badge « Réaction (phase 3) »).
- **Liste des transferts** (`TRANSFER_LIST`, sim/morale.js, champ `p.transferListed`) : l'utilisateur liste ou retire ses joueurs (bouton dans « Votre effectif ») ; les IA listent à chaque fenêtre leurs joueurs qui veulent partir, leurs remplaçants et leurs titulaires qui décrochent. Un joueur listé coûte 20 % de moins, reçoit deux fois plus d'offres (80 % au plus), et une org peut l'acheter même à une équipe plus riche. Filtre « Joueurs listés seulement » dans la recherche.
- **Moral et demandes de départ** (`MORALE`, champs `p.morale` 0-100, `p.wantsOut`, `p.exitDecision`) : recalculés à chaque fenêtre. Cible = 60, −20 remplaçant, −15 si son OVR dépasse la note d'équipe de 4 points, −15 objectif raté (×1,5 chasseur de trophées), +10 objectif atteint, −20 sous-payé (< 80 % du barème, ×1,5 pour l'argent), +20 fidèle, +10 club formateur ; le moral fait la moitié du chemin à chaque fenêtre. Sous 35, le joueur demande à partir. Équipe de l'utilisateur : « Joueurs qui demandent à partir », accepter le met sur la liste, refuser coûte 0,5 de note d'équipe par joueur tant qu'il reste et il refuse de prolonger. **Exception vétéran** : le plus âgé des titulaires (23 ans ou plus) d'un projet jeune ne descend pas sous 55 de moral et ne demande jamais à partir ; il ne part que vendu.
- **Rotation des gros rosters** (`ROSTER_ROTATION`, demande « 80 % → 90 % ») : après les Worlds, une org du top 4 de sa région dont le trio n'a pas changé depuis 2 saisons change un joueur 9 fois sur 10 (raison « Roster figé »), hors quota régional : elle peut acheter à une équipe plus riche, à l'étranger sans écart en plus, et prend un joueur jusqu'à 2 points sous son plus faible titulaire (5 s'il n'y a personne) ; la recrue prend la place d'un titulaire, qui part toujours en agent libre : le jeu raconte une embrouille où ses deux coéquipiers l'ont viré (`clash` du transfert, affiché dans « Qui va où ? » et les news). Simulation de 10 saisons (sim/testMercato.js) : plus aucun trio du top 4 ne reste 6 saisons (3 à 5 au plus).
- **Nouvelles orgs riches** (`NEW_ORG_TARGET`) : une nouvelle org à 650 K$ de revenus ou plus (Al Qadsiah, BLG, T1, EDG, Team Liquid, Cloud9, G2, 100 Thieves, Fnatic) prend sa première recrue dans une équipe du top 3 de sa région (même plus riche), le joueur demandant +30 % de salaire. Budgets : Al Qadsiah 1 000 K$ de revenus et 1 800 K$ de cash, Endpoint 250 et 150.
- **Objectifs dynamiques** (`DYNAMIC_GOALS`, sim/objectives.js `refreshGoals`) : à la fin de chaque fenêtre (phase 3), l'objectif de chaque équipe est recalculé sur son roster du moment, puis décalé d'un cran : plus bas si l'org est dans le rouge, plus haut si son budget dépasse 2 saisons de revenus. Ordre : ne pas finir dernier, top 8 d'un Open, Major, top 4 régional, Worlds, titre.
- **Ambition selon le niveau réel** (`AMBITION`, sim/ambition.js, 02/12/2026, demande de Gauthier : son équipe double championne du monde à 94/87/89 restait « Underdog · Qualify for a Major ») : à chaque fenêtre, avant les objectifs dynamiques, la mentalité de chaque org (utilisateur compris) est revue. Niveau *elite* : top 2 de la note de la région et note d'équipe ≥ 86 ou titre récent (Major ou Worlds sur les 3 dernières saisons), ou titre récent et top 4 → au moins super team. Niveau *strong* : top 4 de la région ou Worlds joués la saison passée → au moins contender. La mentalité gagnée retombe sur celle d'origine quand le niveau ne suit plus (`club.earned`) ; une mentalité baissée par un slot de ligue (`styleRestore`) n'est pas touchée pendant l'effet. L'objectif de saison est le plus haut entre celui de la mentalité, celui du rang de note et celui du niveau (elite : titre ; strong : au moins top 4 régional), pour toutes les équipes. Ancienne sauvegarde : revue faite une fois au chargement, objectifs de la saison en cours recalculés.
- **Retrait temporaire d'une org** (`WITHDRAWAL`) : en plus de la pause qui suit une banqueroute, chaque org IA a 1 % de chances par saison de se retirer un an. L'équipe joue sans org sous le nom de son meilleur joueur + « Esport » (ex. « Lefty Esport », gardé dans `career.teamNames`), avec le drapeau européen en EU (sinon celui de ses joueurs). Au retour, l'org rachète son trio s'il est dans le top 8 de la région, sinon le meilleur roster sans org de la région (les deux rosters s'échangent ; l'autre équipe garde son nom). **Ancien nom** (Gauthier, 30/12/2026 ; domain/clubs/formerIdentity.js) : quand une org arrivée en cours de carrière se retire ou est vendue, l'équipe reprend le nom et le logo qu'elle avait avant elle, au lieu d'un nom généré. Exception (`WITHDRAWAL.rebrand`) : la Radosin Corp devient la Kaydop Corp, dans les deux cas. Une équipe sans vrai nom de club (`keepsItsName`, rules/orgNames.js : « 1 », « lsf »...) prend un nom pour rire de `TROLL_NAMES` au lieu du sien, et le garde : une chance sur deux entre les blagues de joueurs et les noms de noobs, puis un nom libre de ce style.
- L'équipe de l'utilisateur n'entre pas dans ce mercato : les offres pour ses joueurs lui sont présentées (section 7). La liste des transferts IA de la fenêtre est affichée dans le panneau de la fenêtre.
- À l'intersaison, les orgs les plus riches choisissent leurs prospects en premier.
- **Nouvelles structures** (cahier des charges, point 15 ; sim/clubEvents.js `rollNewOrgs`, réglages `NEW_ORGS` dans data/economy.js) : à chaque intersaison, 35 % de chances qu'une org arrive (au plus une, chacune une seule fois). Elle peut ouvrir dans n'importe quelle région, avec deux fois plus de chances dans sa région d'origine (`homeWeight`), et y reprend une équipe sans org (jamais celle de l'utilisateur ni une org en pause), garde son roster, paie désormais ses joueurs (contrats d'au moins 2 saisons), apporte sa trésorerie et ses revenus. Profils (28 vraies orgs riches absentes de teams.json, d'après les classements Forbes des orgs les plus valorisées et les grosses orgs de LoL en Asie ; une org déjà dans le jeu sous ce nom, même avec un suffixe, n'arrive jamais, d'où le retrait de BIG et de Gen.G) : projets jeunes Solary, MOUZ, Team GO et GameWard (EU, reprennent le roster sans org le plus jeune et prometteur) ; opportunistes Team BDS, LDLC OL, SK Gaming, Sprout, Eintracht Frankfurt, Unicorns of Love, Astralis, Movistar KOI, Guild Esports, Endpoint (EU), Team Liquid, Cloud9, G2 Esports, 100 Thieves, OpTic Gaming, Fnatic, Dignitas (EU/NA), LOUD, paiN Gaming, Team One (SAM), qui signent le meilleur roster sans org de leur région, plus un renfort ; grosses orgs BLG, T1, EDward Gaming (APAC) et Al Qadsiah (MENA) : super team, 1,8 à 2,5 M$ de cash, reconstruction au mercato suivant avec deux joueurs bien plus forts, souvent achetés à l'étranger. L'arrivée est gardée dans `career.newOrgs` (nouvelle équipe recréée au chargement, data/careerStore.js orgTeamFrom) et annoncée en tête des nouvelles des clubs. La nouvelle org est une nouvelle équipe (id <key>-<région>, son nom, son logo : logos/<key>.png, sinon ses initiales ; liens dans docs/logos-a-telecharger.md) qui reprend seulement le roster (joueurs et coach) et prend la place de l'ancienne dans la région. L'ancienne équipe garde son id, son nom et son palmarès : elle sort du jeu mais reste dans state.formerTeams (teamById la retrouve pour l'historique et les titres).
- **Bilan des régions** (cahier des charges, point 16 ; season/regionReview.js, réglages `REGION_REVIEW`) : tous les 5 ans, les 16 slots de Major et les 15 places Worlds sont redistribués : chaque place se gagne grâce à une équipe de la région. Règles complètes en section 24.

## 7. Fenêtres de transfert

- Une fenêtre entre les deux splits.
- Une fenêtre après le Worlds.
- Chaque fenêtre se joue en 3 phases (section 6) : les IA d'abord, puis l'utilisateur, puis les IA qui réagissent ; la fenêtre se ferme au clic sur « Finish my transfer window » ou au match suivant.
- **L'équipe de l'utilisateur n'est jamais modifiée automatiquement** (hors retraites). Pendant chaque fenêtre, les offres de l'IA pour ses joueurs lui sont présentées : il accepte ou refuse. Il doit répondre et compléter son roster avant de jouer la suite.
- Offres de l'IA : chaque joueur a 12 % de chances de recevoir une offre, +3 points par point d'OVR au-dessus de 80, +10 points s'il a 20 ans ou moins (60 % au plus) ; 2 offres au plus par fenêtre. L'acheteur est une org de n'importe quelle région (23/12/2026), qui a le budget et dont le plus faible titulaire est moins bon ; à budget égal, une org de la région a deux fois plus de chances d'être l'acheteur (`AI_OFFERS.homeRegionWeight`). Montant = indemnité de la section 3 (+0 à 25 %) + salaire restant, remboursé au plus au prix du marché : gonfler un salaire n'augmente pas le prix de revente. Le budget de l'acheteur est revérifié à l'acceptation.
- Offre acceptée : le joueur rejoint l'acheteur avec un nouveau contrat, l'acheteur libère son joueur en trop dans le vivier.
- **Pré-saison** : au lancement d'une carrière, une fenêtre s'ouvre avant le premier match (sans offre de l'IA).
- **Offres de l'utilisateur** (étape 4, première partie) : pendant une fenêtre ouverte, il cherche un joueur (région, nom ou équipe) et propose une indemnité. Prix demandé = indemnité de la section 3, +30 % pour un titulaire, +20 % de plus pour le meilleur joueur de l'équipe ; s'y ajoute le salaire restant. Le club accepte au prix demandé ou plus, fait une contre-proposition au prix demandé entre 75 % et 100 %, refuse en dessous et ne rediscute plus de ce joueur pendant la fenêtre. Le vendeur IA complète aussitôt son roster.
- Les agents libres (prospects prêts, joueurs libérés) et les joueurs d'équipes sans org coûtent 0.
- **Joueur d'un trio sans org** (Radosin Corp, Ikkaku, Pirate Token, lsf, WASSUP...) : pas d'indemnité, mais c'est souvent lui qui a monté le projet. Étape en plus avant le contrat : le convaincre de quitter ses coéquipiers, une tentative par fenêtre. Chance = 50 % + 6 points par point de note d'équipe d'écart (ton équipe − son trio), −15 points pour le meilleur joueur du trio, bornée entre 10 et 90 %. Raté : il reste avec son trio jusqu'à la fenêtre suivante. Convaincu : il demande +30 % de salaire (+56 % pour le meilleur joueur du trio, ×1,3 × 1,2).
- **Contrat avec le joueur** : une fois le club d'accord (ou directement pour un agent libre), rien ne bouge tant que le joueur n'a pas signé. L'utilisateur propose une durée (1 à 3 saisons), un salaire annuel et un poste. Demande du joueur = salaire de son niveau (barème section 2), +25 % hors de son poste préféré, +15 % si l'équipe est nettement plus faible que la sienne (3 points de note), +10 % pour 1 saison à 24 ans et plus, +15 % pour 3 saisons pour un jeune de 20 ans ou moins à 5 points ou plus de son potentiel. Il signe à sa demande ou plus, donne son prix à partir de 85 %, répond « trop bas » entre 70 et 85 %, et met fin aux discussions sous 70 % pour la fenêtre. La signature paie le buyout au club. Équipe sans org : salaire 0, il signe.
- **Coachs** : la recherche permet aussi de viser le coach d'une autre org (buyout : 120 K$ à 70 de coaching et plus, 60 K$ à 60‑69, 20 K$ en dessous, + salaire restant) ou un coach libre (gratuit), puis de négocier son contrat (sans poste). L'org qui perd son coach en recrute aussitôt un autre si elle peut. Il faut d'abord libérer son propre coach.
- **Fenêtre pendant les Worlds** : si l'équipe de l'utilisateur n'est pas qualifiée, une fenêtre s'ouvre pendant les Worlds (pas d'offre de l'IA, ne bloque pas la fin de saison). Les équipes qui jouent les Worlds ne vendent pas. Un joueur dans la dernière saison de son contrat, dans une équipe non qualifiée, part gratuitement (pas d'indemnité ni de salaire restant à racheter). Libérer un joueur coûte alors le salaire des ≈ 2 derniers mois, sans indemnité si son contrat finit à la fin de la saison.
- **Renouvellement des contrats de l'utilisateur** : ses contrats ne sont plus prolongés automatiquement. À la fenêtre d'après-Worlds, chaque joueur (ou le coach) en fin de contrat apparaît dans « Contracts ending » : l'utilisateur propose durée, salaire et poste (mêmes règles de demande qu'un recrutement, sans le facteur « équipe plus faible »), ou le laisse partir gratuitement. Sous 70 % de sa demande, le joueur se sent sous-estimé et part en agent libre. Agent, caractère, titres et finances du club cumulés ne dépassent jamais 125 % du prix du marché (`CONTRACT_TALKS.maxRenewalFactor`) ; le poste, la durée et les clauses s'appliquent après. Un joueur parti libre de ton club (fin de contrat ou libération) cette saison ou la précédente demande, pour revenir, au moins le prix de sa prolongation. Il faut tout régler avant de jouer. Les équipes IA, elles, prolongent automatiquement. Club en dette : seuls les jeunes de 21 ans ou moins peuvent être prolongés (section 4, « Mode dette »).
- **Libération** (joueur ou coach) : coût = salaire restant de la saison en cours (la moitié à la mi-saison, rien avant la saison) + indemnité de 50 % du salaire des saisons suivantes. Un contrat qui finit à la fin de la saison est donc libéré à la mi-saison pour son seul salaire restant, sans indemnité. Le joueur rejoint les agents libres, le coach les coachs libres.
- Roster plein (4 joueurs) : l'utilisateur doit d'abord libérer un joueur.
- **Pop-up « Surenchéri ! »** (Gauthier, 01/12/2026 ; sim/outbids.js, ui/outbidModal.js, outbid.css) : quand une équipe IA prend un joueur que l'utilisateur voulait, une pop-up animée s'ouvre (tampon OUTBID qui s'écrase sur la carte, barres des deux offres, logo du rival). Deux cas : 1) **académie** : enchère sous pli perdue face à une académie IA (l'offre du rival reste secrète, barre hachurée) ; 2) **mercato pro** : en phase 3, une IA signe un joueur avec qui l'utilisateur négociait encore (offre acceptée par le club, contre-offre ou trio à convaincre, sans contrat signé), avec l'indemnité payée par le rival. File `career.outbids` (12 au plus), une carte par surenchère, vidée à l'ouverture ; elle attend la fermeture des autres pop-ups.
- **Pop-up « Accord trouvé ! »** (Gauthier, 01/12/2026 ; sim/deals.js, ui/dealModal.js, deal.css) : pendant positif de « Surenchéri ! ». Quand une négociation de l'utilisateur aboutit, une pop-up animée s'ouvre (tampon vert qui se pose, filet doré tracé dessous, club vendeur → votre club, fiche du contrat ligne par ligne : indemnité, salaire par saison en or, durée, poste, clause Remplaçant). Trois cas : 1) **mercato pro** : joueur ou coach qui signe le contrat proposé après l'accord avec le club (ou agent libre) ; 2) **prolongation** d'un joueur ou du coach en fin de contrat ; 3) **académie** : jeune qui accepte le contrat d'attente, avec le nom de l'académie IA battue à l'enchère sous pli s'il y en avait une. Pas pour les recrues proposées par la fenêtre (choix sans négociation) ni les promotions de l'académie. File `career.deals` (12 au plus), une carte par accord, vidée à l'ouverture ; elle attend la fermeture des autres pop-ups.
- Code : `sim/transfers.js` (règles), `sim/coaches.js` (coachs), `ui/marketView.js` (panneau de l'accueil). La fenêtre d'après-Worlds s'ouvre à la fin de `applySeason` ; celle entre les splits via `openMidSeasonWindow()` (sim/career.js), appelée par le déroulé de saison match par match.
- Les joueurs en fin de contrat entrent dans le marché des agents libres.
- Les pré-contrats (section 3) se négocient dès l'élimination de la course aux Worlds et prennent effet après le Worlds.

## 8. Animation de légende

- Quand un joueur de l'équipe de l'utilisateur gagne son **2e ou 3e titre mondial**, une fenêtre séparée s'ouvre à la fin de la saison.
- Elle fête ce titre. Le message de légende du club et de maillot accroché ne s'affiche que si le joueur est aussi une légende du club (plus bas).
- Une seule fois par palier : 2e titre, puis 3e titre. Les titres réels d'avant 2027 comptent.
- **Légendes du club** (Gauthier, 25/12/2026 : « ce serait bien que ça soit toi qui choisisses ») : le jeu les désigne sur l'ensemble de leur passage, à partir de 70 points (`LEGEND_RULES`, domain/history/clubLegends.js). 1 point toutes les 40 manches (45 au plus), 25 par titre mondial, 8 par Major, 5 à 14 par trophée individuel, 8 par record total du club, 3 par saison au-delà de la troisième, 6 pour n'avoir connu que ce club. La meilleure note de saison de l'histoire du club suffit seule, dès 5 saisons jouées, avec 40 manches et 6,5 au moins (même calcul que le record affiché au panthéon).
- Une légende le reste si son record tombe. Tout est relu dans l'historique : la règle vaut pour les carrières déjà commencées. Mesure sur 2 carrières de 12 saisons : environ 2 légendes par club.
- Le panthéon dit en une phrase pourquoi. Une nouvelle légende a sa carte animée en fin de saison. Un 2e ou 3e titre mondial garde la sienne, sans rendre légende à lui seul. Le maillot est accroché à la retraite.
- Code : domain/players/legends.js, ui/players/legendModal.js. Le maillot monte, puis une étoile par titre se pose. Si le joueur arrête cette saison-là, la carte l'annonce ; sinon elle promet le maillot au plafond le jour de sa retraite.

## 9. Interface (à concevoir avec Stitch)

Vues prévues pour les transferts :
- Marché des agents libres (joueurs disponibles, prétentions).
- Négociation (salaire, durée du contrat).
- Roster avec contrats, durées et valeur de buyout.
- Calcul du buyout avant validation.
- Récap de carrière avec palmarès et gains cumulés.

La logique reste séparée de l'affichage : les règles vivent dans `data/` et `sim/`, l'interface ne fait que les afficher.

### Fiche joueur (ui/playerSheet.js, playerSheet.css)
- Tout pseudo affiché par `playerNameHTML` (ui/flag.js) est cliquable (clic, Entrée, Espace) et ouvre la fiche du joueur ou du coach dans une modale ; `playerNameByIdHTML(id)` fait de même d'après un id (joueur retraité compris). Nouveau pseudo à l'écran : passer par l'une de ces deux fonctions.
- Deux volets (Gauthier, 26/12/2026) : « Aujourd'hui » et « Carrière », le joueur restant affiché à gauche. Sur ordinateur, rien ne défile : une liste trop longue passe en pages (`fitLists`). La fiche s'ouvre toujours sur « Aujourd'hui » ; un retraité n'a que sa carrière.
- Contenu : photo ou avatar, drapeau, club, région, âge, poste ; OVR (coaching pour un coach), potentiel, valeur ; attributs (7 stats + réactivité) ; contrat (club, salaire, saisons restantes, poste tenu, gains en carrière, formé au club) ; moral ; historique (Worlds et Majors réels + carrière, trophées individuels, transfert de la fenêtre, stats de chaque saison jouée dans la carrière, saison en cours comprise, titre de champion du monde et MVP de saison).
- Moral : lit `p.morale` (0-100, absent = 50), `p.wantsOut` et `p.transferListed`, posés par le mercato (section 4 du cahier des charges, fil mercato) ; la fiche ne les modifie jamais. S'y ajoutent la personnalité et l'ambiance du vestiaire (`moraleMalus`, sim/clubs.js).
- Bouton Négocier (Recruter pour un agent libre) : ferme les modales, ouvre l'onglet Transfer window et cible la recherche sur ce joueur (`focusMarketOn`, ui/marketView.js), ligne surlignée et champ d'offre prêt. Affiché seulement si le joueur sort dans la recherche du mercato (`canTarget`, mêmes règles : fenêtre ouverte, équipes des Worlds exclues...). Joueur de l'utilisateur : « Négocier son nouveau contrat » si sa prolongation est en attente (`focusRenewal`).
- Photos : seulement des images sous licence libre, listées avec auteur, licence et page source dans data/playerPhotos.js et téléchargées par tools/fetchPhotos.ps1 dans photos/<id>.jpg. Recherche du 29/11/2026 sur Wikimedia Commons et Wikidata : seul Vatira a une photo libre (domaine public, Michał Konkol). Les images Liquipedia ne sont pas reprises (licence variable, souvent droits réservés). Sans photo : silhouette avec le logo de l'équipe en pastille.
- Test : sim/testPlayerSheet.js (fiche de chaque joueur, coach, agent libre et retraité sans trou, bouton Négocier, photos, traductions).

## 10. Points ouverts

1. Retraites : la simulation donne ~12 % de retraites par saison (≈ 34 pour 288 joueurs, ≈ 46 avec les remplaçants), avec de fortes vagues d'une saison à l'autre. Les vrais âges (fil de mise à jour de la base) changeront ce chiffre.
2. Les remplaçants générés seront remplacés par le mercato (étape 4).
3. Blessures : faites (section 1). À ajuster si elles sont trop rares ou trop fréquentes (`INJURY.chancePerEvent`).
4. Niveau mondial : après 8 à 10 saisons, le niveau des meilleures équipes baisse (les stars partent à la retraite plus vite que les régens ne montent). Les orgs riches ont alors de l'argent mais plus de stars à acheter.
5. Événements financiers : la mentalité ne remonte pas encore d'elle-même quand une org s'enrichit (seulement via un sponsor).
6. Trophées : réglé le 29/11/2026. La note de manche (sim/stats.js, gameNote) tient compte du niveau de l'équipe adverse, de la victoire et de l'impact du joueur ; les stars d'EU et de NA ressortent désormais en tête des notes de saison.

## 11. Ordre de développement

1. `data/` : âge, proYears, potentiel, contrats, salaires, careerEarnings.
2. `sim/` : progression, régens, retraite, régénération.
3. `season/` : cash prizes.
4. Marché : agents libres, pré-contrats, buyout, recrutement IA.
5. `ui/` : vues de transfert, récaps de carrière et animation de légende.

## 12. Compétitions, tirages et classements (cahier des charges, section 1, 29/11/2026)

- **Calendrier** : la carrière commence en **2027** (`CAREER_FIRST_YEAR`, data/honours.js). 2026 est la dernière saison réelle (Worlds de Fort Worth, Majors de Boston et Paris dans le palmarès).
- **Règles officielles RLCS 2026** (vérifiées le 29/11/2026, Dignitas et rocketleague.com) : Majors à 16 = EU 4, NA 4, MENA 2, SAM 2, OCE 1, APAC 1, SSA 1, plus un 16e slot (gagné par l'EU au Kickoff réel ; en jeu, `EXTRA_SLOT_REGION`). Worlds à 20 = 16 qualifiés aux points (mêmes quotas + 1 place bonus pour la meilleure région aux Majors) + 4 vainqueurs de LCQ dans les **4 meilleures régions de la saison** (points de Major cumulés, `lcqRegions`, season/qualification.js ; avant, liste figée EU/NA/MENA/SAM). Total réel 2026 retrouvé : EU 6, NA 5, MENA 3, SAM 3, OCE, APAC, SSA 1. Seeds 1-12 en groupes directs, 13-20 en play-in.
- **Formats et points** (Gauthier, 26/12/2026) : le règlement officiel RLCS 2026 (« 2026 Season Official Rules ») fait foi pour tous les tableaux. BO5 jusqu'aux playoffs, BO7 ensuite. Points par place (annexe A) : Opens 1 à 3 : 15, 10, 7, 5, 3, 2, 1 ; Opens 4 à 6 : 18, 12, 8, 6, 4, 2, 1 ; Major 1 : 30, 20, 14, 10, 6, 5, 3 ; Major 2 : 36, 24, 16, 12, 8, 6, 4.
- **Open et LCQ** (2.2.2, 2.2.6) : double élimination, 2 groupes suisses de 16, 2 groupes GSL de 8 (2 victoires pour passer), playoffs à 8. Aux Opens 2, 3, 5 et 6, les 8 premières têtes de série commencent en phase suisse : 72 équipes au lieu de 64. Playoffs : les 2 premiers de chaque groupe en upper (1 contre 4, 2 contre 3), les 3es et 4es en lower (5 contre 8, 6 contre 7). Le vainqueur du LCQ va aux Worlds, même une équipe amateur.
- **Majors** (2.2.4, 2.2.5) : 4 groupes de 4. Major 1 : 2 équipes par groupe en playoffs, comme à l'Open. Major 2 : 3 par groupe, 12 équipes en playoffs, comme aux Worlds.
- **Têtes de série** : Opens aux points (split, puis saison), puis à la note, à la place du classement en ranked. Majors et Worlds par slot de région (season/regionSlots.js) : ordre fixé au premier Major, puis moyenne de la place et du score d'avant, gardée d'une saison à l'autre (`career.slotSeeds`). Égalités de groupe : matchs entre les équipes à égalité d'abord.
- **Kick-Off** (2.2.3 ; 26/12/2026) : après l'Open 1, les 4 premiers EU et NA en élimination directe (formats/kickoff.js), BO5 puis BO7. La région gagnante a un slot de plus aux deux Majors et aux Worlds ; l'équipe gagnante va au Major 1. Pas de points ni de gains, et pas d'usure pour les joueurs. Sauvegarde : `upgradeCalendar` (season/seasonRunner.js) décale les saisons commencées ; si l'Open 2 est déjà joué, pas de Kick-Off cette saison-là, et les anciennes règles de slots restent (16e slot à l'EU, place bonus à la meilleure région aux Majors).
- **Équipes amateurs au Major et aux Worlds** (Gauthier, 28/12/2026 ; `majorRace`, season/qualification.js) : une équipe amateur des qualifs qui marque aux Opens d'un split est dans le classement Major de sa région, et elle y va si elle a assez de points, barrage compris. Ses points sont relus dans les Opens : une saison déjà commencée en profite. De même pour les Worlds (`worldsRace`) : le total de sa saison la classe et peut la qualifier, sinon elle peut gagner son LCQ. Le règlement RLCS 2026 ne demande ni org ni statut pro. Drapeau (Gauthier, 30/12/2026) : le vrai pays quand il est connu (`AMATEUR_COUNTRIES`, season/amateurNames.js), sinon l'européen en EU, sinon un pays plausible de la région. Ses points de Major et sa place aux Worlds comptent pour sa région (LCQ, bilan). Un Major ou un LCQ joué ou commencé avant cette règle ne change pas (`openToAmateurs`). Mesure : 4 Majors sur 3 176 avec les équipes de départ, toutes en Europe. Worlds : 61 saisons sur 960 avec une équipe amateur, toujours par le LCQ.
- **Barrages** (2.2.9, annexe E ; season/tiebreak.js ; 26/12/2026) : égalité de points pour les dernières places d'un Major ou des Worlds, donc matchs en BO7 selon le tableau officiel. Ils se jouent au début de l'étape suivante (Major, ou LCQ pour les Worlds). Têtes de série : points de la saison, puis note. À plus de 6 équipes, cas non prévu par le règlement, les mieux placées passent et les dernières sont écartées.
- **Sauvegarde** : un tournoi commencé avant le changement se termine comme il a été simulé (`rules` sur la vue et sur chaque Open). Les Opens joués avant gardent leur « Top 5-8 » (sans `hybrid`).
- **Places partagées** (Gauthier, 26/12/2026) : les équipes sorties au même tour ont la même place, sans départage (domain/competition/placeRange.js). Open : 3-4, 5-6, 7-8, 9-12, 13-16, puis 17-32 en phase suisse des qualifications, 33-48 et 49-64 (33-40, 41-56 et 57-72 aux Opens à 72). Major : 3-4, 5-6, 7-8, 9-12, 13-16. Worlds : pareil, puis 17-18 et 19-20. Utopia Cup : 3-4, 5-8, puis une place par équipe, celle de la phase suisse.
- **Utopia Cup** (Gauthier, 28/12/2026 ; `CHALLENGERS`, season/challengers.js ; tournament/formats/challengers.js) : les Worlds des équipes non qualifiées, entre le LCQ et les Worlds. Ni fatigue ni blessure.
  - 32 équipes : un nombre de places par région (`places` : EU 7, NA 7, MENA 6, SAM 6, OCE 2, APAC 2, SSA 2), prises dans l'ordre du classement Worlds parmi les non qualifiées, sans invitation (Gauthier, 30/12/2026). Un vainqueur de LCQ sort de la liste et la suivante de sa région monte.
  - Une suisse de 5 rondes pour tout le monde, sans match entre équipes d'une même région quand c'est possible, puis les 8 premières en élimination directe.
  - Argent (`CUP_MONEY`, season/cupMoney.js) : 25 K$ de droits télé par équipe, 12 à 20 K$ de plus une édition sur deux avec un gros sponsor, 5 % des gains des Worlds selon la place, et une prime au club (30, 15, 8, 8 K$). Le dernier de la Coupe touche toujours moins que le dernier des Worlds, qui touche moins que le vainqueur.
  - Nom : Utopia est un stade de Rocket League. Il est écrit une seule fois (domain/rules/cupName.js) et traduit dans fr.js ; une carrière commencée avant passe au nouveau nom à l'ouverture (`renameCup`). L'identifiant interne reste « challengers ».
  - Écrans (maquettes choisies par Gauthier, 28/12/2026 ; ui/season/cupView.js, styles/cup.css), en cuivre, avec le trophée « plateau des régions » (ui/components/cupTrophy.js) : trois blocs dans l'onglet Qualification (Worlds, Utopia Cup, milieu de tableau), équipes par bilan à côté du match, tableau des 32 équipes dans la fenêtre du bracket, victoire en plein écran, puis le classement avec l'argent de chaque place.
  - Trophée compté dans le total des titres, départagé après les Opens. Ses points (36 pour le vainqueur, section 24) ne comptent que pour le bilan des régions.
  - Saison commencée avant : la Coupe se joue si les Worlds n'ont pas commencé.
- **Deux classements séparés** (onglet Qualification et écran de saison) : classement **Major** = points des 3 Opens du split en cours, remis à zéro pour le Major 2 ; classement **Worlds** = total de la saison (6 Opens + 2 Majors), avec la place bonus et la zone LCQ (liseré gris). Le bilan des régions est maintenant **en haut** de l'onglet Qualification.
- **Affichage des brackets** (Gauthier, 26/12/2026 ; ui/season/bracket.js, styles/bracket.css) : Upper en haut, Lower en bas, un trait vers le match suivant. Le gagnant d'un match est à la couleur de son équipe, le chemin du vainqueur du tournoi est en or, et la finale est une seule carte : les deux trios face à face, un score, le nom du gagnant, le battu dans l'ombre. Les deux demi-finales s'y rejoignent (Gauthier, 28/12/2026). Couleurs (ui/components/teamColor.js) : jamais deux pareilles dans un même bracket ; celle du club de l'utilisateur ne bouge pas.
- **Plus de tirage au sort** (26/12/2026) : le règlement place tout par têtes de série. Suisse : même bilan, puis score Buchholz, le premier contre le dernier, sans revanche si possible. Groupes des Majors et des Worlds : serpentin, avec les seuls échanges qui évitent deux équipes d'une région dans un groupe (`drawGroups`).
- **Exploits** (`UPSETS`, season/config.js ; `drawEventForm`, season/series.js) : à chaque événement, chaque équipe hors du top 3 de l'événement a 2,5 % de chances d'être « en état de grâce » : +7 à +12 de note pour tout l'événement. Affiché « En état de grâce » sur la carte d'avant-match. Mesure sur 300 saisons (2_travail/simulation-exploits.mjs) : Opens gagnés par une équipe hors du top 8 de l'événement 0,5 % → 1,7 %, en finale 6 % → 9 % ; Majors gagnés hors top 8 1,3 % → 2,2 %, finale 3 % → 7 % ; Worlds 0 % → 2,7 %.
  - L'équipe de l'utilisateur suit la même règle (Gauthier, 28/12/2026) : même chance hors du top 3, jamais dans le top 3. Le top 3 se mesure à la note d'équipe parmi les équipes de l'événement, pas au classement.
  - Quand elle l'a, une pop-up s'ouvre avant son premier match (ui/season/zoneModal.js) : note habituelle et note de l'événement, chances de gagner une manche contre une équipe de même niveau, durée. Une fois par événement (`career.zoneSeen`). Le bonus de chaque équipe est gardé dans `run.hotBoost`.

- **Esports World Cup** (Gauthier, 29/12/2026 ; season/ewc.js, tournament/formats/ewc.js) : un tournoi à part, entre le Major 2 et le LCQ. Ni points pour les Worlds, ni fatigue, ni blessure.
  - 16 équipes : 14 par région aux points de la saison (`EWC.perRegion` : EU 3, NA 3, MENA 3, SAM 2, OCE, APAC et SSA 1), le tenant du titre (Team Falcons la première saison, vrai vainqueur de 2026), et le vainqueur d'un LCQ entre les 8 équipes suivantes. Une équipe reprise par une nouvelle org ou par l'utilisateur garde sa place de tenante. Sans tenant, la meilleure équipe restante prend sa place.
  - Format : LCQ à 8 en BO5, deux groupes GSL de 8 en BO5 (4 qualifiés chacun), puis quarts, demies, petite finale et finale en BO7.
  - Gains : les vrais montants de 2026, 400, 180, 100 et 60 K$, puis 35 (5-8), 20 (9-12) et 10 (13-16), soit 1 000 K$. Même partage que les autres : 20 % au club. Au total moins que les Worlds (1 200), mais plus pour le vainqueur (300 aux Worlds). Pour le club, un titre mondial rapporte toujours plus : 360 K$ avec les sponsors, contre 80. Pas de prime de sponsors.
  - Mesure de l'argent seul, avant de coder (48 carrières de 20 saisons par version, 10 dernières saisons), sans puis avec l'EWC : argent total 23 286 et 24 555 K$, club le plus riche 1 650 et 1 769 K$, titres mondiaux du premier club 23,3 et 24,7 %. Écarts dans le hasard des tirages.
  - Prime par titre du contrat : la même qu'un Major. Réputation du manager : 8 points (Major 10). Au palmarès, elle passe après un Major et avant un Open.
  - Ville (`EWC_HOSTS`, regions/ewcCities.js) : tirée parmi les mêmes salles que les Worlds et annoncée une saison à l'avance. Jamais une ville des 8 dernières éditions (vraies éditions comprises : Riyad 2024 et 2025, Paris 2026), ni celle des Worlds ou d'un Major de la saison. Aucun effet sur le jeu.
  - Partie en cours : elle se joue si le LCQ n'a pas commencé, sinon elle attend la saison suivante (`upgradeCalendar`, version 4).
  - Sauvegardes : format 2 (`SAVE_FORMAT`). L'ancienne version du jeu refuse une partie passée au nouveau calendrier, car elle finirait la saison sans jouer les Worlds. Dix vraies sauvegardes d'avant, du Major 2 à l'intersaison, sont gardées dans tests/fixtures et rejouées par tests/infra/savesBeforeEwc.test.js.
  - Écrans (ui/season/ewcView.js) : à côté du match, le tableau et ce que rapportent une victoire et une défaite ; victoire en « chèque » ; coupe au globe (ui/components/ewcTrophy.js, un grand dessin et un petit sous 4 rem).

## 13. Palmarès des orgs : Worlds, Majors et Régionales (cahier des charges, section 2, 30/11/2026)

- **Où** (Gauthier, 27/12/2026, parmi huit maquettes) : le Panthéon a six onglets, Le club, Joueurs, Vos joueurs, Coachs, Palmarès et Frise (ui/club/historyView.js, calculs dans domain/history/titles.js). Rien ne défile sur ordinateur.
- **Vos joueurs** (Gauthier, 28/12/2026, ui/club/trainedView.js, calcul dans domain/history/trainedPlayers.js) : tous les joueurs passés sous les ordres du manager, dans tous ses clubs, triés par niveau, titres, progression ou saisons. Les cinq premiers en affiches aux couleurs de leur club, avec son logo entier, les suivants en liste. Seuls comptent les titres gagnés avec le manager. La progression va du niveau à l'arrivée au meilleur niveau atteint chez lui (`career.managed`, domain/clubs/reputation.js) ; elle reste vide si une ancienne partie ne connaît pas le niveau d'arrivée.
- **Nom des trophées** (Gauthier, 28/12/2026, ui/club/trophyTip.js) : au survol, au clavier ou au toucher, une bulle nomme chaque titre avec le club, la ville du Major et l'année, dans Joueurs, Vos joueurs et Coachs. Au-delà de 10 titres, la bulle passe sur plusieurs colonnes (4 au plus, 2 au téléphone) et montre les 40 derniers. Sans ville connue (ancienne partie), « Major 1 » ou « Major 2 ».
- **Palmarès** : podium des trois orgs les plus titrées, puis dix orgs par page. Worlds, Majors et Opens (= les Régionales ci-dessous), depuis 2016 ou sur la carrière seule. Un trophée d'or vaut un titre, un trophée diamant en vaut 10, un trophée volt en vaut 100 (`TROPHY_STEPS`).
- **Joueurs** : les plus titrés, tous ou seulement ceux passés au club. Les Worlds comptent pour tout l'effectif sacré, banc compris ; un Major ou un Open, pour les joueurs du club vainqueur ce split-là. Les Opens d'avant la carrière ne sont pas comptés : leurs joueurs ne sont pas dans les données.
- **Coachs** (Gauthier, 28/12/2026, parmi trois maquettes ; ui/club/coachesView.js, calcul dans domain/history/coachTitles.js) : une ligne par coach, une colonne par saison, 43 au plus, huit coachs par page. Les Worlds et les Majors sont posés sur une barre à la couleur du club, du premier au dernier titre d'affilée dans ce club. Un ancien joueur n'y garde que ses titres de coach. Le coach de chaque Open et Major gagné est noté au versement des prix (`event.coach`) et survit à l'archivage. Saisons d'avant : Worlds exacts (`championSquad.coach`), total des Majors lu dans `career.titles`, Opens comptés seulement quand on sait qui coachait le club cette année-là ; l'onglet le dit.
- **Frise** : une colonne par saison, 43 à l'écran, avec les vainqueurs des Worlds et des Majors et la place du club aux Worlds. La saison choisie montre ses champions et tous ses tournois.
- **Classement façon tableau des médailles** : Worlds, puis Majors, puis Régionales, puis total.
- **Régionales** = un seul nom pour les titres régionaux des deux époques : championnats régionaux de la ligue fermée (EU et NA Seasons 2 à 9, SAM Grand Series et finales OCE Seasons 7 à 9), RLCS X (événements régionaux, « Majors » régionaux OCE et SAM, championnats de fin de saison), événements régionaux 2021-22 et 2022-23, puis Opens (2024-2026). Non comptés : Season 1, RLRS, The Grid, 1v1 et 2v2.
- Titres réels : `data/regionalChampions.js` (307 titres, Liquipedia le 29/11/2026, lecture seule). Les anciens noms sont rattachés à l'org actuelle (Renault Vitality → Team Vitality, NRG eSports et The General NRG → NRG, FURIA Esports → FURIA, Endpoint CeX → Endpoint, G2 Stride → G2 Esports).
- Carrière : chaque Open gagné compte une Régionale dès qu'il est joué (toutes régions), comme les Majors ; les Worlds comptent à l'archivage de la saison. Rien de nouveau dans la sauvegarde : tout est relu dans `career.history` et la saison en cours.
- **Fiche d'équipe** : « Worlds gagnés », « Majors gagnés » et « Régionales gagnées ».
- Drapeaux des orgs historiques des Régionales : `HISTORIC_ORG_NATIONALITY` (siège Liquipedia). Sans drapeau : Virtus.pro (Arménie, drapeau absent), Project Delacruz, Pulse, 3RATS (pas de pays).
- Test : `sim/testHonours.js`.

## 14. Choix pendant les matchs (25/12/2026)

L'utilisateur agit sur ses matchs. Réglages : `TACTICS` et `PLAY_STYLES` (domain/rules/matchRules.js), en points de note d'équipe (1 point ≈ 3 % de chances de gagner une manche).

- **Styles de jeu** : équilibré, agressif, contre-attaque, contrôle du boost. L'agressif bat le contrôle du boost, qui bat la contre-attaque, qui bat l'agressif (±1,2). Chaque style convient plus ou moins au trio selon ses stats (±1 au plus). L'équilibré est neutre partout. Le style et les consignes restent d'un match à l'autre (`career.tactics`).
- **Adversaire** : il joue son style favori (celui qui convient le mieux à ses stats) trois fois sur quatre. Le rapport d'avant-match montre ce style, ce qui le bat, son point fort, son point faible et son joueur en forme.
- **Consignes** : qui prend le coup d'envoi, qui reste dernier défenseur (±0,4 selon que le joueur est meilleur ou moins bon que le trio), qui cherche les démolitions (2,5 fois plus de démos).
- **Élan** : une manche gagnée donne +0,4 à la suivante, +0,3 par manche de suite, 1 au plus, pour les deux équipes. Seulement dans les matchs de l'utilisateur.
- **Entre deux manches** : changer de style, prendre un temps mort (un par série), changer un joueur (−0,8 jusqu'à la fin de la série). Le temps mort calme l'équipe (l'élan adverse tombe, +0,6 pour une manche) ou remotive un joueur (+3 à sa note pendant 2 manches). Sans choix, le coach prend le temps mort après deux manches perdues.
- **Tout tenter** : avant la manche décisive d'un Major ou des Worlds, +3 ou −3 à pile ou face. Utile quand on est moins fort.
- **Après le match** : buts attendus, tirs, arrêts, possession, démos, carte des tirs, homme du match (domain/competition/match/seriesStats.js).
- **Fonctionnement** : l'événement est simulé d'avance avec une graine, puis rejoué à l'identique à chaque choix (app/liveSeason.js, `currentRun.pending`). Une manche vue ne change jamais, même après un rechargement. Les effets de l'étape (progression, blessures, prix) s'appliquent quand l'utilisateur a vu tous ses matchs.

## 15. Vie de l'équipe (25/12/2026)

Section « Vie de l'équipe » de l'onglet Effectif, pour l'équipe de l'utilisateur. Réglages : domain/rules/teamLifeRules.js ; règles : domain/clubs/teamLife.js. Sans rien régler, l'équipe joue presque comme avant.

- **Entraînement** : après chaque événement, chaque joueur s'entraîne selon sa charge (repos, normale, intense) et la stat choisie. Charge normale : 12 % de chances de +1 ; intense : 30 %. Jamais au-dessus du potentiel.
- **Fatigue** (0 à 100) : +0,6 par manche jouée, −26 au repos, −11 en charge normale, +4 en charge intense. Au-dessus de 50 le joueur joue moins bien (−3 à 100). À partir de 88, 35 % de chances de burn-out : absent 2 événements. La fenêtre entre les splits rend 40 points, l'intersaison remet à zéro.
- **Entente du trio** : de −0,6 à +1 selon les événements joués ensemble (12 pour le maximum), ±0,3 selon les affinités. Un changement de joueur en fait perdre une bonne partie. Chaque paire a une affinité fixe, meilleure avec une langue commune.
- **Capitaine** : ±0,4 selon son mental, le double en Major, au LCQ et aux Worlds. Il ne compte que s'il joue.
- **Moral** : ±0,5 de note d'équipe selon le moral moyen du trio.
- **Discussions** : une par joueur entre deux événements. Rassurer, féliciter, recadrer (résultat selon la personnalité), promettre une place de titulaire (4 événements, un raté toléré) ou le prochain Major. Promesse tenue : +12 de moral ; rompue : −28 pour lui, −5 pour les autres.
- **Forme du moment** : note des 5 derniers événements, pour tous les joueurs, dans l'onglet Effectif, la fiche joueur et le rapport d'avant-match.

## 16. Bureau du club et carrière du manager (25/12/2026)

Onglet Club, puis Bureau, pour une org. Réglages : domain/rules/officeRules.js ; règles : domain/clubs/clubOffice.js et managerJobs.js. Les prix suivent la taille du club (`officePrice`).

- **Conseil de direction** : confiance de 0 à 100, 60 au départ. Objectif de saison atteint +18, raté −20 ; Major gagné +8, Worlds +20 ; dette −12. Sous 15 en fin de saison, le manager est remercié. Jamais dans un club qu'il a fondé. `career.settings.sacking = false` désactive la règle.
- **Supporters** : de 0 à 100 selon les résultats et les stars. Ils achètent des maillots (16 % des revenus à 100) et attirent les sponsors. Plus le club est populaire, plus un échec coûte de confiance.
- **Sponsor principal** : trois offres au choix. Sûr (30 % des revenus, 2 saisons), mixte (15 % plus des primes), aux résultats (3 % et de grosses primes). Noms inventés. Montants calculés sur les revenus du moment, comme les maillots et les prix du bureau (un nouveau sponsor à +25 % les fait monter).
  - **Titres et stars** (Gauthier, 28/12/2026 ; `OFFICE.sponsorPrestige`) : +50 % par Worlds gagné dans les 4 dernières saisons, +15 % par Major dans les 2 dernières, +10 % par joueur champion du monde ou MVP de saison dans l'effectif ; contrat doublé au maximum. Calculé quand l'offre est faite.
  - Mesuré sur 8 carrières de Karmine Corp avec un titre récent et trois stars, 5 saisons : saisons en dette 1,9 → 0,1, caisse finale −96 → 534 K$. Club vidé et sans titre récent, 6 saisons : 1,8 → 1,5 et 4 → 23 K$. Pas de cagnotte de secours (refusée par Gauthier).
- **Installations**, 3 niveaux : gaming house (récupération), salle d'entraînement (progrès), suivi mental (note sous pression, moins de burn-out).
- **Staff** : analyste (style exact de l'adversaire), préparateur mental (moral), recruteur (potentiels plus précis), responsable commercial (+15 % de sponsors et de maillots).
- **Stage** avant un Major ou les Worlds : +0,8 de note pendant l'événement, +10 de fatigue, perdu sans qualification.
- **Comptes** : chaque saison est rangée poste par poste, avec la trésorerie en courbe. Les transferts sont le reste, donc départ + lignes = fin.
- **Changer de club** : après les Worlds, une chance sur deux de recevoir 2 offres d'orgs à la portée de la réputation. Remercié, le manager en reçoit toujours 3 et doit choisir. L'ancien club et son académie passent à l'IA ; la réputation suit le manager (`history[].userTeamId`, `career.jobs`).
- **Repartir avec une petite équipe** (Gauthier, 28/12/2026 ; `OFFICE.restart`) : après 5 titres mondiaux avec le même club, puis toutes les 3 saisons, 6 équipes écrivent au manager à l'intersaison : 2 de sa région, 4 d'autres régions, dont une org en difficulté et 5 équipes sans org. Une enveloppe sur le bandeau du titre ouvre les messages, puis le grand écart avec le club actuel, puis la confirmation. Le choix reste ouvert jusqu'au début de la saison. L'ancien club passe à l'IA (`career.restart`, `takeJob`).
- **Passage pro** (Gauthier, 28/12/2026 ; `PRO_PATH`, domain/clubs/proPath.js) : toute équipe sans org de l'utilisateur suit ce chemin, dans l'onglet Bureau, qui s'appelle alors « Passage pro ». Un objectif atteint le reste, sauf la caisse, jugée au moment de passer.
  - **Amateur vers semi-pro** : jouer 2 Opens dans la même saison, et 2 objectifs parmi 4 : battre un club pro, garder le même trio toute la saison, finir meilleure équipe sans org de la région, mettre 15 K$ de côté.
  - **Semi-pro vers org**, avec un sponsor local de 40 K$ par saison : 3 Top 8 d'Open, 3 saisons de petits salaires en caisse, et 3 objectifs parmi 7 : Top 4 d'un Open, jouer un Major, finir devant 3 clubs pros de la région, +4 niveaux à un joueur, amener un joueur de ranked au niveau pro, garder un joueur voulu par un club pro, battre son ancien club.
  - Devenue une org, l'équipe choisit son nom ; avec le même nom, elle garde son logo.
  - **Changer de nom** (Gauthier, 29/12/2026 ; domain/rules/orgNames.js) : chaque joueur perd 20 points de moral si l'équipe portait un vrai nom de club (Radosin Corp, Ikkaku), et l'un d'eux écrit au manager ; rien si le nom était pour rire (« 1 »). Un vrai nom contient un mot de club (Esports, Corp, Club, Gaming, FC) ou figure dans la liste. Vaut au passage pro et au début d'une carrière avec une équipe sans org. L'écran l'annonce avant le choix. Le vrai nom et son logo peuvent être repris une fois dans le Bureau, contre 200 K$ à la taille du club : les joueurs déçus encore là retrouvent leurs 20 points, plus 10 de confiance. Dans un club qu'il a fondé, le manager est son propre conseil : il ne peut pas être remercié.
  - Mesuré sur 6 parties simulées : 5 à 11 saisons pour devenir une org. Sans recruter, l'équipe reste bloquée, car ses joueurs partent.
- **Staff de départ** (Gauthier, 26/12/2026) : à l'arrivée du manager, un club établi a déjà son staff, selon ses revenus (`OFFICE.startingStaff`) : complet à partir de 1 000 K$ (Gentle Mates, Vitality, Falcons), trois rôles à 600, deux à 400 (Karmine Corp), un à 250, personne en dessous. Rien à payer à l'arrivée, les salaires tombent en fin de saison. Les carrières déjà commencées ne changent pas.

## 17. Navigation (25/12/2026)

Les onglets sont regroupés en 5 menus (ui/components/tabs.js) : Club (Accueil, Messages, Bureau, Panthéon), Effectif (Effectif, Académie), Mercato, Compétitions (Qualification), Monde (Tous les joueurs, Tous les effectifs). Sur mobile, le menu est fixé en bas de l'écran.

- **News** (Gauthier, 26/12/2026) : sur l'accueil, quatre cartes avec visage et couleurs du club, des filtres et « Tout lire » (domain/career/news.js, ui/club/newsView.js). Rien n'est sauvegardé. En saison : résultats, joueurs en forme, rumeurs, transferts. Entre deux saisons : rumeurs, transferts, trophées, clubs, retraites, une de chaque à tour de rôle.
- **Menu de fin de saison** (ui/club/offseasonView.js) : il s'ouvre après le bilan animé et remplace l'accueil jusqu'au début de la saison. Effectif de la saison, offres et contrats, messages, news, réseaux ; boutons vers le bilan animé, les détails de la saison et les tournois d'été. Les tournois d'été y sont en grand, sous l'effectif. Les portraits d'une saison passée portent le maillot du dernier club joué cette saison-là.
- **Messages d'intersaison** : un joueur visé par une offre ou en fin de contrat écrit au manager (domain/career/inbox.js). Il attend une réponse tant que l'offre ou le contrat n'est pas réglé.

## 18. Mercato avancé (25/12/2026)

Réglages : domain/rules/dealRules.js. Règles : domain/market/scouting.js, dealTerms.js.

- **Potentiel estimé** : exact pour ses joueurs et ceux qui ont 4 ans de pro. Pour les autres, une fourchette de 6 à 10 points, plus large pour une autre région, qui contient toujours la vraie valeur. Un recruteur dans le staff la réduit de 40 % ; il fait 3 observations par événement, et deux suffisent pour tout savoir.
- **Essai** d'un joueur libre : 10 K$, 2 par fenêtre. Il donne une note, le potentiel exact et la personnalité.
- **Joueurs suivis** : liste dans l'onglet Mercato avec les alertes (fin de contrat, blessure, mise en vente, départ). Pastille sur l'onglet quand il y a du nouveau.
- **Comparateur** de deux joueurs et **courbe d'évolution** saison par saison (`p.track`), dans la fiche joueur.
- **Montage d'une offre** : payer en deux fois (+10 % sur le prix demandé), laisser 20 % d'une future vente (−10 %), prime versée si le club joue les Worlds (comptée pour moitié), joueur donné en échange (85 % de sa valeur). Sommes dues dans `career.dues`, soldées en fin de saison.
- **Clause de départ** : le joueur demande 10 % de moins, mais un club peut payer 1,6 fois son indemnité (12 % de chances par fenêtre) et l'offre ne se refuse pas.
- **Agents** : quatre caractères, fixes par joueur. Ils changent un peu la demande, et certains font monter les enchères une fois après une contre-offre.
- **Rumeurs** à chaque fenêtre, certaines vraies.
- **Offre surprise** (Gauthier, 27/12/2026) : une fois sur quatre, à la mi-saison et après les Worlds, un club tente une dernière offre quand l'utilisateur termine son mercato, de 10 à 50 % au-dessus de l'indemnité de base (`SURPRISE`, domain/rules/dealRules.js). Un joueur vendu à ce moment laisse le mercato ouvert pour le remplacer.
- **Fin du mercato** (Gauthier, 26/12/2026) : les autres clubs réagissent dès « Terminer mon mercato », et un récapitulatif montre aussitôt qui est parti où. Il s'ouvre aussi quand la fenêtre des Worlds se ferme seule et que des clubs ont bougé. Depuis la saison, le match suivant s'enchaîne à sa fermeture (ui/market/transferBoard.js, `career.marketRecapSeen`).
- **Projection du budget** en fin de saison, dans le panneau du mercato et dans la pop-up de contrat.

## 19. Carrières, défis et réglages (25/12/2026)

- **Mes carrières** (ui/club/careersDialog.js, infra/persistence/saveSlots.js) : plusieurs carrières par compte. En ouvrir ou en commencer une range celle en cours. Les trois dernières fins de saison sont gardées automatiquement. Rangement dans la table Supabase `save_slots` (docs/supabase.sql) ; tant qu'elle n'existe pas, dans le navigateur.
- **Fichier de sauvegarde** : télécharger sa carrière et la rouvrir (infra/persistence/saveFile.js). Chaque sauvegarde porte un numéro de format : une version plus récente que le jeu est refusée, jamais écrasée.
- **Difficulté**, choisie au départ (`DIFFICULTY`, domain/rules/careerRules.js) : facile (trésorerie × 1,5, +1 de note, potentiels exacts), normale, difficile (× 0,6, −0,8, fourchettes plus larges).
- **Défis** au départ : club endetté, champion du monde en 3 saisons, génération académie, sans chéquier. **Succès** : 14, gardés dans `career.achievements`.
- **Panthéon** (onglet Club ; Joueurs, Coachs, Palmarès et Frise : section 13) : défi, succès, légendes du club (section 8), records du club, rivalités (`career.rivals`). Totaux du club (ui/club/clubTotals.js) : podium des cinq premiers en manches, buts ou arrêts, puis cinq joueurs par page, avec le ratio par manche et les records en or. Cartes de saison : toute la carrière, quatre par page. Une saison archivée avant le 27/12/2026 n'a plus ses points : ils sont recalculés depuis les classements, et laissés vides si le barème de l'époque n'est pas certain.
- **Éditeur** (domain/career/customDatabase.js) : noms, niveaux, potentiels et logos, un par un ou par fichier. Les logos importés sont des images embarquées (PNG, JPEG, WebP), jamais des adresses.
- **Base inventée** (`career.invented`) : noms et logos générés, rosters mélangés dans chaque région, vrais palmarès et photos masqués.
- **Couleurs des notes** (Gauthier, 27/12/2026 ; `tierClass` dans ui/components/teamLink.js, styles/rating.css) : général et potentiel changent de couleur par niveau, partout. 90 et plus : vert vif ; 85 à 89 : or ; 81 à 84 : rose ; 75 à 80 : orange ; 74 et moins : turquoise. Un potentiel connu à peu près (« 90–95 ») est en pointillé, à la couleur du milieu de la fourchette. Avant un match, la note est sur une bande oblique dont le bord a la couleur du club.
- **Réglages** (shared/prefs.js, dans le navigateur) : volume, vitesse de départ, animations, taille du texte, couleurs pour daltoniens. **Sons** fabriqués par le navigateur (ui/components/sound.js), sans fichier.
- **Compte** : mot de passe oublié, 8 caractères au moins, suppression du compte (fonction `delete_my_account`, docs/supabase.sql).
- Pas fait : départ dans une saison passée. Le jeu n'a pas les rosters complets des anciennes saisons.

## 20. Ambiance et accueil (25/12/2026)

- **Accueil** : « À faire maintenant » liste les tâches du moment et mène au bon onglet (ui/club/todoView.js). Guide de première saison, masquable.
- **Messages** (domain/career/inbox.js) : conseil, joueurs, sponsors, succès. **Conférences de presse** avant un grand événement, après un titre ou un échec : une réponse libre (plus bas), avec un effet sur le moral, les supporters et la note des deux équipes au prochain événement (0,5 au plus).
- **Réseaux sociaux** inventés, qui réagissent aux résultats. On peut répondre une fois à chaque publication du dernier événement. Sans org, seul le moral bouge.
- **Choix entre deux tournois** (Gauthier, 26/12/2026 ; `DILEMMAS`, domain/career/dilemmas.js) : 30 % de chances après chaque Open, Major ou LCQ. Deux joueurs s'embrouillent sur les rotations, un joueur a mal au poignet, ou un club drague la star d'une org. Refusés parce que peu réalistes ou sans intérêt pour lui : star qui streame, visa, examens, tournage de sponsor.
- **Réponse obligatoire** : la saison ne reprend pas tant qu'un joueur du club attend une réponse (`waitingPlayers`). « Simuler le reste de la saison » s'arrête au même endroit. La presse, le conseil et les supporters peuvent attendre.
- **Répondre aux joueurs et au conseil** (Gauthier, 26/12/2026) : un joueur malheureux, épuisé, blessé, trahi, reconnaissant ou débutant écrit au manager, le conseil aussi après un titre, une absence en Major ou une fin de saison. Une réponse libre, avant l'événement suivant (`replyToMailFreely`, freeReplies.js). Elle change le moral de ce joueur (de −20 à +10) ou la confiance du conseil (−10 à +3). Insulter un joueur coûte aussi 3 de moral aux autres, comme l'accuser devant le conseil.
- **Réponses libres** (Gauthier, 26/12/2026) : on écrit ce qu'on veut, 240 caractères au plus, avec quelques idées qui remplissent le champ. domain/career/replyReader.js lit le texte en français ou en anglais, sans service extérieur : mots, tournures, négation (« pas les meilleurs » est humble) et de qui on parle (« on a été nuls » s'excuse, « mes joueurs ont été nuls » les accuse). Huit intentions : humble, confiant, provocateur, chaleureux, blagueur, désolé, reproche aux joueurs, insultant. Deux au plus par réponse ; une réponse incomprise ne change rien, et le jeu le dit.
- Effets dans domain/career/freeReplies.js : moral, supporters, conseil (insultes), note des deux équipes au prochain événement après une conférence. Se vanter après un échec passe mal, accuser ses joueurs coûte 6 de moral. Sur les réseaux, une réponse peut tomber à plat.
- Une vraie IA reste possible plus tard : elle remplacerait `readReply`, jamais avec une clé dans le navigateur.
- **Commentaires** du direct selon le score, l'enjeu et la rivalité. **Cérémonie** pour un Major ou les Worlds gagnés. **Bilan de saison en image** à télécharger (onglet Bilan).
- **Recherche** : Ctrl + K ou /. Touches 1 à 5 pour les menus.

## 21. Tournois hors circuit (25/12/2026)

Onglet Compétitions, puis Hors circuit, à l'intersaison (domain/competition/offCircuit.js) : 1v1 et 2v2 à 16, Coupe d'été à 8 clubs invités, Coupe des nations à 48 pays une saison sur deux. De l'argent et des supporters, mais 5 à 10 de fatigue pour les joueurs engagés. La Coupe d'été invite les 12 premiers des Worlds et les clubs à 60 de popularité. Un tournoi pas joué avant la saison se joue sans l'utilisateur.

**Coupe des nations et sélectionneur** (Gauthier, 29/12/2026 ; format de l'Esports Nations Cup ; domain/competition/nationsCup.js et national.js, `NATIONAL` dans officeRules.js) : 48 pays, une saison sur deux. 24 sont invités au classement (leurs 3 meilleurs joueurs), 21 sortent de qualifications à double élimination dans 6 régions (4 places en Europe, au Moyen-Orient et en Afrique, 3 en Amérique du Nord, en Amérique du Sud et en Asie-Pacifique ; 8 pays par région), jouées juste avant le LCQ (dates réelles : 17 au 19 juillet 2026 ; les joueurs des équipes qualifiées aux Worlds ne sont pas sélectionnables, les autres si), et 3 sont invités (pays du Golfe, un d'Afrique, un d'Asie-Pacifique). Un pays sans 3 joueurs dans le jeu complète son trio avec des joueurs inconnus. La phase finale, à l'intersaison : 8 groupes de 6 (BO5), les 2 premiers en tableau à 16 fixe, finale en BO7.

**Circuit FIFAe** (Gauthier, 29/12/2026 ; domain/competition/fifae.js, `FIFAE` dans officeRules.js), chaque saison : le Continental Championship juste avant les Worlds (8 pays par région à double élimination, 16 places : EU 4, NA 3, MENA 3, SAM, AF et APAC 2 ; les joueurs des équipes qui vont aux Worlds restent au club), puis la FIFAe World Cup à 16 en tableau à l'intersaison (décembre, tous les joueurs libres). Calendrier : qualifications de la Coupe des nations en juillet, Continental en septembre, Coupe des nations en novembre, World Cup en décembre. La Nations League n'est pas jouée. Avant chaque série, une affiche montre les deux pays face à face (maquette A, ui/season/nationalPoster.js) ; le tableau complet reste un bouton plus loin.

**Petits pays** (Gauthier, 29/12/2026 ; domain/competition/nationFillers.js) : un pays qui n'a pas assez de joueurs libres est complété par des amateurs très faibles (32 à 50 d'OVR selon la région), réservés aux sélections : ni au mercato, ni en RLCS, ni dans la sauvegarde. Tous les pays peuvent donc être dirigés.

**Postes** (Gauthier, 30/12/2026) : la liste se fait poste par poste (1er, 2e, 3e homme et un remplaçant). Un joueur hors de son poste préféré perd le même malus qu'en club ; les pays de l'IA rangent leurs trois meilleurs au mieux.

Le manager choisit sa nationalité à la création (une carrière déjà commencée la demande à la première Coupe). La fédération de son pays lui propose l'équipe avant le LCQ s'il a assez de réputation (10 à 40 selon la force du pays), sans quitter son club. Il retient 3 titulaires et 1 remplaçant, joue les qualifications tour par tour si le pays n'est pas invité, puis refait sa liste avant la phase finale, qu'il joue journée par journée puis tour par tour ; le remplaçant peut entrer entre deux. Objectif selon la force du pays : finale, demi-finales, quarts, sortir du groupe ou se qualifier ; atteint, il est reconduit sans condition de réputation. Un bon résultat ajoute à la réputation (8, 5, 3, 3 pour les quatre premiers). Les joueurs de son club sélectionnés commencent la saison plus fatigués.

## 22. Technique (25/12/2026)

- **Hors connexion** : le jeu s'installe (manifest.webmanifest) et garde ses fichiers (sw.js, réseau d'abord). Sans réseau, on joue sur la copie du navigateur ; au retour, elle part en ligne, sauf si un autre appareil a joué entre-temps : l'utilisateur choisit alors.
- **Contrôles automatiques** : à chaque envoi sur GitHub, types, tests et parcours dans un navigateur. Aucun export inutilisé (tests/unusedExports.test.js), aucun texte sans traduction, un joueur dans une seule équipe après chaque action (domain/career/worldCheck.js).
- **Sécurité** : politique de contenu (CSP) dans index.html. Une nouvelle adresse externe doit y être ajoutée.
- **Format des matchs** partagé avec le projet 3D : docs/match-format.md, version 1 inchangée.
- Pas fait : polices encore chargées chez Google.
- `app/career.js` et `domain/academy/academy.js` sont des façades : le code est réparti par sujet dans les fichiers voisins.

## 23. Coaching confié au coach (25/12/2026)

Demande de Gauthier : pouvoir dire au coach de se débrouiller. Trois réglages séparés, dans n'importe quelle combinaison (`career.coachJobs`), dans l'effectif, avant un match et entre deux manches. Règles : domain/clubs/headCoach.js, réglages `HEAD_COACH` (domain/rules/teamLifeRules.js), interface : ui/club/coachCharge.js.

- **Tactiques** : style et consignes avant chaque série, changement de style après une manche perdue, tout tenter en manche décisive de Major ou de Worlds.
- **Temps morts et changements** : temps mort après deux manches perdues, ou dès la première si la série va lui échapper ; un changement au plus par série.
- **Entraînements** : charge et stat de chaque joueur, avant chaque événement. À 80 de fatigue, n'importe quel coach donne du repos.
- **Niveau** : ses choix sont bons (coaching − 30) / 65 du temps, de 25 à 95 %. Sinon il joue son style habituel, donne une consigne au hasard ou travaille une stat au hasard.
- **Tempérament**, tiré de sa personnalité : fonceur (trophées), méthodique (équilibré), papa poule (fidèle), joueur de poker (argent). Il change le style, la charge, le type de temps mort et le goût du risque.
- **Reprendre la main** : à tout moment. Une manche vue ne change jamais, ses choix pas encore vus sont effacés, les réglages de l'utilisateur sont gardés. Sans coach, l'utilisateur gère tout.

## 24. Places des régions et petites régions (27/12/2026)

- **Bilan des régions** (`REGION_REVIEW`, season/regionReview.js, refait le 27 puis le 28/12/2026) : après les saisons 5, 10, 15…, les slots de Major et les places Worlds repartent de zéro, avec la même règle pour toutes les régions, de 1 à 7 places. Le total ne change pas.
  - Chaque place se gagne grâce à une équipe : la 3e place dépend de la 3e équipe de la région. Avant, le calcul prenait la moyenne par équipe : une région avec une ou deux équipes très fortes (MENA avec Team Falcons et Twisted Minds) avait autant de places que l'Europe.
  - Pour chaque saison du bilan, points d'une équipe = points de championnat des Majors + points des Worlds + points de l'Utopia Cup. Les équipes qui ont marqué sont classées dans leur région.
  - Valeur de la n-ième place : moyenne des points de la n-ième équipe, sur les saisons où il y en a une. S'il y en a eu moins de 2 saisons (`minSeasons`), la région n'a pas encore pu le prouver : la moitié de la valeur de la place d'avant (`unprovenFactor`). C'est ce qui permet à une petite région championne de gagner une 2e place.
  - Points de l'Utopia Cup (`CHALLENGERS.points`) : 36 pour le vainqueur, 27 pour le finaliste, 20 en demies, 15 en quarts, puis 8 et 3. Avec 12 pour le vainqueur, une 2e équipe forte d'une petite région, sans place aux Worlds, ne comptait presque pas. Mesure (18 carrières de 20 saisons par version, 72 bilans), avant puis après : 1,2 et 0,9 place mal donnée par bilan par rapport au niveau réel, 156 et 190 changements de places. Moyennes à la saison 20 : EU 3,6 et 3,6, NA 4,2 et 3,7, MENA 2,2 et 2,2, SAM 1,7 et 1,7, OCE 1,2 et 1,5, APAC 1,1 et 1,1, SSA 1,1 et 1,2.
  - Une place par région, puis les autres une par une à la région dont la prochaine place vaut le plus. Égalité : la région qui a le moins de places, puis l'ordre alphabétique.
  - Le niveau des rosters et l'argent ne comptent pas, et la région championne ne prend pas de place à une autre. Le prix des académies garde son propre calcul (total des résultats et niveau).
  - L'onglet Qualification montre ce que donnerait le bilan s'il avait lieu maintenant. Après un bilan, il montre aussi les points qui valent à chaque région son dernier slot de Major et ceux de l'équipe suivante (`regionReview.regions[].last` et `.next`). Les chiffres d'un bilan de l'ancien calcul ne s'affichent plus.
  - Mesures (12 carrières de 20 saisons, 48 bilans), places aux Worlds en moyenne, minimum et maximum : EU 4,3 (3-5), NA 3,8 (2-5), MENA 2,0 (1-3), SAM 1,4 (1-3), SSA 1,3 (1-3), APAC 1,2 (1-2), OCE 1,1 (1-2). Saisons avec au moins une équipe en quarts, en demies et en finale : EU 97, 81 et 55 % ; NA 96, 69 et 35 % ; MENA 84, 62 et 44 % ; SAM 46, 22 et 13 % ; SSA 28, 17 et 9 % ; APAC 22, 12 et 9 % ; OCE 19, 6 et 4 %.
  - Carrière commencée avant ce calcul (sans `career.earnedPlaces`) : les places ne bougent pas pendant la saison. À sa première fin de saison, un bilan en plus, une seule fois, sur les 5 dernières saisons (`regionReview.once`), puis le rythme normal. Une carrière qui avait déjà eu celui de l'ancien calcul (`equalPlaces`) le refait une fois. Les places déjà prises par une région championne (`placeMove`) restent lisibles dans l'historique.
- **Élan** (`REGION_BOOST`, economy/regionBoost.js) : quand une région d'au plus 2 places gagne les Worlds, ses autres orgs reçoivent 250 K$ et 50 % de revenus en plus pendant 3 saisons. Les 3 plus riches cherchent un renfort. Cet argent les aide à ouvrir une académie, avec la même règle que les autres (section 5).
- **Académie payée** (`ACADEMY.funding`, academy/fundedAcademies.js) : un club champion du monde sur les 3 dernières saisons paie à moitié prix l'académie d'une autre équipe de sa région, une fois par saison, pendant une fenêtre. Toutes les équipes sans académie peuvent être aidées, même sans org ; une org dans le rouge, non.
  - Petite équipe (sans org, ou revenus sous 300 K$) : le club payeur devient son parrain (`academy.sponsor`) et paie chaque saison l'entretien et le coach. Les salaires des jeunes restent à l'équipe. Sans org, elle n'a pas d'argent : ses jeunes jouent sans salaire, et elle ne surenchérit pas pour un prospect.
  - Autre org : elle paie tout après la fondation.
  - Fin du parrainage : le parrain arrête, finit dans le rouge ou perd son org. Une équipe sans org ferme alors son académie à l'intersaison. Une nouvelle structure qui reprend l'équipe garde l'académie et la paie. Un manager qui change de club laisse ses parrainages à l'ancien.
  - Affichage : bloc « Aider une autre équipe » de l'onglet Académie, toujours visible, fiche des équipes à aider, annonce après un titre. Les frais sont dans la ligne « Académie » des comptes et dans la prévision de budget.
- **Âges d'or par pays** (`GOLDEN`, `SPARKS`, `COUNTRY_STRENGTH`, rules/regionRules.js ; regions/goldenAges.js) : tous les 4 ans environ (2 à 3 effectifs au-dessus de 90 dans le monde, mesure sur 8 carrières le 30/12/2026), un déclic lance une vague dans un pays.
  - Force d'un pays : un coefficient, de 100 (États-Unis) à 2 (pays absents de la liste). Socle d'une région : son 1er pays en entier, le 2e pour moitié, le 3e pour un quart, etc.
  - Région tirée selon son socle × (1 + saisons depuis sa dernière vague / 4) × 0,4 si elle a gagné 2 des 5 derniers Worlds. Jamais deux fois de suite la même. Aucune région n'a d'aide à part. Le pays est ensuite tiré dans la région, jamais celui de sa vague précédente : en Europe, la vague change donc de pays. Un pays absent de la liste a besoin d'un déclic pour être tiré.
  - Déclics réels : joueur du pays champion du monde (+15), Major à domicile (+8), star étrangère d'au moins 88 dans un club du pays (+8), ambassadeur (+12). Ils s'ajoutent au coefficient pendant 3 ans, donc un petit pays en profite plus. Sans déclic réel, la cause est inventée : un streamer ou une célébrité, noms fictifs.
  - Déroulé : 9 jeunes de 15-16 ans naissent au déclic (76 à 78 d'OVR), progressent de 6 points au plus par an, et signent 2 ou 3 ans après chez les 3 orgs les moins fortes parmi les 5 plus riches de la région (`GOLDEN.richest`), jamais d'office chez l'utilisateur. Avant le 28/12/2026, ils allaient aux 3 plus riches : Falcons récupérait presque un trio entier à chaque âge d'or de la MENA. Mesure sur 18 carrières de 20 saisons, après la saison 5 : Falcons en demies 44 % puis 42 %, en finale 25 % puis 20 % ; la MENA en demies 57 % puis 54 %, en finale 34 % puis 30 %. Trio du 1er club : 88 la 1re année, 94 au sommet, 91 la 5e. Le 2e club est 2 points dessous, le 3e 4 points. Ensuite, 3 points de moins par an pendant 2 ans, puis une évolution normale.
  - Jusqu'à la fin de l'âge d'or, ils refusent l'étranger, ne prennent pas leur retraite et les clubs IA ne se les prennent pas entre eux. L'utilisateur peut les recruter aux règles normales s'il dirige un club de la région, même avant leur signature.
  - Du déclic à la fin, 35 % des nouveaux joueurs de la région viennent du pays. Les joueurs déjà pros ne changent pas.
  - Ambassadeur (`AMBASSADOR`, regions/ambassador.js) : 150 K$, une fois par saison, dans le bloc « Aider une autre équipe » de l'onglet Académie.
  - Affichage : news au déclic, au début et à la fin ; liste des âges d'or sous le tableau des places, onglet Qualification.
- **Villes des Majors** (`MAJOR_CITIES`, `HOST`, rules/regionRules.js ; regions/majorCities.js) : chaque Major a une ville, un pays et un drapeau, montrés à côté de son nom et annoncés une saison à l'avance.
  - Une ville n'est dans la liste (`ARENAS`) que si elle a une salle couverte d'au moins 12 000 places, comme à Lyon, Paris ou Fort Worth (Gauthier, 29/12/2026) : 55 villes, salle affichée à côté de la ville. São Paulo, Nairobi, Lagos, Mumbai, Saint-Denis et les villes d'Afrique du Sud n'en ont pas ; Dakar et Luanda accueillent les Majors de la SSA.
  - Un des deux Majors reste en Europe ou en Amérique du Nord, l'autre voyage dans les cinq autres régions. Jamais un pays de la saison d'avant ; la région qui attend depuis le plus longtemps a plus de chances.
  - Pendant 3 ans, le pays hôte a un déclic de +8 et 8 % des nouveaux joueurs de sa région en plus. La même part pour tous : elle change beaucoup un petit pays, peu un grand. Tout double si une équipe du pays atteint les demi-finales de ce Major.
  - Un Major à Shanghai fait entrer la Chine dans l'APAC de cette carrière (3 % des nouveaux joueurs, `career.extraNationalities`). Les langues de la région ne changent pas.
- **Ville et salle des Worlds** (`ARENAS`, `WORLDS_HOSTS`, rules/regionRules.js ; regions/worldsCities.js), demande de Gauthier du 28/12/2026 : pour le réalisme, aucun effet sur le jeu.
  - Worlds réels (2016 à 2026) : ville, salle et pays dans history/worldChampions.js, relevés sur rocketleague.com. Rien n'est annoncé pour 2027 : le jeu choisit.
  - Worlds de la carrière : même liste de salles que les Majors (`ARENAS`), annoncées une saison à l'avance par une news. Les 13 vrais Worlds : 8 aux États-Unis (62 %) et 5 en Europe ; depuis 2022, les États-Unis une année sur deux. Le jeu garde ce rythme (`WORLDS_HOSTS`), et les autres années suivent l'ordre de Gauthier : France, puis Brésil et Angleterre, puis Arabie saoudite, puis les autres. Le pays change chaque année, une ville attend 4 saisons et n'accueille jamais un Major la même saison.
  - Le tirage a son propre hasard, issu des villes des Majors : les matchs ne changent pas. Une ancienne sauvegarde reçoit un lieu pour chaque saison jouée, toujours le même.
  - Affichage par `placedName` (ui/season/eventPlace.js) : « Worlds · Lyon, LDLC Arena », dans les écrans du tournoi, le bilan, la frise et la bulle des trophées. `worldsVenue(career, season)` donne le lieu.
- **Attractivité des régions** (`APPEAL`, rules/regionRules.js ; regions/attractiveness.js) : une note de 0 à 100, recalculée à chaque intersaison sur les résultats des 5 dernières saisons (racine de la part de chaque région face à la meilleure). Au départ : EU 100, NA 87, MENA 78, SAM 58, OCE 40, APAC 35, SSA 30.
  - **Surcoût** (`APPEAL.premium`, `regionPremium`, 28/12/2026) : un joueur qui joue dans une région moins attractive que sa région d'origine demande 2,3 % de salaire en plus par point d'écart, 100 % au plus. Au départ, une star EU coûte 51 % de plus en MENA, une star NA 21 %. Même règle pour toutes les régions, les clubs IA et l'utilisateur, à la signature et à chaque renouvellement. Un joueur de la région n'en demande pas, un coach non plus. Le surcoût baisse quand la région devient plus attractive. Les contrats de départ des vrais joueurs ne changent pas.
  - À 82 ou plus, il refuse au-delà de 30 points d'écart, quel que soit l'argent. À 90 ou plus, il peut aussi refuser avant : 2 % de chances par point d'écart, tirées une fois par saison et par région. Il accepte toujours sa région d'origine.
  - Avant, le surcoût était de 25 % entre 16 et 30 points, rien en dessous, et il disparaissait au premier renouvellement. La négociation affiche maintenant le surcoût et sa raison.
  - La règle vaut pour le mercato IA, les pré-contrats, les ventes forcées, les offres reçues par l'utilisateur et ses propres offres. Un refus s'affiche avant toute dépense, avec sa raison. La note est dans le tableau de l'onglet Qualification.
- **Retraite dorée** (`GOLDEN_RETIREMENT`, regions/goldenRetirement.js) : une star d'au moins 25 ans et 85 d'OVR signe pour une dernière saison dans un club riche d'une région moins attractive, puis elle s'arrête. Une au plus par saison dans le monde.
  - Elle demande 2 fois le salaire du marché, et un sponsor en verse la moitié au club. Elle compte comme une star étrangère pour le pays du club (déclic de +8).
  - Clubs IA : 35 % de chances par saison, parmi les 3 orgs les plus riches de chaque région. La star part libre. Un joueur ou le club de l'utilisateur n'est jamais tiré.
  - Utilisateur : si une telle star refuserait sa région, elle peut quand même négocier dans l'écran habituel, pour une seule saison et à ce prix. Il paie le transfert normal.
- **Mesure** (27/12/2026, carrières de 20 saisons), part des saisons où la région a au moins une équipe en quarts / demies / finale des Worlds :

  | Région | Club normal (18 carrières) | Gentle Mates à 90 (12 carrières) |
  |---|---|---|
  | EU | 97 / 74 / 54 | 100 / 83 / 53 |
  | NA | 96 / 71 / 36 | 98 / 70 / 41 |
  | MENA | 91 / 70 / 47 | 83 / 60 / 42 |
  | SAM | 45 / 22 / 11 | 45 / 20 / 14 |
  | OCE | 25 / 16 / 10 | 23 / 14 / 10 |
  | APAC | 27 / 11 / 7 | 22 / 12 / 7 |
  | SSA | 13 / 7 / 4 | 17 / 4 / 1 |

  Pendant son âge d'or, une petite région (SAM, OCE, APAC, SSA) est en demi-finale 60 à 76 % du temps avec un club normal.
- Sauvegarde : `career.regionSlots`, `career.fundedAcademySeason`, `aiAcademies[].sponsor` et `.sponsorPaid`, `history[].placeMove`, `career.goldenAges`, `career.sparks`, `career.nationalityPull`, `career.ambassador`, `career.majorCities`, `career.worldsVenues`, `career.extraNationalities`, `career.regionAppeal`, `career.goldenRetirement`, `players[].golden`, `players[].farewell`. Une ancienne sauvegarde n'a rien à convertir : villes et attractivité sont calculées au chargement, le premier âge d'or arrive ensuite.

## 25. Arrivée d'un nouveau joueur (29/12/2026)

Demande de Gauthier : un briefing au premier lancement, passable, qui explique tout et reste disponible ; un capitaine obligatoire, montré au projecteur.

- **Briefing d'avant-saison** (ui/guide/briefingView.js, texte dans briefingContent.js) : 10 chapitres (rôle, saison, points, grands tournois, matchs, effectif, mercato, argent, académie, reste). Il s'ouvre au premier lancement d'une carrière (`career.briefingPending`) et se rouvre à tout moment par le bouton « ? » ou « Guide du jeu » dans le menu. Aucun défilement sur ordinateur.
- Les chiffres viennent des règles (domain/rules) : un réglage changé se voit dans le texte. Une nouvelle mécanique (la future ligue de partenaires, par exemple) se raconte en ajoutant une carte dans briefingContent.js.
- Il remplace « Comment se déroule la saison ».
- **Capitaine obligatoire** (`needsCaptain`, domain/clubs/teamLife.js) : sans capitaine dans l'effectif, le bouton Jouer et les boutons de la saison renvoient vers l'onglet Effectif, où un projecteur montre le choix (ui/guide/captainSpotlight.js). « Plus tard » le ferme, mais rien ne se joue avant le choix. Seules les carrières créées avec la règle sont concernées (`career.captainRequired`) : une partie en cours n'est jamais bloquée.

## 26. Ligue des partenaires (29/12/2026)

But : aider financièrement les petits clubs, sans toucher aux Opens. Réglages dans `LEAGUE` (domain/rules/leagueRules.js), règles dans domain/competition/season/partnerLeague.js, carrière dans app/league.js.

- **Licences** : 20, comme les partenaires RLCS 2027 (EU 7, NA 5, MENA 2, SAM 2, OCE 2, APAC 1, SSA 1). Le nombre par région ne change jamais. Une licence appartient au club : le manager ne l'emporte pas. Une org qui ferme la laisse à celle qui reprend son équipe, sinon au meilleur club sans licence de la région. Une équipe sans org ne peut pas en avoir.
- **Points de ligue** : Opens, Majors, Worlds (points du bilan des régions) et un tiers des points de l'Utopia Cup. L'Esports World Cup ne compte pas. Ces points ne qualifient à aucun tournoi.
- **Cachet**, versé en fin de saison avec les gains sportifs :
  - Part fixe d'un partenaire, selon les revenus de structure du club : 70 K$ sous 300 K$, 20 K$ sous 800 K$, rien au-dessus.
  - Part de classement, pour tout club qui a une org et au moins 5 points : 8 K$ pour les premiers 25 % de la région, 40 K$ pour les 55 % suivants, 20 K$ pour les derniers. Le haut est déjà payé par les Majors et les Worlds ; le bas touche moitié moins que le milieu, pour que perdre ne rapporte pas.
  - OCE, APAC et SSA : montants × 0,85, paliers de revenus divisés par 2.
- **Barrages** : après les Worlds, en BO7, le meilleur club sans licence contre le partenaire le plus faible de sa région, le suivant contre l'avant-dernier, et ainsi de suite tant que le club sans licence a plus de points. Leur nombre n'est pas fixe (30/12/2026). Sans aucun barrage, l'étape est sautée. Ces matchs ne comptent ni dans les notes ni dans les trophées. Un relégué touche la moitié de sa part fixe pendant une saison.
- **Sauvegarde** : `career.league` (partners, parachute), `run.partners`, `run.promotion`, `history[].league` (l'archive garde les licences et les barrages, pas les cachets).
