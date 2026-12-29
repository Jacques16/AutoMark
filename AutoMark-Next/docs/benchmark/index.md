# Benchmark

## Révision avec liaisons JavaScript

Le scénario monte un catalogue local puis mesure un clic qui change le compteur et un clic qui actualise le texte de toutes les lignes. Les deux révisions d’AutoMark utilisent les mêmes `dataActions`. Le premier passage utilise les interpolations. Le second utilise `--js-bindings` pour remplacer les interpolations par des fonctions dans les deux révisions. Vue et React sont mesurés dans le premier passage.

Les chiffres indiquent des millisecondes. Chaque volume et chaque moteur disposent de trois montages et de trente clics enregistrés par opération, après cinq clics de chauffe par série. Le chronomètre des clics s’arrête à la mutation DOM observée, avant la peinture. Le lanceur vérifie ensuite le compteur et toutes les lignes.

### Résultats locaux

Mesures du 17 décembre 2026 sous Chromium 148.0.7778.96.

| Lignes | Liaisons | Moteur | Montage p50 | Compteur p50 / p95 | Catalogue p50 / p95 |
|---:|---|---|---:|---:|---:|
| 500 | Interpolations | AutoMark avant | 66,30 | 0,30 / 1,50 | 3,30 / 12,10 |
| 500 | Interpolations | AutoMark après | 104,50 | 0,35 / 1,00 | 3,00 / 17,80 |
| 500 | Template Vue | Vue | 183,40 | 12,85 / 38,90 | 9,10 / 35,00 |
| 500 | Composants React | React | 84,20 | 0,95 / 12,80 | 7,35 / 30,70 |
| 5 000 | Interpolations | AutoMark avant | 346,30 | 0,30 / 2,80 | 28,60 / 113,30 |
| 5 000 | Interpolations | AutoMark après | 340,20 | 0,30 / 1,30 | 29,60 / 71,00 |
| 5 000 | Template Vue | Vue | 250,80 | 33,45 / 133,20 | 90,50 / 281,10 |
| 5 000 | Composants React | React | 330,00 | 0,85 / 19,10 | 51,80 / 139,10 |
| 500 | Fonctions JS | AutoMark avant | 84,60 | 0,40 / 6,90 | 8,35 / 29,00 |
| 500 | Fonctions JS | AutoMark après | 49,00 | 0,35 / 8,00 | 7,65 / 30,10 |
| 5 000 | Fonctions JS | AutoMark avant | 431,40 | 0,30 / 0,50 | 66,85 / 257,50 |
| 5 000 | Fonctions JS | AutoMark après | 401,30 | 0,40 / 1,60 | 76,40 / 124,50 |

À 5 000 lignes, le p95 de mise à jour du catalogue passe de 113,30 à 71,00 ms avec les interpolations, et de 257,50 à 124,50 ms avec les fonctions JavaScript. La médiane augmente dans les deux cas, de 28,60 à 29,60 ms et de 66,85 à 76,40 ms. À 500 lignes, le montage médian augmente avec les interpolations et baisse avec les fonctions. Ces séries locales donnent un ordre de grandeur. Le nombre de montages est faible et les clics d’une même page partagent le même état du navigateur.

La liaison d’interpolation simple du scénario partage un abonnement entre les lignes. Chaque fonction JavaScript suit ses propres lectures. Le format de liaison influence donc le coût de rafraîchissement quand toutes les lignes dépendent de la même donnée.

### Rejouer la comparaison

Depuis la racine du projet, récupérez le bundle navigateur de la révision de référence avant de reconstruire le moteur. Le bundle de référence utilisé ici a le SHA-256 `d3b3fdfa7997d2a4ff84378eaf148ccb828544782ac2783d58d3f03b60b5cd25`.

```sh
source env.sh
npm run build
npm run benchmark -- --before /chemin/vers/AutoMark-avant.js --before-data-actions --rows 500,5000 --rounds 3 --samples 10
cp benchmark/.generated/results.json benchmark/.generated/results-strings.json
npm run benchmark -- --before-data-actions --js-bindings --rows 500,5000 --rounds 3 --samples 10
cp benchmark/.generated/results.json benchmark/.generated/results-js.json
```

## Comparatif historique avec Vue et React

Ce comparatif local confronte AutoMark Next, Vue et React sur un même catalogue de 500 puis de 5 000 produits. Il mesure le montage de la vue, un clic qui met à jour le compteur et un clic qui modifie le texte de chaque ligne. Les chiffres proviennent du rapport `reports/bench-vs-vue-react.md` et décrivent la révision testée.

