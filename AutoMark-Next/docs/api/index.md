# Référence API

Cette référence couvre AutoMark Next. Consultez le [routeur](../router/index.md) pour les fonctions de navigation.

## AutoMark

Monte une ou plusieurs vues dans le DOM.

**Signature** · `AutoMark(options, ...otherOptions)`

| Option | Rôle |
| --- | --- |
| `el` | Sélecteur CSS du conteneur |
| `name` | Nom du conteneur `<view-marker name="…">` |
| `frames` | Objet qui décrit les éléments à monter |
| `data` | Valeurs initiales accessibles dans les expressions et les gestionnaires |
| `methods` | Méthodes nommées et hooks de cycle de vie |
| `css` | Styles partagés `classNom` et styles ciblés `$_suffixe` |
| `dataActions` | Fonctions qui renvoient des modifications de données |
| `framesVersion` | Fonction facultative qui renvoie une révision de la structure |
| `page` | Configuration du [routeur](../router/index.md) |
| `dev` | Active les diagnostics et expose les options de la vue sur `AutoMark[numéro]` jusqu’au démontage. Ce numéro croît entre les appels et peut comporter des sauts, car chaque tentative de montage réserve un numéro |

**Résultat** · Un objet qui expose `destroy()`.

**Exemple** · `const view = AutoMark({ el: '#app', frames: { h1: 'Hello' } })`

**Limite** · La cible doit exister avant l’appel. La syntaxe des éléments et de leurs propriétés est détaillée dans [Frames](../guide/frames.md).

## AutoMark.text

