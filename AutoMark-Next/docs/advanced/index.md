# Architecture d’AutoMark Next

Lors d’un montage, le moteur décrit les frames, crée les éléments DOM et relie leurs propriétés aux données utilisées. Les lectures réactives alimentent les abonnements qui actualisent ces propriétés.

Une mutation de données peut mettre à jour une liaison existante. Une modification structurelle conduit à recalculer la description de l’arbre. La réconciliation réutilise les nœuds selon leur identité. Avec `repeat()`, une clé métier stable aide à préserver cette identité lors d’un réordonnancement.

## Expressions et rendu

Les fonctions dans les frames utilisent JavaScript. Le compilateur interprète les interpolations et les expressions écrites dans des chaînes. Utilisez `textContent` pour les données externes. L’écriture de HTML explicite et certaines propriétés d’URL passent par des contrôles du moteur. Pour une CSP restrictive, placez vos styles dans des feuilles externes et liez-les par `className`.

## Mesurer une modification

Les scripts `npm run benchmark` et `npm run benchmark:profile` servent à mesurer les scénarios du dépôt. Comparez les résultats dans le même navigateur, avec les mêmes données et plusieurs répétitions. Les rapports existants se trouvent dans le dossier `reports`.

## Migrer depuis AutoMark 0.1.0

Rejouez les exemples de votre application avec le nouveau bundle. Vérifiez particulièrement les expressions, les listes modifiées via `this.frames`, les liaisons de formulaires et le démontage. Les chemins avancés de Page.js demandent une vérification si vous adoptez le [routeur bêta](../router/index.md).

## Sécurité CSP et Trusted Types

Pour les données venant d’un formulaire ou d’une API, utilisez une liaison `textContent`, par exemple <code v-pre>p: { textContent: &#x27;{{ message }}&#x27; }</code>. Les fonctions dans les frames et les méthodes sont du JavaScript de l’application. La grammaire limitée des expressions ne demande pas `unsafe-eval`.

Avec `script-src 'self'`, placez les deux scripts sur la même origine. Par exemple, votre HTML charge `<script src="./dist/automark.global.js"></script>` puis `<script src="./app.js"></script>`. Dans `app.js`, placez l’appel à `AutoMark` du [démarrage rapide](../guide/getting-started.md). Pour le CSS, préférez une feuille externe et des noms de classes, car `css` peut générer des styles dans la page.

`innerHTML` applique un filtre aux balises et attributs autorisés. Lorsque la CSP impose Trusted Types sur ce point d’écriture, transmettez directement un objet `TrustedHTML` issu de la politique de votre application. AutoMark ne crée pas cette politique. Par exemple, si votre application a déjà produit `contenuApprouve` avec sa politique, utilisez `frames: { p: { innerHTML: contenuApprouve } }`. Joindre ou interpoler la valeur dans une chaîne perd son type. Les conteneurs HTML non pris en charge sont retirés en préservant leur contenu filtré. Les éléments actifs, dont `script`, `style` et `iframe`, sont supprimés avec leur contenu. Les liens reçoivent `rel="noopener noreferrer"`. Pour du texte simple, préférez `textContent`.

Les écritures DOM filtrent les protocoles des propriétés d’URL. Les attributs à URL multiples `srcset`, `imagesrcset` et `ping` sont bloqués. Les styles fournis par les frames ou l’option `css` acceptent les valeurs simples et une sélection de fonctions CSS sans ressource externe. Les valeurs avec `url()`, `var()` ou d’autres fonctions non autorisées sont rejetées. Placez ces règles dans une feuille CSS de l’application.
