<script setup>
import { withBase } from 'vitepress'
</script>

# Expressions et conditions

Pour exécuter un extrait JavaScript hors du site, collez-le dans le second bloc `<script>` de la [page de démarrage](./getting-started.md) à la place de l’appel AutoMark.

Une même frame peut afficher un total calculé ou adapter son texte à l’état du stock. Quand l’état exige un élément supplémentaire, vous pouvez aussi modifier les frames depuis un gestionnaire.

## Calculer un texte et choisir un état

Une fonction de rendu reçoit le contexte réactif en premier argument. Vous pouvez utiliser les opérateurs JavaScript, des méthodes de tableau ou des accès par index. Le texte retourné par la fonction peut contenir des crochets littéraux.

<<< @/public/demos/guide/conditions.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=conditions')" title="Prix calculé et message selon la disponibilité" width="100%" height="210" loading="lazy"></iframe>

## Ajouter ou retirer un élément

Dans cet exemple, le texte du stock change dans le paragraphe existant. Le message **Revenez demain pour vérifier le stock.** apparaît dans un paragraphe supplémentaire quand le produit est épuisé. Le gestionnaire ajoute `pNotice` à `this.frames` et le retire avec `delete` quand le stock revient.

Pour choisir aussi la classe CSS selon l’état, consultez [les styles conditionnels](./styles.md#changer-de-classe-selon-les-donnees).


## Grammaire et calculs JavaScript

Une interpolation lit les valeurs simples des chemins propres de `data`. Les fonctions, les objets entiers et les racines `methods` et `frames` sont exclus. Une chaîne directe peut toujours lire une donnée telle que <code v-pre>{{ secret }}</code>. Pour afficher un texte externe, choisissez [une liaison littérale ou réactive](./frames.md#afficher-du-texte-externe).

Avec `dev: true`, un ancien appel comme <code v-pre>{{ totalFormate() }}</code> déclenche l’avertissement `REMOVED_TEMPLATE_CALL` avec le chemin de la frame.

 Une interpolation accepte un chemin de propriétés propres, comme <code v-pre>{{ produit.nom }}</code>. Pour appeler une méthode, utilisez `ctx => ctx.totalFormate()`. Les appels dans les interpolations restent du texte. Une expression entre crochets accepte les nombres, les chaînes, les booléens, `null`, les parenthèses, `!`, `+ - * / %`, `=== !== < > <= >=`, `&& || ??` et le ternaire. Écrivez `'\\[note\\]'` dans une chaîne JavaScript pour afficher des crochets littéraux. Pour les accès par index et les calculs imbriqués, utilisez une fonction.

```js
AutoMark({
  el: '#app',
  data: { prix: [3.5, 5] },
  frames: {
    p: {
      textContent: ({ prix }) => {
        const total = prix.reduce((somme, valeur) => somme + valeur, 0)
        return new Intl.NumberFormat('fr-FR', {
          style: 'currency',
          currency: 'EUR'
        }).format(total)
      }
    }
  }
})
```

Gardez les fonctions de rendu sans effet de bord. Pour les écritures HTML et les URL, consultez les [règles de sécurité](../advanced/index.md#securite-csp-et-trusted-types).
