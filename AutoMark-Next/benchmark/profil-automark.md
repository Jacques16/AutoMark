# Profil de performance d’AutoMark

Le profil mesure les opérations séparément dans Chromium en mode headless. Il complète la [comparaison du tableau de bord avec Vue et React](analyse-performance.md) et la [série historique d’inversions](../docs/architecture/principles.md#priority-for-structural-updates).

| Mesure | Opération |
|---|---|
| Montage à plat | Monter une liste de lignes de texte à partir d’objets `frames` déjà construits |
| Montage imbriqué | Monter la même liste sous huit conteneurs supplémentaires |
| Texte ciblé | Incrémenter un compteur avec `dataActions` |
| Texte du catalogue | Actualiser le texte de toutes les lignes avec `dataActions` |
| Ajout | Ajouter jusqu’à dix lignes en fin de liste avec `push()` |
| Suppression | Retirer ces lignes avec `splice()` |
| Inversion | Inverser toutes les lignes avec `reverse()` |
| Réorganisation partielle | Échanger deux lignes adjacentes au milieu en conservant les mêmes objets |
| Mémoire | Relever le tas JavaScript et les compteurs DOM avant le montage, après le montage et après le retrait de toutes les lignes |

Le chronomètre part avant l’appel à AutoMark ou le déclenchement de `button.click()` et s’arrête à la notification de mutation DOM. À ce stade, Chromium n’a pas nécessairement peint la page. La vérification du contenu, de l’ordre, des références des nœuds et de leurs IDs se fait hors chronomètre. Les suppressions vérifient aussi que les nœuds retirés sont déconnectés et que leurs IDs ne figurent plus dans le document.

Le montage et la mémoire utilisent des pages neuves. Pour chaque groupe d’interactions, le profil garde une page ouverte par version et écarte cinq opérations de chauffe par scénario. Une comparaison alterne l’ordre de passage des versions. Les ajouts et les suppressions se succèdent dans le même scénario pour retrouver la taille initiale après chaque paire. Les deux opérations ont chacune leurs propres échantillons.

Chromium force une collecte avant chaque relevé de mémoire. Le tas et les compteurs DOM incluent l’environnement du benchmark. Le dernier relevé mesure une instance active dont la liste a été vidée. Le protocole conserve le conteneur et ne déclenche aucun démontage. Ces relevés donnent des ordres de grandeur et ne suffisent pas à diagnostiquer une fuite ou à isoler le coût des registres internes.

## Série à 500 lignes

Chromium 158.0.8127.88, 30 mesures par interaction et cinq pages neuves par scénario de montage et par version. La référence est la version juste avant la réutilisation des chemins préparés. Les latences sont en millisecondes. [Mesures brutes](.generated/profile-500-path-reuse.json).

| Opération | Médiane avant | Médiane actuelle | Écart médian | P95 avant | P95 actuel |
|---|---:|---:|---:|---:|---:|
| Montage à plat | 231,20 | 305,10 | +32,0 % | 428,40 | 404,50 |
| Montage imbriqué | 718,50 | 502,10 | −30,1 % | 911,60 | 648,10 |
| Texte ciblé | 0,40 | 0,50 | +25,0 % | 12,10 | 7,80 |
| Texte de 500 lignes | 10,80 | 11,75 | +8,8 % | 33,20 | 37,60 |
| Ajout de 10 lignes | 180,70 | 144,20 | −20,2 % | 401,90 | 332,10 |
| Suppression de 10 lignes | 148,95 | 105,65 | −29,1 % | 373,50 | 314,90 |
| Inversion complète | 138,25 | 115,20 | −16,7 % | 316,30 | 243,60 |
| Échange de deux lignes | 154,30 | 97,65 | −36,7 % | 246,60 | 298,20 |

Les quatre opérations structurelles ont une médiane plus basse. Pour l’échange adjacent, le P95 augmente de 246,60 à 298,20 ms. La série dédiée de 100 inversions par version reste la mesure la mieux étayée pour l’inversion. Elle donne une médiane de 176,25 à 131,30 ms (−25,5 %). [Série dédiée](.generated/list-path-alternated.json).

Le montage à plat présente une médiane plus élevée et un maximum plus bas. Les temps vont de 170,20 à 428,40 ms avant et de 254,00 à 404,50 ms après. Avec cinq montages par configuration, le résultat mérite une série dédiée. Pour le compteur, l’écart médian absolu est de 0,10 ms.

Pour le moteur actuel, les médianes de mémoire passent de 11 nœuds DOM et 1,13 Mio de tas avant le montage à 1 800 nœuds et 1,88 Mio après le montage, puis à 16 nœuds et 1,60 Mio après le retrait des 500 lignes. Les cinq relevés après retrait donnent 16 nœuds avec chacune des deux versions.

## Reproduire

```sh
npm ci
CHROMIUM_PATH=/usr/bin/chromium npm run benchmark:profile -- \
  --rows 500 --trials 20 --mounts 5
```

Ajouter `--before /chemin/vers/AutoMark.reference.js` pour comparer deux moteurs compatibles avec `dataActions` et la réconciliation par identité. `--mounts` fixe le nombre de pages par scénario de montage et de relevé de mémoire. `--trials` s’applique à chaque scénario d’interaction par version. `--output` permet de conserver plusieurs séries. Le JSON par défaut, `.generated/profile.json`, contient la version de Chromium, les empreintes SHA-256 des moteurs, les échantillons bruts, les médianes et les 95es percentiles. Avec cinq montages, le p95 affiché est le maximum observé.

Pour rejouer la série du tableau, utiliser `--trials 30` et le moteur de référence `path-reuse-before.js`. Dans le dépôt local, cette copie se trouve dans `.generated/archive/`. Elle diffère du moteur mesuré uniquement dans `update.superglobal`, où le calcul de `segments` appelle directement `AI.structure(spliter(path), indexOfArg)`. Les empreintes dans le JSON permettent de vérifier les deux fichiers avant de comparer les mesures.

## Isoler le montage et la rétention

`--only mount` et `--only mountNested` limitent la mesure aux ouvertures de pages neuves. On peut ajouter `--cpu-profile` à l’un de ces scénarios pour enregistrer des profils à ouvrir dans Chromium DevTools. La collecte d’un profil CPU s’effectue dans une exécution distincte des latences publiées.

```sh
CHROMIUM_PATH=/usr/bin/chromium npm run benchmark:profile -- \
  --only mount --rows 500 --mounts 20 --before /chemin/vers/path-reuse-before.js \
  --output benchmark/.generated/mount-flat-500.json

CHROMIUM_PATH=/usr/bin/chromium npm run benchmark:profile -- \
  --only retention --rows 500 --cycles 100 \
  --output benchmark/.generated/retention-500.json
```

Le test de rétention démarre avec une liste vide, puis ajoute et retire toutes les lignes à chaque cycle. Il vérifie le contenu après l’ajout et l’absence de lignes après le retrait. Il conserve uniquement des références faibles vers trois lignes retirées par cycle. Après collecte, il mesure le nombre de références faibles encore vivantes, le tas JavaScript et les compteurs DOM. Il capture aussi un instantané du tas au début et à la fin pour examiner les objets et nœuds effectivement retenus.

### Montage à plat à 500 lignes

Dans Chromium 158.0.8127.88, sur 20 ouvertures par version, la médiane passe de **287,55 à 323,30 ms (+12,4 %)** et le P95 de **444,80 à 550,80 ms**. La version actuelle est plus rapide dans 11 des 20 paires. La médiane des différences au sein des paires est de **−6,70 ms**. Les deux résumés traduisent une série dispersée et laissent l’existence d’une régression systématique ouverte. [Mesures brutes](.generated/mount-flat-500.json).

Le seul changement de code entre ces moteurs réutilise un chemin déjà calculé dans `update.superglobal`. Il ne crée aucun registre supplémentaire. Deux profils CPU par version montrent les mêmes étapes principales dans le constructeur. En dehors du constructeur, sous `superglobal`, `structure` et ses appels passent de 127 à 69 échantillons. Ce signal concerne la mise à jour qui suit le montage. Le chronomètre du montage s’arrête à la première notification DOM vérifiée. [Profils CPU](.generated/mount-cpu-500.json).

### Rétention après 100 cycles de 500 lignes

L’instantané pris avec la première liste pleine contient **500 éléments natifs `li`**. L’instantané pris après le dernier retrait en contient **zéro**. Après collecte, les **300 références faibles** échantillonnées sont toutes éteintes. Les compteurs reviennent à 19 nœuds DOM et 17 écouteurs à chaque relevé effectué liste vide.

Le tas JavaScript après collecte est de 1,34 Mio au départ, 1,90 Mio au cycle 25, 1,77 Mio au cycle 50 et 1,79 Mio au cycle 100. Le tas final reste supérieur au départ. Entre les deux instantanés liste vide, la catégorie `code` de V8 représente la plus forte augmentation en taille propre, environ 301 Kio. Ces mesures couvrent une liste de lignes de texte dans une instance active et ne testent pas la destruction complète d’une instance. [Relevés et chemins des instantanés](.generated/retention-500.json).

### Suivi sur 300 cycles

Cette série utilise le moteur antérieur à la migration du préfixe des IDs générés. Le JSON identifie le fichier mesuré par son empreinte SHA-256.

Sur une nouvelle page de test, 300 cycles ont ajouté puis retiré **150 000 lignes**. Le dernier instantané contient **zéro élément natif `li`** et les **900 références faibles** suivies ont toutes été collectées. Avec la liste vide, les compteurs restent à 19 nœuds DOM et 17 écouteurs.

| Cycle | Tas JavaScript après collecte |
|---:|---:|
| 0 | 1,34 Mio |
| 100 | 1,79 Mio |
| 200 | 1,81 Mio |
| 300 | 1,84 Mio |

Le tas progresse d’environ **45 Kio** entre les cycles 100 et 300. Sur cette plage, le plus haut relevé atteint 1,93 Mio au cycle 175. Le suivi montre une consommation proche de 1,8 Mio après la phase initiale, avec des fluctuations et une légère hausse entre les deux extrémités. Ce scénario couvre des lignes de texte dans une seule instance active. [Relevés et instantanés](.generated/retention-500x300.json).

### Vérification de la candidate 0.1.0

Avec le préfixe d’ID `automark-*`, la candidate antérieure à l’intégration de `destroy()` a effectué 100 cycles de 500 lignes. L’instantané avec la liste pleine contient 500 éléments natifs `li`. Après le dernier retrait, il en contient **zéro** et les **300 références faibles** suivies ont toutes été collectées. Les relevés restent à 19 nœuds et 17 écouteurs lorsque la liste est vide. Le tas après collecte passe de 1,34 à 1,79 Mio dans cette exécution. L’empreinte du moteur contenue dans le JSON correspond à la candidate. [Relevés et instantanés](.generated/retention-0.1.0.json).

```sh
CHROMIUM_PATH=/usr/bin/chromium npm run benchmark:profile -- \
  --only retention --rows 500 --cycles 100 --output benchmark/.generated/retention-0.1.0.json
```

### Coût moyen ajouté par les lignes

Pour mesurer l’initialisation avec la même structure de base, `--only mount-cost` alterne les pages neuves avec une liste vide et une liste pleine de la taille donnée. Les deux ont le même conteneur et la même classe. L’écart médian divisé par le nombre de lignes estime le coût moyen ajouté par ligne sur cet intervalle, registres et opérations DOM compris.

Sur dix paires dans Chromium 158.0.8127.88, la médiane est de **59,00 ms** pour la liste vide et de **281,10 ms** pour la liste de 500 lignes. La différence des médianes correspond à **0,44 ms par ligne** en moyenne sur cet intervalle. La mesure démarre à l’appel d’AutoMark après la construction des objets `frames`, et s’arrête à la notification de mutation DOM. [Mesures brutes](.generated/mount-cost-500.json).

```sh
CHROMIUM_PATH=/usr/bin/chromium npm run benchmark:profile -- \
  --only mount-cost --rows 500 --mounts 10 --output benchmark/.generated/mount-cost-500.json
```

### Passage à l’échelle du montage à plat

Séries distinctes dans Chromium 158.0.8127.88 avec le moteur actuel. Les amplitudes donnent le minimum et le maximum observés en millisecondes.

| Lignes | Pages neuves | Médiane | Min.–max. |
|---|---:|---:|---:|
| [100](.generated/mount-scale-100.json) | 5 | 253,40 | 137,70–322,00 |
| [500](.generated/mount-flat-500.json) | 20 | 323,30 | 157,50–550,90 |
| [1 000](.generated/mount-scale-1000.json) | 5 | 632,10 | 317,40–1 282,60 |
| [5 000](.generated/mount-scale-5000.json) | 5 | 1 877,60 | 1 457,30–2 118,90 |

Relancer `--only mount` en changeant `--rows` pour reproduire chaque taille. Les séries mesurent le montage initial et donnent un premier ordre de grandeur. Les temps de mise à jour par taille restent à relever.

### Démontage répété d’une vue

Dans Chromium 158.0.8127.88, le scénario monte et détruit une petite vue 100 fois. À chaque cycle, un gestionnaire de clic programme un temporisateur AutoMark avant le démontage. Le test vérifie que le conteneur garde son contenu préexistant et que la feuille de style générée disparaît. Après collecte, les **100 nœuds** et les **100 objets de données** suivis par référence faible ont tous été libérés. Les compteurs restent à 12 nœuds DOM et 15 écouteurs. Le tas JavaScript passe de 1,13 à 1,64 Mio sur cette exécution. Ces mesures portent sur un scénario donné, sans routage. [Mesures brutes](.generated/destroy-100-cycles.json).

```sh
CHROMIUM_PATH=/usr/bin/chromium npm run benchmark:profile -- \
  --only destroy --cycles 100 --output benchmark/.generated/destroy-100-cycles.json
```

### Validation navigateur

La 0.1.0 avec démontage passe **20 tests par moteur**, soit **60 exécutions** sur Chromium, Firefox 146.0.1 et WebKit 26.0. Les scénarios de démontage vérifient la préservation d’une vue voisine, l’annulation du travail différé et la poursuite d’une navigation suspendue sur un routeur partagé.

Le test direct par `blur()` couvre la validation, le chargement et la suppression du nom d’image. Un deuxième test ajoute un champ après le premier, vérifie que Tab déplace le focus et déclenche le chargement de l’image, puis vérifie le retour par Maj+Tab. [Chromium](.generated/destroy-chromium-final.log) · [Firefox](.generated/destroy-firefox.log) · [WebKit](.generated/destroy-webkit.log).
