# AutoMark, Vue et React sur un catalogue de 500 produits

Sur un catalogue de 500 produits, le montage par lot a ramené le temps médian d’AutoMark de **933 à 393 ms (−58 %)**. Dans la même série, Vue monte la page en **154 ms** et React en **101 ms**. Une fois le catalogue monté, AutoMark met **4,50 ms** à actualiser ses 500 lignes, contre **8,65 ms** pour Vue et **7,30 ms** pour React. L’écart principal se situe donc au montage initial sur ce scénario.

![Temps de montage médian des quatre versions pour 500 produits](.generated/montage-500-produits.svg)

## Protocole de mesure

Le même tableau de bord local a été exécuté dans Chromium 158.0.8127.88 avec Playwright. Il affiche un compteur et un catalogue de 50 à 500 produits selon la série. Vue 3.5.47 utilise sa version globale de production et compile son template dans le navigateur. React 19.3.1 utilise un bundle de production et un composant de catalogue mémorisé. Les comparaisons récentes utilisent les mêmes `dataActions` dans les deux versions d’AutoMark. La première série compare un moteur de référence utilisant des gestionnaires classiques à une version qui introduit notamment les mises à jour ciblées.

Le montage est chronométré du lancement du rendu à l’observation des lignes attendues et du compteur initial dans le DOM. Les interactions sont déclenchées par `button.click()` et chronométrées jusqu’au changement du compteur ou de la dernière ligne, observé via `MutationObserver`. Le script contrôle ensuite le contenu de chaque ligne hors chronomètre. Il écarte cinq clics de chauffe par type d’interaction et par ouverture. Les temps reflètent le DOM observé, avant la mesure éventuelle du rendu à l’écran. Les scripts locaux sont déjà chargés au départ du chronomètre de montage.

Les trois implémentations produisent un tableau de bord équivalent à partir de représentations différentes. AutoMark interprète les objets JavaScript de `frames` au montage. Le moteur reconnaît les balises et les propriétés, résout les chemins, crée les nœuds et enregistre leurs références. Vue part d’un template compilé dans le navigateur pour ce benchmark, tandis que React part des appels à `createElement()` du tableau de bord. Les temps comparent le coût pour obtenir le DOM attendu dans ces conditions. Le chronomètre agrège les étapes propres à chaque implémentation.

## Effet des optimisations à 500 lignes

| Série | AutoMark avant | AutoMark après | Écart | Vue | React |
|---|---:|---:|---:|---:|---:|
| Références DOM et mises à jour ciblées | 2 179,30 | 795,80 | -63 % | 227,20 | 79,50 |
| Réutilisation des chemins | 1 044,60 | 963,60 | -8 % | 100,20 | 81,50 |
| Montage par lot des listes | 933,10 | 393,40 | -58 % | 154,00 | 100,60 |
| Mutualisation des lectures, essai écarté | 292,10 | 475,80 | +63 % | 146,20 | 165,80 |

Les comparaisons se lisent par ligne, en millisecondes. Chaque ligne provient d’une exécution distincte. Les gains ne s’additionnent pas et les temps entre séries varient. Le moteur conservé, mesuré à 393 ms dans la série du montage par lot, a été remesuré à 292 ms comme référence de la dernière série. Les 476 ms de cette dernière correspondent à une variante écartée.

Le profil CPU avait identifié la reconstruction des références DOM dans `callUaData` et le traitement des liaisons dans `applyDataBindings`. Le premier changement a réduit les recherches d’identifiants et réutilisé les nœuds texte lors des mises à jour. Le montage a ensuite réutilisé les chemins déjà préparés. Enfin, pour les listes homogènes de `<li>` dont le contenu est du texte simple, AutoMark clone un modèle et rattache les lignes en un lot. Les 500 lignes sont présentes dès le montage.

## Comparaison des trois opérations

Dans la série du montage par lot, chaque configuration compte cinq ouvertures et vingt clics chronométrés par opération. Les temps ci-dessous sont en millisecondes.

| Moteur | Montage médian | Compteur médian | Compteur p95 | Catalogue médian | Catalogue p95 |
|---|---:|---:|---:|---:|---:|
| AutoMark avant | 933,10 | 0,50 | 2,30 | 5,40 | 15,50 |
| AutoMark après | 393,40 | 0,40 | 1,40 | 4,50 | 15,10 |
| Vue | 154,00 | 6,15 | 18,90 | 8,65 | 15,80 |
| React | 100,60 | 1,45 | 6,50 | 7,30 | 24,20 |

Sur cette série, le montage d’AutoMark prend **2,55 fois** le temps de Vue et **3,91 fois** celui de React. Pour l’actualisation du catalogue, AutoMark a la médiane la plus basse. Au 95e percentile, l’écart avec Vue se resserre à **15,10 contre 15,80 ms**. Avec vingt clics par scénario, le p95 reste sensible aux observations les plus lentes.

## Ce que les mesures permettent de conclure

Le montage par lot a produit le gain le plus net parmi les changements récents et mesurés sur le même catalogue de 500 lignes. Les résultats sont moins uniformes aux petites tailles. Dans la série ciblant les références DOM, le montage à 100 lignes est passé de 473 à 608 ms et la mise à jour générale à 200 lignes de 4,85 à 5,70 ms. La dernière tentative, qui mutualisait la lecture des champs entre les lignes, a perdu quatre comparaisons sur cinq et a été retirée.

Le protocole couvre un seul tableau de bord, un seul navigateur et deux à sept ouvertures par configuration selon la série. Les clics d’une même ouverture partagent la même page. Les écarts observés décrivent ces implémentations et ce scénario. L’étude ne couvre ni le téléchargement des scripts, ni le temps de peinture, ni la consommation mémoire, ni d’autres applications.

