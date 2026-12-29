# AutoMark 0.1.0 et AutoMark Next

Mesures locales sous Chromium 148.0.7778.96 avec Node.js v22.21.0. Les écarts sont calculés par rapport à la version stable. Une durée plus basse est préférable. Les deux moteurs exécutent les mêmes actions et les mêmes contrôles de résultat.

## Code livré

| Indicateur | Stable | Next | Écart |
|---|---:|---:|---:|
| Lignes physiques | 3 380 | 849 | -74,9 % |
| Lignes avec jetons de code | 3 135 | 844 | -73,1 % |
| Fonctions | 267 | 89 | -66,7 % |
| Complexité cyclomatique estimée, cumulée | 1 181 | 347 | -70,6 % |
| Appels directs à eval ou Function | 1 | 0 | -100 % |
| Script brut (octets) | 103 073 | 26 766 | -74 % |
| Minifié (octets) | 49 151 | 13 880 | -71,8 % |
| Minifié puis gzip (octets) | 18 680 | 6 102 | -67,3 % |
| Minifié puis Brotli (octets) | 16 903 | 5 420 | -67,9 % |

Sources du cœur uniquement, hors prototypes, tests et exemples. Les lignes avec jetons excluent les commentaires seuls et les lignes vides. Le calcul Acorn additionne les fonctions, les modules et les décisions (branches, boucles, cas, opérations logiques et catch). Il dépend aussi de la taille du projet. Les scripts navigateur sont minifiés avec les mêmes paramètres esbuild puis compressés avec Node. Les deux cœurs ont zéro dépendance npm obligatoire au rendu de base.

## Temps en millisecondes

Chaque cellule donne la **médiane / p95 / écart interquartile** sur 30 mesures après trois échauffements, en alternant le premier moteur. Le p95 est la 29ᵉ valeur triée. Le chronomètre mesure le travail JavaScript et DOM, sans attendre la peinture. La machine exécutait aussi des tests navigateur. Les temps absolus et les faibles écarts doivent être confirmés au repos.