`AutoMark.text(value)` convertit immédiatement la valeur en texte et renvoie une liaison constante. Les accolades et les crochets restent littéraux. Pour suivre une valeur qui change, utilisez `textContent: ctx => ctx.name`. Voir [Afficher du texte externe](../guide/frames.md#afficher-du-texte-externe).

## Propriétés et événements

| Déclaration | Comportement |
| --- | --- |
| `textContent: ctx => ctx.name` | Recalcule le texte à chaque changement de la donnée lue. |
| `onclick: (event, ctx) => ctx.count++` | Reçoit l’événement DOM puis le contexte. Une fonction ordinaire peut employer `this`. |
| `show: ctx => ctx.visible` | Pilote `hidden` en gardant l’élément monté. L’ancien nom de frame `onupdate` reste accepté. |
| `classList: ['active']` | Ajoute des classes aux classes de base et suit les changements de la liaison. |
| `dataset: { itemId: '42' }` | Écrit `data-item-id`. |
| `'$prop:label': 'Europe'` | Force une propriété quand son nom désigne aussi une balise. |
| `'on-value': 'name'` | Valide le champ avant le gestionnaire `onblur`. |

Voir les [méthodes DOM et les cas ambigus](../guide/frames.md) et les [règles des interpolations](../guide/expressions.md).

## AutoMark.repeat

Construit une collection de frames à partir de données.

**Signature** · `AutoMark.repeat(items, render, keyOf?)`

**Paramètres** · Une collection, un callback `render(item, index)` qui retourne une frame à un seul élément, et éventuellement un callback `keyOf(item, index)` pour l’identité.

**Résultat** · Un tableau utilisable dans une description de frames.

**Exemple** · `AutoMark.repeat(products, p => ({ li: p.label }), p => p.id)`

**Limite** · Une clé doit être une chaîne ou un nombre fini et les doublons déclenchent une erreur.

## destroy

Démonte les vues gérées par l’instance et libère leurs ressources.

**Signature** · `view.destroy()`

**Paramètres** · Aucun.

**Résultat** · `undefined`. Les appels ultérieurs sont sans effet.

**Exemple** · `closeButton.addEventListener('click', () => view.destroy(), { once: true })`

**Limite** · Les ressources créées directement par l’application restent sous sa responsabilité.

## Monter plusieurs vues

Choisissez un seul mode de ciblage par configuration. `el` sélectionne un conteneur HTML par son sélecteur CSS. `name` cible un marqueur nommé. Les deux cibles doivent être présentes avant l’appel.

```html
<div id="summary"></div>
<view-marker name="details"></view-marker>
<script src="./dist/automark.global.js"></script>
<script>
  const views = AutoMark(
    { el: '#summary', frames: { p: 'Résumé' } },
    { name: 'details', frames: { p: 'Détails' } }
  )
</script>
```

« Résumé » et « Détails » apparaissent dans leurs conteneurs respectifs. `views.destroy()` démonte les deux vues. Faites deux appels séparés pour les démonter indépendamment.

## dataActions

Une action synchrone reçoit une vue gelée au premier niveau et l’événement DOM. Chaque branche objet est copiée à sa première lecture. Une fonction dans une branche ignorée ne bloque plus l’action. Les branches lues doivent être compatibles avec `structuredClone` et sans mémoire partagée. Lire `items.length` copie donc toute la branche `items`. Étaler la vue avec `{ ...data }` lit toutes ses clés et peut déclencher `ACTION_FUNCTION` si une valeur est une fonction. Retournez immédiatement un objet contenant uniquement les clés existantes et modifiables de `data`. Pour appliquer une modification imbriquée, retournez la nouvelle valeur sous sa clé de premier niveau.

```js
AutoMark({
  el: '#app',
  data: { count: 0 },
  frames: {
    p: 'Total : {{ count }}',
    button: { textContent: 'Ajouter', onclick: 'increment' }
  },
  dataActions: {
    increment({ count }) { return { count: count + 1 } }
  }
})
```

Avec la [page de démarrage](../guide/getting-started.md), le premier clic affiche « Total : 1 ». Utilisez une méthode ordinaire si l’action doit modifier les frames ou employer le contexte `this`. La mise à jour via `dataActions` ne lance pas le hook `methods.onupdate`.

## framesVersion

Option avancée de signature `framesVersion(ctx) => revision`. Quand elle est fournie, un rendu ordinaire compare la révision au dernier rendu avec `Object.is`, à la place de la vérification superficielle des tableaux externes. Un changement de version est lu au prochain rendu et ne planifie pas un rendu à lui seul. Les modifications suivies par `this.frames` et les appels à `this.$refreshFrames()` continuent à déclencher la réconciliation même avec une révision stable. Avec `page`, la détection automatique reste utilisée.

## $refreshFrames

`this.$refreshFrames()` signale une modification structurelle effectuée hors du proxy. Voir l’[exemple complet](../guide/reactivity.md#choisir-ou-ecrire). Réservez ce nom dans vos données et méthodes.

## onunmounted et ondestroy

Déclarez `methods.onunmounted(ctx)` ou `methods.ondestroy(ctx)` pour libérer les ressources de la vue avant le retrait du DOM. Chaque hook s’exécute une fois lors de `view.destroy()`. Si la vue déclare `onmounted` ou `onready`, le premier de ces rappels doit avoir commencé. Sinon, un rendu initial réussi suffit. Voir [l’exemple de démontage](../guide/lifecycle.md#onunmounted-et-ondestroy).

## Montage, mises à jour et erreurs

- `methods.onmounted(ctx)` puis `methods.onready(ctx)` s’exécutent dans une microtâche après le montage.
- `methods.onupdate(ctx)` suit les rappels ordinaires gérés par la vue.
- `methods.onerror(error, ctx)` reçoit les erreurs de rendu, y compris les erreurs réactives en microtâche.
- Dans une frame, `onmount(element, ctx)` reçoit le nœud connecté et peut renvoyer une fonction de nettoyage. Voir [le cycle de vie](../guide/lifecycle.md).

## Temporisateurs

Utilisez `ctx.$setTimeout(fn, ms, ...args)` et `ctx.$setInterval(fn, ms, ...args)` pour que la vue puisse annuler les rappels, y compris [après await](../guide/lifecycle.md#temporisateurs-apres-await). Les méthodes globales `AutoMark.setTimeout` et `AutoMark.setInterval` ont la même signature. Elles dépendent du contexte synchrone du rappel courant.

## Mode JSON

Le [module JSON](../guide/json.md) ajoute `AutoMark.json(spec, options)`, `AutoMark.schema(options)` et `AutoMark.promptGuide(options)`. Consultez le [modèle de sécurité](../guide/json-security.md) avant de donner à un modèle accès à des capacités.
