<script setup>
import { withBase } from 'vitepress'
</script>

# Xmodel

Pour exécuter un extrait JavaScript hors du site, collez-le dans le second bloc `<script>` de la [page de démarrage](./getting-started.md) à la place de l’appel AutoMark.

Xmodel donne un nom à une branche de `frames`. Il est utile quand un bouton doit modifier une section imbriquée, par exemple quand le bouton d’ajout se trouve en dehors du panier. Une fois la section nommée, le gestionnaire peut utiliser `this.cart` sans répéter le chemin `this.frames.article.section`.

## Nommer et modifier le panier

Le panier est imbriqué dans un article et le bouton se trouve à côté. En donnant le nom `cart` à la section, le bouton peut retrouver directement le paragraphe à modifier.

<<< @/public/demos/guide/xmodel.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=xmodel')" title="Panier modifiable via une frame nommée" width="100%" height="195" loading="lazy"></iframe>

Cliquez sur **Ajouter une lampe**. `this.cart.p` modifie le paragraphe de la section nommée `cart`.

## Où placer chaque information

Dans un panier, le choix dépend de ce qui change pendant l’utilisation. Le tableau associe les valeurs métier, la description des éléments et l’accès à une branche aux trois mécanismes du moteur.

| Concept | Rôle dans un panier |
| --- | --- |
| `data` | Stocker la quantité et les prix pour les calculs et les textes interpolés |
| `frames` | Décrire le titre, la liste et les boutons |
| `xmodel` | Donner un nom à une branche pour pouvoir en modifier la structure |

Si la quantité est la seule chose qui change, déclarez-la dans `data` et affichez-la avec `{{ quantity }}`. Xmodel devient utile quand l’action vise la structure elle-même, par exemple pour remplacer une liste ou retirer une section. Depuis un gestionnaire, `this.cart.$remove()` retire la section nommée. Choisissez un nom distinct des données et des méthodes.

