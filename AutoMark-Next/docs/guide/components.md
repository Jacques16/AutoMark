# Composants

Quand plusieurs écrans utilisent le même type de bouton, une fonction peut en construire la frame à partir du libellé et de l’action propres à chaque écran.

Après le [démarrage rapide](./getting-started.md), organisez vos fichiers ainsi.

```text
index.html
app.js
components/button.js
dist/AutoMark.esm.js
```

Générez le module avec `npm run build`. Dans `index.html`, placez le conteneur et le point d’entrée.

```html
<!doctype html>
<html lang="fr">
<meta charset="utf-8">
<title>Compteur modulaire</title>
<main id="app"></main>
<script type="module" src="./app.js"></script>
</html>
```

```js
// components/button.js
export default function Button(id, label, action) {
  return { ['button' + id]: { textContent: label, onclick: action } }
}
```

```js
// app.js, chargé avec <script type="module">
import AutoMark from './dist/AutoMark.esm.js'
import Button from './components/button.js'

AutoMark({
  el: '#app',
  data: { count: 0 },
  frames: {
    p: 'Total : {{ count }}',
    ...Button('Plus', 'Ajouter', function () { this.count++ }),
    ...Button('Reset', 'Réinitialiser', function () { this.count = 0 })
  }
})
```

Une fonction prend des arguments et rend un fragment de frames. La décomposition `...` ajoute les boutons à l’objet parent. Chaque appel utilise une clé distincte pour conserver les deux boutons. Depuis le dossier contenant `index.html`, lancez `python3 -m http.server 8000` et ouvrez `http://localhost:8000`. **Ajouter** incrémente le total et **Réinitialiser** le ramène à zéro.
