<script setup>
import { withBase } from 'vitepress'
</script>

# Routeur AutoMark

Une route associe une URL à un écran. Dans le catalogue modulaire, chaque écran exporte ses frames, ses données et ses méthodes. Le chargeur expérimental d’AutoMark monte la page qui correspond à l’URL.

## 1. Catalogue modulaire

Cliquez sur **Voir la lampe**, puis sur **Ajouter**. Le bouton **Revenir au catalogue** appelle le routeur depuis un gestionnaire. Si vous rouvrez la fiche, sa quantité repart à zéro.

<iframe :src="withBase('/demos/modulaire/index.html')" title="Catalogue modulaire AutoMark" width="100%" height="260" loading="lazy"></iframe>

<a :href="withBase('/demos/modulaire/index.html')">Ouvrir le catalogue modulaire dans une page dédiée</a>

### Les fichiers à créer

<a :href="withBase('/runtime/automark.global.js')" download="automark.global.js">Télécharger automark.global.js</a>. Ce fichier contient le moteur, le routeur natif et le chargeur de pages. Placez-le dans le dossier de l’exemple sous son nom de téléchargement.

```text
boutique/
├── index.html
├── automark.global.js
├── app.js
└── pages/
    ├── catalogue.js
    └── product.js
```

Enregistrez ce squelette dans `index.html`.

```html
<!doctype html>
<html lang="fr">
<meta charset="utf-8">
<title>Boutique</title>
<main id="app"></main>
<script src="./automark.global.js"></script>
<script type="module" src="./app.js"></script>
</html>
```

Dans `app.js`, chaque route désigne le module à ouvrir. Le mode `hash` permet d’ouvrir directement `#/products/42` avec un serveur de fichiers statiques.

<<< @/public/demos/modulaire/app.js

Depuis `boutique`, lancez `python3 -m http.server 8000`, puis ouvrez `http://localhost:8000/`.

### Catalogue avec router.href()

Dans `pages/catalogue.js`, le lien utilise le nom de route `product` et fournit la valeur de `:id`. `router.href()` génère l’adresse à affecter à l’attribut HTML `href`.

<<< @/public/demos/modulaire/pages/catalogue.js

### Fiche produit avec router.show()

Dans `pages/product.js`, la fonction reçoit le contexte de la route. Le bouton de retour appelle `router.show()` pour déclencher la navigation par nom.

<<< @/public/demos/modulaire/pages/product.js

### Titre, focus et état

À l’ouverture de la fiche, `page.formatTitle` transforme le titre de la page en « Produit 42 · Boutique ». Lors d’un changement de page, le chargeur démonte la vue précédente, monte la nouvelle et place le focus sur `#app`. Il ajoute `tabindex="-1"` au conteneur si nécessaire. Pour gérer vous-même le focus, utilisez `page.focus: false`.

La quantité appartient à la fiche. Pour la conserver entre les écrans, placez-la dans un état partagé. Pour une application plus complète avec recherche et accès conditionnel, lancez `npm run demo:router` et consultez `example/router-dashboard`.

## 2. Catalogue autonome avec mount()

Ouvrez **Produit 42**, ajoutez une unité, puis retournez au **Catalogue**. En rouvrant la fiche, le compteur revient à zéro, car elle est montée avec de nouvelles données. Le bouton Retour du navigateur permet aussi de revenir à une route précédente.

<iframe :src="withBase('/demos/router.html')" title="Catalogue avec navigation" width="100%" height="320" loading="lazy"></iframe>

<a :href="withBase('/demos/router.html')">Ouvrir la démonstration dans une page dédiée</a>

### Reproduire l’exemple dans votre projet

Lancez `npm run build` depuis AutoMark Next. Placez les fichiers suivants côte à côte.

| Fichier | Où le prendre |
| --- | --- |
| `index.html` | Squelette HTML ci-dessous |
| `AutoMark.js` | `dist/AutoMark.js` |
| `automark-router.js` | `prototype/router/automark-router.js` |
| `catalogue.js` | Code JavaScript de la démonstration ci-dessous |

```html
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Boutique</title>
</head>
<body>
<nav aria-label="Boutique">
  <a href="#/">Catalogue</a>
  <a href="#/products/42?tab=stock">Produit 42</a>
</nav>
<main id="outlet" tabindex="-1"></main>
<script src="./automark-router.js"></script>
<script src="./AutoMark.js"></script>
<script src="./catalogue.js"></script>
</body>
</html>
```

Lancez `python3 -m http.server 8000` dans ce dossier puis ouvrez `http://localhost:8000/`.

<<< @/public/demos/catalogue.js

Les trois routes sont regroupées à la fin du fichier. Pour ajouter un écran, écrivez sa fonction d’affichage puis enregistrez-la avant le joker. Les fonctions de route choisissent le contenu. `mount()` centralise le démontage, le titre et le déplacement du focus.

### Ce qui se passe lors d’une navigation

1. L’URL `#/products/42?tab=stock` correspond à `/products/:id`. Le routeur transmet `params.id` et `query.get('tab')` à la fonction de route.
2. La fonction recherche le produit, construit ses frames et passe ses données initiales à `mount()`. Un identifiant absent affiche « Produit indisponible ». Une URL sans route correspondante atteint le joker `*`, placé en dernier.
3. `mount()` détruit la vue précédente, puis monte la nouvelle dans le même conteneur. Il actualise aussi le titre du document et place le focus sur la zone de contenu.
4. Les méthodes de la fiche utilisent `this.quantity` comme dans une vue AutoMark ordinaire. Pour conserver la quantité en changeant de route, placez le panier dans un état partagé hors des vues.

## Référence du routeur

| Fonction | Effet |
| --- | --- |
| `show(path, state?)` | Navigue et ajoute une entrée si l’URL change |
| `replace(path, state?)` | Remplace l’entrée courante |
| `href(name, params?, query?)` | Produit le lien d’une route nommée dans le mode du routeur |
| `register(path, handler, options?)` | Enregistre une route et renvoie une fonction de désinscription |
| `stop()` | Retire les écouteurs de navigation |

Un segment comme `:id?` est facultatif. Le mode `hash` utilise `#/route`, `hashbang` utilise `#!/route`, et `history` utilise un chemin classique. En mode History, configurez un repli côté serveur pour les ouvertures directes.

Déclarez `beforeEnter(context)` dans les options d’une route. Un retour `false` annule la navigation. Dans une fonction asynchrone, utilisez `context.redirect('/login')` pour rediriger depuis le contexte en cours. Un gestionnaire qui reçoit `next` peut l’appeler pour poursuivre la recherche.
