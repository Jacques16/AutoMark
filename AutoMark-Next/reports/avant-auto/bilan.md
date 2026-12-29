# AutoMark 0.1.0 et AutoMark Next

Mesures locales sous Chromium 148.0.7778.96 avec Node.js v22.21.0. Les écarts sont calculés par rapport à la version stable. Une durée plus basse est préférable. Les deux moteurs exécutent les mêmes actions et les mêmes contrôles de résultat.

[Benchmark Next, Vue et React](bench-vs-vue-react.md) · [Première réécriture avant les révisions de structure et Trusted Types](initial/bilan.md)

## Code livré

| Indicateur | Stable | Next | Écart |
|---|---:|---:|---:|
| Lignes physiques | 3 380 | 889 | -73,7 % |
| Lignes avec jetons de code | 3 135 | 878 | -72 % |
| Fonctions | 267 | 90 | -66,3 % |
| Complexité cyclomatique estimée, cumulée | 1 181 | 357 | -69,8 % |
| Appels directs à eval ou Function | 1 | 0 | -100 % |
| Script brut (octets) | 103 073 | 27 641 | -73,2 % |
| Minifié (octets) | 49 151 | 14 258 | -71 % |
| Minifié puis gzip (octets) | 18 680 | 6 270 | -66,4 % |
| Minifié puis Brotli (octets) | 16 903 | 5 578 | -67 % |

Sources du cœur uniquement, hors prototypes, tests et exemples. Les lignes avec jetons excluent les commentaires seuls et les lignes vides. Le calcul Acorn additionne les fonctions, les modules et les décisions (branches, boucles, cas, opérations logiques et catch). Il dépend aussi de la taille du projet. Les scripts navigateur sont minifiés avec les mêmes paramètres esbuild puis compressés avec Node. Le comparatif avec Vue et React mesure directement le fichier distribué, dont la minification pendant le regroupement produit une taille légèrement différente. Les deux cœurs ont zéro dépendance npm obligatoire au rendu de base.

## Temps en millisecondes

Chaque cellule donne la **médiane / p95 / écart interquartile** sur 30 mesures après trois échauffements, en alternant le premier moteur. Le p95 est la 29ᵉ valeur triée. Le chronomètre mesure le travail JavaScript et DOM, sans attendre la peinture. La machine exécutait aussi des tests navigateur. Les temps absolus et les faibles écarts doivent être confirmés au repos.

