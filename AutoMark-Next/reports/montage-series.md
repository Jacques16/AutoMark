# Montage de 5 000 lignes sur plusieurs séries

Chromium 148.0.7778.96. Les trois scripts minifiés montent la même liste avec interpolation simple. La colonne initiale précède les optimisations du montage. La colonne précédente correspond à la distribution livrée avant cette campagne. Chaque configuration démarre sur une nouvelle page. Six passages de chauffe précèdent douze passages enregistrés, avec deux occurrences de chaque permutation.

En appels séparés, chaque montage et son démontage occupent un appel distinct au navigateur. En appel groupé, les trois montages et démontages se succèdent dans la même tâche. Le montage exclut la construction de la configuration, la validation, le démontage et la peinture.

| Série | Appels | Initial (ms) | Précédent (ms) | Actuel (ms) | Actuel / précédent, écart médian par passage |
|---:|---|---:|---:|---:|---:|
| 1 | shared | 335,5 | 290 | 231 | -9,6 % |
| 1 | separate | 346,5 | 325,5 | 281,1 | -15,9 % |
| 2 | separate | 514,7 | 334,4 | 368,9 | -0,1 % |
| 2 | shared | 302,3 | 278,5 | 229,2 | 1,3 % |
| 3 | shared | 393,3 | 325,5 | 277 | -14,1 % |
| 3 | separate | 374 | 244,6 | 328,7 | 20,7 % |

Le candidat monte plus vite en médiane que la révision précédente dans 4 configurations sur 6.


## Effet de la position

| Appels | Distribution | Première (ms) | Deuxième (ms) | Troisième (ms) |
|---|---|---:|---:|---:|
| shared | initial | 365,7 | 349,8 | 365,9 |
| shared | previous | 356,3 | 326,9 | 237,8 |
| shared | current | 313,7 | 218,2 | 249,5 |
| separate | initial | 334,1 | 392,1 | 390,3 |
| separate | previous | 288 | 362,8 | 278,7 |
| separate | current | 330,1 | 338,5 | 310 |

## Diagnostic des anciennes mesures

- Appels séparés — écart médian par paire de -26,6 % quand le candidat passe en premier et 37,7 % quand il passe en second.
- Appel groupé — écart médian par paire de -22 % quand le candidat passe en premier et -31,5 % quand il passe en second.

Les anciennes campagnes différaient aussi par l’échauffement et la charge du poste. Le tableau contrôlé isole le regroupement des appels et équilibre l’ordre. Les traces complémentaires ci-dessous testent le rôle des pauses du ramasse-miettes.

Pour reproduire la matrice, exécuter `npm run build`, configurer Chromium avec `source env.sh`, puis lancer `node tests/mount-series.mjs` et `node tests/mount-series-report.mjs`. Les deux scripts de référence sont dans `benchmark/mount-baselines`.

[Passages individuels et empreintes](montage-series.json) · [Lanceur](../tests/mount-series.mjs)

## Ramasse-miettes pendant le montage

| Appels | Distribution | Montage p50 (ms) | p50 après retrait des pauses observées (ms) | Pause maximale (ms) |
|---|---|---:|---:|---:|
| shared | previous | 285,3 | 276,1 | 40,6 |
| shared | current | 149 | 149 | 76,1 |
| separate | previous | 235,5 | 214,6 | 65,7 |
| separate | current | 238,9 | 238,9 | 151,7 |

La trace supplémentaire couvre douze montages par distribution et protocole. Elle soustrait les événements MinorGC et MajorGC qui recoupent chaque montage sur le thread principal. Les longues pauses existent et affectent certains échantillons. Une fois ces pauses retirées, l’écart entre protocoles persiste. La mise en file des tâches, la compilation et le travail hors du thread mesuré ne sont pas isolés par ce contrôle.

[Traces résumées](montage-gc.json) · [Lanceur des traces](../tests/mount-gc.mjs)

## Allocations JavaScript à 5 000 lignes

Cinq montages par distribution. L’échantillonnage V8 à 1 Kio estime une médiane de 7,4 Mio pour la révision précédente et 5,7 Mio pour le candidat (-22,4 %). La mémoire native du DOM est hors mesure.

[Allocations échantillonnées](montage-series-allocations.json)
