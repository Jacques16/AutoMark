<script setup>
import { withBase } from 'vitepress'
</script>

# Styles

Pour exécuter un extrait JavaScript hors du site, collez-le dans le second bloc `<script>` de la [page de démarrage](./getting-started.md) à la place de l’appel AutoMark.

Une classe permet de partager une règle entre plusieurs éléments. Pour une frame nommée, `css` peut aussi calculer une couleur ou une dimension directement à partir de `data`. Placez les règles qui utilisent `url()` ou des variables CSS dans votre feuille de style. Les écritures de styles fournies au moteur sont filtrées. Voir [Sécurité CSP et Trusted Types](../advanced/index.md#securite-csp-et-trusted-types).

## Partager un style avec css

L’option `css` permet de livrer quelques styles avec un exemple autonome. Déclarez une classe avec le préfixe `class`, puis affectez-la avec `className`. Pour les styles partagés à l’échelle d’une application, vous pouvez définir la même classe dans une feuille CSS externe.

<<< @/public/demos/guide/style-classes.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=style-classes')" title="Deux paragraphes utilisant la même classe Badge" width="100%" height="135" loading="lazy"></iframe>

`classBadge` crée la règle `.Badge`. Conservez la casse dans `className: 'Badge'` et utilisez des propriétés JavaScript comme `backgroundColor`. Les deux paragraphes partagent le même fond bleu et les mêmes coins arrondis.

## Cibler une frame nommée

Vous pouvez réserver un style au bouton principal d’un formulaire en utilisant le suffixe de sa frame. Ici, le bouton d’enregistrement reçoit aussi un halo au survol.

<<< @/public/demos/guide/style-target.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=style-target')" title="Bouton Enregistrer stylé avec un état au survol" width="100%" height="95" loading="lazy"></iframe>

`$_save` cible le suffixe `Save` de `buttonSave`. Pour cette syntaxe, AutoMark lit le suffixe en minuscules. Survolez **Enregistrer** pour voir le halo ajouté avec `:hover`. **Annuler** garde le style de base. Une classe partagée convient lorsque plusieurs éléments doivent recevoir la même règle.

## Changer de classe selon les données

Un indicateur de stock peut afficher le libellé et la couleur qui correspondent à sa disponibilité. Les deux dépendent ici du même champ `available`.

<<< @/public/demos/guide/style-condition.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=style-condition')" title="État du stock avec changement de classe et de couleur" width="100%" height="145" loading="lazy"></iframe>

Cliquez sur **Changer la disponibilité**. `className` est recalculé à partir de `available`. Le message alterne entre **En stock** sur fond vert et **Épuisé** sur fond rouge. Le texte indique l’état même sans distinguer les couleurs. La même expression peut choisir une classe définie dans une feuille externe.


## Calculer une couleur et une dimension dans css

Dans Magic Box, les couleurs et les dimensions changent au clic. Les règles `$_box` et `$_changer` ciblent les frames `divBox` et `buttonChanger`. Leurs propriétés réactives se mettent à jour au même titre que le texte du bouton.

<<< @/public/demos/guide/style-magic-box.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=style-magic-box')" title="Magic Box avec couleurs et dimensions réactives" width="100%" height="255" loading="lazy"></iframe>

La fonction `choose()` construit une expression AutoMark. Les chaînes `'red'` et `'teal'` désignent ici les champs de `data` contenant les couleurs. `'{{ width }}px'` assemble la valeur numérique et l’unité CSS. À chaque clic, le gestionnaire modifie `warm`, `width` et `height`. La boîte et le bouton échangent leurs couleurs, et la boîte grandit jusqu’aux limites fixées dans le gestionnaire.

Le bloc `':active'` contient une règle CSS appliquée pendant la pression sur le bouton. Placez les expressions réactives dans les propriétés directes de `$_box` ou `$_changer`, et les valeurs CSS fixes dans le bloc de pseudo-classe.