| Opération | Stable | Next | Écart médian |
|---|---:|---:|---:|
| Montage · 10 | 23,65 / 88,3 / 29 | 1,4 / 14,5 / 3,1 | -94,1 % |
| Montage · 50 | 33,8 / 138 / 25,2 | 4,15 / 19,8 / 3,5 | -87,7 % |
| Montage · 100 | 63,85 / 221,2 / 90,4 | 10,7 / 29,3 / 7,1 | -83,2 % |
| Montage · 200 | 177,7 / 462,5 / 166,3 | 24,1 / 92,4 / 21,5 | -86,4 % |
| Montage · 500 | 219 / 1 016,4 / 418,6 | 37,8 / 137,8 / 79,8 | -82,7 % |
| Montage · 1000 | 407,35 / 911,2 / 208,5 | 81,65 / 247,9 / 65,5 | -80 % |
| Montage · 5000 | 2 643,65 / 4 946,7 / 1 442,4 | 400,2 / 1 514,4 / 336,9 | -84,9 % |
| Compteur · 10 | 0,0975 / 1,325 / 0,485 | 0,1025 / 1,065 / 0,26 | 5,1 % |
| Compteur · 50 | 0,07 / 1,015 / 0,075 | 0,0675 / 0,57 / 0,05 | -3,6 % |
| Compteur · 100 | 0,07 / 0,655 / 0,04 | 0,085 / 0,49 / 0,155 | 21,4 % |
| Compteur · 200 | 0,0725 / 0,88 / 0,415 | 0,0625 / 0,885 / 0,075 | -13,8 % |
| Compteur · 500 | 0,0675 / 0,74 / 0,045 | 0,07 / 0,625 / 0,17 | 3,7 % |
| Compteur · 1000 | 0,07 / 0,3 / 0,055 | 0,0775 / 0,385 / 0,055 | 10,7 % |
| Compteur · 5000 | 0,065 / 0,39 / 0,05 | 0,075 / 0,495 / 0,06 | 15,4 % |
| Tous les textes · 10 | 0,1 / 0,3 / 0,1 | 0,1 / 1 / 0,1 | 0 % |
| Tous les textes · 50 | 0,5 / 3,3 / 0,5 | 0,3 / 2,4 / 0,2 | -40 % |
| Tous les textes · 100 | 1 / 6,5 / 0,6 | 0,6 / 2,6 / 0,2 | -40 % |
| Tous les textes · 200 | 2,05 / 24,8 / 9,8 | 0,9 / 11,6 / 1,4 | -56,1 % |
| Tous les textes · 500 | 5,45 / 32,3 / 9,6 | 2,45 / 17,4 / 6,4 | -55 % |
| Tous les textes · 1000 | 11,05 / 70,5 / 4,5 | 6 / 25 / 6,3 | -45,7 % |
| Tous les textes · 5000 | 44,65 / 204,9 / 45,2 | 28,1 / 156,6 / 21,7 | -37,1 % |
| Destruction · 10 | 0,5 / 8,5 / 1,2 | 0,2 / 13,1 / 0,2 | -60 % |
| Destruction · 50 | 1,1 / 11,1 / 1,4 | 0,4 / 8,4 / 0,3 | -63,6 % |
| Destruction · 100 | 1,6 / 8,3 / 1,4 | 0,7 / 7 / 0,3 | -56,3 % |
| Destruction · 200 | 6,3 / 28,9 / 11,1 | 1,35 / 8,1 / 2,3 | -78,6 % |
| Destruction · 500 | 8,15 / 42,6 / 11,2 | 3,1 / 29,5 / 4,5 | -62 % |
| Destruction · 1000 | 16,5 / 57,6 / 5,3 | 5,75 / 23,1 / 3,1 | -65,2 % |
| Destruction · 5000 | 84,2 / 461,1 / 104,4 | 31,05 / 167,1 / 29,1 | -63,1 % |
| Réexécution du script | 10,35 / 26,5 / 5 | 1,2 / 10,1 / 0,2 | -88,4 % |
| Ajout de 10 lignes | 89,8 / 209,9 / 84,1 | 6,5 / 27,5 / 13,7 | -92,8 % |
| Retrait de 10 lignes | 64,05 / 162,6 / 58,5 | 2,1 / 23 / 6,7 | -96,7 % |
| Inversion | 95,9 / 210,3 / 57,7 | 14,05 / 32,1 / 18,2 | -85,3 % |
| Permutation adjacente | 91,05 / 129,1 / 34,4 | 8,85 / 39,6 / 12,7 | -90,3 % |
| 100 mutations groupées | 2,75 / 11,9 / 4,9 | 0,75 / 7,3 / 1,9 | -72,7 % |
| Transition Page.js | 8,45 / 39,2 / 6,85 | 3,4 / 11,9 / 8,25 | -59,8 % |

Le scénario principal reprend le tableau de bord avec dataActions. La création des objets est hors chronomètre. Le compteur est une moyenne de 20 clics par échantillon. Le test de listes réutilise le scénario de profilage du dépôt avec 100 lignes et valide l’identité des nœuds. La réexécution du script utilise une source déjà en mémoire, sans réseau ni démarrage à froid. Les routes alternent entre deux vues simples, deux transitions par échantillon.

### Régressions dépassant 10 %

Compteur · 100 (21,4 %) · Compteur · 1000 (10,7 %) · Compteur · 5000 (15,4 %)

Pour le compteur, la copie gelée, la validation des changements et la file d’effets ont un coût fixe. L’écart se mesure ici en fractions de milliseconde et ne démontre pas une cause unique. Sur la mise à jour globale, Next partage un abonnement par propriété simple et modifie les nœuds texte existants. Le profil initial avant cette optimisation est conservé séparément.

## Mémoire

| Mesure en octets après GC | Stable | Next |
|---|---:|---:|
| Vue de 500 lignes, supplément de tas | 567 824 | 249 452 |
| Après destruction, écart au départ | 8 032 | -232 |
| 100 cycles de 100 lignes, écart au départ | 112 532 | 54 168 |

Le premier relevé suit les mesures de vitesse. Le test prolongé utilise une page distincte par moteur, cinq cycles de chauffe et un ramasse-miettes forcé tous les dix cycles. Les différences incluent les caches du navigateur et du compilateur. Une valeur négative reflète du bruit de mesure. Ces relevés ne prouvent pas l’absence de fuite. Voir [les compteurs DOM et écouteurs](retention.json).

