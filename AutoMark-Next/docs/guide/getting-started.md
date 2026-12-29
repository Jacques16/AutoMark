# Démarrage rapide

Depuis le dossier AutoMark-Next, installez les dépendances de développement et produisez le fichier navigateur.

```sh
npm ci
npm run build:global
```

Créez `hello.html` à côté du dossier `dist`, puis ouvrez-le dans le navigateur.

```html
<!doctype html>
<html lang="fr">
<meta charset="utf-8">
<title>Ma première interface AutoMark</title>
<main id="app"></main>
<script src="./dist/automark.global.js"></script>
<script>
  AutoMark({ el: '#app', frames: { h1: 'Hello World' } })
</script>
</html>
```

Vous devriez voir un titre **Hello World**. Le conteneur doit exister au moment de l’appel. Une fois le fichier JavaScript généré, vous pouvez le copier et l’utiliser directement dans d’autres projets HTML.
