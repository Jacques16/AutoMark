# Profil du montage AutoMark Next

Chromium 148.0.7778.96. Les deux distributions minifiées exécutent la même vue et le même nombre de lignes. Le chronomètre inclut la construction DOM synchrone et exclut la préparation des frames, la peinture et le démontage.

## Montage sans instrumentation

| Lignes | Liaison | Avant p50 / p95 (ms) | Après p50 / p95 (ms) | Écart médian | Tas retenu avant / après (Kio) |
|---:|---|---:|---:|---:|---:|
| 500 | Interpolation simple | 47,5 / 115,7 | 44,55 / 121 | -6,21 % | 231,34 / 196,06 |
| 500 | Expression arithmétique | 176,55 / 350 | 69,6 / 374,5 | -60,58 % | 646,14 / 598,88 |
| 5000 | Interpolation simple | 230,5 / 600,7 | 393,3 / 803,9 | 70,63 % | 2 467 / 2 008,01 |
| 5000 | Expression arithmétique | 806,8 / 1 725,3 | 790,5 / 1 886,4 | -2,02 % | 6 541,05 / 6 121 |

30 montages par distribution après quatre échauffements, en alternant leur ordre. Le tas retenu représente le supplément mesuré après collecte sur un montage par cas.

## Phases instrumentées

| Version | Lignes | Liaison | Description | Compilation | Abonnements | Création des éléments | Insertion |
|---|---:|---|---:|---:|---:|---:|---:|
| before | 500 | Interpolation simple | 13,9 | 0 | 0,1 | 2,6 | 4,3 |
| before | 500 | Expression arithmétique | 20,1 | 19,5 | 21 | 3,9 | 4,7 |
| before | 5000 | Interpolation simple | 149,8 | 0 | 0 | 24,2 | 45 |
| before | 5000 | Expression arithmétique | 106,3 | 141,7 | 159,5 | 32,5 | 55,5 |
| after | 500 | Interpolation simple | 12,3 | 0 | 0 | 3,1 | 5,6 |
| after | 500 | Expression arithmétique | 8,5 | 25,6 | 27,2 | 5 | 8 |
| after | 5000 | Interpolation simple | 60,7 | 0 | 0 | 23,9 | 39,4 |
| after | 5000 | Expression arithmétique | 67,5 | 136,4 | 133,4 | 32,2 | 40 |

Médianes de 15 montages instrumentés, en millisecondes. Le coût des abonnements inclut leur première évaluation et l’écriture texte associée. La création mesure createElement et l’insertion mesure appendChild, y compris dans un parent détaché. Une valeur de 0 correspond à un chemin absent ou à un coût sous la résolution du chronomètre. Ces lignes n’incluent pas tout le travail de montage. L’instrumentation ajoute du coût aux opérations courtes.

## Allocations JavaScript échantillonnées

| Version | Lignes | Kio alloués (médiane) |
|---|---:|---:|
| before | 500 | 1 058,93 |
| before | 5000 | 10 376,23 |
| after | 500 | 721,31 |
| after | 5000 | 7 490,91 |

Cinq montages avec interpolation simple, échantillonnage V8 à 1 Kio. Les chiffres sont des estimations du tas JavaScript, distinctes de la mémoire native des nœuds DOM.

[Échantillons de temps](montage.json) · [Échantillons d’allocations](montage-allocations.json)

## Contre-mesure à 5 000 lignes

La première série de montages isolés donne une médiane défavorable pour l’interpolation simple à ce volume. La contre-mesure alterne les deux distributions dans la même tâche Chromium, après six paires de chauffe. Sur 30 paires, la médiane passe de 402,65 à 278,1 ms (-30,93 %). Le sens de l’écart dépend du protocole. Les mesures ne suffisent donc pas à conclure à un gain général de temps sur ce cas.

[Données de la contre-mesure](montage-paires.json)

## Reproduction

Depuis AutoMark Next, conserver les sources et le script minifié de référence dans `.worklogs/mount-before`. Construire le candidat avec `npm run build`, puis exécuter `node tests/mount-profile.mjs`, `node tests/mount-allocations.mjs` et `node tests/mount-report.mjs`.

- Avant — `8f8be26a550d631b1fdd005891cf0c605d5b47ef17c399b9ee7c748266bab73c`
- Après — `3d7d5db8750e87c4026be951d7112cd034116d63240d3faefbb3f6d35409b122`
