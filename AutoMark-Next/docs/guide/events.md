# Événements

Pour exécuter un extrait JavaScript hors du site, collez-le dans le second bloc `<script>` de la [page de démarrage](./getting-started.md) à la place de l’appel AutoMark.

Un événement relie un geste de l’utilisateur à une action. Dans cet exemple, le clic sur le bouton appelle une méthode qui met à jour le message affiché.

```js
AutoMark({
  el: '#app',
  data: { saved: 'En attente' },
  frames: {
    p: '{{ saved }}',
    button: { textContent: 'Enregistrer', onclick: 'save' }
  },
  methods: {
    save(event) {
      this.saved = event.currentTarget.textContent + ' effectué'
    }
  }
})
```

Au clic, AutoMark appelle le gestionnaire avec `(event, ctx)`. Une méthode ordinaire peut utiliser `this` pour accéder à ce même contexte. Une fonction fléchée peut écrire directement `onclick: (event, ctx) => { ctx.saved = event.currentTarget.textContent + ' effectué' }`. Un nom entre guillemets, comme `'save'`, désigne une méthode ou une action déclarée.

## Observer le chargement d’une image

Placez `photo.png` et un fichier HTML à côté de `dist`. Rechargez la page avec le fichier présent, puis avec un autre nom, pour observer les deux résultats. Les gestionnaires sont déclarés directement dans la frame de l’image.

```html
<!doctype html>
<html lang="fr">
<meta charset="utf-8">
<title>Chargement d’une image</title>
<main id="app"></main>
<script src="./dist/automark.global.js"></script>
<script>
  AutoMark({
    el: '#app',
    data: { ready: false, status: 'Chargement…' },
    frames: {
      img: {
        src: './photo.png',
        alt: 'Aperçu de la photo',
        show: ctx => ctx.ready,
        onload() {
          this.ready = true
          this.status = 'Image chargée.'
        },
        onerror() {
          this.ready = false
          this.status = 'Image indisponible.'
        }
      },
      p: { role: 'status', textContent: '{{ status }}' }
    }
  })
</script>
</html>
```

Si la source peut changer, réinitialisez `ready` et `status` dans la même méthode qui affecte la nouvelle source. AutoMark retire les gestionnaires déclarés dans la frame au démontage.
