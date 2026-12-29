<script setup>
import { withBase } from 'vitepress'
</script>

# Données et réactivité

Pour exécuter un extrait JavaScript hors du site, collez-le dans le second bloc `<script>` de la [page de démarrage](./getting-started.md) à la place de l’appel AutoMark.

Quand plusieurs éléments lisent la même donnée, vous pouvez modifier cette donnée à un seul endroit. Le compteur permet d’observer ce lien entre les actions des boutons et le texte affiché.

```js
AutoMark({
  el: '#app',
  data: { count: 0 },
  frames: {
    p: { textContent: ctx => `Compteur : ${ctx.count}`, 'aria-live': 'polite' },
    buttonMinus: { textContent: '−1', onclick: (_, ctx) => { ctx.count-- } },
    buttonPlus: { textContent: '+1', onclick: (_, ctx) => { ctx.count++ } },
    buttonReset: { textContent: 'Réinitialiser', onclick: (_, ctx) => { ctx.count = 0 } }
  }
})
```

**Voici ce que cela donne**

<iframe :src="withBase('/demos/counter.html')" title="Compteur interactif" width="100%" height="145" loading="lazy"></iframe>

Placez les valeurs initiales dans `data`. La fonction `textContent` lit `ctx.count` et se réexécute quand cette valeur change. Un gestionnaire ordinaire peut aussi utiliser `this.count`. Vous pouvez ajouter une clé après le montage, par exemple `ctx.notice = "Enregistré"`. Une liaison qui lit `ctx.notice` se met alors à jour.

Pour changer les éléments présents, modifiez leur description via `this.frames`. Par exemple, `this.frames.footer = { p: 'Panier enregistré' }` ajoute un pied de page. Les modifications de structure effectuées dans un gestionnaire sont regroupées avant le rendu.

## Choisir où écrire

| Je veux… | Écriture conseillée |
| --- | --- |
| Changer un texte, une quantité ou un état | Déclarer une valeur dans `data` et la modifier dans une méthode |
| Ajouter, retirer ou remplacer des éléments | Modifier `this.frames` |
| Retrouver une branche imbriquée par son nom | Déclarer un [`xmodel`](./xmodel.md) |
| Isoler une mise à jour qui se résume à un objet de modifications | Déclarer une action dans [`dataActions`](../api/index.md#dataactions) |

Une écriture sur une référence externe peut contourner le proxy. Dans un gestionnaire AutoMark, appelez `this.$refreshFrames()` après avoir modifié directement une propriété d’un objet de frames conservé ailleurs. Par défaut, AutoMark vérifie déjà la longueur et les références des entrées des tableaux pendant le rendu d’une méthode ordinaire. Cette vérification ne lit pas les propriétés internes des lignes.

```js
const ligne = { textContent: 'En attente' }

AutoMark({
  el: '#app',
  frames: {
    ul: { li: [ligne] },
    button: {
      textContent: 'Confirmer',
      onclick() {
        ligne.textContent = 'Confirmée'
        this.$refreshFrames()
      }
    }
  }
})
```

Le clic met à jour le texte de la ligne. Pour les nouveaux exemples, une écriture directe via `this.frames.ul.li[0].textContent` permet de détecter automatiquement la mutation. Pour le cas avancé des révisions externes, consultez [`framesVersion`](../api/index.md#framesversion).