La mise à jour du catalogue change le texte des 500 lignes sans changer leur ordre. Les opérations qui déplacent les nœuds, comme `reverse()`, font l’objet d’un [benchmark distinct](list-reconciliation.mjs). Les temps de cette étude décrivent donc le montage et ces mises à jour précises. Les opérations structurelles et les relevés de mémoire sont documentés dans le [profil de performance d’AutoMark](profil-automark.md).

## Annexe des séries

Les valeurs sont en millisecondes. Chaque triplet indique le **montage, le compteur et le catalogue**, dans cet ordre. Les premières archives utilisent un calcul différent pour la médiane des séries de taille paire. Les valeurs de cette annexe reprennent celles enregistrées par chaque exécution. Un dépassement du délai de montage laisse les interactions sans mesure.

### Premières optimisations

2 ouvertures prévues par configuration et 8 clics chronométrés par opération et par ouverture. [Données brutes](.generated/archive/results-round1.json).

| Lignes | Version | Montage | Compteur | Catalogue |
|---:|---|---:|---:|---:|
| 50 | AutoMark avant | 587,10 | 676,90 | 446,30 |
| 50 | AutoMark après | 198,70 | 0,30 | 0,90 |
| 50 | Vue | 85,60 | 1,60 | 2,00 |
| 50 | React | 46,70 | 0,80 | 4,10 |
| 100 | AutoMark avant | 3 502,20 | 2 874,20 | 2 661,80 |
| 100 | AutoMark après | 434,70 | 0,40 | 1,70 |
| 100 | Vue | 94,20 | 1,70 | 2,40 |
| 100 | React | 58,50 | 1,00 | 2,00 |
| 200 | AutoMark avant | Délai de 30 s dépassé | — | — |
| 200 | AutoMark après | 715,30 | 0,50 | 3,20 |
| 200 | Vue | 102,10 | 2,30 | 3,80 |
| 200 | React | 58,10 | 1,10 | 2,70 |

### Références DOM et mises à jour ciblées

3 ouvertures prévues par configuration et 10 clics chronométrés par opération et par ouverture. [Données brutes](.generated/archive/results-before-mount.json).

| Lignes | Version | Montage | Compteur | Catalogue |
|---:|---|---:|---:|---:|
| 100 | AutoMark avant | 472,90 | 0,50 | 2,65 |
| 100 | AutoMark après | 607,90 | 0,50 | 2,00 |
| 100 | Vue | 170,30 | 3,15 | 5,50 |
| 100 | React | 55,30 | 1,20 | 3,35 |
| 200 | AutoMark avant | 666,50 | 0,55 | 4,85 |
| 200 | AutoMark après | 464,60 | 0,40 | 5,70 |
| 200 | Vue | 113,40 | 5,10 | 4,60 |
| 200 | React | 102,80 | 1,20 | 3,75 |
| 500 | AutoMark avant | 2 179,30 | 0,50 | 9,65 |
| 500 | AutoMark après | 795,80 | 0,40 | 5,75 |
| 500 | Vue | 227,20 | 8,25 | 9,95 |
| 500 | React | 79,50 | 1,10 | 6,90 |

### Réutilisation des chemins

7 ouvertures prévues par configuration et 2 clics chronométrés par opération et par ouverture. [Données brutes](.generated/archive/results-before-list.json).

| Lignes | Version | Montage | Compteur | Catalogue |
|---:|---|---:|---:|---:|
| 500 | AutoMark avant | 1 044,60 | 0,40 | 4,70 |
| 500 | AutoMark après | 963,60 | 0,70 | 5,25 |
| 500 | Vue | 100,20 | 7,20 | 8,95 |
| 500 | React | 81,50 | 1,20 | 7,30 |

### Montage par lot des listes

5 ouvertures prévues par configuration et 4 clics chronométrés par opération et par ouverture. [Données brutes](.generated/archive/results-before-list-plan.json).

| Lignes | Version | Montage | Compteur | Catalogue |
|---:|---|---:|---:|---:|
| 500 | AutoMark avant | 933,10 | 0,50 | 5,40 |
| 500 | AutoMark après | 393,40 | 0,40 | 4,50 |
| 500 | Vue | 154,00 | 6,15 | 8,65 |
| 500 | React | 100,60 | 1,45 | 7,30 |

### Mutualisation des lectures, essai écarté

5 ouvertures prévues par configuration et 4 clics chronométrés par opération et par ouverture. [Données brutes](.generated/results.json).

| Lignes | Version | Montage | Compteur | Catalogue |
|---:|---|---:|---:|---:|
| 500 | AutoMark avant | 292,10 | 0,70 | 4,70 |
| 500 | AutoMark après | 475,80 | 0,50 | 4,75 |
| 500 | Vue | 146,20 | 9,00 | 11,00 |
| 500 | React | 165,80 | 1,80 | 6,15 |

## Reproduire la comparaison

Le protocole et la page de test se trouvent dans `benchmark/run.mjs` et `benchmark/dashboard.js`. Pour comparer deux moteurs prenant en charge `dataActions`, passer `--before-data-actions`. Pour reproduire une série historique, utiliser les deux fichiers moteur correspondant à cette série. La commande utilise le moteur à mesurer depuis `res/AutoMark.js`.

```sh
npm ci
CHROMIUM_PATH=/usr/bin/chromium npm run benchmark -- \
  --before /chemin/vers/AutoMark.reference.js \
  --before-data-actions --rows 500 --rounds 5 --samples 4
```

