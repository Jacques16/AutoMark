# Méthodes ordinaires et détection automatique des frames

Le test modifie uniquement un compteur. Pour la méthode ordinaire, aucune option de version n’est fournie. Un getter sur la liste compte les lectures de la structure, y compris celle du montage. Le résultat attendu est une seule lecture dans la nouvelle distribution.

| Lignes | Variante | Lectures | Médiane (ms) | p95 (ms) |
|---:|---|---:|---:|---:|
| 500 | Méthode avant | 34 | 12,5 | 53,1 |
| 500 | Méthode automatique | 1 | 0,25 | 8,8 |
| 500 | Méthode avec framesVersion | 1 | 0,1 | 5,6 |
| 500 | dataActions | 1 | 0,2 | 4,2 |
| 5 000 | Méthode avant | 34 | 63,35 | 383,3 |
| 5 000 | Méthode automatique | 1 | 0,5 | 1,3 |
| 5 000 | Méthode avec framesVersion | 1 | 0,1 | 0,4 |
| 5 000 | dataActions | 1 | 0,2 | 0,8 |

Chaque vue est montée une fois. Trois clics de chauffe puis trente clics chronométrés alternent entre les variantes. Le test vérifie le compteur et le nombre de lignes après chaque clic. Les séries avant et après proviennent de sessions Chromium différentes, avec une charge variable. Le nombre de traversées est un contrôle déterministe. Les durées proches de la résolution du chronomètre doivent être interprétées avec prudence.

La méthode automatique vérifie les références des éléments des tableaux pour conserver les mutations externes courantes. Elle ne redécrit aucune ligne lorsque la structure est inchangée. Le coût de cette comparaison reste linéaire. Pour les propriétés d’objets modifiées par une référence externe, utiliser this.$refreshFrames() ou écrire via this.frames.

Le [test fonctionnel](automatic.log) couvre les clics sans changement, les mises à jour mixtes, les réordonnancements, les modèles, les suppressions, la racine, les mutations externes et la destruction avant une microtâche.

Exécuter `npm run test:automatic` après avoir configuré Chromium. [Série antérieure](version-before.json) · [Série actuelle](version.json) · [Scénario](../tests/version.mjs).

Empreinte SHA-256 du fichier navigateur minifié testé — 8f8be26a550d631b1fdd005891cf0c605d5b47ef17c399b9ee7c748266bab73c
