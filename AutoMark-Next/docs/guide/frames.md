<script setup>
import { withBase } from 'vitepress'
</script>

# Frames

Pour exécuter un extrait JavaScript hors du site, collez-le dans le second bloc `<script>` de la [page de démarrage](./getting-started.md) à la place de l’appel AutoMark.

Une frame décrit un élément HTML à créer. Sa clé indique la balise, et sa valeur décrit son contenu, ses propriétés ou ses enfants.

## De l’objet au HTML

L’imbrication des objets devient une imbrication d’éléments HTML. Placez le titre et le paragraphe dans la même frame `div` pour les réunir dans un conteneur.

<<< @/public/demos/guide/frames.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=frames')" title="Titre et paragraphe produits par des frames" width="100%" height="135" loading="lazy"></iframe>

La structure HTML correspondante est `<div><h1>Inventaire</h1><p>Consultez les articles disponibles.</p></div>`. AutoMark ajoute aussi ses propres identifiants aux éléments.

## Afficher du texte externe

Une chaîne fournie à une frame est un gabarit. JavaScript assemble les chaînes entre accents graves avant l’appel à AutoMark. Si un nom contient une interpolation, le moteur peut donc lire une donnée de la vue. Utilisez une fonction pour les données réactives ou `AutoMark.text` pour une valeur déjà calculée.

```js
const name = '{{secret}} [1+1]'
AutoMark({
  el: '#app',
  data: { name },
  frames: {
    p: AutoMark.text(`Bonjour ${name}`),
    span: ctx => ctx.name
  }
})
```

`AutoMark.text()` fixe le texte à la construction de la frame. Si `ctx.name` change, seul le `span` se met à jour. Au départ, les deux éléments affichent les accolades et les crochets tels quels. Réservez cette technique au texte. Une liaison `innerHTML` interprète toujours le HTML filtré.

## Quand nommer une frame

Écrivez `h1` si le titre se repère facilement avec sa balise. Écrivez `h1Title` si vous souhaitez donner un rôle à la clé, par exemple pour dire quel titre un bouton doit modifier. Les deux produisent une balise `<h1>`. Le suffixe `Title` fait partie de la clé JavaScript et AutoMark génère séparément l’identifiant DOM.

Deux propriétés `button` au même niveau se remplaceraient dans l’objet JavaScript. Avec `buttonEdit` et `buttonReset`, vous obtenez deux boutons distincts, chacun avec son action.

<<< @/public/demos/guide/named-frames.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=named-frames')" title="Un titre modifiable par deux boutons" width="100%" height="240" loading="lazy"></iframe>

Cliquez sur **Renommer le titre**. Le gestionnaire change `this.title`. Les deux boutons partagent donc la même donnée. **Ajouter une note** écrit dans `this.frames.pNotice` pour créer un paragraphe. **Retirer la note** supprime cette déclaration.

## Grammaire en un coup d’œil

Les clés servent aussi à affecter une propriété DOM ou à déclarer un attribut. Le tableau montre comment écrire ces cas dans une frame.

| Écriture | Résultat |
| --- | --- |
| `h1: 'Inventaire'` | Un titre contenant ce texte |
| `div: { p: 'Bienvenue' }` | Un paragraphe dans une division |
| `'div.p': 'Bienvenue'` | La même imbrication, écrite sur une ligne |
| `className: 'active'` | Une classe CSS sur l’élément |
| `'aria-label': 'Menu'` | Un attribut ARIA qui donne un nom accessible |
| `ul: { li: ['A', 'B'] }` | Deux éléments de liste |

Pour écrire une propriété DOM existante, utilisez son nom JavaScript, par exemple `readOnly`, `tabIndex` ou `htmlFor`. Les clés ordinaires sans propriété DOM correspondante deviennent des attributs. `dataset: { itemId: 'A1' }` écrit `data-item-id`, et `classList: ['active', 'large']` ajoute ces classes à celles de `className`. Quand la liste change, AutoMark retire les classes qu’elle avait ajoutées et conserve celles déjà présentes. Pour une clé ambiguë, préfixez-la par `$prop:`. Par exemple, `'$prop:label': 'Europe'` définit le libellé d’un `option`, et `'$prop:form': 'order'` associe un champ au formulaire portant cet identifiant.

Les méthodes DOM prises en charge comprennent `setAttribute`, `removeAttribute`, `toggleAttribute`, `setCustomValidity`, `setSelectionRange`, `focus`, `blur`, `select` et `showModal`. Passez un tableau d’arguments ou `true` pour appeler une méthode sans argument. Par exemple, `{ input: { '$prop:select': true } }` sélectionne le texte d’un champ au montage. Une fonction peut aussi fournir des arguments ou activer l’appel en réponse à un changement d’état.

Employez un suffixe qui décrit le rôle de la frame et commence par une majuscule, par exemple `buttonSave`. Pour appliquer une règle CSS à une frame nommée, consultez [les styles ciblés](./styles.md#cibler-une-frame-nommee).


Les clés `colSpan`, `inputMode`, `formAction`, `formMethod`, `formEnctype`, `formTarget` et `formNoValidate` désignent des propriétés dans une frame. Si vous utilisiez ces noms pour des enfants, renommez le suffixe, par exemple `formSave`.
