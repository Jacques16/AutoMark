# AutoMark Router 0.2.0-beta.1

Le prototype est isolé dans ce répertoire. La distribution stable 0.1.0 reste dans `res/AutoMark.js`. Le routeur autonome `automark-router.js` utilise les API du navigateur et peut être chargé seul. Pour essayer le routeur avec Dixo, générer la distribution AutoMark expérimentale.

```sh
npm run build:router
npm run test:router
npm run benchmark:router
```

Les tests utilisent Playwright. Si Chromium est installé sur le système, préfixer les commandes de test et de benchmark par `CHROMIUM_PATH=/usr/bin/chromium`. Les tests acceptent aussi `AUTOMARK_BROWSER=firefox` ou `AUTOMARK_BROWSER=webkit` avec les navigateurs Playwright correspondants.

Le build produit `example/.generated/router/AutoMark.js` et deux exemples autonomes dans le même dossier. Ouvrir `routes.html` ou `routes.params.html` directement pour tester le mode hashbang sur `file://`. En HTTP, utiliser un serveur qui renvoie la page de l’application pour ses routes en mode History si elles doivent être accessibles après rechargement.

## Utilisation

Avec la distribution générée, les configurations historiques `page: { view, routes }`, les appels `page('/chemin')`, `page.replace('/chemin')` et `$page.params` fonctionnent avec le routeur natif. Le premier montage routé choisit le routeur pour la durée de vie de la page. Il utilise Page.js si ce dernier est déjà chargé. Choisir un seul script AutoMark par page.

Le fichier autonome expose `AutoMarkRouter`. Dans une application qui utilise déjà ce fichier via le bundle expérimental, utiliser directement ce même objet.

```js
const router = AutoMarkRouter.create();
const unregister = router.register('/users/:id?', ({ params, query }) => {
  console.log(params.id, query.get('tab'));
});
router.register('*', ({ path }) => console.log('Page introuvable', path));
router.start({ mode: 'history', base: '/app' });
router.show('/users/42?tab=profile');
router.replace('/users/42?tab=settings');
unregister();
```

- Les routes statiques, les paramètres de segment, les paramètres facultatifs et le joker en fin de chemin sont pris dans l’ordre d’inscription. Enregistrer `*` en dernier pour gérer la 404. Cette route fournit un affichage côté client et le statut HTTP reste sous le contrôle du serveur.
- `start()` gère les modes `history`, `hash` (`#/route`) et `hashbang` (`#!/route`). `base` s’applique au mode History. Les exemples intégrés choisissent History en HTTP et hashbang sur `file://`.
- `show(path, state)` ajoute une entrée quand l’URL change. Pour la même URL, il remplace l’état de l’entrée courante puis redispatche la route. `replace(path, state)` remplace toujours l’entrée courante.
- `dispatch(path, state)` résout la route initiale sans écrire dans l’historique. Une redirection explicite depuis un callback peut remplacer l’entrée courante. Les callbacks peuvent appeler `next()` pour poursuivre la recherche. Une nouvelle navigation invalide les reprises en attente. Désinscrire un middleware invalide ses propres appels différés à `next()` et `context.redirect()`. `stop()` retire les écouteurs. La suppression de la dernière route les retire aussi.
- Ce prototype couvre le socle de routage. Les expressions de chemin avancées de Page.js, les routes imbriquées sont hors du périmètre de cette bêta.

## Routes nommées

Passez `{ name }` en troisième argument de `register` ou ajoutez `name` à une entrée de `page.routes` pour les pages modulaires. Le nom est unique par instance de routeur et accessible via `context.name` après la résolution. La désinscription libère le nom. La route globale `*` reste sans nom.

```js
router.register('/products/:id', renderProduct, { name: 'product' });
const href = router.href('product', { id: 'lampe' }, { tab: 'stock' });
router.show({ name: 'product', params: { id: 'lampe' }, query: { tab: 'stock' } });
```

`href(name, params?, query?)` génère un lien selon le mode et la base configurés par `start()`. Les paramètres sont encodés et les paramètres facultatifs absents sont omis. Les noms inconnus, doublons et paramètres obligatoires manquants déclenchent une erreur. Les méthodes de navigation et de redirection acceptent l’objet `{ name, params?, query? }` ou le chemin habituel. Le deuxième argument reste l’état d’historique.

## Contrôle avant navigation

