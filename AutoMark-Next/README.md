# AutoMark Next

Moteur JavaScript expérimental pour les déclarations AutoMark 0.1.0. Le cœur fonctionne sans bibliothèque externe. Les exemples de navigation classique chargent également Page.js. La distribution globale comprend le routeur natif expérimental et le chargeur de pages.

- [Benchmarks et protocole de mesure](docs/benchmark/index.md)

## Environnement et sécurité

Le rendu exige un navigateur moderne avec DOM, CSS.escape, Proxy et queueMicrotask. Le script classique accède à window au chargement. Le module ES peut être importé dans Node pour des utilitaires tels que repeat, mais monter une vue exige document. Aucun rendu côté serveur n’est fourni.

| Périmètre | Comportement |
|---|---|
| Expressions | Grammaire limitée sans eval ni Function. Les chaînes ne disposent pas du JavaScript général. |
| Texte et HTML | Préférer le texte pour les valeurs externes. Le HTML explicite passe par une liste de balises et d’attributs admis. En développement, HTML_FILTERED signale les retraits. |
| Trusted Types | Si la politique impose TrustedHTML, fournir une valeur approuvée par l’application à innerHTML. Une chaîne brute peut lever TypeError. Le moteur ne crée aucune politique. |
| URL | Contrôle des protocoles sur les attributs documentés. L’application décide des domaines autorisés. |
| Styles | Une CSP restrictive peut bloquer les balises style générées pour les classes et pseudo-classes. Préférer une feuille externe et className. |
| Code de l’application | Frames, gestionnaires, fonctions et CSS doivent provenir de sources de confiance. Aucun isolement des callbacks. |

Ces contrôles ciblés ne constituent pas une certification de sécurité.

## Premier écran

Copier le fichier `dist/AutoMark.min.js` dans le projet. Monter la vue une fois la cible présente.

```html
<main id="app"></main>
<script src="dist/AutoMark.min.js"></script>
<script>
  const view = AutoMark({
    el: "#app",
    data: { count: 0 },
    frames: {
      h1: "Panier",
      p: (ctx) => `Articles : ${ctx.count}`,
      buttonAdd: { textContent: "Ajouter", onclick: (_, ctx) => { ctx.count++; } }
    }
  });
  // Appeler view.destroy() lors du démontage de l'écran.
</script>
```

Un clic sur Ajouter met à jour le compteur sans redécrire les frames. Les changements de structure via `this.frames` et les modèles sont regroupés à la fin du gestionnaire. Aucune option n’est nécessaire. Voir [les mesures du compteur](reports/reactivite.md).

Sous une CSP limitant les scripts à la même origine, placer aussi le code de démarrage dans un fichier externe. Avec les modules, utiliser `import AutoMark from "./dist/AutoMark.esm.js"`. L’export nommé `AutoMark` est également disponible.

- [Rapports de mesures](reports/bilan.md)
- [Profil du montage et mesures avant/après](reports/montage.md)
- [Séries contrôlées de montage à 5 000 lignes](reports/montage-series.md)
- [Exemple de conditions](example/condition/condition.html) et [tableau de bord ferroviaire](example/complex-frames/index.html)

## Migrer une frame

- Pour les textes externes, utilisez `AutoMark.text(valeur)` ou `ctx => ctx.message`. Une chaîne directe reste un gabarit. Remplacez les appels interpolés par des fonctions comme `ctx => ctx.total()`.


- Les liaisons JavaScript reçoivent `ctx`. Les événements reçoivent `(event, ctx)`. Les méthodes classiques conservent leur accès au contexte via `this`.
- Utilisez `show` pour masquer un élément et `onmount` pour initialiser une ressource par nœud. Déclarez `onunmounted` ou `ondestroy` et `onerror` dans `methods`. Après `await`, utilisez `ctx.$setTimeout` ou `ctx.$setInterval` pour annuler les rappels au démontage.
- Les propriétés DOM utilisent leur nom natif. Préfixez les clés ambiguës avec `$prop:`, par exemple `'$prop:label'`. Les attributs ARIA et `data-*` acceptent directement les chaînes.
- Avec `dev: true`, `AutoMark[numéro]` expose les options jusqu’au démontage. Le numéro de vue croît entre les appels. Les actions reçoivent une copie des données. Les styles qui chargent des ressources ou emploient des variables CSS se déclarent dans une feuille CSS de l’application.

Consultez le [guide des frames](docs/guide/frames.md) et le [cycle de vie](docs/guide/lifecycle.md).

## Générer le fichier navigateur unique

Depuis la racine d’AutoMark Next, utiliser l’une des deux commandes.

```sh
npm run build:global
npm run build:global -- --minify
```

Les deux commandes compilent les sources courantes dans `dist/automark.global.js`. La première produit un fichier lisible. La seconde le remplace par sa version minifiée. Charger ce fichier avec `<script src="dist/automark.global.js"></script>` pour utiliser `window.AutoMark`. Le fichier contient le moteur, le routeur natif et le chargeur de pages. Le [guide Routeur](docs/router/index.md) propose son téléchargement direct.

## Reproduire les contrôles

Depuis ce dossier avec Node.js 22, npm et les navigateurs Playwright disponibles, installer les dépendances avec `npm ci`. Si nécessaire, installer les navigateurs avec `npx playwright-core install chromium firefox webkit`. Le script local `source env.sh` sélectionne les binaires du cache Linux. Omettre cette étape pour utiliser les révisions par défaut de Playwright.

```sh
npm run build
npm run build:examples
npm run build:frames
npm run build:router
npm test
npm run test:unit
npm run test:dist
npm run test:boundaries
npm run test:automatic
npm run test:cross
npm run test:coverage
npm run test:router
npm run test:demo:router
npm run compare
npm run test:dashboard
npm run report
npm run bench:frameworks
npm run verify
```

Les tests croisés et la comparaison lisent le fichier voisin `../res/AutoMark.js`. Ils écrivent ici uniquement. Les tests copient les ressources de référence dans `tests/reference`. Les temps bruts sont dans `reports/samples.json` et `reports/operations.json`. Exécuter les benchmarks sur une machine au repos pour réduire la dispersion.

Pour lancer le tableau de bord modulaire, utiliser `npm run demo:router`. Pour essayer le panier construit à partir des frames JavaScript, ouvrir `example/.generated/frames/index.html`.

## Origine

Le moteur dans `src` est réécrit. Les exemples, le logo, les tests de compatibilité, les scripts de profilage et les prototypes de routeur et de construction de pages proviennent du projet AutoMark. Les adaptations portent notamment sur le choix du navigateur et le regroupement du routeur avec le nouveau moteur. Voir [la licence MIT](LICENSE).

## Documentation VitePress

Après `npm ci`, lancez `npm run docs:dev` pour ouvrir la documentation en local.
La commande `npm run docs:build` génère le site dans `docs/.vitepress/dist`.
Utilisez `npm run docs:preview` pour prévisualiser cette version et `npm run docs:test` pour vérifier les démonstrations avec Chromium.

## Mode JSON pour les sorties de modèles

Exécutez `npm run build` puis chargez `res/AutoMark.js` et `res/automark-json.js` dans cet ordre. Le [guide](docs/guide/json.md) décrit les niveaux, le format v1, les actions et les capacités. Consultez le [modèle de sécurité](docs/guide/json-security.md) pour les limites et la CSP. Après `source env.sh`, lancez `npm run test:json` pour les contrôles jsdom, Chromium, Firefox et WebKit.