| Opération | Stable | Next | Écart médian |
|---|---:|---:|---:|
| Montage · 10 | 23,25 / 55,9 / 25,6 | 1,65 / 11,8 / 3 | -92,9 % |
| Montage · 50 | 52,5 / 110,5 / 43,6 | 5,45 / 31,3 / 10,4 | -89,6 % |
| Montage · 100 | 52,2 / 273,1 / 78,4 | 6,6 / 27,5 / 8,9 | -87,4 % |
| Montage · 200 | 115,1 / 330,4 / 74,9 | 23 / 55,9 / 21,3 | -80 % |
| Montage · 500 | 341,75 / 777,9 / 302,8 | 52,8 / 215,3 / 55,8 | -84,6 % |
| Montage · 1000 | 870,95 / 1 972,6 / 846,5 | 93,1 / 593,7 / 195 | -89,3 % |
| Montage · 5000 | 2 193,95 / 3 612,5 / 677,3 | 323,95 / 873 / 160,4 | -85,2 % |
| Compteur · 10 | 0,0875 / 1,02 / 0,23 | 0,1075 / 0,66 / 0,13 | 22,9 % |
| Compteur · 50 | 0,0525 / 0,645 / 0,185 | 0,085 / 0,73 / 0,25 | 61,9 % |
| Compteur · 100 | 0,0525 / 0,275 / 0,04 | 0,0525 / 0,325 / 0,035 | 0 % |
| Compteur · 200 | 0,065 / 0,295 / 0,05 | 0,09 / 0,675 / 0,15 | 38,5 % |
| Compteur · 500 | 0,0725 / 0,525 / 0,095 | 0,0775 / 1,105 / 0,155 | 6,9 % |
| Compteur · 1000 | 0,0675 / 0,9 / 0,04 | 0,08 / 0,835 / 0,145 | 18,5 % |
| Compteur · 5000 | 0,0625 / 0,425 / 0,04 | 0,07 / 0,145 / 0,025 | 12 % |
| Tous les textes · 10 | 0,1 / 2,9 / 0,1 | 0,1 / 2,7 / 0,1 | 0 % |
| Tous les textes · 50 | 0,3 / 4,2 / 0,2 | 0,3 / 5,8 / 0,1 | 0 % |
| Tous les textes · 100 | 0,6 / 7,7 / 0,5 | 0,55 / 6,6 / 0,4 | -8,3 % |
| Tous les textes · 200 | 1,9 / 12,7 / 1,8 | 1,4 / 20,7 / 2,3 | -26,3 % |
| Tous les textes · 500 | 4,6 / 20,9 / 5,2 | 3,4 / 24,7 / 7,5 | -26,1 % |
| Tous les textes · 1000 | 10,75 / 71,5 / 16,6 | 6,4 / 65,4 / 20,2 | -40,5 % |
| Tous les textes · 5000 | 47,75 / 172,9 / 38,6 | 24 / 56 / 4,9 | -49,7 % |
| Destruction · 10 | 0,5 / 8,4 / 0,1 | 0,2 / 8,1 / 0,2 | -60 % |
| Destruction · 50 | 1,1 / 15,1 / 5,4 | 0,4 / 6,3 / 0,1 | -63,6 % |
| Destruction · 100 | 1,9 / 13,9 / 5 | 0,6 / 7,9 / 0,7 | -68,4 % |
| Destruction · 200 | 3,85 / 16,3 / 3,4 | 1,3 / 9,4 / 1,1 | -66,2 % |
| Destruction · 500 | 9,1 / 36,4 / 7,5 | 2,75 / 16,7 / 6,1 | -69,8 % |
| Destruction · 1000 | 16,5 / 134,2 / 8,4 | 7 / 36,3 / 8,7 | -57,6 % |
| Destruction · 5000 | 90,05 / 356,5 / 82 | 27,35 / 41 / 6,8 | -69,6 % |
| Réexécution du script | 9,2 / 32,7 / 14,2 | 2,9 / 16 / 6 | -68,5 % |
| Ajout de 10 lignes | 37,7 / 151,6 / 49,3 | 7,7 / 21,7 / 6,6 | -79,6 % |
| Retrait de 10 lignes | 23,1 / 112,6 / 32,7 | 2,65 / 11,9 / 5 | -88,5 % |
| Inversion | 29,55 / 86,3 / 22,4 | 7,2 / 18,7 / 5,6 | -75,6 % |
| Permutation adjacente | 22,65 / 66,4 / 21,6 | 3,1 / 14 / 5,9 | -86,3 % |
| 100 mutations groupées | 1,6 / 10,1 / 3,1 | 0,7 / 10,6 / 0,8 | -56,3 % |
| Transition Page.js | 9,5 / 30,75 / 9,6 | 5,025 / 14,9 / 5,15 | -47,1 % |

Le scénario principal reprend le tableau de bord avec dataActions. La création des objets est hors chronomètre. Le compteur est une moyenne de 20 clics par échantillon. Le test de listes réutilise le scénario de profilage du dépôt avec 100 lignes et valide l’identité des nœuds. La réexécution du script utilise une source déjà en mémoire, sans réseau ni démarrage à froid. Les routes alternent entre deux vues simples, deux transitions par échantillon.

### Régressions dépassant 10 %

Compteur · 10 (22,9 %) · Compteur · 50 (61,9 %) · Compteur · 200 (38,5 %) · Compteur · 1000 (18,5 %) · Compteur · 5000 (12 %)

Pour le compteur, la copie gelée, la validation des changements et la file d’effets ont un coût fixe. L’écart se mesure ici en fractions de milliseconde et ne démontre pas une cause unique. Sur la mise à jour globale, Next partage un abonnement par propriété simple et modifie les nœuds texte existants. Le profil initial avant cette optimisation est conservé séparément.

## Mémoire

