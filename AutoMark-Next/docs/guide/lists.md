<script setup>
import { withBase } from 'vitepress'
</script>

# Listes

Pour exécuter un extrait JavaScript hors du site, collez-le dans le second bloc `<script>` de la [page de démarrage](./getting-started.md) à la place de l’appel AutoMark.

Pour écrire quelques lignes à la main, décrivez-les par un tableau ou par des clés numérotées. Avec une collection de produits ou de tâches, `AutoMark.repeat()` permet de décrire une ligne une seule fois.

## Écrire une liste avec des clés numérotées

Utilisez un objet numéroté pour décrire les lignes une par une. Chaque entrée peut contenir du texte seul ou des éléments imbriqués.

<<< @/public/demos/guide/numbered-list.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=numbered-list')" title="Liste produite par trois clés numérotées" width="100%" height="145" loading="lazy"></iframe>

Les clés `0`, `1` et `2` produisent trois éléments `<li>` frères, dans l’ordre numérique. Chaque valeur est interprétée comme une frame `li`. La ligne du câble contient ainsi deux éléments imbriqués, `<strong>` et `<span>`, à l’intérieur du même `<li>`. Réservez l’objet numéroté aux entrées de la liste et placez les propriétés de chaque ligne dans son entrée.

## Ajouter une ligne à un tableau de frames

Un tableau convient quand les lignes sont ajoutées ou retirées pendant l’utilisation. Le bouton de cet exemple ajoute une entrée au tableau de frames à chaque clic.

<<< @/public/demos/guide/array-list.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=array-list')" title="Liste à laquelle on peut ajouter des piles" width="100%" height="190" loading="lazy"></iframe>

Cliquez sur **Ajouter une pile**. Chaque `push()` sur `this.frames.ul.li` ajoute une ligne. Pour une liste fixe de texte, `ul: { li: ['Lampe', 'Câble'] }` suffit.

## Construire chaque ligne avec repeat()

Quand les articles viennent d’une collection, une fonction de rendu suffit pour toutes les lignes. Elle peut combiner le nom, la position et le stock de chaque produit.

<<< @/public/demos/guide/repeat-list.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=repeat-list')" title="Inventaire construit avec repeat et réordonnable" width="100%" height="160" loading="lazy"></iframe>

Le callback reçoit le produit et son index à partir de zéro. Dans une chaîne JavaScript entre accents graves, `${product.name}` insère le nom au milieu du texte. Pour du texte seul, le callback pourrait retourner ``{ li: () => `${product.name} · Stock : ${product.stock}` }``. Ici, il renvoie un seul `li` contenant deux enfants pour mettre le nom en gras et choisir le texte du stock avec une condition JavaScript.

Le dernier argument, `product => product.id`, fournit une clé unique et stable par produit. Le numéro affiché vient de l’index et change lors du tri. L’identifiant sert à retrouver le produit d’un rendu à l’autre. Une clé doit être une chaîne ou un nombre fini. Vous pouvez omettre le troisième argument pour une liste fixe. Donnez une clé stable si vous reconstruisez des lignes à réordonner et souhaitez qu’AutoMark retrouve leurs nœuds lorsque leur structure est identique.

**Inverser l’ordre** modifie les données, puis reconstruit la liste avec `this.frames.ul = productRows(products)`. Pour filtrer ou ajouter un produit, procédez de la même façon en passant la collection voulue à `productRows()`. `repeat()` calcule les lignes à chaque appel. Le bouton relance ce calcul après la mutation.

::: tip Inverser les lignes ou recalculer leur numéro
Dans le gestionnaire, `this.frames.ul.reverse()` inverse directement les lignes déjà générées. Leurs numéros font partie du texte calculé par `repeat()`. Le résultat est donc **2. Câble**, puis **1. Lampe**, et le tableau `products` conserve son ordre.

Le bouton de l’exemple inverse `products` puis rappelle `productRows(products)`. Les numéros sont alors recalculés à partir du nouvel ordre. Le résultat est **1. Câble**, puis **2. Lampe**.
:::
