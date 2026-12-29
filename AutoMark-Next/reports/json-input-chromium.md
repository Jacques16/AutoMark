# Coût de la saisie avec une liste JSON

Mesure locale dans Chromium headless 148.0.7778.96. Le champ met à jour `draft` et la liste affiche des libellés indépendants de cette donnée. Le chronomètre couvre l’exécution synchrone de l’événement `input` jusqu’à la mise à jour du DOM. La peinture est hors mesure.

La comparaison utilise quatre passages par bundle, chacun dans une page neuve. L’ordre alterne entre ancien puis nouveau et nouveau puis ancien. Chaque passage et chaque volume reçoivent 10 frappes de chauffe et 40 frappes mesurées. Les percentiles portent sur les 160 frappes par volume et par bundle.

| Lignes | Runtime précédent p50 / p95 | Runtime optimisé p50 / p95 |
| ---: | ---: | ---: |
| 0 | 3,00 / 6,80 ms | 5,15 / 12,80 ms |
| 250 | 25,75 / 74,50 ms | 4,30 / 13,10 ms |
| 1 000 | 70,85 / 143,70 ms | 8,00 / 21,40 ms |

À 1 000 lignes, la médiane est divisée par 8,9 et le p95 par 6,7 dans ce scénario. Le temps mesuré augmente à 0 ligne. Une modification de `draft` réutilise le plan des listes qui ne lisent pas cette clé. Une liste qui dépend de la clé modifiée est recalculée. Les séquences, les écritures imbriquées et les capacités conservent le chemin complet. Ces résultats ne mesurent pas ces scénarios.

Pour mesurer le bundle construit dans le dépôt depuis AutoMark-Next, lancez les commandes suivantes.

```sh
source env.sh
node benchmark/json-input.mjs
```

Pour comparer deux builds, passez les dossiers contenant chacun `AutoMark.js` et `automark-json.runtime.js`. Le lanceur affiche les résultats par passage et les agrégats.

```sh
node benchmark/json-input.mjs /chemin/vers/build-precedent res
```