| Mesure en octets après GC | Stable | Next |
|---|---:|---:|
| Vue de 500 lignes, supplément de tas | 555 168 | 249 884 |
| Après destruction, écart au départ | 7 760 | 4 |
| 100 cycles de 100 lignes, écart au départ | 112 532 | 61 488 |

Le premier relevé suit les mesures de vitesse. Le test prolongé utilise une page distincte par moteur, cinq cycles de chauffe et un ramasse-miettes forcé tous les dix cycles. Les différences incluent les caches du navigateur et du compilateur. Une valeur négative reflète du bruit de mesure. Ces relevés ne prouvent pas l’absence de fuite. Voir [les compteurs DOM et écouteurs](retention.json).

## Contrôles défensifs

| Résultat attendu | Stable | Next |
|---|---|---|
| Texte balisé affiché littéralement | Oui | Oui |
| URL de données écartée du lien | Non | Oui |
| Balise iframe écartée et gras conservé | Non | Oui |
| Expression arithmétique sous CSP sans unsafe-eval | Non | Oui |
| Clic fonctionnel (contrôle témoin) | Oui | Oui |

La CSP est fournie par en-tête HTTP et le code de test est chargé depuis la même origine. Ces résultats portent sur les cas décrits. Ils ne constituent pas une certification. La couverture V8 des fonctions dans le seul scénario de contrôle DOM est de 53,4 % et 60 % respectivement. Cette métrique ne couvre pas toute la suite.

## Tests et traçabilité

### Contre-mesure du compteur

Une vue reste montée par taille et par moteur. Les pages sont distinctes. Chaque échantillon mesure la moyenne de 200 clics et contrôle le total. Cette série reprend trois volumes de la première étude. Les actions de données ne passent pas par describe. Le test de framesVersion est détaillé dans le comparatif séparé. [Données brutes](counter.json).

| Opération | Stable | Next | Écart médian |
|---|---:|---:|---:|
| Compteur de longue durée · 100 | 0,1852 / 0,3545 / 0,1425 | 0,1425 / 0,3185 / 0,0755 | -23,1 % |
| Compteur de longue durée · 1000 | 0,1285 / 0,3795 / 0,1155 | 0,2165 / 0,474 / 0,1565 | 68,5 % |
| Compteur de longue durée · 5000 | 0,112 / 0,4075 / 0,1695 | 0,1033 / 0,343 / 0,111 | -7,8 % |

### Couverture et suites fonctionnelles

Le [contrôle Trusted Types](boundaries.log) vérifie le HTML approuvé, le filtrage, le rejet des chaînes et le nettoyage du montage.

Les [trois distributions](distributions.log) ont réussi le contrôle de montage, mise à jour et destruction sous CSP.

- stable — 198 fonctions exécutées sur 247 (80,2 %) sur la suite complète des exemples Chromium.
- next — 81 fonctions exécutées sur 92 (88 %) sur la suite complète des exemples Chromium.

La couverture complète regroupe les plages de fonctions signalées par V8 pour le script du moteur, en fusionnant les navigations. Les fonctions anonymes et les enveloppes du bundle comptent. La couverture des branches n’est pas mesurée.

- [stable-chromium](stable-chromium.log) — 23/23
- [candidate-chromium](candidate-chromium.log) — 23/23
- [stable-firefox](stable-firefox.log) — 23/23
- [candidate-firefox](candidate-firefox.log) — 23/23
- [stable-webkit](stable-webkit.log) — 23/23
- [candidate-webkit](candidate-webkit.log) — 23/23
- [unit](unit.log) — 12/12
- [router](router.log) — 28/28
- [experimental](experimental.log) — 23/23

Les distributions comparées sont identifiées par leur empreinte SHA-256.

- ../AutoMark/res/AutoMark.js — d2179c8c32d87e800f830c6c78d6c054109e605c1dd90c00168ab939adea309e
- dist/AutoMark.js — be8067f545c5fc777c881a2d083b4ec6c72aee671dc7d1b661d26aa85b682778

[Mesures principales](samples.json) · [Opérations complémentaires](operations.json) · [Audit](audit.json) · [État avant optimisation](pre-optimization.json)