Ajoutez `beforeEnter(context)` aux options de `register` ou à une route de page modulaire. Le contrôle s’exécute avant le callback et avant le chargement du module. Il peut être asynchrone. Retourner `false` annule l’entrée dans la route et laisse l’URL courante en place. Appeler `context.redirect()` remplace l’entrée d’historique et empêche le chargement de la route d’origine. Les autres valeurs autorisent l’entrée si la navigation est toujours active. Une exception synchrone se propage à l’appelant. Un rejet asynchrone bloque l’entrée et est journalisé si la navigation est toujours active.

```js
router.register('/admin', renderAdmin, {
  beforeEnter(context) {
    if (!session.signedIn) {
      context.redirect({ name: 'login', query: { next: context.fullPath } });
    }
  },
});
```

`context.fullPath` contient le chemin interne avec la requête et le fragment. Validez la destination de retour avant de l’utiliser après connexion.

## Redirections

Depuis un callback, appeler `router.redirect(path, state)` ou `context.redirect(path, state)`. Après un `await`, utiliser la méthode du contexte pour continuer la chaîne d’origine.

```js
router.register('/admin', async (context, next) => {
  const session = await loadSession();
  if (!session) return context.redirect('/login', { from: context.path });
  next();
});
```

Chaque redirection remplace l’entrée courante. Une navigation déclenchée par `show('/admin')` puis redirigée vers `/login` ajoute ainsi une seule entrée. Une redirection lors du chargement initial ou d’un retour dans l’historique remplace l’entrée ouverte.

La chaîne mémorise ses URL, requête et fragment compris, et accepte jusqu’à 20 sauts. Une destination revisitée ou un 21e saut déclenche une `RangeError` avant d’écrire l’URL refusée. Le navigateur reste sur la dernière destination acceptée. Une navigation indépendante démarre une nouvelle chaîne. Le contexte ignore les redirections tardives après une autre navigation, un arrêt du routeur ou la désinscription du middleware.

Pour les appels historiques, `show()` et `replace()` ont le comportement de `redirect()` durant l’exécution synchrone d’un callback de route. Après un `await`, leurs appels démarrent une navigation indépendante. L’intégration Page.js conserve les règles de Page.js.

## Pages modulaires AutoMark

Le bundle expérimental accepte des routes avec `load` lorsque `page.view` est absent. L’élément désigné par `el` reçoit la page active. Monter la barre latérale ou les autres vues persistantes dans un appel AutoMark distinct.

```js
const pages = AutoMark({
  el: '#workspace',
  page: {
    formatTitle: (title) => title + ' · Rivage / Stock',
    routes: [
      { path: '/', load: () => import('./pages/home.js') },
      { path: '/products/:id', load: () => import('./pages/product.js') },
      { path: '*', temp: { h1: 'Page introuvable' } },
    ],
  },
});
```

Un module exporte par défaut un objet contenant `frames` ou une fonction, éventuellement asynchrone, qui reçoit le contexte de la route et retourne cet objet. Une fonction est rappelée à chaque visite, même si le module est déjà en cache. Un objet peut également déclarer `title`, `data`, `methods`, `css` et `setup({ target, context, signal })`. `setup` est synchrone et peut retourner une fonction de nettoyage. Le signal est annulé et le nettoyage est exécuté au démontage. Une fonction de page asynchrone peut utiliser `context.redirect()` pour rediriger avant le montage.

La page courante reste visible pendant le chargement. AutoMark vérifie la navigation après l’import et après la fonction de page. Il démonte l’ancienne vue au moment de monter la nouvelle, puis met à jour le titre fourni et déplace le focus vers le conteneur lors des changements de page. `page.focus: false` désactive ce déplacement et `page.onMount({ target, context, signal })` permet notamment de mettre à jour la navigation persistante. `pages.destroy()` libère les routes, la dernière vue et ses ressources. Un échec de chargement actif affiche un message d’erreur dans le conteneur.

Cette API utilise le routeur natif. Les routes historiques `temp` avec `page.view` conservent leur fonctionnement, avec Page.js ou le routeur natif. Une table modulaire peut aussi déclarer des routes `temp` directement dans le conteneur, comme dans l’exemple.

## Mesure

Le benchmark compare le dispatch natif à `page.show(path, undefined, true, false)` dans Chromium. Il utilise la référence verrouillée par le projet, Page.js 1.11.6 avec `path-to-regexp` 1.9.0, et mesure la recherche en première et dernière position ainsi que la 404. Les deux routeurs reçoivent les mêmes chemins et le test vérifie que les callbacks produisent le même résultat. Les chiffres incluent la construction du contexte de route. Chaque échantillon contient 2 000 dispatchs après échauffement. Le script alterne l’ordre des deux routeurs et affiche la médiane et le 90e percentile de neuf échantillons, en µs par dispatch. La mesure exclut l’historique et le rendu DOM. Les deux routeurs exposent des contextes et des fonctionnalités différents.

