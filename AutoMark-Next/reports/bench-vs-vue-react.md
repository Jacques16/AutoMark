# AutoMark Next, Vue et React sur le même catalogue

Le tableau de bord affiche deux boutons, un compteur et une liste de produits. Le premier clic modifie un seul texte. Le second change la version affichée sur chaque ligne. Les trois variantes sont exécutées directement aux deux volumes indiqués.

## Scripts exécutés

| Distribution | Version | Octets livrés | Octets gzip |
|---|---|---:|---:|
| AutoMark Next | Next | 15 456 | 6 722 |
| Vue | 3.5.47 | 174 794 | 63 795 |
| React + React DOM | 19.3.1 | 222 705 | 69 070 |

Les fichiers comparés sont le cœur minifié de Next, Vue global de production avec compilateur et React avec React DOM client en production. Le code applicatif commun est exclu. Le routeur expérimental et Page.js sont absents. Ces distributions ne couvrent pas les mêmes fonctionnalités. Les tailles ne préjugent pas de celles d’une application optimisée par son propre outil de compilation.

## Temps et mémoire

Les temps sont en millisecondes. Le montage indique la médiane et les extrêmes sur six ouvertures. Les clics indiquent la médiane et le 95ᵉ percentile sur 30 observations. La dernière colonne donne la médiane du tas JavaScript total de la page en Mio après collecte.

### 500 produits

| Moteur | Montage [min – max] | Compteur p50 / p95 | Catalogue p50 / p95 | Tas JS (Mio) |
|---|---:|---:|---:|---:|
| AutoMark Next | 120,55 [69,5 – 369,4] | 0,4 / 7,5 | 4,35 / 19,1 | 1,55 |
| Vue | 208,55 [80,5 – 600,9] | 8,35 / 41,4 | 8,3 / 46,8 | 1,95 |
| React + React DOM | 140,3 [53,1 – 294,4] | 1 / 12,3 | 8,85 / 35,2 | 2,2 |

Médianes les plus basses pour ce volume

- Montage — AutoMark Next
- Compteur — AutoMark Next
- Catalogue — AutoMark Next
- Tas JavaScript — AutoMark Next

### 5 000 produits

| Moteur | Montage [min – max] | Compteur p50 / p95 | Catalogue p50 / p95 | Tas JS (Mio) |
|---|---:|---:|---:|---:|
| AutoMark Next | 840,95 [361,3 – 1 211,6] | 0,4 / 13,6 | 27,7 / 98,1 | 4,13 |
| Vue | 658,45 [241,6 – 1 163,9] | 53,95 / 280,3 | 103,75 / 391,7 | 3,07 |
| React + React DOM | 496,9 [152,3 – 760] | 1 / 18,6 | 68,7 / 275,7 | 4,47 |

Médianes les plus basses pour ce volume

- Montage — React + React DOM
- Compteur — AutoMark Next
- Catalogue — AutoMark Next
- Tas JavaScript — Vue

## Protocole et portée

Chromium 148.0.7778.96 piloté par Playwright. Six séries par volume, une nouvelle page par moteur et par série, avec rotation du premier moteur. Les scripts sont locaux et déjà chargés au début de la mesure de montage. Vue compile le template dans le navigateur. React utilise un composant de catalogue mémorisé. Next utilise dataActions sans framesVersion. Les clics sont synthétiques et le chronomètre s’arrête à la mutation DOM attendue, avant la peinture. Toutes les lignes et le compteur sont vérifiés hors chronomètre.

Après 80 ms de stabilisation, chaque page reçoit deux clics de chauffe puis cinq clics enregistrés par opération. L’ordre des deux opérations alterne. Le tas est relevé après les interactions et un ramasse-miettes forcé via CDP. Il inclut le code et les objets JavaScript de la page, et exclut une partie de la mémoire native du navigateur. Il ne mesure ni la seule surcharge du moteur ni les fuites.

La machine exécutait également des tests de compatibilité. Les six montages et les trente clics par configuration donnent des indications locales. Les observations provenant d’une même page sont corrélées. Une médiane favorable ne garantit pas les mêmes résultats sur une autre machine, un mobile ou un autre type de vue.

## Quand éviter une nouvelle traversée des frames

Ce second essai ne compare que Next. Après trois clics de chauffe, 30 clics par variante modifient un compteur sur une vue déjà montée. Le chronomètre s’arrête au retour de click(). Une propriété observée dans les frames compte les traversées, montage et chauffe inclus.

| Lignes | Chemin | Lectures | Médiane / p95 (ms) |
|---:|---|---:|---:|
| 500 | Méthode ordinaire | 1 | 0,25 / 8,8 |
| 500 | Méthode et framesVersion | 1 | 0,1 / 5,6 |
| 500 | dataActions | 1 | 0,2 / 4,2 |
| 5 000 | Méthode ordinaire | 1 | 0,5 / 1,3 |
| 5 000 | Méthode et framesVersion | 1 | 0,1 / 0,4 |
| 5 000 | dataActions | 1 | 0,2 / 0,8 |

La méthode ordinaire conserve la structure et vérifie les références des éléments des tableaux externes. Une révision explicite évite aussi cette vérification. Voir [les mesures avant et après](reactivite.md). Les actions de données évitaient déjà cette traversée. Une mesure à 0,1 ms approche la résolution du chronomètre.

## Reproduction

Depuis la racine du projet, installer les dépendances verrouillées avec `npm ci`, sélectionner Chromium puis exécuter `npm run bench:frameworks`. Le script de préparation lit la référence voisine AutoMark. Les résultats précédents sont remplacés.

[Séries brutes et empreintes SHA-256](frameworks.json) · [Essai des révisions](version.json) · [Scénario partagé](../benchmark/dashboard.js) · [Lanceur](../tests/frameworks.mjs)
