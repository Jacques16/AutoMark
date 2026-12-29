# Philosophie

Les outils ordinaires de JavaScript suffisent pour faire évoluer une interface AutoMark. Le titre de cet exemple provient d’une fonction à laquelle vous pouvez passer un autre texte selon la page.

```js
function heading(title) {
  return { h1: title }
}

AutoMark({ el: '#app', frames: heading('Inventaire') })
```

**JavaScript is your template.** Un objet décrit vos éléments. Une fonction construit un fragment réutilisable. Un module permet de partager cette fonction entre plusieurs écrans.

Le cœur navigateur se charge seul et produit des éléments DOM ordinaires. Vous pouvez employer des liens HTML, des classes CSS et des événements DOM dans vos interfaces.
