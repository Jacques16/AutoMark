# Cycle de vie

Les hooks de vue se déclarent dans `methods`. Les hooks qui reçoivent `ctx` peuvent aussi s’écrire comme des méthodes ordinaires et utiliser `this`.

| Hook | Moment |
| --- | --- |
| `onmounted(ctx)` | Première microtâche après le montage. `onready` reste disponible et s’exécute ensuite si les deux hooks sont déclarés. |
| `onupdate(ctx)` | Après un rappel géré, dont les événements ordinaires, les hooks de montage et les temporisateurs AutoMark. Les `dataActions` appliquent directement leur objet de modifications. |
| `onunmounted(ctx)` ou `ondestroy(ctx)` | Au début de `view.destroy()`, avant le nettoyage des ressources et le retrait des éléments. Déclarez un seul des deux pour le nettoyage courant. |
| `onerror(error, ctx)` | Lors d’une erreur de rendu ou de rappel, y compris pendant une mise à jour réactive en microtâche. Sans hook, l’erreur remonte au navigateur ou à l’appelant. |

## Relier une bibliothèque à un élément

Dans une frame, `onmount(element, ctx)` reçoit le nœud connecté. Renvoyez une fonction si vous devez libérer une ressource lors du retrait du nœud, du remplacement du hook ou du démontage. Une mise à jour qui conserve le nœud et le même hook conserve aussi la ressource.

```js
const view = AutoMark({
  el: '#app',
  data: { visible: true },
  frames: {
    input: {
      type: 'search',
      show: ctx => ctx.visible,
      onmount(element) {
        const handle = () => console.log(element.value)
        element.addEventListener('input', handle)
        return () => element.removeEventListener('input', handle)
      }
    }
  },
  methods: {
    onerror(error) { console.error(error) }
  }
})
```

`show` change la propriété `hidden`. L’élément reste dans le DOM avec ses liaisons et ses ressources. Supprimez sa déclaration dans `ctx.frames` pour le retirer. L’ancien `onupdate` dans une frame reste un alias de `show`.

## onunmounted et ondestroy

Après un montage réussi, `view.destroy()` appelle les hooks de démontage pendant que les éléments sont encore présents. Chaque fonction distincte s’exécute une fois, même si vous appelez `destroy()` plusieurs fois. Si vous fournissez les deux hooks, `onunmounted` précède `ondestroy`. Une même fonction associée aux deux noms s’exécute une seule fois.

Si vous déclarez `onmounted` ou `onready`, les hooks de démontage deviennent actifs dès que le premier de ces rappels commence. Un appel immédiat à `AutoMark(options).destroy()` annule les rappels encore en attente et libère les éléments déjà créés, y compris leurs fonctions de nettoyage. Pour une vue sans hook de montage, les hooks de démontage sont actifs dès la réussite du rendu initial.

Si le rendu initial échoue, AutoMark libère les ressources déjà créées et transmet l’erreur à `onerror` si ce hook existe. Les hooks de démontage de la vue sont alors ignorés.

```js
const view = AutoMark({
  el: '#app',
  data: { width: window.innerWidth },
  frames: { p: ctx => `Largeur : ${ctx.width} px` },
  methods: {
    onmounted() {
      this.resize = () => { this.width = window.innerWidth }
      window.addEventListener('resize', this.resize)
    },
    onunmounted() {
      if (this.resize) window.removeEventListener('resize', this.resize)
    }
  }
})
// À la fermeture de l’écran, appelez view.destroy().
```

## Temporisateurs après await

`ctx.$setTimeout` et `ctx.$setInterval` restent attachés à leur vue après une attente asynchrone. Le démontage annule les rappels en attente. Si la vue a déjà été détruite quand le code reprend, les deux méthodes ignorent la demande.

```js
AutoMark({
  el: '#app',
  data: { status: 'Chargement' },
  frames: { p: ctx => ctx.status },
  methods: {
    async onmounted(ctx) {
      await document.fonts.ready
      ctx.$setTimeout(() => { ctx.status = 'Prêt' }, 100)
    }
  }
})
```

Les fonctions globales `AutoMark.setTimeout` et `AutoMark.setInterval` identifient la vue pendant la partie synchrone d’un rappel géré. Après `await`, passez par le contexte comme ci-dessus.
