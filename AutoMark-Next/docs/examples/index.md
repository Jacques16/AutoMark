<script setup>
import { withBase } from 'vitepress'
</script>

# Exemples

## Hello World

Changez le nom puis quittez le champ. [Lire l’exemple de démarrage](../guide/getting-started.md).

<iframe :src="withBase('/demos/hello.html')" title="Hello World interactif" width="100%" height="180" loading="lazy"></iframe>

## Compteur

Incrémentez, décrémentez ou remettez le compteur à zéro. [Lire l’exemple et le code](../guide/reactivity.md).

<iframe :src="withBase('/demos/counter.html')" title="Compteur interactif" width="100%" height="145" loading="lazy"></iframe>

## Catalogue

Ouvrez une fiche produit pour voir l’identifiant et la requête dans l’URL. [Lire l’exemple et le code](../router/index.md).

<iframe :src="withBase('/demos/router.html')" title="Catalogue interactif" width="100%" height="155" loading="lazy"></iframe>
