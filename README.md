# RL Manager

Jeu de gestion d'équipe Rocket League dans le navigateur : on prend en main une équipe de la scène RLCS
et on enchaîne les saisons (pas de limite), entre mercato, académie, compétitions et finances du club.

JavaScript vanilla (modules ES, sans framework ni build), sauvegarde en ligne avec Supabase.
Interface en anglais par défaut, français au choix.

## Fonctionnalités

- **Scène réelle** : 112 équipes et leurs joueurs, coachs, âges, nationalités et gains de carrière (Liquipedia, novembre 2026),
  7 régions (EU, NA, SAM, MENA, OCE, APAC, SSA), palmarès réel des Worlds, Majors et Régionales.
- **Saisons RLCS** : Opens, Majors, Worlds, qualifications et classements régionaux, matchs suivis en direct.
- **Joueurs** : stats, postes (1er, 2e, 3e homme), potentiel, progression et réactivité qui baissent avec l'âge, retraites,
  personnalité et moral, blessures, maladies, adaptation à une nouvelle région, trophées individuels.
- **Régens** : nouveaux joueurs repérés à 11 ans en ranked, cracks, pseudos générés (voir [pseudo-generator](../pseudo-generator)).
- **Mercato** : transferts, buyouts, pré-contrats, prêts, listes des transferts et des prêts, surenchères, négociation de contrat.
- **Académie** : jeunes, circuit académique, promotions, académies des clubs IA.
- **Club** : budget, salaires, sponsors, cash prizes, événements financiers, ambitions et objectifs selon le niveau, coachs.
- **Monde vivant** : les clubs IA recrutent, des orgs arrivent, d'autres se retirent pour un an.

Les règles détaillées sont dans [docs/design.md](docs/design.md), l'historique des changements dans [JOURNAL.md](JOURNAL.md).

## Lancer le jeu

Le jeu charge `data/*.json` avec `fetch` : il faut l'ouvrir via un petit serveur web local, pas en double-cliquant sur `index.html`.

```powershell
# Au choix, depuis le dossier rl-manager :
npx serve .                 # puis ouvrir l'adresse affichée
python -m http.server 8000  # puis ouvrir http://localhost:8000
```

Ou l'extension **Live Server** de VS Code (clic droit sur `index.html` → « Open with Live Server »).

La connexion et la sauvegarde passent par Supabase (`config.js`).

## Tests

Chaque fichier de test se lance seul avec Node :

```powershell
& "C:\Program Files\nodejs\node.exe" sim/test.js
& "C:\Program Files\nodejs\node.exe" sim/testPseudos.js
& "C:\Program Files\nodejs\node.exe" match/test.js
& "C:\Program Files\nodejs\node.exe" tournament/test.js
```

Les autres tests sont dans `sim/test*.js`.

## Structure

```
index.html, app.js   page et point d'entrée (affichage, actions de l'utilisateur)
core/                état global, connexion Supabase, sauvegarde, traductions (i18n, locales/fr.js), aléatoire
data/                données de base (teams.json, stats.json, careers.json), règles et barèmes, palmarès réel, chargement
sim/                 logique de jeu : joueurs, régens, mercato, académie, clubs, coachs, événements, progression
season/              déroulé d'une saison, qualifications, calendrier
tournament/          formats de compétition (Open, Major, Worlds, LCQ, playoffs), groupes, système suisse
match/               moteur de match
ui/                  vues et fenêtres (une vue par fichier)
lib/pseudoGenerator/ générateur de pseudos (copie du projet pseudo-generator)
lib/logoGenerator/   générateur de logos (copie du projet logo-generator)
*.css                styles (tokens.css = couleurs et polices)
flags/, assets/       drapeaux, logo du jeu
logos/               logos des équipes (non fournis, ignorés par git : voir « Logos des équipes »)
docs/design.md       règles du jeu
tools/               scripts PowerShell (téléchargement des logos et photos)
```

`backup/`, `2_travail/` et `logos/` restent en local (ignorés par git).

## Logos des équipes

Les logos des vraies organisations ne sont pas fournis avec le jeu : ce sont des marques déposées
dont nous n'avons pas les droits. Sans logo, chaque équipe reçoit un logo généré (écusson, mascotte,
monogramme ou emblème, dans sa couleur), toujours le même pour une même équipe : voir `lib/logoGenerator/`,
copie du projet logo-generator. Les nouvelles structures créées en cours de partie en reçoivent un aussi.

Pour afficher les logos chez toi :

1. Crée le dossier `logos/` à la racine du jeu (à côté de `index.html`).
2. Dépose un fichier PNG par équipe, nommé avec l'identifiant de l'équipe : `logos/<id>.png`
   (par exemple `logos/g2.png`, `logos/team-bds.png`). La liste des identifiants attendus est dans
   `ui/logoManifest.js`.
3. Recharge la page.

Un logo absent ou illisible n'empêche rien : l'équipe garde son logo généré. Le dossier `logos/`
est ignoré par git, donc tes fichiers restent sur ton ordinateur.
