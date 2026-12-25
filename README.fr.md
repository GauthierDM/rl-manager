# RL Manager

[English](README.md) · **Français**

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
- **Académie** : jeunes, circuit académique, promotions, déménagement dans une autre région, jeunes pros d'autres clubs,
  académies des clubs IA.
- **Club** : budget, salaires, sponsors, cash prizes, événements financiers, ambitions et objectifs selon le niveau, coachs.
- **En match** : styles de jeu, consignes, temps mort, changements, statistiques d'après-match.
- **Vie de l'équipe** : entraînement, fatigue, entente, capitaine, promesses.
- **Carrière** : plusieurs sauvegardes, difficulté, défis, succès, éditeur, base inventée, changement de club.
- **Hors circuit** : 1v1, 2v2, Coupe d'été, Coupe des nations.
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

La connexion et la sauvegarde passent par Supabase (`src/infra/supabase/config.js`). Tables et règles d'accès : `docs/supabase.sql`.
Le jeu s'installe depuis le navigateur et reste jouable hors connexion (`sw.js`).

## Tests

Tous les tests d'un coup (Node 18 ou plus) :

```powershell
npm test                  # tous les fichiers tests/**/*.test.js
npm test -- market        # seulement ceux dont le chemin contient « market »
node tests/market/mercato.test.js   # un seul fichier
```

```powershell
npm run test:browser      # parcours du jeu dans Chrome ou Edge, sans fenêtre
$env:TEST_WORKERS=2; npm test   # moins de place prise sur le PC
node tests/browser/server.mjs   # essayer le jeu avec un faux compte : http://localhost:5178
```

Ces contrôles tournent aussi à chaque envoi sur GitHub (`.github/workflows/tests.yml`).

Vérification des types (JSDoc + `// @ts-check`, sans build) : `npm install` une fois, puis `npm run typecheck`.

## Architecture

Le code est rangé par domaine du jeu, en couches (architecture hexagonale légère) :

```
ui  ──▶  app  ──▶  domain  ◀──  infra        (shared : utilisable partout)
```

- `domain/` : les règles du jeu, sans DOM ni réseau. Une règle ne lit jamais la sauvegarde.
- `app/` : l'état global et les cas d'usage qui enchaînent une carrière (saison, mercato).
- `infra/` : Supabase, sauvegarde, chargement des JSON.
- `ui/` : les écrans ; une vue n'appelle jamais Supabase directement.

```
index.html             page (charge styles/ et src/main.js)
src/
  main.js              point d'entrée : onglets, actions de l'utilisateur
  shared/              aléatoire, formatage, DOM, traductions (i18n/, locales/fr.js)
  lib/pseudoGenerator/ générateur de pseudos (copie du projet pseudo-generator)
  lib/faceGenerator/ générateur de portraits (copie de src/ du projet GenerateurdeVisages)
  infra/supabase/      config.js, connexion, file de sauvegarde
  infra/persistence/   chargement des données, sauvegarde de la carrière, archivage des saisons
  app/                 state.js, career.js (carrière), liveSeason.js (saison match par match)
  domain/
    rules/             barèmes : constants, playerRules, economy
    players/           joueurs, postes, progression, personnalité, moral, blessures, retraites, régens, pseudos
    clubs/             clubs, coachs, lineup, note d'équipe, ambitions et objectifs
    economy/           sponsors et primes, événements financiers, dette
    market/            transferts, mercato de l'IA, prêts, surenchères, accords, recrutement, intersaison
    academy/           académie, circuit académique, académies de l'IA, bilans
    competition/       index.js (façade), season/ (calendrier, qualifications), tournament/ (formats), match/ (moteur)
    history/           palmarès réel (Worlds, Majors, Régionales), personnes
  ui/
    components/        drapeau, logo, lien d'équipe, onglets, carte de match, alerte d'argent
    club/ players/ market/ academy/ season/   un dossier par écran
styles/                CSS (tokens.css = couleurs et polices)
data/                  teams.json, stats.json, careers.json
assets/                brand/ (logo du jeu), flags/ (drapeaux), logos/ (logos des équipes, ignorés par git)
tests/                 même découpage que src/domain/
docs/design.md         règles du jeu
tools/                 scripts PowerShell (téléchargement des logos et photos)
```

`backup/`, `scratch/` et `assets/logos/` restent en local (ignorés par git).

## Logos des équipes

Les logos des vraies organisations ne sont pas fournis avec le jeu : ce sont des marques déposées
dont nous n'avons pas les droits. Sans logo, chaque équipe reçoit un logo généré (écusson, mascotte,
monogramme ou emblème, dans sa couleur), toujours le même pour une même équipe : voir `lib/logoGenerator/`,
copie du projet logo-generator. Les nouvelles structures créées en cours de partie en reçoivent un aussi.

Pour afficher les logos chez toi :

1. Crée le dossier `assets/logos/` (à côté de `assets/flags/`).
2. Dépose un fichier PNG par équipe, nommé avec l'identifiant de l'équipe : `assets/logos/<id>.png`
   (par exemple `assets/logos/g2.png`, `assets/logos/team-bds.png`). La liste des identifiants attendus est dans
   `src/ui/components/logoManifest.js`.
3. Recharge la page.

Un logo absent ou illisible n'empêche rien : l'équipe garde son logo généré. Le dossier `assets/logos/`
est ignoré par git, donc tes fichiers restent sur ton ordinateur.
