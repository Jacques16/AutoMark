# Qu’est-ce qu’AutoMark ?

AutoMark transforme des objets JavaScript en interfaces. Dans cet exemple, la propriété `h1` crée un titre dans l’élément `#app`.

```js
AutoMark({ el: '#app', frames: { h1: 'Hello World' } })
```

**Résultat**

```html
<h1>Hello World</h1>
```

Ajoutez des données et un bouton, puis modifiez ces données au clic. AutoMark actualise les éléments qui les utilisent. Le guide explique cette progression avec **AutoMark Next**, la révision expérimentale du moteur. Le routeur natif est distribué séparément.

[Passez au démarrage rapide](./getting-started.md).