### Scripts exécutés

| Distribution | Version | Octets livrés | Octets gzip |
|---|---|---:|---:|
| AutoMark Next | Next | 15 456 | 6 722 |
| Vue | 3.5.47 | 174 794 | 63 795 |
| React + React DOM | 19.3.1 | 222 705 | 69 070 |

Les fichiers comparés sont le cœur minifié de Next, Vue global de production avec compilateur et React avec React DOM client en production. Le code applicatif commun est exclu. Le routeur expérimental et Page.js sont absents. Ces distributions ne couvrent pas les mêmes fonctionnalités. Les tailles ne préjugent pas de celles d’une application optimisée par son propre outil de compilation.

### Temps et mémoire

Les temps sont en millisecondes. Le montage indique la médiane et les extrêmes sur six ouvertures. Les clics indiquent la médiane et le 95ᵉ percentile sur 30 observations. La dernière colonne donne la médiane du tas JavaScript total de la page en Mio après collecte.

#### 500 produits

| Moteur | Montage [min – max] | Compteur p50 / p95 | Catalogue p50 / p95 | Tas JS (Mio) |
|---|---:|---:|---:|---:|
| AutoMark Next | 120,55 [69,5 – 369,4] | 0,4 / 7,5 | 4,35 / 19,1 | 1,55 |
| Vue | 208,55 [80,5 – 600,9] | 8,35 / 41,4 | 8,3 / 46,8 | 1,95 |
| React + React DOM | 140,3 [53,1 – 294,4] | 1 / 12,3 | 8,85 / 35,2 | 2,2 |

À ce volume, AutoMark Next affiche les médianes les plus basses sur les quatre mesures.

#### 5 000 produits

| Moteur | Montage [min – max] | Compteur p50 / p95 | Catalogue p50 / p95 | Tas JS (Mio) |
|---|---:|---:|---:|---:|
| AutoMark Next | 840,95 [361,3 – 1 211,6] | 0,4 / 13,6 | 27,7 / 98,1 | 4,13 |
| Vue | 658,45 [241,6 – 1 163,9] | 53,95 / 280,3 | 103,75 / 391,7 | 3,07 |
| React + React DOM | 496,9 [152,3 – 760] | 1 / 18,6 | 68,7 / 275,7 | 4,47 |

À ce volume, React monte le catalogue le plus rapidement en médiane. AutoMark Next actualise le compteur et les lignes le plus rapidement en médiane, et Vue présente le tas JavaScript le plus faible.

### Protocole et portée

Chromium 148.0.7778.96 piloté par Playwright. Six séries par volume, une nouvelle page par moteur et par série, avec rotation du premier moteur. Les scripts sont locaux et déjà chargés au début de la mesure de montage. Vue compile le template dans le navigateur. React utilise un composant de catalogue mémorisé. Next utilise dataActions sans framesVersion. Les clics sont synthétiques et le chronomètre s’arrête à la mutation DOM attendue, avant la peinture. Toutes les lignes et le compteur sont vérifiés hors chronomètre.

Après 80 ms de stabilisation, chaque page reçoit deux clics de chauffe puis cinq clics enregistrés par opération. L’ordre des deux opérations alterne. Le tas est relevé après les interactions et un ramasse-miettes forcé via CDP. Il inclut le code et les objets JavaScript de la page, et exclut une partie de la mémoire native du navigateur. Il ne mesure ni la seule surcharge du moteur ni les fuites.

La machine exécutait également des tests de compatibilité. Les six montages et les trente clics par configuration donnent des indications locales. Les observations provenant d’une même page sont corrélées. Une médiane favorable ne garantit pas les mêmes résultats sur une autre machine, un mobile ou un autre type de vue.

### Reproduire la mesure

Depuis la racine d’AutoMark Next, installez les dépendances et lancez le scénario avec Chromium. Sur Linux, `source env.sh` permet de sélectionner le navigateur déjà présent dans le cache Playwright.

```sh
npm ci
npm run bench:frameworks
```

Le script utilise également le projet AutoMark voisin comme référence de préparation. Il réécrit le rapport `reports/bench-vs-vue-react.md` et les mesures brutes dans `reports/frameworks.json`. Le scénario se trouve dans `benchmark/dashboard.js` et le lanceur dans `tests/frameworks.mjs`.