### Résultats observés

Mesures du premier build de l’alpha, avant les corrections de la navigation vers la même URL et de la désinscription d’un middleware. Chromium 158.0.8127.88, Node 22.21.0, Intel Core i5-7300U. Chaque table contient le nombre de routes paramétrées indiqué, plus le joker 404.

| Routes | Correspondance | AutoMark Router, médiane | Page.js, médiane | Ratio natif / Page.js |
| ---: | :--- | ---: | ---: | ---: |
| 1 | Première | 57,00 µs | 35,00 µs | 1,63 |
| 1 | 404 | 51,75 µs | 37,55 µs | 1,38 |
| 32 | Première | 56,50 µs | 22,05 µs | 2,56 |
| 32 | Dernière | 94,35 µs | 182,65 µs | 0,52 |
| 32 | 404 | 125,45 µs | 138,20 µs | 0,91 |
| 256 | Première | 98,15 µs | 40,50 µs | 2,42 |
| 256 | Dernière | 548,45 µs | 1 701,75 µs | 0,32 |
| 256 | 404 | 392,45 µs | 1 214,45 µs | 0,32 |

Les correspondances immédiates ont coûté plus cher avec le routeur natif sur cette machine. À 256 routes, trouver la dernière entrée ou atteindre la 404 a pris environ un tiers du temps de Page.js. La taille minifiée et compressée en gzip est de 2 070 octets pour le routeur natif contre 4 436 pour le bundle Page.js. Les temps absolus ont varié entre échantillons sur cette machine de développement.

Les 20 tests historiques de la version stable ont passé sous Chromium. Les quatre scénarios de navigation de la distribution native ont passé sous Chromium et WebKit. Les 18 tests ciblés de la bêta passent sous Chromium, Firefox et WebKit. Les quatre scénarios historiques de navigation avec le routeur natif passent aussi sur la bêta sous Chromium.

### Build alpha avec redirections

Même machine, mêmes versions et même protocole. Ce benchmark mesure le dispatch ordinaire avec le nouveau contexte de route.

| Routes | Correspondance | AutoMark Router, médiane | Page.js, médiane | Ratio natif / Page.js |
| ---: | :--- | ---: | ---: | ---: |
| 1 | Première | 41,50 µs | 18,00 µs | 2,31 |
| 1 | 404 | 47,05 µs | 32,10 µs | 1,47 |
| 32 | Première | 43,40 µs | 28,50 µs | 1,52 |
| 32 | Dernière | 110,55 µs | 208,65 µs | 0,53 |
| 32 | 404 | 106,80 µs | 161,25 µs | 0,66 |
| 256 | Première | 52,90 µs | 28,75 µs | 1,84 |
| 256 | Dernière | 526,70 µs | 1 644,20 µs | 0,32 |
| 256 | 404 | 529,75 µs | 1 427,80 µs | 0,37 |

Le routeur natif pèse 4 997 octets minifié et 2 257 octets gzippé. Le bundle Page.js de référence pèse 12 188 octets minifié et 4 436 octets gzippé.

## Application de démonstration

```sh
npm run demo:router
```

Ouvrir [le tableau de bord Rivage / Stock](http://127.0.0.1:4173). Le script génère le bundle bêta puis lance un serveur local. Il sert la même page HTML pour les routes de l’application afin que le rechargement d’une URL profonde fonctionne en mode History.

Le point d’entrée charge les huit routes depuis `example/router-dashboard/pages/`. Les composants et l’état partagé se trouvent dans `components/` et `store.js`. Le serveur renvoie les modules JavaScript avec leur type MIME et répond 404 lorsqu’un module manque. Les données et la session restent en mémoire le temps de la page. Une fiche produit lance une vérification différée de l’emplacement, annulée lorsqu’on quitte la fiche. Le navigateur charge uniquement des ressources locales.

```sh
CHROMIUM_PATH=/usr/bin/chromium npm run test:demo:router
CHROMIUM_PATH=/usr/bin/chromium npm run test:router
```

`test:router` exécute toute la suite historique avec le moteur Dixo du bundle bêta. Les exemples de navigation utilisent le routeur natif et le scénario historique de désinscription avec Page.js conserve ce backend pour vérifier la compatibilité. La construction du bundle expérimental utilise toujours `replaceOnce()`. L’intégration directe au code de distribution reste une étape de la préparation de la version stable.

Les parcours Playwright de la démo vérifient le chargement à la demande ainsi que le rechargement d’une recherche, les boutons Précédent et Suivant autour d’une redirection de connexion et l’annulation du travail différé au démontage d’une fiche.
