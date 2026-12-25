# Format des matchs exportés (version 1)

`tools/exportMatch.js` écrit une manche par fichier JSON, lue par le projet RL Manager 3D. Ce document est la seule description du format. Tout changement qui casse la lecture augmente `version` et se prépare dans les deux projets.

| Champ | Contenu |
|---|---|
| `version` | 1 |
| `seed` | graine de la manche : la même graine redonne la même manche |
| `level` | `pro` ou `academie` |
| `duration` | durée en secondes : 300, plus la prolongation |
| `overtime` | vrai s'il y a eu prolongation |
| `scoreA`, `scoreB` | score final. L'équipe A est `teams[0]` |
| `teams[]` | `id`, `name`, `color`, `rating`, et `players[]` avec `id`, `name`, `stats` |
| `events[]` | `t` (secondes), `type`, `side` (0 = A, 1 = B), et selon le type `playerId`, `assistId`, `victimId`, `scoreA`, `scoreB`, `play` |
| `ballKeys[]` | trajectoire du ballon : `t`, `x`, `y` |
| `lines` | par joueur : `goals`, `assists`, `saves`, `shots`, `demos`, `score` |
| `mvpId` | joueur le mieux noté de l'équipe gagnante |

- **Types d'événement** : `goal`, `save`, `shot`, `demo`, `overtime`, `end`. Pour un arrêt, `side` est l'équipe qui défend, `playerId` celui qui arrête et `victimId` le tireur.
- **Repère du ballon** : `x` de −1,05 à 1,05 dans la longueur, `y` de −0,9 à 0,9 dans la largeur. L'équipe A attaque vers `x` positif ; au-delà de 1, le ballon est dans la cage.
- **`play`** : type d'action d'un but, une des 18 valeurs de `GOAL_PLAYS` dans `tools/exportMatch.js`.
