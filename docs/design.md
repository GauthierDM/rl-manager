# RL Manager : règles de conception

Ce document décrit les règles du jeu avant le code. Il sert de référence pour les modules `data/`, `sim/`, `season/` et `ui/`. Toute règle modifiée ici doit être reportée dans le code.

Tous les montants sont en milliers de dollars ($K), calés sur la scène RLCS 2026 réelle (source : Liquipedia).

## 1. Joueurs

### Attributs
- **age** : âge réel, +1 par saison.
- **proYears** : années de pro (depuis l'entrée dans le jeu), +1 par saison.
- **potential** : plafond d'OVR. Ne baisse jamais.
- **ovr** : niveau actuel, calculé à partir des stats (`STAT_WEIGHTS`).
- **contract** : équipe, salaire annuel, saisons restantes.
- **careerEarnings** (milliers de $) : total des cash prizes touchés en carrière. Au départ, gains réels d'avant 2026 lus dans `data/careers.json` (top 500 des gains Liquipedia au 28/11/2026, en $, avec `wins` = nombre de 1res places) ; 0 pour les joueurs hors de ce classement. Colonne « Earnings » dans All players.

### Âge et progression
- **Âge minimum en pro : 13 ans** (limite Psyonix).
- **11 à 12 ans** : ranked uniquement, pas de compétition. Progression passive très faible.
- La progression se fait **stat par stat**, pas sur l'OVR.
- **Stats techniques** (mechanics, gameSpeed, attack, defense, goalkeeping) : chaque saison, chaque stat reçoit un gain naturel + un bonus de résultats + un petit aléa (−1, 0 ou +1, une chance sur 4 chacun).
  - Gain naturel : 35 % de l'écart au potentiel avant 18 ans, 15 % de 18 à 20 ans, 8 % à 21‑22 ans, 0 ensuite ; plafonné selon l'OVR actuel : +1 à 75 et plus (+1 de plus par tranche de 10 points d'écart au potentiel, pour les cracks), +2 de 60 à 74, +9 de 40 à 59, +12 sous 40.
  - Bonus de résultats (à tout âge) : 1,5 × (note de saison − 5,5) + bonus d'équipe aux Worlds (champion +2, finaliste +1,5, top 4 +1, top 8 +0,5, qualifié 0, non qualifié −0,5), tronqué entre −2 et +4 par stat. Les notes de saison simulées vont d'environ 4,2 à 6,9.
  - Repères pour un jeune crack de 16 ans (≈ 76 d'OVR) : saison moyenne ≈ +1,7 d'OVR ; champion du monde très bien noté ≈ +6 (boost Worlds compris) ; équipe non qualifiée et mauvaise note ≈ 0.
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
| 13 ans (cas normal) | 19 à 20 | 70‑84 : 80 % · 85‑89 : 15 % · 90‑95 : ~5 % · 96‑98 : 0,1 % · 99 : 1 sur 1 000 000 | Autant que nécessaire pour remplacer les retraités |
| 11‑12 ans (crack) | 30 à 35 | 78 à 99, poids proportionnel à (100 − potentiel) : 78 ≈ 9 %, 99 ≈ 0,4 %, moyenne ≈ 85 | Par région et par saison : EU/NA 45 %, MENA/SAM 30 %, OCE/APAC/SSA 20 % |

- Un crack reste en ranked jusqu'à 13 ans, puis entre sur la scène pro.
- Chaque saison, un régen de 13 ans est créé par retraité, dans la région du partant. Les régens attendent dans un vivier de prospects et progressent.
- Un prospect peut remplacer un retraité quand il a au moins 13 ans et un OVR à 18 points ou moins du niveau de sa région (en pratique vers 16‑17 ans). Un prospect non signé à 22 ans quitte le jeu.
- **Provisoire, en attendant le mercato** : si aucun prospect n'est prêt, l'équipe recrute un remplaçant généré (17‑19 ans, OVR proche du niveau régional).

### Régénération (boost Worlds)
- **Champion du monde : +1 OVR** pour chaque joueur, sans dépasser le potentiel.
- **Finaliste : +1 de potentiel** pour chaque joueur.
- L'OVR bouge toujours par pas entiers.
- Note technique : la somme des `STAT_WEIGHTS` vaut 1,0. Ajouter Δ à chacune des 6 stats pondérées monte l'OVR d'exactement Δ.

### Retraite
- La scène va de 13 à 28 ans environ. Pas d'âge limite.
- Objectif : ~30 retraites par saison pour 288 titulaires (≈ 10 % des joueurs).

| Âge | Probabilité de base |
|---|---|
| < 20 ans | 1 % |
| 20‑21 ans | 2 % |
| 22‑23 ans | 4 % |
| 24‑25 ans | 7 % |
| 26‑27 ans | 15 % |
| 28 ans et plus | 80 % |

- **Modificateurs** : +10 points si l'OVR a baissé de 2 ou plus sur la saison ; +10 points si l'OVR est à plus de 5 points sous le niveau de sa région ; probabilité divisée par 2 si l'équipe finit dans le top 4 aux Worlds ou si la note moyenne est ≥ 7.
- **Bornes** : plancher 1 %, plafond 80 %.
- Un joueur qui prend sa retraite quitte son équipe à la fin de la saison.

### Roster
- **3 titulaires et 1 remplaçant.** Les 3 meilleurs OVR jouent. Le remplaçant sert en cas de blessure ou de méforme.
- Le **coach** peut être le remplaçant (un remplaçant n'est pas forcément coach). Une équipe avec coach peut donc n'avoir que 3 joueurs.
- Le coach ne joue que s'il manque un titulaire. Son OVR reflète sa carrière de joueur : pic de carrière en RLCS, ajusté à son âge actuel (ex-pro de haut niveau ≈ 62‑70, coach sans carrière pro ≈ 40‑50, valeur par défaut). Les ex-pros ont leurs stats dans stats.json.
- Un jeune peut entrer en pro dès 13 ans : le choix se fait sur l'OVR.
- Un roster incomplet après les retraites est complété (4 joueurs, ou 3 + le coach). **Sauf l'équipe de l'utilisateur** : il choisit lui-même parmi 3 recrues proposées (meilleurs prospects prêts de sa région, sinon joueurs semi-pros générés).

### Blessures (sim/injuries.js)
- Après chaque Open, Major et LCQ, chaque joueur (pas les coachs) a 2 % de risque de se blesser.
- Absence de 1 événement (60 %), 2 (30 %) ou 3 (10 %). La fenêtre entre les splits compte comme un événement de repos (aucune nouvelle blessure). Tout le monde est guéri à l'intersaison.
- Un blessé sort du trio : le meilleur joueur valide le remplace, puis le coach. S'il n'y a personne, le blessé joue avec −6 d'OVR de match.
- Réglages : `INJURY` dans `data/playerRules.js`. La blessure est stockée sur le joueur (`injury.eventsLeft`) et sauvegardée avec la carrière. Badge « Blessé · N » dans l'onglet Roster.
- Remplaçants réels (Liquipedia, 28/11/2026) : 12 équipes ont un 4e joueur dans `data/teams.json`, avec des stats 4 points sous le plus faible titulaire. GracesBlaze a un coach qui est aussi remplaçant (Cery) : le moteur le fait déjà jouer s'il manque un titulaire. 40 coachs réels manquants ont aussi été ajoutés (OVR de coach par défaut, sans stats dans stats.json).

### Postes
- Trois postes en 3v3 (rotation) : **1er homme** (attaquant : presse et finit les actions, ex. zen, Daniel, dralii), **2e homme** (milieu : soutient et relance, ex. Atow), **3e homme** (dernier défenseur, ex. Vatira). Tout le monde tourne : le poste est la tendance de jeu du joueur.
- Poste préféré : fixé dans stats.json pour les joueurs connus (`"position"`), sinon déduit des stats (attaque − moyenne défense/arrêts) : dans un roster réel, les 3 titulaires se répartissent les 3 postes, du plus offensif au plus défensif. Joueur généré : déduit de ses stats.
- Poste tenu : celui du contrat (choisi à la signature, modifiable dans le panneau « Your squad »), sinon le poste préféré.
- En match : −1,5 de note d'équipe par poste non couvert par les titulaires, et pour un joueur placé hors de son poste préféré, un malus d'OVR selon ses stats (`sim/positions.js`, `positionMalus`) : 1 point, plus 1,5 par point de stat qui lui manque pour le nouveau poste par rapport au sien, plafonné à 8. Stats de chaque poste : attaque (1er homme), moyenne attaque et défense (2e), moyenne défense et arrêts (3e). Un joueur complet comme Vatira perd 1 partout ; zen perd 4 en 2e homme et 8 en 3e.

### Coach
- Le coach agit sur la force collective : un modificateur s'ajoute à la note moyenne des titulaires à chaque manche (`sim/coach.js`, réutilisé par le moteur de match via `rateTeam`).
- Note de coaching : champ `coaching` de stats.json s'il existe, sinon la stat `mental` du coach. Sans coach : 40.
- Modificateur = (coaching − 60) × 0,08, augmenté de 15 % par niveau de pression (Worlds : +45 %), borné entre −2,5 et +3.
- Repère : un coach à 75 contre un coach à 45 vaut ≈ +2,4 de note d'équipe, soit ≈ 57 % de chances de gagner une manche à joueurs égaux. Un meilleur coach peut donc compenser des joueurs un peu moins forts.
- Un coach qui joue (titulaire manquant) garde une présence mentale : la moitié de son effet de coach (pression comprise). Ex. coach 75 : +1,2 sur le banc, +0,6 sur le terrain ; c'est toujours mieux qu'aucun coach (−1,6).
- **Recrutement** : en début de saison (et au lancement d'une carrière), une équipe IA sans coach en recrute un si c'est une vraie organisation et que son budget couvre son salaire. Coaching visé selon le budget : 1 500 K$ et plus → 62‑78, 800 K$ et plus → 52‑68, sinon 42‑58. Salaire : 90 K$ (coaching 70+), 60 K$ (60‑69), 35 K$ en dessous. L'utilisateur sans coach choisit parmi 3 candidats dans la fenêtre de transferts (facultatif).
- Le salaire du coach compte dans la masse salariale.
- **Potentiel de coach** : chaque coach a une note de coaching et un potentiel de coach. Sa note monte de +2 par saison jusqu'à 31 ans, +1 jusqu'à 37 ans, +1 de plus si son équipe finit dans le top 4 des Worlds, sans dépasser son potentiel ; son mental monte d'autant. Coach réel : potentiel = coaching + (38 − âge) / 2. Coach généré : coaching + 2 à 8. Retraite des coachs : 30 % par saison à partir de 40 ans.
- **Anciens joueurs** : à sa retraite, un joueur devient coach (libre) avec 80 % de chances s'il a 85 d'OVR ou plus (les légendes : Ferra, Turbopolsa, Fairy Peak, Extra ont suivi ce chemin), 30 % à 78‑84, 5 % en dessous. Coaching de départ = 50 + (OVR − 70) × 0,8 (40 à 72), potentiel + 12 à 18 pour une légende, + 3 à 10 sinon. Les 40 meilleurs coachs libres restent disponibles.
- **Le coach n'est pas obligatoire.** En début de saison, une org IA sans coach décide d'en chercher un (90 % de chances à 1 500 K$ de budget et plus, 60 % à 800 K$ et plus, 35 % en dessous). Elle ne prend qu'un coach à la hauteur de son standing (coaching minimum 62, 52 ou 42 selon le budget), qui rende l'équipe plus forte qu'aucun coach (plus de 40), et qu'elle peut payer. Le marché (coachs libres de sa région + coachs générés, pas toujours au niveau) peut ne rien offrir : elle reste alors sans coach. Une org dont l'utilisateur débauche le coach ne le remplace pas tout de suite : elle décide au début de la saison suivante.
- Les orgs IA recrutent parmi ces coachs libres et des coachs générés ; à l'intersaison, une org remplace son coach (une chance sur deux) par un coach libre de sa région meilleur d'au moins 5 points, si elle peut le payer.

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
- Le salaire annuel doit tenir dans le budget de l'équipe et sous le cap régional.

### Barème des salaires (EU/NA, $K par an)
| OVR | Salaire |
|---|---|
| Élite 90+ | 324 (27 K par mois) |
| Très bon 85‑89 | 200 |
| Bon 80‑84 | 120 |
| Correct 75‑79 | 70 |
| < 75 | 40 |

- Régions mineures : salaires × 0,4.
- Repère : un trio élite coûte 972 K$ par an, juste sous le cap EU de 1 000.

## 3. Buyout et transferts

### Règle du buyout
> **Buyout = salaire restant du contrat + indemnité de transfert.**
> Payé par l'équipe qui recrute, versé à l'équipe quittée.

Exemple : Zen quitte Team Vitality pour Karmine Corp. Karmine Corp paie le salaire restant de Zen et l'indemnité. Team Vitality reçoit l'argent.

### Indemnité de transfert
- Calibrage réel : Gentle Mates a payé ~1 M$ d'indemnités pour un trio élite, soit ≈ 330 K$ par joueur.
- Calculée sur une **valeur** : l'OVR, ou (OVR + potentiel) / 2 pour un joueur de 18 ans ou moins.
- **Plafond : 1 000 $K.**

| Valeur | Indemnité ($K) |
|---|---|
| Élite 90+ | 330 |
| Très bon 85‑89 | 180 |
| Bon 80‑84 | 90 |
| Correct 75‑79 | 40 |
| < 75 | 15 |

### Fin de contrat (pré-contrat)
- Un joueur dans la **dernière saison** de son contrat peut négocier librement **dès que son équipe ne peut plus se qualifier aux Worlds**.
- Il ne négocie qu'avec les équipes non engagées aux Worlds.
- **Indemnité nulle.** La signature prend effet à la fenêtre d'après-Worlds.

### Risque de la structure
- Une équipe peut acheter une star à forte indemnité, puis compléter son roster avec des joueurs à coût nul (régens ou jeunes non utilisés).
- C'est une stratégie possible mais faible : le jeu ne la protège pas.

### Vérifications à l'achat
- L'équipe acheteuse doit disposer du budget pour payer le buyout.
- Le salaire annuel du joueur doit tenir sous le cap régional.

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
- **L'argent se gagne avec les résultats** :
  - cash prizes de chaque Open, Major et des Worlds, versés à la fin de l'événement (barèmes ci-dessous) ;
  - prime des sponsors en fin de saison (`RESULTS_SPONSORING`) : Worlds gagnés +300, 2e +200, top 4 +150, top 8 +100, qualifié +50 ; Major gagné +100, Major joué +25 ;
  - revente des jeunes joueurs formés au club (indemnités de transfert).
- À l'intersaison, les orgs les plus riches choisissent leurs recrues (prospects) en premier.

### Événements financiers des clubs
Tirés à chaque intersaison (sim/clubEvents.js, `CLUB_EVENTS` dans data/economy.js), au plus un par org, affichés à la fenêtre d'après-Worlds (« Club news »). Les effets sur le roster ne touchent jamais l'équipe de l'utilisateur : il ne subit que les effets d'argent et de moral.

| Événement | Chance / saison | Effet |
|---|---|---|
| Nouveau sponsor | 6 % | revenus +25 % ; un petit poucet qui passe 650 K$ devient contender ; un renfort à la fenêtre suivante |
| Très gros sponsor | 0,2 % (petit poucet ou projet jeune) | revenus ×4, +2 000 K$ ; l'org garde son meilleur joueur, prend un coach et deux joueurs bien plus forts ; devient contender |
| Slot de ligue fermée (LEC, LTA, VCT) | 4 % (orgs présentes sur LoL ou Valorant) | budget RL −60 %, revenus −20 % pendant 2 saisons, mentalité d'un cran en dessous pendant 2 saisons |
| Gros transfert sur un autre jeu | 5 % (orgs présentes sur un autre jeu) | budget RL −30 % |
| Bootcamp annulé | 4 % | +50 K$, −1 de note d'équipe la saison suivante |
| Retards de salaires | 40 % si budget < −150 K$ | −1,5 de note d'équipe la saison suivante |
| Banqueroute | 30 % si budget < −150 K$ | budget à 0, revenus de petit poucet, mentalité projet jeune ; l'org garde son meilleur vétéran (salaire −50 %) et signe trois jeunes à fort potentiel, sans coach |
| Pause d'un an | 1 banqueroute sur 4 (IA) | l'org se retire une saison : l'équipe joue sans org (pas de salaires, cash prizes aux joueurs), puis l'org revient en petit poucet |

- Autres jeux des orgs (`OTHER_GAMES`) : LoL, Valorant, Counter-Strike, Rainbow Six, Overwatch, à vérifier.

### Partage des cash prizes
- **L'organisation garde 20 %.** Ce montant va au budget de l'équipe.
- **Les 80 % restants sont divisés en 4 parts égales** : les 3 titulaires et le coach. La part de chaque joueur s'ajoute à `careerEarnings`.
- Le remplaçant touche son salaire mais pas de cash prize, sauf s'il est aussi le coach.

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

## 5. Salary cap

| Catégorie | Régions | Cap de départ ($K / an) | Plage |
|---|---|---|---|
| Top | EU, NA | 1 000 | 800 à 1 200 |
| Moyennes | MENA, SAM | 500 | 400 à 700 |
| Mineures | OCE, APAC, SSA | 400 | 300 à 500 |

- **Évolution** : après chaque Worlds, le cap de chaque région est recalculé selon les résultats de ses équipes. Une région qui atteint les demi-finales voit son cap monter. Une région sans équipe qualifiée le voit baisser.
- **Variation maximale : ±10 % du cap actuel par Worlds**, puis bornage dans la plage de la catégorie.
- **Pas de transfert de cap entre régions.** Chaque région évolue par ses propres résultats.
- Le budget reste propre à chaque équipe : le cap limite les salaires, le budget limite la dépense réelle.

## 6. Recrutement IA

- **Mercato entre équipes IA** (sim/aiMarket.js, réglages `AI_MARKET` dans data/economy.js), à la mi-saison et après les Worlds, avant que l'utilisateur ne voie la fenêtre :
  - les orgs passent de la plus riche à la plus pauvre et n'achètent que sur déclencheur (`RECRUIT_TRIGGERS`) :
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
| Petit poucet | les autres orgs | selon le rang de note dans la région : 1-6 se qualifier pour un Major, 7-11 milieu de tableau, 12-16 ne pas finir dernier | au plus 50 % du budget par transfert, meilleur rapport gain / prix |

- L'équipe de l'utilisateur n'entre pas dans ce mercato : les offres pour ses joueurs lui sont présentées (section 7). La liste des transferts IA de la fenêtre est affichée dans le panneau de la fenêtre.
- À l'intersaison, les orgs les plus riches choisissent leurs prospects en premier.
- Pas encore pris en compte : cap salarial régional ; transferts internationaux pour l'équipe de l'utilisateur (offres reçues seulement de sa région).
- **Nouvelles structures** (cahier des charges, point 15 ; sim/clubEvents.js `rollNewOrgs`, réglages `NEW_ORGS` dans data/economy.js) : à chaque intersaison, 35 % de chances qu'une org arrive (au plus une, chacune une seule fois). Elle reprend une équipe sans org (jamais celle de l'utilisateur ni une org en pause), garde son roster, paie désormais ses joueurs (contrats d'au moins 2 saisons), apporte sa trésorerie et ses revenus. Profils : Solary (projet jeunes, EU, reprend le roster sans org le plus jeune et prometteur), BIG et AJ (opportunistes, signent le meilleur roster sans org d'EU, NA, MENA ou SAM où elles ne sont pas déjà, plus un renfort), BLG, Gen.G et Team One (grosses orgs en APAC : super team, 1,8 à 2,5 M$ de cash, reconstruction au mercato suivant avec deux joueurs bien plus forts, souvent achetés à l'étranger). L'arrivée est gardée dans `career.newOrgs` (nouvelle équipe recréée au chargement, data/careerStore.js orgTeamFrom) et annoncée en tête des nouvelles des clubs. La nouvelle org est une nouvelle équipe (id <key>-<région>, son nom, son logo : logos/<id>.png, ou celui de BIG pour BIG, sinon ses initiales) qui reprend seulement le roster (joueurs et coach) et prend la place de l'ancienne dans la région. L'ancienne équipe garde son id, son nom et son palmarès : elle sort du jeu mais reste dans state.formerTeams (teamById la retrouve pour l'historique et les titres).
- **Bilan des régions** (cahier des charges, point 16 ; season/regionReview.js, réglages `REGION_REVIEW` dans season/config.js) : après les saisons 5, 10, 15…, puissance de chaque région = 50 % résultats internationaux (points de championnat aux Majors + points des Worlds par place, sur les 5 dernières saisons) + 35 % niveau (moyenne des 4 meilleures équipes ; poids divisé par 2 tous les 3 points sous la meilleure région) + 15 % investissements (revenus des orgs). Les 16 slots de Major et les 15 places Worlds régionales sont répartis proportionnellement (`reallocateSlots`), entre 1 et 6 par région, à ±1 slot par bilan ; la place bonus des Worlds et les LCQ ne changent pas. La répartition est gardée dans `career.regionSlots`, utilisée dès la saison suivante, et affichée dans l'onglet Qualification (avant → après, détail des critères).

## 7. Fenêtres de transfert

- Une fenêtre entre les deux splits.
- Une fenêtre après le Worlds.
- **L'équipe de l'utilisateur n'est jamais modifiée automatiquement** (hors retraites). Pendant chaque fenêtre, les offres de l'IA pour ses joueurs lui sont présentées : il accepte ou refuse. Il doit répondre et compléter son roster avant de jouer la suite.
- Offres de l'IA : chaque joueur a 12 % de chances de recevoir une offre, +3 points par point d'OVR au-dessus de 80, +10 points s'il a 20 ans ou moins (60 % au plus) ; 2 offres au plus par fenêtre. L'acheteur est une équipe de la même région qui a le budget et dont le plus faible titulaire est moins bon. Montant = indemnité de la section 3 (+0 à 25 %) + salaire restant.
- Offre acceptée : le joueur rejoint l'acheteur avec un nouveau contrat, l'acheteur libère son joueur en trop dans le vivier.
- **Pré-saison** : au lancement d'une carrière, une fenêtre s'ouvre avant le premier match (sans offre de l'IA).
- **Offres de l'utilisateur** (étape 4, première partie) : pendant une fenêtre ouverte, il cherche un joueur (région, nom ou équipe) et propose une indemnité. Prix demandé = indemnité de la section 3, +30 % pour un titulaire, +20 % de plus pour le meilleur joueur de l'équipe ; s'y ajoute le salaire restant. Le club accepte au prix demandé ou plus, fait une contre-proposition au prix demandé entre 75 % et 100 %, refuse en dessous et ne rediscute plus de ce joueur pendant la fenêtre. Le vendeur IA complète aussitôt son roster.
- Les agents libres (prospects prêts, joueurs libérés) et les joueurs d'équipes sans org coûtent 0.
- **Joueur d'un trio sans org** (Radosin Corp, Ikkaku, Pirate Token, lsf, WASSUP...) : pas d'indemnité, mais c'est souvent lui qui a monté le projet. Étape en plus avant le contrat : le convaincre de quitter ses coéquipiers, une tentative par fenêtre. Chance = 50 % + 6 points par point de note d'équipe d'écart (ton équipe − son trio), −15 points pour le meilleur joueur du trio, bornée entre 10 et 90 %. Raté : il reste avec son trio jusqu'à la fenêtre suivante. Convaincu : il demande +30 % de salaire (+56 % pour le meilleur joueur du trio, ×1,3 × 1,2).
- **Contrat avec le joueur** : une fois le club d'accord (ou directement pour un agent libre), rien ne bouge tant que le joueur n'a pas signé. L'utilisateur propose une durée (1 à 3 saisons), un salaire annuel et un poste. Demande du joueur = salaire de son niveau (barème section 2), +25 % hors de son poste préféré, +15 % si l'équipe est nettement plus faible que la sienne (3 points de note), +10 % pour 1 saison à 24 ans et plus, +15 % pour 3 saisons pour un jeune de 20 ans ou moins à 5 points ou plus de son potentiel. Il signe à sa demande ou plus, donne son prix à partir de 85 %, répond « trop bas » entre 70 et 85 %, et met fin aux discussions sous 70 % pour la fenêtre. La signature paie le buyout au club. Équipe sans org : salaire 0, il signe.
- **Coachs** : la recherche permet aussi de viser le coach d'une autre org (buyout : 120 K$ à 70 de coaching et plus, 60 K$ à 60‑69, 20 K$ en dessous, + salaire restant) ou un coach libre (gratuit), puis de négocier son contrat (sans poste). L'org qui perd son coach en recrute aussitôt un autre si elle peut. Il faut d'abord libérer son propre coach.
- **Fenêtre pendant les Worlds** : si l'équipe de l'utilisateur n'est pas qualifiée, une fenêtre s'ouvre pendant les Worlds (pas d'offre de l'IA, ne bloque pas la fin de saison). Les équipes qui jouent les Worlds ne vendent pas. Un joueur dans la dernière saison de son contrat, dans une équipe non qualifiée, part gratuitement (pas d'indemnité ni de salaire restant à racheter). Libérer un joueur coûte alors le salaire des ≈ 2 derniers mois, sans indemnité si son contrat finit à la fin de la saison.
- **Renouvellement des contrats de l'utilisateur** : ses contrats ne sont plus prolongés automatiquement. À la fenêtre d'après-Worlds, chaque joueur (ou le coach) en fin de contrat apparaît dans « Contracts ending » : l'utilisateur propose durée, salaire et poste (mêmes règles de demande qu'un recrutement, sans le facteur « équipe plus faible »), ou le laisse partir gratuitement. Sous 70 % de sa demande, le joueur se sent sous-estimé et part en agent libre. Il faut tout régler avant de jouer. Les équipes IA, elles, prolongent automatiquement.
- **Libération** (joueur ou coach) : coût = salaire restant de la saison en cours (la moitié à la mi-saison, rien avant la saison) + indemnité de 50 % du salaire des saisons suivantes. Un contrat qui finit à la fin de la saison est donc libéré à la mi-saison pour son seul salaire restant, sans indemnité. Le joueur rejoint les agents libres, le coach les coachs libres.
- Roster plein (4 joueurs) : l'utilisateur doit d'abord libérer un joueur.
- Code : `sim/transfers.js` (règles), `sim/coaches.js` (coachs), `ui/marketView.js` (panneau de l'accueil). La fenêtre d'après-Worlds s'ouvre à la fin de `applySeason` ; celle entre les splits via `openMidSeasonWindow()` (sim/career.js), appelée par le déroulé de saison match par match.
- Les joueurs en fin de contrat entrent dans le marché des agents libres.
- Les pré-contrats (section 3) se négocient dès l'élimination de la course aux Worlds et prennent effet après le Worlds.

## 8. Animation de légende

- Quand un joueur de l'équipe de l'utilisateur gagne son **2e ou 3e titre mondial**, une fenêtre séparée s'ouvre à la fin de la saison.
- Elle affiche un message de « légende du club » et de départ à la retraite.
- Une seule fois par palier : 2e titre, puis 3e titre.

## 9. Interface (à concevoir avec Stitch)

Vues prévues pour les transferts :
- Marché des agents libres (joueurs disponibles, prétentions).
- Négociation (salaire, durée du contrat).
- Roster avec contrats, durées et valeur de buyout.
- Calcul du buyout avant validation.
- Récap de carrière avec palmarès et gains cumulés.

La logique reste séparée de l'affichage : les règles vivent dans `data/` et `sim/`, l'interface ne fait que les afficher.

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
3. `season/` : cash prizes, cap régional après chaque Worlds.
4. Marché : agents libres, pré-contrats, buyout, recrutement IA.
5. `ui/` : vues de transfert, récaps de carrière et animation de légende.
