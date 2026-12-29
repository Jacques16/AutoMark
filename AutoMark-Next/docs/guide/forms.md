<script setup>
import { withBase } from 'vitepress'
</script>

# Formulaires

Pour exécuter un extrait JavaScript hors du site, collez-le dans le second bloc `<script>` de la [page de démarrage](./getting-started.md) à la place de l’appel AutoMark.

Un formulaire peut réagir pendant la saisie, mémoriser une valeur à la sortie d’un champ ou traiter plusieurs valeurs à la soumission. Choisissez l’événement selon le moment où l’interface doit réagir.

## Lire un champ pendant la saisie

Un aperçu de recherche peut se mettre à jour à chaque frappe. Le champ transmet sa valeur à `data` et le paragraphe affiche cette valeur par interpolation.

<<< @/public/demos/guide/search.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=search')" title="Champ de recherche réactif" width="100%" height="120" loading="lazy"></iframe>

Saisissez quelques lettres. `oninput` actualise la valeur à chaque saisie. Pour valider à la perte du focus, remplacez le gestionnaire par `'on-value': 'search'` et quittez le champ avec Tab.

## Mettre à jour une valeur en quittant le champ

Pour un champ dont le résumé doit changer une fois la saisie terminée, associez `on-value` à un chemin de données. Ici, `value` affiche le prénom initial et `on-value` recopie la saisie dans `data.name` quand le champ perd le focus. Si vous ajoutez aussi `onblur`, il reçoit le contexte avec la valeur déjà mise à jour.

<<< @/public/demos/guide/form-blur.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=form-blur')" title="Prénom mis à jour à la sortie du champ" width="100%" height="125" loading="lazy"></iframe>

Remplacez **Camille** par un autre prénom, puis appuyez sur Tab. Le résumé garde l’ancienne valeur pendant la saisie et se met à jour à la sortie du champ.

## Valider et lire les options à la soumission

Un formulaire de livraison peut demander une adresse e-mail, proposer un mode de livraison et laisser le suivi facultatif. Les champs nommés sont récupérés ensemble avec `FormData` dans `onsubmit`.

<<< @/public/demos/guide/form-submit.js

**Voici ce que cela donne**

<iframe :src="withBase('/demos/guide/index.html?example=form-submit')" title="Formulaire de livraison avec récapitulatif" width="100%" height="295" loading="lazy"></iframe>

Essayez de confirmer avec une adresse incomplète. Le navigateur bloque la soumission grâce à `type: 'email'` et `required`. Une fois l’adresse valide, choisissez **Express**, cochez le suivi et confirmez. `preventDefault()` garde la page ouverte pendant que l’exemple affiche le récapitulatif local. Une case décochée est absente de `FormData`, d’où l’usage de `fields.has('updates')`.
