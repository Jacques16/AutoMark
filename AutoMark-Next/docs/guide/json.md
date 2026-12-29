<script setup>
import { withBase } from 'vitepress'
</script>

# Mode JSON

Confiez au modèle les données et la description des éléments. L’application choisit le conteneur, les limites et les opérations externes disponibles. Essayez le [playground JSON](../playground/index.md#playground-json) ou téléchargez le <a :href="withBase('/runtime/automark-json.js')" download>module complet</a>, le <a :href="withBase('/runtime/automark.schema.json')" download>schéma v1</a> et les <a :href="withBase('/runtime/automark-json.d.ts')" download>types TypeScript</a>.

## Choisir le bundle

Le bundle complet inclut le schéma et le guide de génération. Pour une page qui reçoit des documents déjà produits, chargez le <a :href="withBase('/runtime/automark-json.runtime.js')" download>module d’exécution</a> (`dist/automark-json.runtime.js`) à sa place. Cette variante expose le rendu et la validation avec des indications d’erreur plus courtes. Les fichiers précompressés `.js.gz` sont destinés aux serveurs qui envoient `Content-Encoding: gzip` et le type JavaScript. La commande `npm run build:json` affiche la taille des fichiers précompressés par Zopfli. Un autre encodeur gzip peut produire une taille différente. Les mesures actuelles du module d’exécution sont de 5 543 octets avec Zopfli et 5 008 octets avec Brotli. Le bundle complet mesure 7 362 et 6 706 octets, respectivement.

## Monter une vue

Après `npm run build`, chargez les scripts issus du même build dans cet ordre. Le module exige un cœur AutoMark Next qui expose `AutoMark.compile`. Utilisez un conteneur neutre, hors d’un formulaire, d’une étiquette ou d’un lien de la page hôte.

```html
<main id="app"></main>
<script src="./dist/AutoMark.js"></script>
<script src="./dist/automark-json.js"></script>
<script src="./app.js"></script>
```

Dans `app.js`, fournissez une chaîne JSON complète ou un objet de données JSON simple.

```js
const spec = {
  version: 1,
  data: { n: 0 },
  frames: {
    button: {
      textContent: 'Compteur {{n}}',
      onclick: { set: { n: '[{{n}} + 1]' } }
    }
  }
}
const view = AutoMark.json(spec, {
  el: '#app',
  level: 2,
  limits: { nodes: 1500 },
  onInvalid(errors) { console.table(errors) }
})
```

L’écriture `AutoMark({ mode: 'json', spec, el: '#app', level: 2 })` appelle le même module. Gardez les options sous le contrôle de l’application. Ne recopiez jamais les options produites par le modèle dans cet appel.

| Niveau | Possibilités |
| --- | --- |
| 1 | Données, expressions, visibilité et listes |
| 2 | Niveau 1 et événements avec actions locales |
| 3 | Niveau 2 et appels aux capacités explicitement déclarées. Niveau par défaut, sans capacité implicite |

## Données et listes

`version`, `data` et `frames` sont obligatoires. Les clés comme `buttonSave` permettent de répéter une balise. Utilisez des objets imbriqués. Les propriétés autorisées dépendent de la balise. Le [langage d’expressions](./expressions.md) lit les chemins déclarés. Les chaînes de données affichées restent littérales. `show` attend un booléen et pilote `hidden`.

<<< ../../example/json/todo.json

Le champ met à jour `draft`. Le bouton ajoute un objet puis vide la saisie. Un clic sur une ligne inverse `done`. Dans `$repeat`, `items` désigne le tableau, `as` le nom local et `key` une clé unique de type nombre ou chaîne. `render` contient une racine. `$index` commence à zéro. Pour un tableau vide, les chemins locaux sont vérifiés à la création des premières lignes.

## Actions

Les événements reconnus sont `onclick`, `oninput`, `onchange`, `onkeydown` et `onsubmit` sur un formulaire. Chaque événement expose seulement `$event.value` (chaîne), `$event.checked` (booléen) et `$event.key` (chaîne). `$uid` fournit un identifiant par opération. Les actions lisent les écritures précédentes de la séquence.

```json
[
  { "set": { "draft": "{{$event.value}}" } },
  { "toggle": "todo.done" },
  { "push": { "to": "todos", "value": { "id": "{{$uid}}", "text": "{{draft}}", "done": false } } },
  { "remove": { "to": "todos", "where": { "id": "{{todo.id}}" } } },
  { "sequence": [{ "set": { "draft": "" } }, { "toggle": "visible" }] },
  { "call": "saveNote", "args": { "text": "{{draft}}" }, "result": "status" }
]
```

Chaque objet illustre une action à placer sur un événement. `remove` supprime la première ligne correspondant à la clé donnée. Les écritures ciblent des chemins existants du même type. `toggle` exige un booléen. Un formulaire intercepte la soumission native. Placez l’action sur `onsubmit` et utilisez un bouton de type `submit`.

## Capacités de l’hôte

```js
const options = {
  el: '#app',
  capabilities: {
    saveNote: {
      params: { text: 'string:max200' },
      async run({ text }) {
        await api.save(text)
        return 'Enregistrée'
      }
    }
  },
  classes: ['card', 'btn'],
  urls: { origins: ['https://cdn.exemple.com'] }
}
```

Déclarez `status: ''` dans les données pour l’action `call` ci-dessus. Les arguments sont vérifiés avant l’appel. Utilisez `string`, `string:max200`, `number` ou `boolean`. Le résultat affecté doit être une valeur JSON bornée du même type. Un `update()` accepté ou un démontage invalide les retours tardifs. Une saisie concurrente est conservée et le résultat est écrit dans l’état courant. Si l’état a changé pendant l’attente, les autres étapes de la séquence sont abandonnées. Un résultat qui cible une ligne de boucle retrouve la ligne par sa clé `$repeat.key`, même après un déplacement ou un changement d’un autre champ. Si la ligne a disparu, le résultat est ignoré sans appeler `onInvalid`. Les effets externes déjà effectués restent sous la responsabilité de l’hôte.

## Mettre à jour la vue

- `view.errors` contient la première erreur sous la forme `{ path, code, hint }`. Le chemin suit JSON Pointer. Une entrée invalide conserve le dernier rendu accepté.
- `view.update(spec)` réconcilie les nœuds par nom et les lignes par clé. `dataMerge: 'reset'` reprend les nouvelles données par défaut. Avec `view.update(spec, { dataMerge: 'keep' })`, les clés de premier niveau de même type conservent leur valeur.
- `view.getData()` renvoie une copie JSON indépendante. `view.destroy()` retire la vue et ignore les résultats en attente.

## Coût d’une affectation scalaire

Une action composée d’un seul `set` qui remplace une valeur scalaire au premier niveau de `data` partage les autres branches avec l’état précédent. Le module valide la nouvelle valeur et met à jour la taille UTF-8 de l’état. Une liste conserve son plan et ses nœuds tant que la clé modifiée ne figure pas parmi ses dépendances, y compris celles des actions et des listes imbriquées. Les séquences, les écritures imbriquées et les capacités suivent la transaction complète.

## Boucle avec le modèle

`AutoMark.schema(options)` décrit la structure au format JSON Schema 2020-12. `AutoMark.promptGuide(options)` fournit les tables de propriétés, les opérations, les capacités et quatre exemples. Le validateur vérifie également les chemins, types calculés, origines, limites cumulées et clés de lignes.

```js
async function generateView(generate, options) {
  let errors = []
  for (let attempt = 0; attempt <= 2; attempt++) {
    const text = await generate({
      schema: AutoMark.schema(options),
      guide: AutoMark.promptGuide(options),
      errors
    })
    const view = AutoMark.json(text, options)
    if (!view.errors.length) return view
    errors = view.errors
    view.destroy()
  }
  throw new Error(JSON.stringify(errors))
}
```

Fournissez à `generate` le client du modèle choisi. Attendez la sortie complète. Les deux tentatives de correction concernent la validation initiale. Consultez les [codes et restrictions](./json-security.md).