## Contrôles défensifs

| Résultat attendu | Stable | Next |
|---|---|---|
| Texte balisé affiché littéralement | Oui | Oui |
| URL de données écartée du lien | Non | Oui |
| Balise iframe écartée et gras conservé | Non | Oui |
| Expression arithmétique sous CSP sans unsafe-eval | Non | Oui |
| Clic fonctionnel (contrôle témoin) | Oui | Oui |

La CSP est fournie par en-tête HTTP et le code de test est chargé depuis la même origine. Ces résultats portent sur les cas décrits. Ils ne constituent pas une certification. La couverture V8 des fonctions dans le seul scénario de contrôle DOM est de 53,4 % et 60,9 % respectivement. Cette métrique ne couvre pas toute la suite.

## Tests et traçabilité

### Benchmark historique à 500 lignes

Le script original du tableau de bord mesure les mutations observées dans une page complète. Il exécute deux séries de quinze mesures après échauffement pour chaque type de clic. Seuls deux montages sont disponibles ici. Utiliser la série principale de trente montages pour comparer les temps de création.

| Moteur | Montage médian (ms) | Compteur p50 / p95 (ms) | Catalogue p50 / p95 (ms) |
|---|---:|---:|---:|
| Stable | 1 426,35 | 0,3 / 5,5 | 5,9 / 55,1 |
| Next | 221,55 | 0,3 / 12,8 | 3,65 / 35,4 |

Le p95 du compteur est plus élevé pour Next dans ce scénario, malgré des médianes identiques. La variabilité de la machine limite les conclusions sur ces valeurs extrêmes. [Résultats du banc historique](dashboard.json).

### Contre-mesure du compteur

Une vue reste montée par taille et par moteur. Les pages sont distinctes. Chaque échantillon mesure la moyenne de 200 clics et contrôle le total. Cette série reprend les trois volumes où la première mesure était défavorable. Les écarts changent de sens, donc le résultat ne permet pas de conclure à un avantage constant sur les mises à jour locales. [Données brutes](counter.json).

| Opération | Stable | Next | Écart médian |
|---|---:|---:|---:|
| Compteur de longue durée · 100 | 0,1535 / 0,4135 / 0,1185 | 0,1305 / 0,4495 / 0,217 | -15 % |
| Compteur de longue durée · 1000 | 0,1795 / 0,492 / 0,1605 | 0,172 / 0,28 / 0,136 | -4,2 % |
| Compteur de longue durée · 5000 | 0,193 / 0,4005 / 0,157 | 0,1775 / 0,3695 / 0,1705 | -8 % |

### Couverture et suites fonctionnelles

Les [trois distributions](distributions.log) ont réussi le contrôle de montage, mise à jour et destruction sous CSP.

- stable — 198 fonctions exécutées sur 247 (80,2 %) sur la suite complète des exemples Chromium.
- next — 81 fonctions exécutées sur 91 (89 %) sur la suite complète des exemples Chromium.

La couverture complète regroupe les plages de fonctions signalées par V8 pour le script du moteur, en fusionnant les navigations. Les fonctions anonymes et les enveloppes du bundle comptent. La couverture des branches n’est pas mesurée.

- [stable-chromium](stable-chromium.log) — 23/23
- [candidate-chromium](candidate-chromium.log) — 23/23
- [stable-firefox](stable-firefox.log) — 23/23
- [candidate-firefox](candidate-firefox.log) — 23/23
- [stable-webkit](stable-webkit.log) — 23/23
- [candidate-webkit](candidate-webkit.log) — 23/23
- [unit](unit.log) — 8/8
- [router](router.log) — 28/28
- [experimental](experimental.log) — 23/23

Les distributions comparées sont identifiées par leur empreinte SHA-256.

- ../AutoMark/res/AutoMark.js — d2179c8c32d87e800f830c6c78d6c054109e605c1dd90c00168ab939adea309e
- dist/AutoMark.js — 41a6d144d6c99ae895ad9321b8f3d48ba3b87f2829f9f1f041d306dceb1c0069

[Mesures principales](samples.json) · [Opérations complémentaires](operations.json) · [Audit](audit.json) · [État avant optimisation](pre-optimization.json)
