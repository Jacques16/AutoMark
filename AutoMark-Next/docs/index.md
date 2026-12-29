---
layout: home
hero:
  name: AutoMark
  text: JavaScript is your template.
  tagline: Décrivez vos interfaces avec des objets JavaScript et faites-les réagir aux données.
  actions:
    - theme: brand
      text: Démarrage rapide
      link: /guide/getting-started
    - theme: alt
      text: Ouvrir le Playground
      link: /playground/
features:
  - title: Frames
    details: Décrivez un titre, un formulaire ou une liste avec des objets JavaScript.
    link: /guide/frames
  - title: Réactivité
    details: Modifiez une donnée et observez les changements dans le DOM.
    link: /guide/reactivity
  - title: Xmodel
    details: Nommez une partie de la structure pour la retrouver dans un gestionnaire.
    link: /guide/xmodel
---

<script setup>
import { withBase } from 'vitepress'
</script>

## Votre première interface

```js
AutoMark({
  el: '#app',
  data: { name: 'World' },
  frames: {
    h1: ctx => `Hello ${ctx.name}!`,
    input: { value: ctx => ctx.name, 'aria-label': 'Votre nom', 'on-value': 'name' }
  }
})
```

Changez le nom puis quittez le champ avec Tab pour actualiser le titre.

<iframe :src="withBase('/demos/hello.html')" title="Interface Hello World interactive" width="100%" height="190" loading="lazy"></iframe>
